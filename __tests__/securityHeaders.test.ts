import nextConfig from '../next.config'

it('sends the framing, sniffing and referrer headers on every path', async () => {
  const rules = await nextConfig.headers!()
  const everywhere = rules.find(r => r.source === '/:path*')
  const headers = Object.fromEntries(everywhere!.headers.map(h => [h.key, h.value]))

  expect(headers).toEqual({
    'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  })
})
