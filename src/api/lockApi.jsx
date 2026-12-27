/**
 * API client for the Distributed Locking Service backend.
 * Locally uses Vite proxy (/api -> http://localhost:8080).
 * In production set VITE_API_BASE_URL=https://your-backend.onrender.com
 */

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
const BASE_URL = `${API_ORIGIN}/api/v1/locks`

/**
 * Checks if the backend server is reachable via OpenAPI docs endpoint.
 */
export async function checkBackendHealth() {
  const start = performance.now()
  try {
    const res = await fetch(`${API_ORIGIN}/v3/api-docs`, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    })
    const latency = Math.round(performance.now() - start)
    if (res.ok) {
      return { online: true, latency, status: res.status }
    }
    return { online: false, latency, status: res.status }
  } catch (err) {
    return { online: false, latency: null, error: err.message }
  }
}

/**
 * POST /api/v1/locks/acquire (Server-Sent Events over POST)
 * Parses `event: lock-event` and JSON `data:` chunks in real time.
 *
 * @returns {{ abort: () => void, done: Promise<void> }}
 */
export function acquireLockStream({ lockName, clientId, onEvent, onOpen, onError, onComplete }) {
  const controller = new AbortController()
  const startTime = performance.now()

  const done = (async () => {
    try {
      const response = await fetch(`${BASE_URL}/acquire`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({ lockName, clientId }),
        signal: controller.signal,
      })

      if (!response.ok) {
        let errorPayload = null
        try {
          errorPayload = await response.json()
        } catch {
          errorPayload = { message: `HTTP ${response.status} ${response.statusText}`, status: response.status }
        }
        onError?.(errorPayload, response.status, Math.round(performance.now() - startTime))
        return
      }

      onOpen?.(Math.round(performance.now() - startTime))

      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      while (true) {
        const { value, done: streamDone } = await reader.read()
        if (streamDone) break

        buffer += decoder.decode(value, { stream: true })
        // Normalize CRLF to LF for safe SSE framing
        buffer = buffer.replace(/\r\n/g, '\n')

        let boundaryIndex
        while ((boundaryIndex = buffer.indexOf('\n\n')) !== -1) {
          const rawEvent = buffer.slice(0, boundaryIndex)
          buffer = buffer.slice(boundaryIndex + 2)

          const lines = rawEvent.split('\n')
          let eventName = 'message'
          const dataLines = []

          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim()
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim())
            }
          }

          if (dataLines.length > 0) {
            const rawData = dataLines.join('\n')
            try {
              const parsed = JSON.parse(rawData)
              onEvent?.(parsed, eventName, Math.round(performance.now() - startTime))
            } catch {
              onEvent?.({ lockName, clientId, status: 'FAILED', message: rawData }, eventName, Math.round(performance.now() - startTime))
            }
          }
        }
      }

      // Flush any trailing buffered event
      if (buffer.trim()) {
        const lines = buffer.split('\n')
        const dataLines = lines.filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim())
        if (dataLines.length > 0) {
          try {
            const parsed = JSON.parse(dataLines.join('\n'))
            onEvent?.(parsed, 'lock-event', Math.round(performance.now() - startTime))
          } catch {
            // ignore trailing non-JSON chunk
          }
        }
      }

      onComplete?.(Math.round(performance.now() - startTime))
    } catch (err) {
      if (err.name === 'AbortError') {
        onComplete?.(Math.round(performance.now() - startTime), true)
        return
      }
      onError?.({ error: 'NETWORK_ERROR', message: err.message || 'Unable to reach backend server' }, 0, Math.round(performance.now() - startTime))
    }
  })()

  return {
    abort: () => controller.abort(),
    done,
  }
}

/**
 * POST /api/v1/locks/release
 */
export async function releaseLock({ lockName, clientId }) {
  const start = performance.now()
  const res = await fetch(`${BASE_URL}/release`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lockName, clientId }),
  })
  const latency = Math.round(performance.now() - start)
  const data = await res.json().catch(() => ({ message: res.statusText }))
  return { ok: res.ok, status: res.status, data, latency }
}

/**
 * POST /api/v1/locks/revoke
 */
export async function revokeLock({ lockName, clientId }) {
  const start = performance.now()
  const res = await fetch(`${BASE_URL}/revoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lockName, clientId }),
  })
  const latency = Math.round(performance.now() - start)
  const data = await res.json().catch(() => ({ message: res.statusText }))
  return { ok: res.ok, status: res.status, data, latency }
}

/**
 * GET /api/v1/locks/active
 * Fetches all active lock holders, waiting/streaming FIFO entries, and wait-for graph from Redis.
 */
export async function fetchActiveLocks() {
  const start = performance.now()
  const res = await fetch(`${BASE_URL}/active`, {
    method: 'GET',
    cache: 'no-store',
  })
  const latency = Math.round(performance.now() - start)
  const data = await res.json().catch(() => null)
  return { ok: res.ok, status: res.status, data, latency }
}
