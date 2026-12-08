import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { leakageQueueApi } from '../api'
import { Icon } from '../ui'
import type { MainSectionId } from '../App'
import type { LeakageQueueProgress } from '../types'

export type SidebarNavItemData = {
  id: MainSectionId
  label: string
  icon: string
  subtitle: string
}

const PROGRESS_POLL_INTERVAL_MS = 30_000

export function SidebarNav({
  sections,
  activeSection,
  onSelectSection,
  onPreloadSection,
}: {
  sections: SidebarNavItemData[]
  activeSection: MainSectionId
  onSelectSection: (id: MainSectionId) => void
  onPreloadSection: (id: MainSectionId) => void
}) {
  const [progress, setProgress] = useState<LeakageQueueProgress | null>(null)
  const lastFetchedRef = useRef(0)

  useEffect(() => {
    let stopped = false
    let timer: number | undefined

    const scheduleNext = (delay: number) => {
      window.clearTimeout(timer)
      if (stopped) return
      timer = window.setTimeout(() => void poll(), Math.max(0, delay))
    }

    const poll = async () => {
      if (stopped || document.hidden) return
      try {
        const next = await leakageQueueApi.getProgress()
        if (!stopped) setProgress(next)
      } catch {
        // Keep previous state silently; connectivity errors are surfaced by SidebarApiStatus.
      } finally {
        lastFetchedRef.current = Date.now()
        if (!stopped && !document.hidden) {
          scheduleNext(PROGRESS_POLL_INTERVAL_MS)
        }
      }
    }

    const onVisibilityChange = () => {
      if (stopped || document.hidden) {
        window.clearTimeout(timer)
        return
      }
      const elapsed = Date.now() - lastFetchedRef.current
      if (elapsed >= PROGRESS_POLL_INTERVAL_MS) {
        void poll()
      } else {
        scheduleNext(PROGRESS_POLL_INTERVAL_MS - elapsed)
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    void poll()

    return () => {
      stopped = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  const leakageCount = progress?.leakageCount ?? 0
  const pendingCount = progress?.pendingCount ?? 0

  const activeIndex = Math.max(0, sections.findIndex((sec) => sec.id === activeSection))

  return (
    <nav className="sidebar-nav" aria-label="Primary Navigation">
      {/* One pill behind the items: it slides to the selected destination instead of jumping. */}
      <span className="sidebar-nav-indicator" aria-hidden="true" style={{ '--nav-index': activeIndex } as CSSProperties} />
      {sections.map((sec) => {
        const showLeakage = sec.id === 'operations' && leakageCount > 0
        const showPending = sec.id === 'operations' && !showLeakage && pendingCount > 0
        return (
          <button
            key={sec.id}
            type="button"
            className={`sidebar-nav-item ${activeSection === sec.id ? 'active' : ''}`}
            onClick={() => onSelectSection(sec.id)}
            onPointerEnter={() => onPreloadSection(sec.id)}
            onFocus={() => onPreloadSection(sec.id)}
            aria-current={activeSection === sec.id ? 'page' : undefined}
          >
            <span className="sidebar-nav-icon">
              <Icon name={sec.icon} />
            </span>
            <div className="sidebar-nav-text">
              <div className="sidebar-nav-title-row">
                <span className="nav-title">{sec.label}</span>
                {showLeakage ? (
                  <span className="sidebar-nav-badge is-leakage" title="Active Leakage escapes requiring triage">
                    {leakageCount} leakage
                  </span>
                ) : showPending ? (
                  <span className="sidebar-nav-badge is-pending" title="Pending Leakage queue items">
                    {pendingCount} queued
                  </span>
                ) : null}
              </div>
              <span className="nav-sub-count">{sec.subtitle}</span>
            </div>
          </button>
        )
      })}
    </nav>
  )
}
