import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { defectPreviewApi } from '../api'
import { ProductionFeatureCharts } from '../components/analytics/ProductionFeatureCharts'
import { SpcEarlyWarningCenter } from '../components/analytics/SpcEarlyWarningCenter'
import type { ActivePreviewSessionState, Notice, ProductHandoff } from '../types'

const DefectPreviewGrid = lazy(() =>
  import('../components/DefectPreviewGrid').then((m) => ({ default: m.DefectPreviewGrid })),
)

const ANALYSIS_STAGES = [
  {
    index: '01',
    title: 'Baseline & Stability',
    status: 'Available now',
    description: 'SPC, EWMA and CUSUM establish normal feature behavior, control limits and small process shifts.',
    outputs: ['Control limits', 'Drift score', 'Out-of-control points'],
  },
  {
    index: '02',
    title: 'Defect Correlation',
    status: 'Available now',
    description: 'Measure which features move before Real Defect, Overkill and Leakage classifications increase.',
    outputs: ['Feature vs defect rate', 'Lag correlation', 'Top risk features'],
  },
  {
    index: '03',
    title: 'Line & Machine Benchmark',
    status: 'Available now',
    description: 'Compare the same feature distribution across Lines, Machines, Models, VPs and recipe revisions.',
    outputs: ['Distribution shift', 'Best-line baseline', 'Recipe delta'],
  },
  {
    index: '04',
    title: 'Predictive Alerts',
    status: 'Available now',
    description: 'Combine drift, threshold proximity and defect correlation into early-warning risk alerts.',
    outputs: ['Risk forecast', 'Alert severity', 'Recommended inspection'],
  },
]

export function FeatureTrendsTab({
  onNotice,
  handoff,
  onClearHandoff,
}: {
  onNotice: (notice: Notice) => void
  handoff?: ProductHandoff | null
  onClearHandoff?: () => void
}) {
  const [previewSession, setPreviewSession] = useState<ActivePreviewSessionState | null>(null)
  const [sessionLoading, setSessionLoading] = useState(false)
  const [sessionError, setSessionError] = useState<string | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)
  const activeSessionIdRef = useRef<string | null>(null)

  const cleanupSession = useCallback(() => {
    const id = activeSessionIdRef.current
    if (!id) return
    activeSessionIdRef.current = null
    void defectPreviewApi.deleteSession(id).catch(() => undefined)
  }, [])

  const handoffKeyId = handoff?.keyId
  const handoffSourceUri = handoff?.sourceUri
  const handoffRequestedAt = handoff?.requestedAt

  useEffect(() => {
    const controller = new AbortController()
    cleanupSession()
    setPreviewSession(null)
    setSessionError(null)

    if (!handoffKeyId || !handoffSourceUri) {
      setSessionLoading(false)
      return () => controller.abort()
    }

    setSessionLoading(true)
    defectPreviewApi
      .createSession({ storageUri: handoffSourceUri, keyId: handoffKeyId }, controller.signal)
      .then((session) => {
        if (controller.signal.aborted) {
          void defectPreviewApi.deleteSession(session.sessionId).catch(() => undefined)
          return
        }
        activeSessionIdRef.current = session.sessionId
        setPreviewSession({
          sessionId: session.sessionId,
          sourceUri: handoffSourceUri,
          keyId: handoffKeyId,
          initialSession: session,
        })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        const message = err instanceof Error ? err.message : 'Failed to create defect preview session.'
        setSessionError(message)
        onNotice({ tone: 'error', message })
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSessionLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [handoffKeyId, handoffSourceUri, handoffRequestedAt, retryNonce, cleanupSession, onNotice])

  useEffect(() => cleanupSession, [cleanupSession])

  const handleClearContext = () => {
    cleanupSession()
    setPreviewSession(null)
    setSessionError(null)
    setSessionLoading(false)
    onClearHandoff?.()
  }

  return (
    <div className="feature-trends-workspace">
      <section className="feature-trends-hero">
        <div>
          <p className="eyebrow">FEATURE INTELLIGENCE WORKSPACE</p>
          <h2>Feature Trends & Process Drift</h2>
          <p>
            Analyze how numerical AOI features change over time, identify early drift, and connect feature movement
            with Real Defect, Overkill and Leakage outcomes.
          </p>
        </div>
        <div className="feature-trends-objective">
          <span>Primary objective</span>
          <strong>Detect process change before defect rate rises</strong>
        </div>
      </section>

      {handoff ? (
        <section className="feature-handoff-banner" aria-live="polite">
          <div className="feature-handoff-main">
            <div className="feature-handoff-head">
              <span className="eyebrow">ACTIVE PRODUCT CONTEXT</span>
              <code className="feature-handoff-key">{handoff.keyId}</code>
              {handoff.machineCode ? <span className="tag-badge">Machine: {handoff.machineCode}</span> : null}
              {handoff.lineCode ? <span className="tag-badge">Line: {handoff.lineCode}</span> : null}
              {handoff.defectName ? <span className="tag-badge">Defect: {handoff.defectName}</span> : null}
              {handoff.judge ? <span className="tag-badge">Judge: {handoff.judge}</span> : null}
            </div>
            <p className="feature-handoff-status">
              {sessionLoading
                ? `Opening & decompressing defect pack for ${handoff.keyId}…`
                : sessionError
                  ? sessionError
                  : previewSession
                    ? 'Defect pack session active — inspect parsed records below or launch the Feature Analytics Dashboard.'
                    : 'No stored defect pack found for this product. SPC Early Warning and Production Feature filters below have been pre-filled from its metadata.'}
            </p>
          </div>
          <div className="feature-handoff-actions">
            {sessionError && handoff.sourceUri ? (
              <button
                type="button"
                className="compact-button secondary"
                onClick={() => setRetryNonce((n) => n + 1)}
              >
                Retry
              </button>
            ) : null}
            <button type="button" className="ghost-button compact" onClick={handleClearContext}>
              Clear product context
            </button>
          </div>
        </section>
      ) : null}

      {previewSession ? (
        <Suspense fallback={<div className="panel muted">Loading defect record workspace…</div>}>
          <DefectPreviewGrid
            key={previewSession.sessionId}
            sessionId={previewSession.sessionId}
            sourceUri={previewSession.sourceUri}
            keyId={previewSession.keyId}
            initialSession={previewSession.initialSession}
            onClose={() => {
              activeSessionIdRef.current = null
              setPreviewSession(null)
            }}
            onNotice={onNotice}
          />
        </Suspense>
      ) : null}

      {/* Real-time SPC Early Warning & Capability Center */}
      <SpcEarlyWarningCenter onNotice={onNotice} handoff={handoff} />

      <section className="feature-roadmap-panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ANALYSIS ROADMAP</p>
            <h3>Recommended Feature Trend Analysis Flow</h3>
          </div>
          <span className="feature-roadmap-note">Baseline → Correlate → Compare → Predict</span>
        </div>

        <div className="feature-roadmap-grid">
          {ANALYSIS_STAGES.map((stage) => (
            <article key={stage.index} className="feature-roadmap-card">
              <div className="feature-roadmap-card-head">
                <span className="feature-stage-index">{stage.index}</span>
                <span className={`feature-stage-status ${stage.status === 'Available now' ? 'available' : ''}`}>{stage.status}</span>
              </div>
              <h4>{stage.title}</h4>
              <p>{stage.description}</p>
              <div className="feature-output-list">
                {stage.outputs.map((output) => <span key={output}>{output}</span>)}
              </div>
            </article>
          ))}
        </div>
      </section>

      <ProductionFeatureCharts onNotice={onNotice} handoff={handoff} />
    </div>
  )
}
