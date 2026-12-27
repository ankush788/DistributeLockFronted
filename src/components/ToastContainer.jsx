import React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react'
import { useLockStore } from '../context/LockContext'

const ICONS = {
  success: CheckCircle2,
  info: Info,
  warning: AlertCircle,
  danger: ShieldAlert,
}

const ACCENTS = {
  success: 'text-emerald-600 bg-emerald-50 border-emerald-200/70',
  info: 'text-indigo-600 bg-indigo-50 border-indigo-200/70',
  warning: 'text-amber-600 bg-amber-50 border-amber-200/70',
  danger: 'text-rose-600 bg-rose-50 border-rose-200/70',
}

export default function ToastContainer() {
  const { toasts, dismissToast } = useLockStore()

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const Icon = ICONS[toast.type] || Info
          const accent = ACCENTS[toast.type] || ACCENTS.info
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.95 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200/90 bg-white/95 p-3.5 shadow-elevated backdrop-blur"
            >
              <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${accent}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
                {toast.message && (
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{toast.message}</p>
                )}
              </div>
              <button
                onClick={() => dismissToast(toast.id)}
                className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
