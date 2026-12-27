import React, { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  BookOpen,
  LayoutDashboard,
  Lock,
  Menu,
  Play,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { useLockStore } from '../context/LockContext'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/simulations', label: 'Simulations', icon: Play },
  { to: '/api-docs', label: 'API Reference', icon: BookOpen },
]

const PAGE_META = {
  '/': { title: 'Dashboard', subtitle: 'Control locks, inspect holds, and stream live events.' },
  '/simulations': { title: 'Simulations', subtitle: 'Test all three lock APIs and circular deadlock detection.' },
  '/api-docs': { title: 'API Reference', subtitle: 'Endpoint payloads, error codes, and backend health.' },
}

export default function Layout({ children }) {
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const { backendStatus, refreshHealth, metrics, clearSessionState } = useLockStore()

  const meta = PAGE_META[location.pathname] || PAGE_META['/']

  const statusColor =
    backendStatus.online === true
      ? 'bg-emerald-500'
      : backendStatus.online === false
        ? 'bg-rose-500'
        : 'bg-amber-400'

  const statusLabel =
    backendStatus.online === true
      ? `Connected${backendStatus.latency != null ? ` · ${backendStatus.latency}ms` : ''}`
      : backendStatus.online === false
        ? 'Offline'
        : 'Checking...'

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-200/80 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm">
          <Lock className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <span className="text-sm font-semibold tracking-tight text-slate-900">LockPulse</span>
          <p className="truncate text-[11px] text-slate-500">Distributed Locks</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to)
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                isActive ? 'text-slate-900' : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="sidebar-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-slate-100 ring-1 ring-slate-200/80"
                />
              )}
              <Icon
                className={`relative z-10 h-4 w-4 shrink-0 ${
                  isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'
                }`}
              />
              <span className="relative z-10">{item.label}</span>
            </NavLink>
          )
        })}
      </nav>

      {/* Bottom Backend Status Card */}
      <div className="border-t border-slate-200/80 p-3">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                {backendStatus.online === true && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                )}
                <span className={`relative inline-flex h-2 w-2 rounded-full ${statusColor}`} />
              </span>
              <span className="text-xs font-medium text-slate-800">{statusLabel}</span>
            </div>
            <button
              onClick={refreshHealth}
              title="Recheck backend status"
              className="rounded-md p-1 text-slate-400 transition hover:bg-white hover:text-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1 font-mono text-[10px] text-slate-500">localhost:8080</p>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[#f8fafc] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-56 shrink-0 border-r border-slate-200/80 bg-white lg:fixed lg:inset-y-0 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="absolute inset-0 bg-slate-900/30 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={{ x: -224 }}
              animate={{ x: 0 }}
              exit={{ x: -224 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="relative h-full w-56 border-r border-slate-200 bg-white shadow-elevated"
            >
              <button
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-56">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-slate-900">{meta.title}</h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {metrics.openStreams > 0 && (
              <div className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 sm:flex">
                <Activity className="h-3.5 w-3.5 animate-pulse" />
                {metrics.openStreams} live SSE
              </div>
            )}

            <button
              onClick={clearSessionState}
              title="Reset local session state"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          </div>
        </header>

        {/* Page Container */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  )
}
