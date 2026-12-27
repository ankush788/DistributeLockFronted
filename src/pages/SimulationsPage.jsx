import React, { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Cpu,
  Database,
  GitBranch,
  Layers,
  Lock,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react'
import { useLockStore } from '../context/LockContext'
import StatusBadge from '../components/StatusBadge'

function FlowBox({ icon: Icon, title, subtitle, state = 'idle', badge, children }) {
  const styles = {
    idle: 'border-slate-200 bg-white text-slate-700',
    active: 'border-indigo-400 bg-indigo-50/60 text-indigo-900 ring-2 ring-indigo-500/15',
    ok: 'border-emerald-400 bg-emerald-50/70 text-emerald-900 ring-2 ring-emerald-500/15',
    wait: 'border-amber-400 bg-amber-50/70 text-amber-900 ring-2 ring-amber-500/15',
    danger: 'border-rose-400 bg-rose-50/70 text-rose-900 ring-2 ring-rose-500/15',
  }

  return (
    <motion.div
      animate={{ scale: state === 'idle' ? 1 : 1.02 }}
      transition={{ duration: 0.2 }}
      className={`relative flex min-h-[104px] flex-col justify-between rounded-xl border p-3.5 shadow-card transition-colors ${styles[state]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/90 shadow-sm ring-1 ring-slate-200/70">
            <Icon className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{title}</p>
            <p className="truncate font-mono text-[10px] opacity-70">{subtitle}</p>
          </div>
        </div>
        {badge && (
          <span className="shrink-0 rounded-full bg-white/90 px-2 py-0.5 font-mono text-[10px] font-semibold ring-1 ring-slate-200/70">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-2.5">{children}</div>
    </motion.div>
  )
}

const INITIAL_STAGE = {
  caption: '',
  status: null,
  boxes: { client: 'idle', service: 'idle', deadlock: 'idle', redis: 'idle', queue: 'idle', sse: 'idle' },
  clientLabel: 'Waiting',
  luaScript: '—',
  redisHolder: null,
  redisLock: null,
  queueItems: [],
  sseMessage: 'idle',
  deadlockInfo: 'No cycle',
}

export default function SimulationsPage() {
  const { acquire, release, revoke, pushToast } = useLockStore()
  const [running, setRunning] = useState(null) // 'api' | 'deadlock' | null
  const [stage, setStage] = useState(INITIAL_STAGE)
  const [history, setHistory] = useState([])
  const [selectedStepId, setSelectedStepId] = useState(null)

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  const formatNow = () => new Date().toLocaleTimeString([], { hour12: false })

  const closeCurrentStep = () => {
    const end = formatNow()
    setHistory((prev) => {
      if (prev.length === 0) return prev
      const lastIdx = prev.length - 1
      if (prev[lastIdx].endTime) return prev
      return [...prev.slice(0, lastIdx), { ...prev[lastIdx], endTime: end }]
    })
  }

  const pushStage = (next, logText) => {
    setStage(next)
    if (logText) {
      const id = `${Date.now()}-${Math.random()}`
      const startTime = formatNow()
      setSelectedStepId(id)
      setHistory((prev) => {
        const updatedPrev =
          prev.length > 0 && !prev[prev.length - 1].endTime
            ? [...prev.slice(0, prev.length - 1), { ...prev[prev.length - 1], endTime: startTime }]
            : prev
        return [
          ...updatedPrev,
          {
            id,
            startTime,
            endTime: null,
            text: logText,
            status: next.status,
            snapshot: next,
          },
        ].slice(-10)
      })
    }
  }

  // Simulation 1: All 3 APIs (Acquire -> Queue -> Revoke -> Release -> Handover)
  const runApiFlow = async () => {
    if (running) return
    setRunning('api')
    setHistory([])
    const lock = `order-${Math.floor(Math.random() * 900 + 100)}`
    pushToast({ type: 'info', title: 'Backend Flow Simulation', message: `Tracing acquire, queue, revoke & release on "${lock}"` })

    // 1. Client-1 acquires directly
    pushStage(
      {
        caption: `client-1 sends POST /acquire → acquire_lock.lua grants "${lock}" immediately (0ms wait).`,
        status: 'ACQUIRED',
        boxes: { client: 'active', service: 'active', deadlock: 'idle', redis: 'ok', queue: 'idle', sse: 'ok' },
        clientLabel: 'client-1',
        luaScript: 'acquire_lock.lua',
        redisHolder: 'client-1',
        redisLock: lock,
        queueItems: [],
        sseMessage: 'ACQUIRED → closed',
        deadlockInfo: 'Skipped (free)',
      },
      `client-1 acquired "${lock}" via acquire_lock.lua`
    )
    acquire({ lockName: lock, clientId: 'client-1', silent: true })
    await sleep(1400)

    // 2. Client-2 queues
    pushStage(
      {
        caption: `client-2 requests "${lock}" → occupied by client-1, so enqueue_lock.lua pushes to FIFO list and holds SSE open.`,
        status: 'QUEUED',
        boxes: { client: 'active', service: 'active', deadlock: 'ok', redis: 'wait', queue: 'wait', sse: 'wait' },
        clientLabel: 'client-2',
        luaScript: 'enqueue_lock.lua',
        redisHolder: 'client-1',
        redisLock: lock,
        queueItems: ['client-2'],
        sseMessage: 'QUEUED (streaming)',
        deadlockInfo: 'Safe (no cycle)',
      },
      `client-2 enqueued in Redis FIFO list (SSE open)`
    )
    acquire({ lockName: lock, clientId: 'client-2', silent: true })
    await sleep(1400)

    // 3. Client-3 queues behind Client-2
    pushStage(
      {
        caption: `client-3 joins the queue behind client-2. Redis arms a 60s waiter alarm key for each waiter.`,
        status: 'QUEUED',
        boxes: { client: 'active', service: 'active', deadlock: 'ok', redis: 'wait', queue: 'wait', sse: 'wait' },
        clientLabel: 'client-3',
        luaScript: 'enqueue_lock.lua',
        redisHolder: 'client-1',
        redisLock: lock,
        queueItems: ['client-2', 'client-3'],
        sseMessage: '2 streams open',
        deadlockInfo: 'Safe (no cycle)',
      },
      `client-3 queued behind client-2`
    )
    acquire({ lockName: lock, clientId: 'client-3', silent: true })
    await sleep(1500)

    // 4. Revoke Client-2
    pushStage(
      {
        caption: `POST /revoke removes client-2 from the Redis FIFO queue via revoke_lock.lua and closes its SSE stream.`,
        status: 'REVOKED',
        boxes: { client: 'active', service: 'active', deadlock: 'idle', redis: 'wait', queue: 'active', sse: 'active' },
        clientLabel: 'client-2',
        luaScript: 'revoke_lock.lua',
        redisHolder: 'client-1',
        redisLock: lock,
        queueItems: ['client-3'],
        sseMessage: 'client-2 closed',
        deadlockInfo: 'Edge removed',
      },
      `client-2 revoked from queue`
    )
    await revoke({ lockName: lock, clientId: 'client-2', silent: true })
    await sleep(1500)

    // 5. Release Client-1 -> handover to Client-3
    pushStage(
      {
        caption: `POST /release verifies client-1 owns "${lock}", frees it, and queue_lock_acquire.lua hands it straight to client-3.`,
        status: 'RELEASED',
        boxes: { client: 'active', service: 'active', deadlock: 'idle', redis: 'ok', queue: 'ok', sse: 'ok' },
        clientLabel: 'client-1 → client-3',
        luaScript: 'release + handover',
        redisHolder: 'client-3',
        redisLock: lock,
        queueItems: [],
        sseMessage: 'client-3 ACQUIRED',
        deadlockInfo: 'Ownership updated',
      },
      `client-1 released → lock handed over to client-3`
    )
    await release({ lockName: lock, clientId: 'client-1', silent: true })
    await sleep(1600)

    // 6. Final release
    pushStage(
      {
        caption: `Cleanup complete: client-3 releases "${lock}". Redis key deleted and queue is empty.`,
        status: 'RELEASED',
        boxes: { client: 'idle', service: 'ok', deadlock: 'idle', redis: 'ok', queue: 'idle', sse: 'idle' },
        clientLabel: 'Done',
        luaScript: 'release_lock.lua',
        redisHolder: null,
        redisLock: null,
        queueItems: [],
        sseMessage: 'All streams closed',
        deadlockInfo: 'No cycle',
      },
      `client-3 released "${lock}" (clean)`
    )
    await release({ lockName: lock, clientId: 'client-3', silent: true })
    await sleep(600)
    pushStage(INITIAL_STAGE, 'end')
    closeCurrentStep()
    setRunning(null)
  }

  // Simulation 2: Deadlock Detection (A <-> B)
  const runDeadlockFlow = async () => {
    if (running) return
    setRunning('deadlock')
    setHistory([])
    const id = Math.floor(Math.random() * 900 + 100)
    const lockA = `res-A-${id}`
    const lockB = `res-B-${id}`
    const clientA = `node-A-${id}`
    const clientB = `node-B-${id}`
    pushToast({ type: 'danger', title: 'Deadlock Flow Simulation', message: `Tracing BFS cycle detection (${clientA} ↔ ${clientB})` })

    pushStage(
      {
        caption: `${clientA} acquires ${lockA}. Wait-for graph records ownership.`,
        status: 'ACQUIRED',
        boxes: { client: 'active', service: 'active', deadlock: 'ok', redis: 'ok', queue: 'idle', sse: 'ok' },
        clientLabel: clientA,
        luaScript: 'acquire_lock.lua',
        redisHolder: clientA,
        redisLock: lockA,
        queueItems: [],
        sseMessage: 'ACQUIRED',
        deadlockInfo: `${clientA} holds ${lockA}`,
      },
      `${clientA} acquired ${lockA}`
    )
    acquire({ lockName: lockA, clientId: clientA, silent: true })
    await sleep(1100)

    pushStage(
      {
        caption: `${clientB} acquires ${lockB}. Both nodes now hold separate locks.`,
        status: 'ACQUIRED',
        boxes: { client: 'active', service: 'active', deadlock: 'ok', redis: 'ok', queue: 'idle', sse: 'ok' },
        clientLabel: clientB,
        luaScript: 'acquire_lock.lua',
        redisHolder: `${clientA}, ${clientB}`,
        redisLock: `${lockA}, ${lockB}`,
        queueItems: [],
        sseMessage: 'ACQUIRED',
        deadlockInfo: '2 independent holds',
      },
      `${clientB} acquired ${lockB}`
    )
    acquire({ lockName: lockB, clientId: clientB, silent: true })
    await sleep(1100)

    pushStage(
      {
        caption: `${clientA} asks for ${lockB} (held by ${clientB}). Safe for now — edge ${clientA} → ${clientB} added.`,
        status: 'QUEUED',
        boxes: { client: 'active', service: 'active', deadlock: 'wait', redis: 'wait', queue: 'wait', sse: 'wait' },
        clientLabel: clientA,
        luaScript: 'enqueue_lock.lua',
        redisHolder: clientB,
        redisLock: lockB,
        queueItems: [clientA],
        sseMessage: 'QUEUED (waiting)',
        deadlockInfo: `Edge: A → B`,
      },
      `${clientA} waiting on ${clientB} for ${lockB}`
    )
    acquire({ lockName: lockB, clientId: clientA, silent: true })
    await sleep(1400)

    pushStage(
      {
        caption: `${clientB} asks for ${lockA} (held by ${clientA}) → BFS sees A → B → A cycle! Backend aborts immediately.`,
        status: 'DEADLOCK_DETECTED',
        boxes: { client: 'danger', service: 'danger', deadlock: 'danger', redis: 'wait', queue: 'wait', sse: 'danger' },
        clientLabel: clientB,
        luaScript: 'aborted pre-enqueue',
        redisHolder: clientA,
        redisLock: lockA,
        queueItems: [clientA],
        sseMessage: 'DEADLOCK_DETECTED',
        deadlockInfo: 'Cycle A → B → A!',
      },
      `Deadlock aborted: ${clientB} requesting ${lockA}`
    )
    acquire({ lockName: lockA, clientId: clientB, silent: true })
    await sleep(2400)

    await release({ lockName: lockA, clientId: clientA, silent: true })
    await release({ lockName: lockB, clientId: clientB, silent: true })
    pushStage(
      {
        caption: `Cleanup complete: released ${lockA} and ${lockB}. Wait-for graph is clear again.`,
        status: 'RELEASED',
        boxes: { client: 'idle', service: 'ok', deadlock: 'ok', redis: 'ok', queue: 'idle', sse: 'idle' },
        clientLabel: 'Done',
        luaScript: 'release_lock.lua',
        redisHolder: null,
        redisLock: null,
        queueItems: [],
        sseMessage: 'All streams closed',
        deadlockInfo: 'No cycle',
      },
      `Cleaned up ${lockA} and ${lockB}`
    )
    await sleep(600)
    pushStage(INITIAL_STAGE, 'end')
    closeCurrentStep()
    setRunning(null)
  }

  return (
    <div className="space-y-5">
      {/* Control Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-5 py-4 shadow-card">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Backend Internal Visualizer</h2>
          <p className="text-xs text-slate-500">Watch requests travel through LockService, DeadlockDetector, Redis Lua scripts, and SSE.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={runApiFlow}
            disabled={Boolean(running)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {running === 'api' ? <RotateCcw className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {running === 'api' ? 'Running API Flow...' : 'Run 3-API Flow'}
          </button>

          <button
            onClick={runDeadlockFlow}
            disabled={Boolean(running)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-rose-700 disabled:opacity-60"
          >
            {running === 'deadlock' ? <RotateCcw className="h-3.5 w-3.5 animate-spin" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            {running === 'deadlock' ? 'Running Deadlock...' : 'Run Deadlock (A ↔ B)'}
          </button>
        </div>
      </div>

      {/* Box-Type Backend Architecture Diagram */}
      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-5 shadow-card">
        {/* Row 1: Request -> Service -> Deadlock Check */}
        <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
          <FlowBox icon={User} title="Client Request" subtitle="POST /api/v1/locks/*" state={stage.boxes.client}>
            <span className="inline-flex rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 ring-1 ring-slate-200/80">
              {stage.clientLabel}
            </span>
          </FlowBox>

          <ArrowRight className="mx-auto hidden h-4 w-4 text-slate-300 md:block" />

          <FlowBox icon={Cpu} title="LockService" subtitle="Lua Coordinator" state={stage.boxes.service}>
            <span className="inline-flex rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200/80">
              {stage.luaScript}
            </span>
          </FlowBox>

          <ArrowRight className="mx-auto hidden h-4 w-4 text-slate-300 md:block" />

          <FlowBox icon={GitBranch} title="DeadlockDetector" subtitle="Wait-For BFS" state={stage.boxes.deadlock}>
            <span className="inline-flex rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200/80">
              {stage.deadlockInfo}
            </span>
          </FlowBox>
        </div>

        <div className="my-3 flex justify-center">
          <div className="h-4 w-px bg-slate-300" />
        </div>

        {/* Row 2: Redis Lock Store -> FIFO Queue -> SSE Stream */}
        <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
          <FlowBox
            icon={Database}
            title="Redis Lock Store"
            subtitle="SET NX PX (atomic)"
            state={stage.boxes.redis}
            badge={stage.redisHolder ? 'LOCKED' : 'FREE'}
          >
            {stage.redisHolder ? (
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-800">
                <Lock className="h-3 w-3 shrink-0 text-emerald-600" />
                <span className="truncate">{stage.redisLock}</span>
                <span className="opacity-50">→</span>
                <span className="truncate font-semibold">{stage.redisHolder}</span>
              </div>
            ) : (
              <span className="font-mono text-[11px] text-slate-400">No active key</span>
            )}
          </FlowBox>

          <ArrowRight className="mx-auto hidden h-4 w-4 text-slate-300 md:block" />

          <FlowBox
            icon={Layers}
            title="Redis FIFO Queue"
            subtitle="RPUSH / LPOP"
            state={stage.boxes.queue}
            badge={`${stage.queueItems.length} waiting`}
          >
            <div className="flex min-h-[24px] flex-wrap gap-1">
              <AnimatePresence>
                {stage.queueItems.length === 0 ? (
                  <span className="font-mono text-[11px] text-slate-400">Queue empty</span>
                ) : (
                  stage.queueItems.map((item, idx) => (
                    <motion.span
                      key={item}
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900"
                    >
                      #{idx + 1} {item}
                    </motion.span>
                  ))
                )}
              </AnimatePresence>
            </div>
          </FlowBox>

          <ArrowRight className="mx-auto hidden h-4 w-4 text-slate-300 md:block" />

          <FlowBox icon={Radio} title="SSE Emitter" subtitle="event: lock-event" state={stage.boxes.sse}>
            <span className="inline-flex rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200/80">
              {stage.sseMessage}
            </span>
          </FlowBox>
        </div>
      </div>

      {/* Compact Timeline (Click any step to view its state in the diagram) */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-card">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Step Timeline</h3>
          {history.length > 0 && (
            <span className="text-[11px] text-slate-400">Click a step to inspect state</span>
          )}
        </div>
        {history.length === 0 ? (
          <p className="px-5 py-6 text-center text-xs text-slate-400">
            Start a simulation above to trace each backend step in order.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((item) => {
              const isSelected = selectedStepId === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedStepId(item.id)
                    setStage(item.snapshot)
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left text-xs transition ${
                    isSelected
                      ? 'bg-indigo-50/70 ring-1 ring-inset ring-indigo-200/70'
                      : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.status && <StatusBadge status={item.status} size="xs" />}
                    <span className={`truncate ${isSelected ? 'font-medium text-indigo-900' : 'text-slate-700'}`}>
                      {item.text}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-slate-400">
                    {item.startTime}
                    {item.endTime ? ` → ${item.endTime}` : ' → ...'}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
