import { NextRequest, NextResponse } from 'next/server'
import Anthropic, { AnthropicError, APIError } from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { parseAzureResponse, ClaudeReceiptSchema, claudeReceiptToScanResult, hasLowConfidenceItem, reconcileLowConfidence } from '@/lib/ocr'
import { createScanLimiter, createDailyScanLimiter, createGlobalScanLimiter, getClientIp, checkRateLimit } from '@/lib/rateLimit'
import { describeScanFailure } from '@/lib/scanErrors'
import type { ScanResult } from '@/lib/types'

export const maxDuration = 60

// Vercel stops the function at maxDuration, which reaches the diner as a bare
// 504. Every step is planned to finish within this budget instead, leaving a
// margin to send the response.
const SCAN_BUDGET_MS = (maxDuration - 5) * 1000
// Azure may use up to this much, so the Claude fallback still has time to run
const AZURE_BUDGET_MS = 30_000
// A Claude recheck isn't worth starting with less time than this left
const MIN_RECHECK_MS = 15_000
// The app resizes to 1024px before uploading, which lands well under this
const MAX_IMAGE_CHARS = 2_000_000

const AZURE_API_VERSION = '2024-11-30'
const AZURE_MODEL = 'prebuilt-receipt'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
const scanLimiter = createScanLimiter()
const dailyLimiter = createDailyScanLimiter()
const globalLimiter = createGlobalScanLimiter()

const ALLOWED_ORIGINS = [
  'capacitor://localhost',
  'http://localhost',
  'http://localhost:3000',
  'https://checkplease.vercel.app',
]

function corsHeaders(origin: string | null) {
  const allowed = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ''
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-App-Secret',
    'Access-Control-Max-Age': '86400',
  }
}

export async function OPTIONS(req: NextRequest) {
  const origin = req.headers.get('origin')
  return new NextResponse(null, { status: 204, headers: corsHeaders(origin) })
}

async function analyzeWithAzure(base64Image: string, giveUpAt: number): Promise<ScanResult | null> {
  const endpoint = process.env.AZURE_DI_ENDPOINT?.replace(/\/$/, '')
  const key = process.env.AZURE_DI_KEY
  if (!endpoint || !key) return null

  const submitRes = await fetch(
    `${endpoint}/documentintelligence/documentModels/${AZURE_MODEL}:analyze?api-version=${AZURE_API_VERSION}`,
    {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ base64Source: base64Image }),
    }
  )

  if (!submitRes.ok) return null
  const operationUrl = submitRes.headers.get('Operation-Location')
  if (!operationUrl) return null

  for (let i = 0; i < 20; i++) {
    const delay = Math.min(300 * Math.pow(1.4, i), 2000)
    // Out of Azure's share of the time: Claude reads it instead
    if (Date.now() + delay > giveUpAt) {
      console.error('[scan] Azure still running at its time limit, falling back to Claude')
      return null
    }
    await new Promise(r => setTimeout(r, delay))
    const pollRes = await fetch(operationUrl, {
      headers: { 'Ocp-Apim-Subscription-Key': key },
    })
    if (!pollRes.ok) return null
    const data = await pollRes.json()
    if (data.status === 'succeeded') return parseAzureResponse(data)
    if (data.status === 'failed') return null
  }
  return null
}

async function analyzeWithClaude(base64Image: string, deadline: number): Promise<ScanResult | null> {
  const message = await anthropic.beta.messages.parse({
    model: 'claude-opus-5',
    max_tokens: 16000,
    // Simple extraction; low effort keeps the scan fast while the user waits at the table.
    output_config: { effort: 'low', format: betaZodOutputFormat(ClaudeReceiptSchema) },
    // If a safety classifier declines, the API retries on Anthropic's recommended fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{
      role: 'user',
      content: [
        {
          type: 'image',
          source: { type: 'base64', media_type: 'image/jpeg', data: base64Image },
        },
        {
          type: 'text',
          text: 'Extract every line item from this receipt, along with the restaurant name, subtotal, tax, tip, and total. Each item price is the full line total, with quantity already multiplied in.',
        },
      ],
    }],
  }, {
    // Only the time left before the function is stopped. A timeout surfaces
    // as a connection error (503 busy, or Azure's result where there is one);
    // a retry couldn't finish in time anyway.
    timeout: Math.max(1, deadline - Date.now()),
    maxRetries: 0,
  }).catch(nullIfUnreadableReply)
  if (!message || message.stop_reason === 'refusal') return null
  return claudeReceiptToScanResult(message.parsed_output)
}

