/**
 * Route-level tests for POST /api/scan. Azure is stubbed through global.fetch
 * and Claude through the SDK's parse(); no network, no API keys.
 */
const parse = jest.fn()

jest.mock('@anthropic-ai/sdk', () => {
  const actual = jest.requireActual('@anthropic-ai/sdk')
  class MockAnthropic {
    beta = { messages: { parse } }
  }
  // Carry over the real statics (APIError and friends) — they're non-enumerable,
  // so Object.assign misses them, and scanErrors relies on `instanceof APIError`
  for (const key of Object.getOwnPropertyNames(actual.default)) {
    if (['length', 'name', 'prototype'].includes(key)) continue
    Object.defineProperty(MockAnthropic, key, Object.getOwnPropertyDescriptor(actual.default, key)!)
  }
  return { ...actual, __esModule: true, default: MockAnthropic }
})

jest.mock('@/lib/rateLimit', () => ({
  ...jest.requireActual('@/lib/rateLimit'),
  createScanLimiter: () => 'hourly',
  createDailyScanLimiter: () => 'daily',
  checkRateLimit: jest.fn(async () => ({ allowed: true })),
}))

import { AnthropicError, APIError } from '@anthropic-ai/sdk'
import { POST } from '../src/app/api/scan/route'
import { checkRateLimit } from '@/lib/rateLimit'

const AZURE_ENV = { AZURE_DI_ENDPOINT: 'https://example.cognitiveservices.azure.com', AZURE_DI_KEY: 'key' }

function azureDoc(items: Array<[string, number, number?]>) {
  return {
    status: 'succeeded',
    analyzeResult: {
      documents: [{
        fields: {
          MerchantName: { valueString: 'Azure Diner' },
          Items: { valueArray: items.map(([name, price, confidence]) => ({ valueObject: { Description: { valueString: name }, TotalPrice: { valueCurrency: { amount: price }, confidence } } })) },
          SubTotal: { valueCurrency: { amount: 30 } },
          TotalTax: { valueCurrency: { amount: 3 } },
          Total: { valueCurrency: { amount: 33 } },
        },
      }],
    },
  }
}

// submit → 202 with Operation-Location, then one poll returning `poll`
function azureFetch(poll: object) {
  return jest.fn()
    .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'Operation-Location': 'https://example/op/1' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => poll })
}

function claudeResult(label: string) {
  return {
    stop_reason: 'end_turn',
    parsed_output: { label, items: [{ name: 'Claude item', price: 9 }], subtotal: 9, tax: 1, tip: 0, total: 10 },
  }
}

function scanRequest(body?: FormData, origin = 'http://localhost:3000') {
  const form = body ?? new FormData()
  if (!body) form.append('image', '/9j/BASE64')
  return new Request('https://checkplease.vercel.app/api/scan', { method: 'POST', body: form, headers: { origin } })
}

const originalEnv = { ...process.env }

