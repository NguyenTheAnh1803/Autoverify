import { useCallback, useEffect, useRef, useState } from 'react'
import { systemApi } from '../api'
import { formatDate } from '../format'
import type { SystemHealth } from '../types'

type ApiConnectivityState = 'checking' | 'connected' | 'degraded' | 'offline'

const HEALTH_POLL_INTERVAL_MS = 30_000

const STATUS_LABELS: Record<ApiConnectivityState, string> = {
  checking: 'API /api/v1 · Checking…',
  connected: 'API /api/v1 · Connected',
  degraded: 'API /api/v1 · Degraded',
  offline: 'API /api/v1 · Offline',
}

function resolveConnectivityState(health: SystemHealth): ApiConnectivityState {
  const normalized = health.status.trim().toLowerCase()
  if (normalized === 'healthy' || normalized === 'ok') {
    return 'connected'
  }
  return 'degraded'
}

export function SidebarApiStatus({ onOpenAudit }: { onOpenAudit: () => void }) {
  const [status, setStatus] = useState<ApiConnectivityState>('checking')
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [errorMessage, setErrorMessage] = useState('')

  const mountedRef = useRef(true)
  const lastCheckedRef = useRef(0)
  const inFlightRef = useRef<Promise<void> | null>(null)

  const checkHealth = useCallback(async () => {
    if (inFlightRef.current) {
      return inFlightRef.current
    }
    const task = (async () => {
      try {
        const nextHealth = await systemApi.health()
        if (!mountedRef.current) return
        setHealth(nextHealth)
        setErrorMessage('')
        setStatus(resolveConnectivityState(nextHealth))
      } catch (err) {
        if (!mountedRef.current) return
        setErrorMessage(err instanceof Error ? err.message : 'Request failed')
        setStatus('offline')
      } finally {
        lastCheckedRef.current = Date.now()
        inFlightRef.current = null
      }
    })()
    inFlightRef.current = task
    return task
  }, [])

  useEffect(() => {
    mountedRef.current = true
    let stopped = false
    let timer: number | undefined

    const scheduleNext = (delay: number) => {
      window.clearTimeout(timer)
      if (stopped) return
      timer = window.setTimeout(() => void runPoll(), Math.max(0, delay))
    }

    const runPoll = async () => {
      if (stopped || document.hidden) return
      await checkHealth()
      if (!stopped && !document.hidden) {
        scheduleNext(HEALTH_POLL_INTERVAL_MS)
      }
    }

    const onVisibilityChange = () => {
      if (stopped || document.hidden) {
        window.clearTimeout(timer)
        return
      }
      const elapsed = Date.now() - lastCheckedRef.current
      if (elapsed >= HEALTH_POLL_INTERVAL_MS) {
        void runPoll()
      } else {
        scheduleNext(HEALTH_POLL_INTERVAL_MS - elapsed)
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    void runPoll()

    return () => {
      stopped = true
      mountedRef.current = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [checkHealth])

  const label = STATUS_LABELS[status]
  const tooltip =
    status === 'offline'
      ? `API unreachable (${errorMessage || 'Unknown error'}) · Click to retry & open Audit & Health`
      : health
        ? `${health.service} ${health.version} · Storage: ${health.storageMode} · Checked ${formatDate(health.checkedAtUtc)} · Click to open Audit & Health`
        : 'Checking API connectivity…'

  return (
    <button
      type="button"
      className={`sidebar-status is-${status}`}
      onClick={() => {
        void checkHealth()
        onOpenAudit()
      }}
      title={tooltip}
      aria-live="polite"
    >
      <span className="status-dot" aria-hidden="true" />
      <span className="sidebar-status-label">{label}</span>
    </button>
  )
}
