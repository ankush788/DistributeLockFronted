import React, { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  Ban,
  Clock,
  Lock,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Unlock,
  X,
  Zap,
} from 'lucide-react'
import { useLockStore } from '../context/LockContext'
import StatusBadge from '../components/StatusBadge'

function StatPill({ label, value, icon: Icon, accent }) {
  const colors = {
    emerald: 'text-emerald-600 bg-emerald-50',
    amber: 'text-amber-600 bg-amber-50',
    rose: 'text-rose-600 bg-rose-50',
    indigo: 'text-indigo-600 bg-indigo-50',
  }
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-card">
      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${colors[accent]}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium text-slate-500">{label}</p>
        <p className="text-lg font-semibold leading-tight tracking-tight text-slate-900">{value}</p>
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { locks, logs, metrics, now, acquire, release, revoke, syncActiveLocks } = useLockStore()

  // Form state
  const [lockName, setLockName] = useState('order-123')
  const [clientId, setClientId] = useState('client-1')

  // Stream search state
  const [search, setSearch] = useState('')
  const [selectedLog, setSelectedLog] = useState(null)

  const lockList = useMemo(
    () => Object.values(locks).sort((a, b) => b.lastUpdated - a.lastUpdated),
    [locks]
  )

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return logs
    return logs.filter(
      (log) =>
        String(log.lockName || '').toLowerCase().includes(q) ||
        String(log.clientId || '').toLowerCase().includes(q) ||
        String(log.status || '').toLowerCase().includes(q) ||
        String(log.action || '').toLowerCase().includes(q) ||
        String(log.message || '').toLowerCase().includes(q)
    )
  }, [logs, search])

  const handleAcquire = (e) => {
    e.preventDefault()
    if (!lockName.trim() || !clientId.trim()) return
    acquire({ lockName, clientId })
  }

  return (
    <div className="space-y-5">
      {/* Upper KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatPill label="Active Holds" value={metrics.activeHolds} icon={Lock} accent="emerald" />
        <StatPill label="Queued Waiters" value={metrics.totalQueued} icon={Clock} accent="amber" />
        <StatPill label="Deadlocks" value={metrics.deadlocks} icon={ShieldAlert} accent="rose" />
        <StatPill
          label="Avg Latency"
          value={metrics.avgLatency > 0 ? `${metrics.avgLatency} ms` : '—'}
          icon={Activity}
          accent="indigo"
        />
      </div>

      {/* Middle Body: 2 Clean Side-by-Side Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT CARD: Acquire / Release / Revoke + Active Locks List */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-card lg:col-span-5 lg:h-[540px]">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Acquire & Release</h2>
            <p className="text-[11px] text-slate-500">Manage distributed locks and active holds</p>
          </div>

          <form onSubmit={handleAcquire} className="space-y-3 border-b border-slate-100 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">Lock Name</label>
                <input
                  type="text"
                  value={lockName}
                  onChange={(e) => setLockName(e.target.value)}
                  placeholder="order-123"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">Client ID</label>
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="client-1"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                  required
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['client-1', 'client-2', 'client-3'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setClientId(preset)}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[10px] transition ${
                    clientId === preset
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800 active:scale-[0.98]"
              >
                <Zap className="h-3.5 w-3.5" />
                Acquire
              </button>
              <button
                type="button"
                onClick={() => release({ lockName, clientId })}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[0.98]"
              >
                <Unlock className="h-3.5 w-3.5" />
                Release
              </button>
              <button
                type="button"
                onClick={() => revoke({ lockName, clientId })}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-100 active:scale-[0.98]"
              >
                <Ban className="h-3.5 w-3.5" />
                Revoke
              </button>
            </div>
          </form>

          {/* Compact Active Locks List */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex shrink-0 items-center justify-between px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              <span>Active Locks</span>
              <div className="flex items-center gap-2">
                <span>{lockList.length}</span>
                <button
                  type="button"
                  onClick={syncActiveLocks}
                  title="Sync active locks from Redis"
                  className="rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto px-2 pb-2">
              {lockList.length === 0 ? (
                <p className="px-3 py-10 text-center text-xs text-slate-400">
                  No locks yet. Acquire one above to track it here.
                </p>
              ) : (
                lockList.map((lock) => {
                  const elapsed = lock.acquiredAt ? (now - lock.acquiredAt) / 1000 : 0
                  const remaining = lock.holder ? Math.max(0, Math.round(lock.leaseSeconds - elapsed)) : 0
                  const pct = lock.holder ? Math.max(0, Math.min(100, (remaining / lock.leaseSeconds) * 100)) : 0

                  return (
                    <div key={lock.lockName} className="rounded-lg px-3 py-2.5 transition hover:bg-slate-50/80">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-mono text-xs font-semibold text-slate-900">
                            {lock.lockName}
                          </span>
                          <StatusBadge status={lock.holder ? 'ACQUIRED' : 'RELEASED'} size="xs" />
                        </div>
                        {lock.holder && (
                          <button
                            onClick={() => release({ lockName: lock.lockName, clientId: lock.holder })}
                            className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 transition hover:bg-slate-100"
                          >
                            Release
                          </button>
                        )}
                      </div>

                      {lock.holder && (
                        <div className="mt-1.5 space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-mono">{lock.holder}</span>
                            <span className="font-mono">{remaining}s</span>
                          </div>
                          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all duration-700 ${
                                pct < 20 ? 'bg-rose-500' : pct < 50 ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {lock.queue.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {lock.queue.map((w, idx) => (
                            <button
                              key={w.clientId}
                              onClick={() => revoke({ lockName: lock.lockName, clientId: w.clientId })}
                              title="Click to revoke from queue"
                              className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] text-amber-800 ring-1 ring-amber-200/70 transition hover:bg-rose-50 hover:text-rose-700 hover:ring-rose-200"
                            >
                              #{idx + 1} {w.clientId}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>

        {/* RIGHT CARD: Live Event Stream Log + Search (Fixed Height, Scrollable) */}
        <div className="flex h-[540px] min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-card lg:col-span-7">
          <div className="flex shrink-0 flex-col gap-3 border-b border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-semibold text-slate-900">Live Event Stream</h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-500">
                {filteredLogs.length}
              </span>
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search logs..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 py-1.5 pl-8 pr-3 text-xs outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
              />
            </div>
          </div>

          {/* Scrollable Log Body */}
          <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
            {filteredLogs.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <p className="text-sm font-medium text-slate-600">No events yet</p>
                <p className="mt-1 text-xs text-slate-400">
                  Real-time SSE events and API responses will stream here.
                </p>
              </div>
            ) : (
              filteredLogs.map((entry) => (
                <motion.div
                  key={entry.id}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14 }}
                  onClick={() => setSelectedLog(selectedLog?.id === entry.id ? null : entry)}
                  className="cursor-pointer px-5 py-3 transition hover:bg-slate-50/80"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusBadge status={entry.status} size="xs" />
                      <span className="truncate font-mono text-xs font-medium text-slate-900">{entry.lockName}</span>
                      <span className="font-mono text-[11px] text-slate-400">← {entry.clientId}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] text-slate-400">
                      {entry.latency > 0 && <span>{entry.latency}ms</span>}
                      <span>{new Date(entry.timestamp).toLocaleTimeString([], { hour12: false })}</span>
                    </div>
                  </div>
                  {entry.message && <p className="mt-1 text-xs text-slate-500">{entry.message}</p>}

                  {selectedLog?.id === entry.id && (
                    <div className="mt-2.5 overflow-hidden rounded-lg bg-slate-900 p-3">
                      <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-mono">
                          {entry.action} · HTTP {entry.httpStatus || '—'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedLog(null)
                          }}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                      <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-emerald-300">
                        {JSON.stringify(entry.raw || entry, null, 2)}
                      </pre>
                    </div>
                  )}
                </motion.div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