beforeEach(() => {
  jest.clearAllMocks()
  process.env = { ...originalEnv, ...AZURE_ENV }
  ;(checkRateLimit as jest.Mock).mockResolvedValue({ allowed: true })
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  process.env = originalEnv
  jest.restoreAllMocks()
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const post = (req: Request) => POST(req as any)

describe('POST /api/scan', () => {
  it('returns Azure results without calling Claude', async () => {
    global.fetch = azureFetch(azureDoc([['Tacos', 12], ['Burrito', 18]])) as unknown as typeof fetch

    const res = await post(scanRequest())
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.label).toBe('Azure Diner')
    expect(body.items.map((i: { name: string }) => i.name)).toEqual(['Tacos', 'Burrito'])
    expect(parse).not.toHaveBeenCalled()
  })

  it('falls back to Claude when Azure finds fewer than two items', async () => {
    global.fetch = azureFetch(azureDoc([['Lonely item', 12]])) as unknown as typeof fetch
    parse.mockResolvedValue(claudeResult('Claude Diner'))

    const body = await (await post(scanRequest())).json()

    expect(parse).toHaveBeenCalledTimes(1)
    expect(body.label).toBe('Claude Diner')
  })

  // Regression: a throwing Azure call used to end the request before Claude ran
  it('falls back to Claude when Azure throws', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network down')) as unknown as typeof fetch
    parse.mockResolvedValue(claudeResult('Claude Diner'))

    const res = await post(scanRequest())

    expect(res.status).toBe(200)
    expect((await res.json()).label).toBe('Claude Diner')
  })

  it('goes straight to Claude when Azure is not configured', async () => {
    const env = process.env as Record<string, string | undefined>
    delete env.AZURE_DI_ENDPOINT
    delete env.AZURE_DI_KEY
    global.fetch = jest.fn() as unknown as typeof fetch
    parse.mockResolvedValue(claudeResult('Claude Diner'))

    expect((await post(scanRequest())).status).toBe(200)
    expect(global.fetch).not.toHaveBeenCalled()
  })

  // A one-item receipt (a single bottle of wine) is read fine by Azure; the
  // fallback is only a second opinion, so its failure mustn't discard that.
  describe('when Azure found one item and the Claude fallback fails', () => {
    it('returns the Azure result if Claude errors', async () => {
      global.fetch = azureFetch(azureDoc([['House red', 42]])) as unknown as typeof fetch
      parse.mockRejectedValue(APIError.generate(
        429,
        { type: 'error', error: { type: 'rate_limit_error', message: 'cap', details: { error_code: 'enforced_spend_limit_reached' } } },
        'cap',
        new Headers(),
      ))

      const res = await post(scanRequest())

      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.label).toBe('Azure Diner')
      expect(body.items.map((i: { name: string }) => i.name)).toEqual(['House red'])
    })

    it('returns the Azure result if Claude refuses', async () => {
      global.fetch = azureFetch(azureDoc([['House red', 42]])) as unknown as typeof fetch
      parse.mockResolvedValue({ stop_reason: 'refusal', parsed_output: null })

      const res = await post(scanRequest())

      expect(res.status).toBe(200)
      expect((await res.json()).label).toBe('Azure Diner')
    })
  })

  it('returns 422 when Claude refuses', async () => {
    global.fetch = azureFetch(azureDoc([])) as unknown as typeof fetch
    parse.mockResolvedValue({ stop_reason: 'refusal', parsed_output: null })

    const res = await post(scanRequest())

    expect(res.status).toBe(422)
    expect((await res.json()).error).toMatch(/could not read/i)
  })

  // parse() validates the reply itself and throws before stop_reason can be
  // checked, so a refusal with stray text or a truncated reply used to be a 500
  it('returns 422 when Claude replies with something that is not a receipt', async () => {
    global.fetch = azureFetch(azureDoc([])) as unknown as typeof fetch
    parse.mockRejectedValue(new AnthropicError('Failed to parse structured output: SyntaxError: Unexpected token'))

    const res = await post(scanRequest())

    expect(res.status).toBe(422)
    expect((await res.json()).error).toMatch(/could not read/i)
  })

  it('still reports other client errors as internal, so a config problem is not hidden', async () => {
    global.fetch = azureFetch(azureDoc([])) as unknown as typeof fetch
    parse.mockRejectedValue(new AnthropicError('Could not resolve authentication method.'))

    expect((await post(scanRequest())).status).toBe(500)
  })

  it('explains a spend-limit failure instead of a generic 500', async () => {
    global.fetch = azureFetch(azureDoc([])) as unknown as typeof fetch
    parse.mockRejectedValue(APIError.generate(
      429,
      { type: 'error', error: { type: 'rate_limit_error', message: 'cap', details: { error_code: 'enforced_spend_limit_reached' } } },
      'cap',
      new Headers(),
    ))

    const res = await post(scanRequest())

    expect(res.status).toBe(503)
    expect((await res.json()).error).toMatch(/manually/i)
  })

  it('rejects a request with no image', async () => {
    const res = await post(scanRequest(new FormData()))
    expect(res.status).toBe(400)
  })

  it('rejects a file upload rather than passing it to an OCR provider', async () => {
    const azure = jest.fn()
    global.fetch = azure as unknown as typeof fetch
    const form = new FormData()
    form.append('image', new Blob(['not base64'], { type: 'image/jpeg' }), 'receipt.jpg')

    const res = await post(scanRequest(form))

    expect(res.status).toBe(400)
    expect(azure).not.toHaveBeenCalled()   // Azure never contacted
    expect(parse).not.toHaveBeenCalled()   // nor Claude
  })

  it('rejects an empty image field', async () => {
    const form = new FormData()
    form.append('image', '')

    expect((await post(scanRequest(form))).status).toBe(400)
  })

  it('passes the rate limiter refusal through with Retry-After', async () => {
    ;(checkRateLimit as jest.Mock).mockResolvedValue({ allowed: false, retryAfterSeconds: 120 })

    const res = await post(scanRequest())

    expect(res.status).toBe(429)
    expect(res.headers.get('Retry-After')).toBe('120')
    expect((await res.json()).error).toMatch(/2 minutes/)
  })

  it('echoes an allowed origin and withholds others', async () => {
    global.fetch = azureFetch(azureDoc([['Tacos', 12], ['Burrito', 18]])) as unknown as typeof fetch
    const allowed = await post(scanRequest(undefined, 'http://localhost:3000'))
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:3000')

    global.fetch = azureFetch(azureDoc([['Tacos', 12], ['Burrito', 18]])) as unknown as typeof fetch
    const blocked = await post(scanRequest(undefined, 'https://evil.example'))
    expect(blocked.headers.get('Access-Control-Allow-Origin')).toBe('')
  })

  describe('low-confidence recheck', () => {
    const shaky = () => azureDoc([['Tacos', 12, 0.99], ['Burrito', 2, 0.3]])

    it('asks Claude again and takes its price for the shaky item only', async () => {
      global.fetch = azureFetch(shaky()) as unknown as typeof fetch
      parse.mockResolvedValue({
        stop_reason: 'end_turn',
        parsed_output: { label: 'Azure Diner', items: [{ name: 'Tacos', price: 12 }, { name: 'Burrito', price: 20 }], subtotal: 32, tax: 3, tip: 0, total: 35 },
      })

      const body = await (await post(scanRequest())).json()

      expect(parse).toHaveBeenCalledTimes(1)
      expect(body.items.map((i: { name: string; price: number }) => [i.name, i.price])).toEqual([['Tacos', 12], ['Burrito', 20]])
    })

    it('does not ask again when Azure is confident throughout', async () => {
      global.fetch = azureFetch(azureDoc([['Tacos', 12, 0.99], ['Burrito', 18, 0.95]])) as unknown as typeof fetch

      await post(scanRequest())

      expect(parse).not.toHaveBeenCalled()
    })

    it('keeps the Azure result when the recheck fails', async () => {
      global.fetch = azureFetch(shaky()) as unknown as typeof fetch
      parse.mockRejectedValue(new Error('claude down'))

      const res = await post(scanRequest())
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(body.items.map((i: { price: number }) => i.price)).toEqual([12, 2])
    })
  })
})

