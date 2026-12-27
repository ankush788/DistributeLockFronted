import React from 'react'
import { ExternalLink, RefreshCw, Server } from 'lucide-react'
import { useLockStore } from '../context/LockContext'

const ENDPOINTS = [
  {
    method: 'POST',
    path: '/api/v1/locks/acquire',
    contentType: 'text/event-stream (SSE)',
    summary: 'Streams lock state (event: lock-event). Grants immediately if free or queues in fair FIFO order until handover or timeout.',
    body: `{
  "lockName": "order-123",
  "clientId": "client-1"
}`,
    response: `event: lock-event
data: {"lockName":"order-123","clientId":"client-1","status":"ACQUIRED","queuePosition":null,"message":"Lock acquired successfully"}`,
  },
  {
    method: 'POST',
    path: '/api/v1/locks/release',
    contentType: 'application/json',
    summary: 'Atomically releases a held lock after verifying client ownership and signals the next waiter in the FIFO queue.',
    body: `{
  "lockName": "order-123",
  "clientId": "client-1"
}`,
    response: `{
  "lockName": "order-123",
  "clientId": "client-1",
  "status": "RELEASED",
  "queuePosition": null,
  "message": "Lock released successfully"
}`,
  },
  {
    method: 'POST',
    path: '/api/v1/locks/revoke',
    contentType: 'application/json',
    summary: 'Removes a waiting request from the FIFO queue, or releases the lock and hands it over if currently held by the caller.',
    body: `{
  "lockName": "order-123",
  "clientId": "client-1"
}`,
    response: `{
  "lockName": "order-123",
  "clientId": "client-1",
  "status": "REVOKED",
  "queuePosition": null,
  "message": "Queued request was revoked successfully"
}`,
  },
  {
    method: 'GET',
    path: '/api/v1/locks/active',
    contentType: 'application/json',
    summary: 'Returns all acquired locks, queued FIFO entries with TTLs, and the wait-for graph directly from Redis.',
    body: `// No request body`,
    response: `{
  "acquire": [{ "lockName": "order-123", "clientId": "client-1", "ttlSeconds": 284 }],
  "queue": [{ "lockName": "order-123", "clientId": "client-2", "queuePosition": 1, "ttlSeconds": 51 }],
  "waitGraph": { "client-2": ["client-1"] }
}`,
  },
]

const ERROR_CODES = [
  { status: '400', code: 'VALIDATION_FAILED', desc: 'Missing or blank lockName / clientId.' },
  { status: '403', code: 'UNAUTHORIZED_LOCK_RELEASE', desc: 'Caller tried to release a lock held by a different client.' },
  { status: '404', code: 'LOCK_NOT_FOUND', desc: 'Lock does not exist or its lease already expired.' },
  { status: '408', code: 'LOCK_TIMEOUT', desc: 'Exceeded queue wait timeout (default 60s).' },
  { status: '409', code: 'DEADLOCK_DETECTED', desc: 'Circular wait-for dependency detected and aborted.' },
]

export default function ApiReferencePage() {
  const { backendStatus, refreshHealth } = useLockStore()

  return (
    <div className="space-y-6">
      {/* Connection Card */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-card sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Server className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Backend Proxy Connection</h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              Vite dev proxy forwards <span className="text-slate-800">/api</span> → <span className="text-slate-800">http://localhost:8080</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Status:{' '}
              <span className={backendStatus.online ? 'font-medium text-emerald-600' : 'font-medium text-rose-600'}>
                {backendStatus.online ? `Online (${backendStatus.latency}ms)` : 'Offline or unreachable'}
              </span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={refreshHealth}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Ping
          </button>
          <a
            href="http://localhost:8080/swagger-ui.html"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
          >
            Swagger UI
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Endpoints */}
      <div className="space-y-4">
        {ENDPOINTS.map((ep) => (
          <div key={ep.path} className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
                  {ep.method}
                </span>
                <span className="font-mono text-sm font-medium text-slate-900">{ep.path}</span>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                {ep.contentType}
              </span>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-xs leading-relaxed text-slate-600">{ep.summary}</p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Request Body</p>
                  <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-slate-200">{ep.body}</pre>
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Example Response</p>
                  <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">{ep.response}</pre>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Error Codes */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-card">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Standardized Error Codes</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {ERROR_CODES.map((e) => (
            <div key={e.code} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-xs">
              <span className="w-10 font-mono font-semibold text-slate-500">{e.status}</span>
              <span className="w-56 font-mono font-medium text-rose-700">{e.code}</span>
              <span className="text-slate-600">{e.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
