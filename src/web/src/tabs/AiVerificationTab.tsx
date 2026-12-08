import { useCallback, useEffect, useState } from 'react'
import { aiVerificationApi } from '../api'
import { MappingForm } from '../components/MappingForm'
import { useConfirm } from '../confirm'
import { formatDateTime, parseServerTime } from '../format'
import { deleteQuestion } from '../lib/mappingForm'
import { usePolling } from '../lib/usePolling'
import { Button, DataTable, MetricCard, StatusPill, useLoadStatus } from '../ui'
import type { AiMapping, AiMappingInput, AiVerificationStatus, MasterConnectionStatus, Notice } from '../types'

export function AiVerificationTab({ onNotice }: { onNotice: (notice: Notice) => void }) {
  const [status, setStatus] = useState<AiVerificationStatus | null>(null)
  const [mappings, setMappings] = useState<AiMapping[]>([])
  const [connection, setConnection] = useState<MasterConnectionStatus | null>(null)
  const [testing, setTesting] = useState(false)
  // The row being edited, as it was when Edit was pressed: a refresh of the list must not overwrite what is being typed.
  const [editing, setEditing] = useState<AiMapping | null>(null)
  // A new number empties the form after a save or a cancelled edit.
  const [formVersion, setFormVersion] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const list = useLoadStatus()
  const { begin, succeed, fail } = list

  const load = useCallback(async () => {
    begin()
    try {
      const [nextStatus, nextMappings] = await Promise.all([aiVerificationApi.status(), aiVerificationApi.mappings()])
      setStatus(nextStatus)
      setMappings(nextMappings)
      setNowMs(Date.now())
      succeed()
    } catch (error) {
      fail(error)
      onNotice({ tone: 'error', message: error instanceof Error ? error.message : 'Failed to load AI verification settings.' })
    }
  }, [begin, succeed, fail, onNotice])

  useEffect(() => {
    void load()
  }, [load])

  usePolling(load, 15000)

  async function testConnection() {
    setTesting(true)
    try {
      setConnection(await aiVerificationApi.testConnection())
    } catch (error) {
      setConnection({ reachable: false, authorized: false, message: error instanceof Error ? error.message : 'Test failed.' })
    } finally {
      setTesting(false)
    }
  }

  function resetForm() {
    setEditing(null)
    setFormVersion((version) => version + 1)
  }

  async function saveMapping(input: AiMappingInput) {
    await aiVerificationApi.saveMapping(input)
    onNotice({ tone: 'success', message: 'Station mapping saved.' })
    resetForm()
    await load()
  }

  const confirm = useConfirm()

  async function removeMapping(mapping: AiMapping) {
    const ok = await confirm({ ...deleteQuestion(mapping, mappings), confirmLabel: 'Delete mapping', tone: 'danger' })
    if (!ok) return
    try {
      await aiVerificationApi.deleteMapping(mapping.id)
      if (editing?.id === mapping.id) resetForm()
      await load()
    } catch (error) {
      onNotice({ tone: 'error', message: error instanceof Error ? error.message : 'Failed to delete mapping.' })
    }
  }

  const pausedUntil = parseServerTime(status?.dispatch.pausedUntilUtc)
  const paused = pausedUntil !== null && pausedUntil > nowMs

  return (
    <div className="tab-stack">
      <section className="metrics-grid">
        <MetricCard
          label="Master Server"
          value={status ? (status.configured ? 'Configured' : 'Not configured') : '…'}
          tone={status?.configured ? 'success' : 'warning'}
          hint="Configured AI gateway endpoint"
        />
        <MetricCard
          label="Verdict polling"
          value={status ? (status.enabled ? `Every ${status.pollIntervalSeconds}s` : 'Off') : '…'}
          tone={status?.enabled ? 'success' : 'warning'}
          hint="Background verdict sync"
        />
        <MetricCard
          label="Auto-submit"
          value={status ? (paused ? 'Paused' : status.autoSubmit ? 'On' : 'Off') : '…'}
          tone={paused ? 'danger' : status?.autoSubmit ? 'success' : 'neutral'}
          hint={status ? `Up to ${status.maxProductsPerTick} products per tick, last ${status.lookbackHours}h` : undefined}
        />
        <MetricCard
          label="Verdicts (24h)"
          value={status ? `${status.last24h.done} done` : '…'}
          tone="info"
          hint={status ? `${status.last24h.submitted} pending · ${status.last24h.unavailable} unavailable · ${status.last24h.rejected} rejected` : undefined}
        />
      </section>

      <section className="panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">POST /master/test-connection</p>
            <h2>Connection to Master Server</h2>
          </div>
          <Button type="button" onClick={() => void testConnection()} loading={testing}>
            {testing ? 'Testing…' : 'Test connection'}
          </Button>
        </div>
        {connection ? (
          <p>
            <StatusPill value={connection.reachable && connection.authorized ? 'Healthy' : 'Unhealthy'} />{' '}
            <span>{connection.message}</span>
          </p>
        ) : (
          <p className="muted">Checks that the Master accepts this host, its API key, and both the verify.read and verify.submit scopes. Nothing is created on the Master.</p>
        )}
        {status?.dispatch.lastRunAtUtc ? (
          <p className="muted">
            Auto-submit last ran {formatDateTime(status.dispatch.lastRunAtUtc)}: picked {status.dispatch.lastPicked}, sent {status.dispatch.lastSubmitted} image(s)
            {status.dispatch.lastSubmitAtUtc ? ` · last sent ${formatDateTime(status.dispatch.lastSubmitAtUtc)}` : ''}.
          </p>
        ) : null}
        {paused ? (
          <p className="notice error">
            Sending is paused until {formatDateTime(status?.dispatch.pausedUntilUtc)}. {status?.dispatch.lastError}
          </p>
        ) : status?.dispatch.lastError ? (
          <p className="muted">Last error: {status.dispatch.lastError}</p>
        ) : null}
      </section>

      <MappingForm
        key={editing?.id ?? `new-${formVersion}`}
        mappings={mappings}
        editing={editing}
        onSave={saveMapping}
        onCancel={resetForm}
      />

      <DataTable
        eyebrow="STATION ROUTING"
        title="Station mappings"
        columns={['Machine / line / model', 'Defect', 'Station', 'Judged by', 'Enabled', 'Auto-submit', 'Updated', '']}
        empty="No mappings yet. Add one above before any image can be sent to the AI."
        status={list.status}
        error={list.error}
        onRetry={() => void load()}
        rows={mappings.map((m) => ({
          id: m.id,
          selected: m.id === editing?.id,
          cells: [
            <span key="s" className="cell-stack">
              {m.machineCode}
              <small>{m.lineCode} · {m.modelCode}</small>
            </span>,
            m.defectName ? <strong key="d">{m.defectName}</strong> : <span key="d" className="cell-muted">All other defects</span>,
            <code key="st">{m.stationId}</code>,
            <span key="j" className="cell-stack">
              <span className={`health-pill ${m.manualMachine ? 'info' : 'unknown'}`}>{m.manualMachine ? 'Manual model' : 'Product'}</span>
              <code>{m.manualMachine ? `${m.manualMachine} / ${m.manualDefect}` : m.productId}</code>
            </span>,
            <span key="e" className={`health-pill ${m.enabled ? 'healthy' : 'unknown'}`}>{m.enabled ? 'Enabled' : 'Disabled'}</span>,
            <span key="a" className={`health-pill ${m.autoSubmit ? 'healthy' : 'unknown'}`}>{m.autoSubmit ? 'On' : 'Off'}</span>,
            formatDateTime(m.updatedAtUtc),
            <div key="act" className="actions row-actions">
              <button type="button" className="secondary compact-button" onClick={() => setEditing(m)}>Edit</button>
              <Button variant="danger" size="sm" onClick={() => void removeMapping(m)}>Delete</Button>
            </div>,
          ],
        }))}
      />
    </div>
  )
}
