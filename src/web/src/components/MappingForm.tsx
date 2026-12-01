import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  EMPTY_MAPPING_FORM, MAPPING_FIELDS, findSameRow, mappingSummary, replaceWarning, toMappingForm, toMappingInput, validateMapping,
  type MappingErrors, type MappingField, type MappingForm as Form, type MappingTarget,
} from '../lib/mappingForm'
import type { AiMapping, AiMappingInput } from '../types'
import { Button, Field } from '../ui'

const TARGETS: { value: MappingTarget; title: string; description: string }[] = [
  { value: 'product', title: 'Product models', description: 'The station’s models for one product, trained or deployed from the Master.' },
  { value: 'manual', title: 'Manual model', description: 'One imported model for one machine and defect, deployed from the Master’s Models page.' },
]

/**
 * Adds or edits one station mapping. The parent remounts it (by key) to start a new mapping or to edit another row.
 * While editing, the machine, line, model and defect name are fixed: together they are what identifies the row.
 */
export function MappingForm({ mappings, editing, onSave, onCancel }: {
  mappings: AiMapping[]
  editing: AiMapping | null
  /** Rejects with the server's message when the row cannot be saved. */
  onSave: (input: AiMappingInput) => Promise<void>
  onCancel: () => void
}) {
  const [form, setForm] = useState<Form>(() => (editing ? toMappingForm(editing) : EMPTY_MAPPING_FORM))
  const [errors, setErrors] = useState<MappingErrors>({})
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const targetName = useId()

  const focusField = (key: MappingField) =>
    window.requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(`[data-field="${key}"]`)?.focus())

  // Edit is pressed in the table below the form, so bring the operator to the first box that can change.
  const editingId = editing?.id
  useEffect(() => {
    if (editingId) focusField('stationId')
  }, [editingId])

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    // The message goes away as soon as the box is edited.
    setErrors((prev) => (key in prev ? { ...prev, [key]: undefined } : prev))
  }

  function chooseTarget(target: MappingTarget) {
    setForm((prev) => ({ ...prev, target }))
    setErrors((prev) => ({ ...prev, defectName: undefined, productId: undefined, manualMachine: undefined, manualDefect: undefined }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problems = validateMapping(form)
    setErrors(problems)
    setSaveError('')
    const first = MAPPING_FIELDS.find((key) => problems[key])
    if (first) {
      focusField(first)
      return
    }
    setSaving(true)
    try {
      await onSave(toMappingInput(form))
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Failed to save mapping.')
    } finally {
      setSaving(false)
    }
  }

  const manual = form.target === 'manual'
  const locked = !!editing
  // A manual model judges one defect, and the row for all other defects cannot be given a name while it is edited.
  const manualUnavailable = !!editing && !editing.defectName
  const replaces = editing ? undefined : findSameRow(mappings, form)
  const summary = mappingSummary(form)

  const text = (key: MappingField, extra?: { placeholder?: string; disabled?: boolean }) => (
    <input data-field={key} value={form[key]} onChange={(e) => set(key, e.target.value)} autoComplete="off" spellCheck={false} {...extra} />
  )

  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">PUT /ai-verification/mappings</p>
          <h2>
            {!editing ? 'Add station mapping' : editing.defectName ? `Edit mapping for “${editing.defectName}”` : 'Edit mapping for all other defects'}
          </h2>
        </div>
        {editing ? <button type="button" className="ghost-button" onClick={onCancel}>Cancel edit</button> : null}
      </div>
      <p className="muted">Choose which defects of a machine / line / model go to the AI, and what judges them on which Master station.</p>
      <form ref={formRef} className="modal-form mapping-form" onSubmit={(event) => void submit(event)} noValidate>
        <fieldset className="mapping-group">
          <legend>Which defects</legend>
          <div className="mapping-grid">
            <Field label="Machine code" required error={errors.machineCode}>{text('machineCode', { disabled: locked })}</Field>
            <Field label="Line code" required error={errors.lineCode}>{text('lineCode', { disabled: locked })}</Field>
            <Field label="Model code" required error={errors.modelCode}>{text('modelCode', { disabled: locked })}</Field>
            <Field
              label="Defect name"
              required={manual}
              error={errors.defectName}
              hint={
                errors.defectName ? undefined
                  : locked ? 'To cover other defects, delete this row and add a new one.'
                    : manual ? 'As AutoVerify records it. A manual model judges one defect.'
                      : 'As AutoVerify records it. Empty: every defect without its own row.'
              }
            >
              {text('defectName', { disabled: locked, placeholder: manual ? undefined : 'All other defects' })}
            </Field>
          </div>
        </fieldset>

        <fieldset className="mapping-group">
          <legend>Judged by</legend>
          <div className="target-options">
            {TARGETS.map((option) => {
              const disabled = option.value === 'manual' && manualUnavailable
              const selected = form.target === option.value
              const describedBy = `${targetName}-${option.value}`
              return (
                <label key={option.value} className={`target-option${selected ? ' selected' : ''}${disabled ? ' disabled' : ''}`}>
                  <input
                    type="radio" name={targetName} value={option.value} checked={selected} disabled={disabled}
                    aria-labelledby={`${describedBy}-title`} aria-describedby={describedBy}
                    onChange={() => chooseTarget(option.value)}
                  />
                  <span>
                    <strong id={`${describedBy}-title`}>{option.title}</strong>
                    <small id={describedBy}>
                      {disabled ? 'A manual model judges one defect. This row covers all the others.' : option.description}
                    </small>
                  </span>
                </label>
              )
            })}
          </div>
          <div className="mapping-grid">
            <Field label="Master station ID" required hint="Station with an Edge Predict node, e.g. L01" error={errors.stationId}>
              {text('stationId')}
            </Field>
            {manual ? (
              <>
                <Field key="manualMachine" label="Model machine" required hint="As on the Master’s Models page" error={errors.manualMachine}>
                  {text('manualMachine')}
                </Field>
                <Field key="manualDefect" label="Model defect" required hint="As on the Models page. A wrong name returns Unavailable." error={errors.manualDefect}>
                  {text('manualDefect')}
                </Field>
              </>
            ) : (
              <Field key="productId" label="Master product ID" required hint="Product the models were trained for" error={errors.productId}>
                {text('productId')}
              </Field>
            )}
          </div>
        </fieldset>

        <div className="mapping-grid">
          <Field label="Enabled" hint={form.defectName.trim() ? 'No: these defects are not sent' : 'No: defects without their own row are not sent'}>
            <select value={String(form.enabled)} onChange={(e) => set('enabled', e.target.value === 'true')}>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </Field>
          <Field label="Auto-submit" hint="Send new products automatically (also needs AiVerification:AutoSubmit)">
            <select value={String(form.autoSubmit)} onChange={(e) => set('autoSubmit', e.target.value === 'true')}>
              <option value="false">Off</option>
              <option value="true">On</option>
            </select>
          </Field>
        </div>

        {/* Always present, so that a warning appearing in it is announced. */}
        <div className="mapping-status" role="status">{replaces ? <p className="inline-note warning">{replaceWarning(replaces)}</p> : null}</div>
        {!replaces && summary ? <p className="inline-note info">{summary}</p> : null}
        {saveError ? <p className="inline-note error" role="alert">{saveError}</p> : null}
        <div className="actions">
          <Button type="submit" loading={saving}>
            {saving ? 'Saving…' : editing ? 'Update mapping' : replaces ? 'Replace mapping' : 'Save mapping'}
          </Button>
        </div>
      </form>
    </section>
  )
}
