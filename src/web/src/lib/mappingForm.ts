/**
 * The rules of the AI station mapping form: what is valid, what saving or deleting a row will do, and how to say it.
 * The server checks the same rules (AiVerificationController); these only tell the operator before the request is made.
 */
import type { AiMapping, AiMappingInput } from '../types'

export type MappingTarget = 'product' | 'manual'

export type MappingForm = {
  machineCode: string
  lineCode: string
  modelCode: string
  defectName: string
  target: MappingTarget
  stationId: string
  productId: string
  manualMachine: string
  manualDefect: string
  enabled: boolean
  autoSubmit: boolean
}

export const EMPTY_MAPPING_FORM: MappingForm = {
  machineCode: '',
  lineCode: '',
  modelCode: 'UNASSIGNED',
  defectName: '',
  target: 'product',
  stationId: '',
  productId: '',
  manualMachine: '',
  manualDefect: '',
  enabled: true,
  autoSubmit: false,
}

/** In the order the boxes appear, so the first one that needs fixing can be focused. */
export const MAPPING_FIELDS = [
  'machineCode', 'lineCode', 'modelCode', 'defectName', 'stationId', 'productId', 'manualMachine', 'manualDefect',
] as const

export type MappingField = (typeof MAPPING_FIELDS)[number]
export type MappingErrors = Partial<Record<MappingField, string>>

const MASTER_ID = /^[A-Za-z0-9._-]+$/
/** Manual model names become folder names on the Edge PC, and Windows keeps these for itself. */
const RESERVED_NAME = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i

function manualNameProblem(value: string): string | undefined {
  if (value.length > 64) return 'Use at most 64 characters.'
  if (!MASTER_ID.test(value)) return 'Use letters, digits, "-", "_" or "."; no spaces.'
  if (value.startsWith('.') || value.endsWith('.')) return 'Do not start or end with ".".'
  if (RESERVED_NAME.test(value)) return `"${value}" is a name Windows reserves.`
  return undefined
}

/** One message per box that needs fixing. Empty object = valid. */
export function validateMapping(form: MappingForm): MappingErrors {
  const errors: MappingErrors = {}
  const value = (key: MappingField) => form[key].trim()

  if (!value('machineCode')) errors.machineCode = 'Enter the machine code.'
  if (!value('lineCode')) errors.lineCode = 'Enter the line code.'
  if (!value('modelCode')) errors.modelCode = 'Enter the model code.'

  if (value('defectName').length > 128) errors.defectName = 'Use at most 128 characters.'
  else if (form.target === 'manual' && !value('defectName')) errors.defectName = 'Enter the defect name. A manual model judges one defect.'

  const station = value('stationId')
  if (!station) errors.stationId = 'Enter the master station ID.'
  else if (!MASTER_ID.test(station) || station.length > 64) errors.stationId = 'Use 1-64 characters: letters, digits, "-", "_" or ".".'

  if (form.target === 'product') {
    const product = value('productId')
    if (!product) errors.productId = 'Enter the master product ID.'
    else if (!MASTER_ID.test(product) || product.length > 128) errors.productId = 'Use 1-128 characters: letters, digits, "-", "_" or ".".'
  } else {
    const machine = value('manualMachine')
    const defect = value('manualDefect')
    const machineProblem = machine ? manualNameProblem(machine) : 'Enter the model machine.'
    const defectProblem = defect ? manualNameProblem(defect) : 'Enter the model defect.'
    if (machineProblem) errors.manualMachine = machineProblem
    if (defectProblem) errors.manualDefect = defectProblem
  }
  return errors
}

/** The request for the chosen target only: what was typed for the other target is not sent. */
export function toMappingInput(form: MappingForm): AiMappingInput {
  const manual = form.target === 'manual'
  return {
    machineCode: form.machineCode.trim(),
    lineCode: form.lineCode.trim(),
    modelCode: form.modelCode.trim(),
    defectName: form.defectName.trim(),
    stationId: form.stationId.trim(),
    productId: manual ? '' : form.productId.trim(),
    manualMachine: manual ? form.manualMachine.trim() : '',
    manualDefect: manual ? form.manualDefect.trim() : '',
    enabled: form.enabled,
    autoSubmit: form.autoSubmit,
  }
}