// parse() validates the reply against the schema inside the call, so a
// refusal that came with stray text, or a reply cut off at max_tokens, throws
// before stop_reason can be checked. Either way the receipt wasn't read.
// Any other client error (a missing key, say) is ours to fix and still throws.
function nullIfUnreadableReply(err: unknown): null {
  if (err instanceof AnthropicError && !(err instanceof APIError) &&
      err.message.startsWith('Failed to parse structured output')) {
    console.error('[scan] Claude reply was not a receipt:', err.message)
    return null
  }
  throw err
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin')
  const headers = corsHeaders(origin)
  const deadline = Date.now() + SCAN_BUDGET_MS

  // CORS only hides the reply: without this, any website could make its visitors'
  // browsers post scans that still get billed. Scripts can fake both headers.
  if (req.headers.get('sec-fetch-site') === 'cross-site' && !headers['Access-Control-Allow-Origin']) {
    return NextResponse.json({ error: 'Not allowed' }, { status: 403, headers })
  }

  try {
    const ip = getClientIp(req.headers)
    for (const limiter of [scanLimiter, dailyLimiter]) {
      const rate = await checkRateLimit(limiter, ip)
      if (rate.allowed) continue
      const minutes = Math.ceil(rate.retryAfterSeconds / 60)
      const wait = minutes > 90 ? `${Math.ceil(minutes / 60)} hours` : `${minutes} minute${minutes === 1 ? '' : 's'}`
      return NextResponse.json(
        { error: `Too many scans. Try again in ${wait}, or enter the items manually.` },
        { status: 429, headers: { ...headers, 'Retry-After': String(rate.retryAfterSeconds) } }
      )
    }

    const formData = await req.formData()
    // A cast would let a File through and surface as a confusing 503 from
    // whichever OCR provider choked on it first.
    const base64Image = formData.get('image')
    if (typeof base64Image !== 'string' || base64Image.length === 0) {
      return NextResponse.json({ error: 'No image provided' }, { status: 400, headers })
    }
    if (base64Image.length > MAX_IMAGE_CHARS) {
      return NextResponse.json({ error: 'That photo is too large to scan.' }, { status: 413, headers })
    }
    // Every JPEG starts with these bytes, and the app only ever sends JPEG
    if (!base64Image.startsWith('/9j/')) {
      return NextResponse.json({ error: 'That file is not a photo we can scan.' }, { status: 400, headers })
    }

    // Counted last, so only requests that are about to cost money use it up
    const budget = await checkRateLimit(globalLimiter, 'global')
    if (!budget.allowed) {
      console.error('[scan] daily scan cap reached')
      return NextResponse.json(
        { error: 'Receipt scanning has reached its daily limit. Please enter the items manually.' },
        { status: 503, headers: { ...headers, 'Retry-After': String(budget.retryAfterSeconds) } }
      )
    }

    // Azure problems must never end the request — Claude is the fallback.
    // A Claude failure does propagate, so the catch below can explain it.
    let result: ScanResult | null = null
    try {
      result = await analyzeWithAzure(base64Image, Date.now() + AZURE_BUDGET_MS)
    } catch (err) {
      console.error('[scan] azure failed, falling back to Claude:', err)
    }
    if (!result || result.items.length < 2) {
      // Fewer than two items may be a misread, or just a short receipt (one
      // bottle of wine). Claude is a second opinion here: if it fails, a
      // result Azure did get beats an error. With nothing from Azure, a
      // Claude failure still propagates so the catch below can explain it.
      const azureResult = result && result.items.length > 0 ? result : null
      try {
        result = (await analyzeWithClaude(base64Image, deadline)) ?? azureResult
      } catch (err) {
        if (!azureResult) throw err
        console.error('[scan] Claude fallback failed, keeping Azure result:', err)
        result = azureResult
      }
    } else if (hasLowConfidenceItem(result) && deadline - Date.now() >= MIN_RECHECK_MS) {
      // Azure misread at least one amount. Have Claude re-read the same photo
      // and take its price for those items only. A failure here is not fatal:
      // Azure's result still stands, with its warnings intact. Without time
      // for a recheck, those warnings are what the diner gets.
      try {
        const second = await analyzeWithClaude(base64Image, deadline)
        if (second) result = reconcileLowConfidence(result, second)
      } catch (err) {
        console.error('[scan] low-confidence recheck failed, keeping Azure result:', err)
      }
    }

    if (!result) {
      return NextResponse.json({ error: 'Could not read receipt' }, { status: 422, headers })
    }

    return NextResponse.json(result, { headers })
  } catch (err) {
    // Logged in full for Vercel; the client gets something a diner can act on
    console.error('[scan] failed:', err)
    const failure = describeScanFailure(err)
    return NextResponse.json({ error: failure.error }, { status: failure.status, headers })
  }
}
