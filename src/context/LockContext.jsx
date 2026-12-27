import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { acquireLockStream, checkBackendHealth, fetchActiveLocks, releaseLock, revokeLock } from '../api/lockApi.jsx'

const LockContext = createContext(null)

const DEFAULT_LEASE_SECONDS = 300
const DEFAULT_QUEUE_SECONDS = 60

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function LockProvider({ children }) {
  // Backend connectivity state
  const [backendStatus, setBackendStatus] = useState({
    online: null, // null = checking, true = online, false = offline
    latency: null,
    lastChecked: null,
  })

  // Tracked locks map: lockName -> { lockName, holder, acquiredAt, leaseSeconds, queue: [{ clientId, enqueuedAt, queueSeconds }], lastUpdated, lastEvent }
  const [locks, setLocks] = useState({})

  // Audit / event logs list (newest first)
  const [logs, setLogs] = useState([])

  // Toast notifications
  const [toasts, setToasts] = useState([])

  // Quick Acquire modal visibility
  const [quickAcquireOpen, setQuickAcquireOpen] = useState(false)

  // Active SSE abort controllers keyed by `${lockName}::${clientId}`
  const streamsRef = useRef(new Map())

  // Live ticker for countdowns (only runs when there is an active lock or waiter)
  const [now, setNow] = useState(Date.now())
  const hasActiveTimers = useMemo(() => {
    return Object.values(locks).some((l) => Boolean(l.holder) || l.queue.length > 0)
  }, [locks])

  useEffect(() => {
    if (!hasActiveTimers) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [hasActiveTimers])

  // Periodic health check
  const refreshHealth = useCallback(async () => {
    const result = await checkBackendHealth()
    setBackendStatus({
      online: result.online,
      latency: result.latency,
      lastChecked: new Date().toISOString(),
    })
  }, [])

  // Hydrate active locks & waiting streams from Redis (GET /api/v1/locks/active)
  const syncActiveLocks = useCallback(async () => {
    try {
      const res = await fetchActiveLocks()
      if (!res.ok || !res.data) return
      const ts = Date.now()
      const holders = Array.isArray(res.data.acquire) ? res.data.acquire : []
      const streams = Array.isArray(res.data.queue) ? res.data.queue : []

      const hydrated = {}

      holders.forEach((h) => {
        const remaining = typeof h.ttlSeconds === 'number' && h.ttlSeconds > 0 ? h.ttlSeconds : DEFAULT_LEASE_SECONDS
        hydrated[h.lockName] = {
          lockName: h.lockName,
          holder: h.clientId,
          acquiredAt: ts,
          leaseSeconds: remaining,
          queue: [],
          lastUpdated: ts,
          lastEvent: null,
        }
      })

      streams
        .slice()
        .sort((a, b) => (a.queuePosition || 0) - (b.queuePosition || 0))
        .forEach((s) => {
          const existing = hydrated[s.lockName] || {
            lockName: s.lockName,
            holder: null,
            acquiredAt: null,
            leaseSeconds: DEFAULT_LEASE_SECONDS,
            queue: [],
            lastUpdated: ts,
            lastEvent: null,
          }
          const qRemaining = typeof s.ttlSeconds === 'number' && s.ttlSeconds > 0 ? s.ttlSeconds : DEFAULT_QUEUE_SECONDS
          existing.queue.push({
            clientId: s.clientId,
            enqueuedAt: ts,
            queueSeconds: qRemaining,
          })
          hydrated[s.lockName] = existing
        })

      setLocks((prev) => {
        // Keep any recently released/free entries only if they have no Redis counterpart? Replace cleanly with live Redis state.
        const merged = { ...hydrated }
        Object.values(prev).forEach((l) => {
          if (!merged[l.lockName] && !l.holder && l.queue.length === 0) {
            merged[l.lockName] = l
          }
        })
        return merged
      })
    } catch {
      // Backend might be offline; ignore silently
    }
  }, [])

  useEffect(() => {
    refreshHealth()
    syncActiveLocks()
    const interval = setInterval(refreshHealth, 12000)
    return () => clearInterval(interval)
  }, [refreshHealth, syncActiveLocks])

  const pushToast = useCallback((toast) => {
    const id = createId()
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 4))
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, toast.duration || 4000)
  }, [])

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const appendLog = useCallback((entry) => {
    setLogs((prev) =>
      [
        {
          id: createId(),
          timestamp: new Date().toISOString(),
          ...entry,
        },
        ...prev,
      ].slice(0, 300)
    )
  }, [])

  const cleanupStream = useCallback((lockName, clientId) => {
    const key = `${lockName}::${clientId}`
    const stream = streamsRef.current.get(key)
    if (stream) {
      streamsRef.current.delete(key)
    }
  }, [])

  // Acquire lock via SSE
  const acquire = useCallback(
    ({ lockName, clientId, silent = false }) => {
      const cleanLock = lockName.trim()
      const cleanClient = clientId.trim()
      if (!cleanLock || !cleanClient) return

      const streamKey = `${cleanLock}::${cleanClient}`
      // If there's already an open SSE stream for same lock+client, abort it first
      const existing = streamsRef.current.get(streamKey)
      if (existing) {
        existing.abort()
        streamsRef.current.delete(streamKey)
      }

      const stream = acquireLockStream({
        lockName: cleanLock,
        clientId: cleanClient,
        onEvent: (payload, eventName, latency) => {
          const status = payload.status
          const ts = Date.now()

          appendLog({
            action: 'ACQUIRE (SSE)',
            eventName,
            lockName: cleanLock,
            clientId: cleanClient,
            status,
            httpStatus: 200,
            latency,
            message: payload.message || '',
            raw: payload,
          })

          setLocks((prev) => {
            const current = prev[cleanLock] || {
              lockName: cleanLock,
              holder: null,
              acquiredAt: null,
              leaseSeconds: DEFAULT_LEASE_SECONDS,
              queue: [],
              lastUpdated: ts,
              lastEvent: null,
            }

            if (status === 'ACQUIRED') {
              return {
                ...prev,
                [cleanLock]: {
                  ...current,
                  holder: cleanClient,
                  acquiredAt: ts,
                  leaseSeconds: DEFAULT_LEASE_SECONDS,
                  queue: current.queue.filter((w) => w.clientId !== cleanClient),
                  lastUpdated: ts,
                  lastEvent: payload,
                },
              }
            }

            if (status === 'QUEUED') {
              const alreadyQueued = current.queue.some((w) => w.clientId === cleanClient)
              return {
                ...prev,
                [cleanLock]: {
                  ...current,
                  queue: alreadyQueued
                    ? current.queue
                    : [...current.queue, { clientId: cleanClient, enqueuedAt: ts, queueSeconds: DEFAULT_QUEUE_SECONDS }],
                  lastUpdated: ts,
                  lastEvent: payload,
                },
              }
            }

            if (status === 'TIMEOUT' || status === 'DEADLOCK_DETECTED' || status === 'FAILED' || status === 'REVOKED') {
              return {
                ...prev,
                [cleanLock]: {
                  ...current,
                  queue: current.queue.filter((w) => w.clientId !== cleanClient),
                  lastUpdated: ts,
                  lastEvent: payload,
                },
              }
            }

            return prev
          })

          if (!silent) {
            if (status === 'ACQUIRED') {
              pushToast({ type: 'success', title: 'Lock Acquired', message: `${cleanClient} now holds "${cleanLock}"` })
            } else if (status === 'QUEUED') {
              pushToast({ type: 'info', title: 'Queued (FIFO)', message: `${cleanClient} is waiting on "${cleanLock}"` })
            } else if (status === 'DEADLOCK_DETECTED') {
              pushToast({ type: 'danger', title: 'Deadlock Detected', message: payload.message || `Circular wait avoided for ${cleanClient}` })
            } else if (status === 'TIMEOUT') {
              pushToast({ type: 'warning', title: 'Queue Timeout', message: `${cleanClient} timed out waiting for "${cleanLock}"` })
            } else if (status === 'FAILED') {
              pushToast({ type: 'warning', title: 'Acquire Failed', message: payload.message || 'Request failed' })
            }
          }

          if (status !== 'QUEUED') {
            cleanupStream(cleanLock, cleanClient)
          }
        },
        onError: (errPayload, httpStatus, latency) => {
          appendLog({
            action: 'ACQUIRE (SSE)',
            eventName: 'error',
            lockName: cleanLock,
            clientId: cleanClient,
            status: errPayload.error || 'ERROR',
            httpStatus,
            latency,
            message: errPayload.message || 'Request failed',
            raw: errPayload,
          })
          cleanupStream(cleanLock, cleanClient)
          if (!silent) {
            pushToast({ type: 'danger', title: 'Connection Error', message: errPayload.message || 'Could not acquire lock' })
          }
        },
        onComplete: () => {
          cleanupStream(cleanLock, cleanClient)
        },
      })

      streamsRef.current.set(streamKey, stream)
      return stream
    },
    [appendLog, cleanupStream, pushToast]
  )

  // Release lock
  const release = useCallback(
    async ({ lockName, clientId, silent = false }) => {
      const cleanLock = lockName.trim()
      const cleanClient = clientId.trim()
      if (!cleanLock || !cleanClient) return null

      try {
        const res = await releaseLock({ lockName: cleanLock, clientId: cleanClient })
        const ts = Date.now()

        appendLog({
          action: 'RELEASE',
          eventName: 'http',
          lockName: cleanLock,
          clientId: cleanClient,
          status: res.ok ? res.data.status || 'RELEASED' : res.data.error || 'ERROR',
          httpStatus: res.status,
          latency: res.latency,
          message: res.data.message || '',
          raw: res.data,
        })

        if (res.ok) {
          setLocks((prev) => {
            const current = prev[cleanLock]
            if (!current) return prev
            return {
              ...prev,
              [cleanLock]: {
                ...current,
                holder: current.holder === cleanClient ? null : current.holder,
                acquiredAt: current.holder === cleanClient ? null : current.acquiredAt,
                lastUpdated: ts,
                lastEvent: res.data,
              },
            }
          })
          if (!silent) {
            pushToast({ type: 'success', title: 'Lock Released', message: `${cleanClient} released "${cleanLock}"` })
          }
        } else if (!silent) {
          pushToast({
            type: res.status === 403 ? 'danger' : 'warning',
            title: res.data.error || `Release Failed (${res.status})`,
            message: res.data.message || 'Unable to release lock',
          })
        }
        return res
      } catch (err) {
        appendLog({
          action: 'RELEASE',
          eventName: 'network-error',
          lockName: cleanLock,
          clientId: cleanClient,
          status: 'NETWORK_ERROR',
          httpStatus: 0,
          latency: 0,
          message: err.message,
          raw: { message: err.message },
        })
        if (!silent) {
          pushToast({ type: 'danger', title: 'Network Error', message: err.message })
        }
        return null
      }
    },
    [appendLog, pushToast]
  )

  // Revoke lock or queued request
  const revoke = useCallback(
    async ({ lockName, clientId, silent = false }) => {
      const cleanLock = lockName.trim()
      const cleanClient = clientId.trim()
      if (!cleanLock || !cleanClient) return null

      try {
        const res = await revokeLock({ lockName: cleanLock, clientId: cleanClient })
        const ts = Date.now()

        appendLog({
          action: 'REVOKE',
          eventName: 'http',
          lockName: cleanLock,
          clientId: cleanClient,
          status: res.ok ? res.data.status || 'REVOKED' : res.data.status || res.data.error || 'FAILED',
          httpStatus: res.status,
          latency: res.latency,
          message: res.data.message || '',
          raw: res.data,
        })

        // Abort open SSE stream if present
        const streamKey = `${cleanLock}::${cleanClient}`
        const stream = streamsRef.current.get(streamKey)
        if (stream) {
          stream.abort()
          streamsRef.current.delete(streamKey)
        }

        if (res.ok) {
          setLocks((prev) => {
            const current = prev[cleanLock]
            if (!current) return prev
            return {
              ...prev,
              [cleanLock]: {
                ...current,
                holder: current.holder === cleanClient ? null : current.holder,
                acquiredAt: current.holder === cleanClient ? null : current.acquiredAt,
                queue: current.queue.filter((w) => w.clientId !== cleanClient),
                lastUpdated: ts,
                lastEvent: res.data,
              },
            }
          })
          if (!silent) {
            pushToast({
              type: 'info',
              title: res.data.status === 'RELEASED' ? 'Owner Revoked & Released' : 'Request Revoked',
              message: res.data.message || `${cleanClient} revoked from "${cleanLock}"`,
            })
          }
        } else if (!silent) {
          pushToast({
            type: 'warning',
            title: 'Revoke Failed',
            message: res.data.message || 'Client not found in lock or queue',
          })
        }
        return res
      } catch (err) {
        appendLog({
          action: 'REVOKE',
          eventName: 'network-error',
          lockName: cleanLock,
          clientId: cleanClient,
          status: 'NETWORK_ERROR',
          httpStatus: 0,
          latency: 0,
          message: err.message,
          raw: { message: err.message },
        })
        if (!silent) {
          pushToast({ type: 'danger', title: 'Network Error', message: err.message })
        }
        return null
      }
    },
    [appendLog, pushToast]
  )

  // Clear local UI session state (does not mutate Redis)
  const clearSessionState = useCallback(() => {
    streamsRef.current.forEach((s) => s.abort())
    streamsRef.current.clear()
    setLocks({})
    setLogs([])
    pushToast({ type: 'info', title: 'Session Cleared', message: 'Local dashboard state reset.' })
  }, [pushToast])

  // Derived metrics
  const metrics = useMemo(() => {
    const lockList = Object.values(locks)
    const activeHolds = lockList.filter((l) => {
      if (!l.holder || !l.acquiredAt) return false
      return (now - l.acquiredAt) / 1000 < l.leaseSeconds
    })
    const totalQueued = lockList.reduce((acc, l) => acc + l.queue.length, 0)
    const deadlocks = logs.filter((l) => l.status === 'DEADLOCK_DETECTED').length
    const timeouts = logs.filter((l) => l.status === 'TIMEOUT').length
    const acquiredCount = logs.filter((l) => l.status === 'ACQUIRED').length
    const avgLatency = (() => {
      const withLatency = logs.filter((l) => typeof l.latency === 'number' && l.latency > 0)
      if (withLatency.length === 0) return 0
      return Math.round(withLatency.reduce((s, l) => s + l.latency, 0) / withLatency.length)
    })()

    return {
      totalResources: lockList.length,
      activeHolds: activeHolds.length,
      totalQueued,
      deadlocks,
      timeouts,
      acquiredCount,
      avgLatency,
      openStreams: totalQueued,
    }
  }, [locks, logs, now])

  // Wait-for graph edges derived from active locks & queues
  const waitGraph = useMemo(() => {
    const nodes = new Set()
    const edges = [] // { from: waitingClient, to: holderClient, lockName }
    const holds = [] // { clientId, lockName }

    Object.values(locks).forEach((l) => {
      if (l.holder) {
        nodes.add(l.holder)
        holds.push({ clientId: l.holder, lockName: l.lockName })
      }
      l.queue.forEach((w) => {
        nodes.add(w.clientId)
        if (l.holder && w.clientId !== l.holder) {
          edges.push({ from: w.clientId, to: l.holder, lockName: l.lockName })
        }
      })
    })

    return {
      nodes: Array.from(nodes),
      edges,
      holds,
    }
  }, [locks])

  const value = {
    backendStatus,
    refreshHealth,
    syncActiveLocks,
    locks,
    logs,
    metrics,
    waitGraph,
    now,
    toasts,
    dismissToast,
    pushToast,
    quickAcquireOpen,
    setQuickAcquireOpen,
    acquire,
    release,
    revoke,
    clearSessionState,
  }

  return <LockContext.Provider value={value}>{children}</LockContext.Provider>
}

export function useLockStore() {
  const ctx = useContext(LockContext)
  if (!ctx) throw new Error('useLockStore must be used inside LockProvider')
  return ctx
}