export function toMappingForm(mapping: AiMapping): MappingForm {
  return {
    machineCode: mapping.machineCode,
    lineCode: mapping.lineCode,
    modelCode: mapping.modelCode,
    defectName: mapping.defectName,
    target: mapping.manualMachine ? 'manual' : 'product',
    stationId: mapping.stationId,
    productId: mapping.productId,
    manualMachine: mapping.manualMachine,
    manualDefect: mapping.manualDefect,
    enabled: mapping.enabled,
    autoSubmit: mapping.autoSubmit,
  }
}

type Scope = Pick<AiMapping, 'machineCode' | 'lineCode' | 'modelCode'>

// The server's database compares these without regard to letter case.
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const sameScope = (a: Scope, b: Scope) =>
  same(a.machineCode, b.machineCode) && same(a.lineCode, b.lineCode) && same(a.modelCode, b.modelCode)

export const scopeText = (s: Scope) => `${s.machineCode.trim()} · ${s.lineCode.trim()} · ${s.modelCode.trim()}`

/** The row that saving this form would write over: same machine, line, model and defect name. */
export function findSameRow(mappings: AiMapping[], form: MappingForm): AiMapping | undefined {
  // A manual model without a defect name cannot be saved, so it replaces nothing.
  if (form.target === 'manual' && !form.defectName.trim()) return undefined
  return mappings.find((m) => sameScope(m, form) && same(m.defectName, form.defectName))
}

function targetText(m: Pick<AiMapping, 'stationId' | 'productId' | 'manualMachine' | 'manualDefect'>) {
  return m.manualMachine
    ? `manual model ${m.manualMachine} / ${m.manualDefect} on station ${m.stationId}`
    : `product ${m.productId} on station ${m.stationId}`
}

export function replaceWarning(existing: AiMapping): string {
  const what = existing.defectName ? `“${existing.defectName}”` : 'all other defects'
  return `A mapping for ${what} on ${scopeText(existing)} already exists (${targetText(existing)}). Saving replaces it.`
}

/** What saving will do, in one sentence. Null until every box it speaks of is filled in correctly. */
export function mappingSummary(form: MappingForm): string | null {
  if (Object.keys(validateMapping(form)).length > 0) return null
  const m = toMappingInput(form)
  const scope = scopeText(m)
  if (!m.enabled) {
    return m.defectName
      ? `This row is switched off: “${m.defectName}” defects of ${scope} will not be sent to the AI.`
      : `This row is switched off: defects of ${scope} without their own row will not be sent to the AI.`
  }
  const subject = m.defectName ? `“${m.defectName}” defects of ${scope}` : `Defects of ${scope} without their own row`
  const judge = m.manualMachine
    ? `by manual model ${m.manualMachine} / ${m.manualDefect}`
    : `by the models of product ${m.productId}`
  return `${subject} will be judged on station ${m.stationId} ${judge}.`
}

/** Deleting a defect's row can hand the defect to another model, so the question says where its images will go. */
export function deleteQuestion(mapping: AiMapping, mappings: AiMapping[]): { title: string; message: string } {
  const scope = scopeText(mapping)
  const others = mappings.filter((m) => m.id !== mapping.id && sameScope(m, mapping))

  if (!mapping.defectName) {
    const kept = others.length > 0 ? ' Rows for individual defects keep working.' : ''
    return {
      title: `Delete the mapping for all other defects of ${scope}?`,
      message: `Defects of ${scope} without their own row will no longer be sent to the AI.${kept}`,
    }
  }

  const title = `Delete the mapping for “${mapping.defectName}”?`
  const defects = `“${mapping.defectName}” defects of ${scope}`
  const general = others.find((m) => !m.defectName)
  if (!general) {
    return { title, message: `${defects} will no longer be sent to the AI. This line has no row for all other defects.` }
  }
  if (!general.enabled) {
    return { title, message: `${defects} will then fall under the row for all other defects, which is switched off, so they will not be sent to the AI.` }
  }
  const advice = mapping.enabled
    ? 'To stop sending them, switch this row off instead.'
    : 'This row is switched off now, so deleting it starts sending them again.'
  return { title, message: `${defects} will then be judged by the row for all other defects: ${targetText(general)}. ${advice}` }
}
