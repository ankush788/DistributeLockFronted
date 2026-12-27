import React from 'react'

const STYLES = {
  ACQUIRED: {
    bg: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80',
    dot: 'bg-emerald-500',
  },
  QUEUED: {
    bg: 'bg-amber-50 text-amber-700 ring-amber-200/80',
    dot: 'bg-amber-500 animate-pulse',
  },
  RELEASED: {
    bg: 'bg-slate-100 text-slate-700 ring-slate-200/80',
    dot: 'bg-slate-400',
  },
  REVOKED: {
    bg: 'bg-sky-50 text-sky-700 ring-sky-200/80',
    dot: 'bg-sky-500',
  },
  DEADLOCK_DETECTED: {
    bg: 'bg-rose-50 text-rose-700 ring-rose-200/80',
    dot: 'bg-rose-500',
  },
  TIMEOUT: {
    bg: 'bg-orange-50 text-orange-700 ring-orange-200/80',
    dot: 'bg-orange-500',
  },
  FAILED: {
    bg: 'bg-red-50 text-red-700 ring-red-200/80',
    dot: 'bg-red-500',
  },
}

export default function StatusBadge({ status, size = 'sm' }) {
  const key = String(status || 'FAILED').toUpperCase()
  const style = STYLES[key] || {
    bg: 'bg-slate-100 text-slate-600 ring-slate-200/80',
    dot: 'bg-slate-400',
  }
  const label = key.replace(/_/g, ' ')
  const sizeClass = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium ring-1 ring-inset whitespace-nowrap ${style.bg} ${sizeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {label}
    </span>
  )
}
