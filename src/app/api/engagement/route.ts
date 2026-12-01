import { engagementModules } from '@/lib/engagement-schema'
import { storeEngagement } from '@/lib/engagement-store'

const MAX_BODY_BYTES = 8192
const MAX_ACTIVE_MS = 24 * 60 * 60 * 1000
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const catalog: Readonly<Record<string, Readonly<Record<string, string>>>> = engagementModules

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isDuration(value: unknown, maximum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= maximum
}

function parseSnapshot(value: unknown) {
  if (!isRecord(value) || Object.keys(value).length !== 4) return null
  const { viewId, page, activeMs, modules } = value
  if (typeof viewId !== 'string' || !UUID_V4.test(viewId) ||
      typeof page !== 'string' || !Object.hasOwn(catalog, page) ||
      !isDuration(activeMs, MAX_ACTIVE_MS) || !isRecord(modules)) return null

  const entries = Object.entries(modules)
  if (entries.length > 32) return null
  const times: Record<string, number> = {}
  for (const [name, duration] of entries) {
    if (!Object.hasOwn(catalog[page], name) || !isDuration(duration, activeMs)) return null
    times[name] = duration
  }
  return { viewId, page, activeMs, modules: times }
}

// Bound the actual stream as well as the optional Content-Length header.
async function readPayload(request: Request): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) throw new RangeError()
  if (!request.body) throw new SyntaxError()
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel()
        throw new RangeError()
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    return JSON.parse(text + decoder.decode())
  } finally {
    reader.releaseLock()
  }
}

function response(status: number) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
}

function hasSameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  const fetchSite = request.headers.get('sec-fetch-site')
  if (!origin || (fetchSite && fetchSite !== 'same-origin')) return false
  // Next can rewrite the request URL to an internal hostname. Host retains the browser's
  // public authority on Vercel, including custom domains and preview aliases.
  const url = new URL(request.url)
  const host = request.headers.get('host') ?? url.host
  const hosted = process.env.VERCEL === '1' && process.env.VERCEL_ENV !== 'development'
  const protocol = hosted ? 'https:' : url.protocol
  if (!/^https?:\/\/[^/@\\?#,\s]+$/i.test(origin) || /[/@\\?#,\s]/.test(host)) return false
  try {
    return new URL(origin).origin === new URL(`${protocol}//${host}`).origin
  } catch {
    return false
  }
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return response(403)
  const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (contentType !== 'application/json' && contentType !== 'text/plain') return response(415)

  let value: unknown
  try {
    value = await readPayload(request)
  } catch (error) {
    return response(error instanceof RangeError ? 413 : 400)
  }
  const snapshot = parseSnapshot(value)
  if (!snapshot) return response(400)
  if (process.env.VERCEL_ENV !== 'production') return response(204)

  try {
    await storeEngagement(snapshot)
    return response(204)
  } catch {
    console.error('Could not save page engagement')
    return response(503)
  }
}