describe('POST /api/scan abuse limits', () => {
  const limited = checkRateLimit as jest.Mock
  const globalCalls = () => limited.mock.calls.filter(([, id]) => id === 'global')

  function withImage(value: string) {
    const form = new FormData()
    form.append('image', value)
    return scanRequest(form)
  }

  beforeEach(() => {
    global.fetch = azureFetch(azureDoc([['Tacos', 12], ['Burrito', 18]])) as unknown as typeof fetch
  })

  it('stops before any paid call once the daily total is used up', async () => {
    limited.mockImplementation(async (_limiter, id) =>
      id === 'global' ? { allowed: false, retryAfterSeconds: 3600 } : { allowed: true })

    const res = await post(scanRequest())

    expect(res.status).toBe(503)
    expect((await res.json()).error).toMatch(/manually/)
    expect(global.fetch).not.toHaveBeenCalled()
    expect(parse).not.toHaveBeenCalled()
  })

  it('does not spend the daily total on a request its own IP limit rejects', async () => {
    limited.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 })

    expect((await post(scanRequest())).status).toBe(429)
    expect(globalCalls()).toHaveLength(0)
  })

  it('applies the daily per-IP limit as well as the hourly one', async () => {
    limited.mockImplementation(async (limiter) =>
      limiter === 'daily' ? { allowed: false, retryAfterSeconds: 5 * 3600 } : { allowed: true })

    const res = await post(scanRequest())

    expect(res.status).toBe(429)
    expect((await res.json()).error).toMatch(/5 hours/)
    expect(globalCalls()).toHaveLength(0)
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it.each([
    ['is not a JPEG', 'aGVsbG8=', 400],
    ['is oversized', '/9j/' + 'A'.repeat(2_000_000), 413],
  ])('rejects an image that %s without spending the daily total', async (_why, image, status) => {
    expect((await post(withImage(image))).status).toBe(status)
    expect(globalCalls()).toHaveLength(0)
    expect(global.fetch).not.toHaveBeenCalled()
  })

  function browserRequest(origin: string, site: string) {
    const req = scanRequest(undefined, origin)
    req.headers.set('sec-fetch-site', site)
    return req
  }

  it('refuses a scan sent by another website', async () => {
    const res = await post(browserRequest('https://evil.example', 'cross-site'))

    expect(res.status).toBe(403)
    expect(limited).not.toHaveBeenCalled()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it.each([
    ['the app on any domain it is served from', 'https://checkplease.space', 'same-origin'],
    ['an allowlisted origin', 'capacitor://localhost', 'cross-site'],
  ])('accepts %s', async (_who, origin, site) => {
    expect((await post(browserRequest(origin, site))).status).toBe(200)
  })
})
