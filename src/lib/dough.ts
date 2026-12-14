// Pure dough calculation engine: types, defaults, parsing, validation,
// calculation and display formatting. No UI and no Svelte runes in here.
//
// All weights are grams. All percentages are baker's percentages (relative to
// total flour = 100%) and are stored as entered (65 means 65%).

export type DoughType = 'direct' | 'poolish' | 'biga'
export type PrefermentType = Exclude<DoughType, 'direct'>

export const DOUGH_TYPES: readonly DoughType[] = ['direct', 'poolish', 'biga']

export const DOUGH_TYPE_LABELS: Readonly<Record<DoughType, string>> = {
  direct: 'Direct',
  poolish: 'Poolish',
  biga: 'Biga',
}

/** Per-type preferment settings (poolish and biga each keep their own). */
export interface PrefermentSettings {
  /** Preferment flour as % of total flour. */
  prefermentPct: number | null
  /** Yeast in the preferment as % of the preferment flour. */
  prefermentYeastPct: number | null
}

/**
 * Calculator inputs. A `null` number means the field is empty or holds text
 * that is not a number (the input keeps the raw text; see NumberField).
 */
export interface DoughInputs {
  doughType: DoughType
  balls: number | null
  ballWeight: number | null
  residuePct: number | null
  hydrationPct: number | null
  wholeWheatPct: number | null
  saltPct: number | null
  /** Direct dough only: total instant dry yeast. */
  yeastPct: number | null
  oilPct: number | null
  sugarPct: number | null
  maltPct: number | null
  /** Poolish / biga only: yeast added in the final mix, % of total flour. */
  finalYeastPct: number | null
  poolish: PrefermentSettings
  biga: PrefermentSettings
}

/** Keys of the numeric fields. The preferment keys refer to the active type. */
export type NumberFieldKey =
  | 'balls'
  | 'ballWeight'
  | 'residuePct'
  | 'hydrationPct'
  | 'wholeWheatPct'
  | 'saltPct'
  | 'yeastPct'
  | 'oilPct'
  | 'sugarPct'
  | 'maltPct'
  | 'prefermentPct'
  | 'prefermentYeastPct'
  | 'finalYeastPct'

export interface FieldSpec {
  label: string
  unit: string
  min: number
  max: number
  /** Step for the − / + buttons only; any typed value in range is valid. */
  step: number
  integer?: boolean
}

export const FIELD_SPECS: Readonly<Record<NumberFieldKey, FieldSpec>> = {
  balls: { label: 'Number of dough balls', unit: '', min: 1, max: 100, step: 1, integer: true },
  ballWeight: { label: 'Dough ball weight', unit: 'g', min: 50, max: 2000, step: 10 },
  residuePct: { label: 'Bowl residue', unit: '%', min: 0, max: 10, step: 0.5 },
  hydrationPct: { label: 'Hydration', unit: '%', min: 50, max: 100, step: 1 },
  wholeWheatPct: { label: 'Whole wheat', unit: '%', min: 0, max: 100, step: 5 },
  saltPct: { label: 'Salt', unit: '%', min: 0, max: 5, step: 0.1 },
  yeastPct: { label: 'Yeast (IDY)', unit: '%', min: 0, max: 3, step: 0.05 },
  oilPct: { label: 'Oil', unit: '%', min: 0, max: 10, step: 0.5 },
  sugarPct: { label: 'Sugar / honey', unit: '%', min: 0, max: 10, step: 0.5 },
  maltPct: { label: 'Diastatic malt', unit: '%', min: 0, max: 3, step: 0.1 },
  prefermentPct: { label: 'Preferment flour', unit: '%', min: 1, max: 100, step: 5 },
  prefermentYeastPct: { label: 'Preferment yeast (IDY)', unit: '%', min: 0, max: 3, step: 0.05 },
  finalYeastPct: { label: 'Final-mix yeast (IDY)', unit: '%', min: 0, max: 3, step: 0.05 },
}

/** Fixed preferment hydration in percent. */
export const PREFERMENT_HYDRATION: Readonly<Record<PrefermentType, number>> = {
  poolish: 100,
  biga: 55,
}

export const PREFERMENT_DEFAULTS: Readonly<Record<PrefermentType, Readonly<PrefermentSettings>>> = {
  poolish: Object.freeze({ prefermentPct: 30, prefermentYeastPct: 0.1 }),
  biga: Object.freeze({ prefermentPct: 50, prefermentYeastPct: 0.4 }),
}

export const DEFAULT_INPUTS: Readonly<DoughInputs> = Object.freeze({
  doughType: 'direct',
  balls: 4,
  ballWeight: 250,
  residuePct: 0,
  hydrationPct: 65,
  wholeWheatPct: 0,
  saltPct: 2.8,
  yeastPct: 0.3,
  oilPct: 0,
  sugarPct: 0,
  maltPct: 0,
  finalYeastPct: 0,
  poolish: PREFERMENT_DEFAULTS.poolish,
  biga: PREFERMENT_DEFAULTS.biga,
})

/** A fresh, mutable copy of the default inputs. */
export function createDefaultInputs(): DoughInputs {
  return {
    ...DEFAULT_INPUTS,
    poolish: { ...PREFERMENT_DEFAULTS.poolish },
    biga: { ...PREFERMENT_DEFAULTS.biga },
  }
}

export function isPreferment(type: DoughType): type is PrefermentType {
  return type === 'poolish' || type === 'biga'
}

const COMMON_FIELDS: readonly NumberFieldKey[] = [
  'balls',
  'ballWeight',
  'residuePct',
  'hydrationPct',
  'wholeWheatPct',
  'saltPct',
  'oilPct',
  'sugarPct',
  'maltPct',
]

/** The numeric fields shown (and therefore validated) for a dough type. */
export function visibleFields(type: DoughType): NumberFieldKey[] {
  return isPreferment(type)
    ? [...COMMON_FIELDS, 'prefermentPct', 'prefermentYeastPct', 'finalYeastPct']
    : [...COMMON_FIELDS, 'yeastPct']
}

/** Reads a field; the preferment keys read the active preferment type's settings. */
export function getFieldValue(inputs: DoughInputs, key: NumberFieldKey): number | null {
  if (key === 'prefermentPct' || key === 'prefermentYeastPct') {
    const type = isPreferment(inputs.doughType) ? inputs.doughType : 'poolish'
    return inputs[type][key]
  }
  return inputs[key]
}

/** Writes a field in place; the preferment keys write the active preferment type's settings. */
export function setFieldValue(inputs: DoughInputs, key: NumberFieldKey, value: number | null): void {
  if (key === 'prefermentPct' || key === 'prefermentYeastPct') {
    const type = isPreferment(inputs.doughType) ? inputs.doughType : 'poolish'
    inputs[type][key] = value
  } else {
    inputs[key] = value
  }
}

// ---------------------------------------------------------------------------
// Parsing

const NUMBER_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)$/

/** Code points of "0" in numbering systems whose digits 0–9 are contiguous. */
const NATIVE_ZEROS = [
  0x0660, // Arabic-Indic (ar)
  0x06f0, // Extended Arabic-Indic (fa, ur)
  0x0966, // Devanagari (hi, mr, ne)
  0x09e6, // Bengali (bn)
  0x0a66, // Gurmukhi
  0x0ae6, // Gujarati
  0x0b66, // Oriya
  0x0be6, // Tamil
  0x0c66, // Telugu
  0x0ce6, // Kannada
  0x0d66, // Malayalam
  0x0e50, // Thai
  0x0ed0, // Lao
  0x0f20, // Tibetan
  0x1040, // Myanmar
  0x17e0, // Khmer
  0xff10, // Fullwidth
]

/** Bidi marks and isolates that right-to-left keyboards and pastes can add. */
const BIDI_MARKS = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g

function toLatinDigits(text: string): string {
  let out = ''
  for (const ch of text) {
    const code = ch.codePointAt(0)!
    const zero = NATIVE_ZEROS.find((z) => code >= z && code <= z + 9)
    out += zero === undefined ? ch : String(code - zero)
  }
  return out
}

/**
 * Parses user input. Accepts `,`, `.` or the Arabic `٫` as the decimal
 * separator, native digits (Arabic-Indic, Persian, Devanagari, …) and
 * surrounding spaces. No thousands grouping. Returns `null` for empty or
 * invalid text.
 */
export function parseNumber(text: string): number | null {
  const trimmed = toLatinDigits(text.replace(BIDI_MARKS, ''))
    .trim()
    .replace(/[,\u066b]/, '.')
  if (trimmed === '' || !NUMBER_PATTERN.test(trimmed)) return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

// ---------------------------------------------------------------------------
// Stepper buttons

function decimalPlaces(n: number): number {
  const text = String(n)
  const dot = text.indexOf('.')
  return dot === -1 ? 0 : text.length - dot - 1
}

/**
 * The value after pressing − (direction -1) or + (direction 1): moves to the
 * previous / next multiple of `step`, clamps to [min, max] and rounds away
 * floating-point noise (never 0.30000000000000004). An empty or out-of-range
 * value jumps into the range.
 */
export function stepValue(
  current: number | null,
  direction: 1 | -1,
  spec: Pick<FieldSpec, 'min' | 'max' | 'step'>,
): number {
  const { min, max, step } = spec
  const decimals = Math.max(decimalPlaces(step), decimalPlaces(min), decimalPlaces(max))
  if (current === null || !Number.isFinite(current) || current < min) return min
  if (current > max) return max
  const units = current / step
  const n = direction > 0 ? Math.floor(units + 1e-9) + 1 : Math.ceil(units - 1e-9) - 1
  const next = Number((n * step).toFixed(decimals))
  return Math.min(max, Math.max(min, next))
}

// ---------------------------------------------------------------------------
// Validation

export type FieldError =
  | { code: 'required' }
  | { code: 'range'; min: number; max: number }
  | { code: 'integer' }
  | { code: 'prefermentWater'; prefermentType: PrefermentType; hydrationPct: number; maxPct: number }

export type FieldErrors = Partial<Record<NumberFieldKey, FieldError>>

/** Anything within this many grams of 0 counts as exactly 0. */
export const GRAM_TOLERANCE = 1e-9

function clean(grams: number): number {
  return Math.abs(grams) < GRAM_TOLERANCE ? 0 : grams
}

function validateField(key: NumberFieldKey, value: number | null): FieldError | undefined {
  const spec = FIELD_SPECS[key]
  if (value === null || typeof value !== 'number' || !Number.isFinite(value)) return { code: 'required' }
  if (value < spec.min || value > spec.max) return { code: 'range', min: spec.min, max: spec.max }
  if (spec.integer && !Number.isInteger(value)) return { code: 'integer' }
  return undefined
}

/**
 * Final-mix water in grams for a preferment (negative when the preferment
 * holds more water than the whole dough), with the near-zero tolerance.
 */
function finalWaterGrams(flour: number, hydrationPct: number, prefermentPct: number, type: PrefermentType): number {
  const water = flour * (hydrationPct / 100)
  const prefermentWater = flour * (prefermentPct / 100) * (PREFERMENT_HYDRATION[type] / 100)
  return clean(water - prefermentWater)
}

/**
 * The largest preferment % whose water fits in the dough:
 * hydration% / preferment hydration, capped at 100 and rounded down to 1 decimal.
 */
export function maxPrefermentPct(hydrationPct: number, type: PrefermentType): number {
  // floor((hydration / prefHydration) * 10) / 10 on integers: hydration × 1000 is
  // rounded first because, for example, 64.1 × 1000 is 64099.99999999999.
  let max = Math.min(100, Math.floor(Math.round(hydrationPct * 1000) / PREFERMENT_HYDRATION[type]) / 10)
  // Guard against floating-point surprises: the suggestion must always work.
  while (max > 0 && finalWaterGrams(1000, hydrationPct, max, type) < 0) {
    max = Math.round((max - 0.1) * 10) / 10
  }
  return max
}

/** Total flour for valid inputs (used for the preferment water check). */
function totalFlour(inputs: DoughInputs): number | null {
  const fields = visibleFields(inputs.doughType)
  for (const key of fields) {
    if (validateField(key, getFieldValue(inputs, key))) return null
  }
  const n = (key: NumberFieldKey) => (getFieldValue(inputs, key) as number) / 100
  const dough = (inputs.balls as number) * (inputs.ballWeight as number) * (1 + n('residuePct'))
  const yeast = isPreferment(inputs.doughType) ? n('prefermentYeastPct') * n('prefermentPct') + n('finalYeastPct') : n('yeastPct')
  const sum = 1 + n('hydrationPct') + n('saltPct') + yeast + n('oilPct') + n('sugarPct') + n('maltPct')
  return dough / sum
}

/**
 * Field-level validation: empty / non-numeric / out of range / fractional
 * ball count, plus the preferment water check. Fields hidden for the current
 * dough type are skipped.
 */
export function validateInputs(inputs: DoughInputs): FieldErrors {
  const errors: FieldErrors = {}
  for (const key of visibleFields(inputs.doughType)) {
    const error = validateField(key, getFieldValue(inputs, key))
    if (error) errors[key] = error
  }
  const type = inputs.doughType
  if (isPreferment(type) && !errors.hydrationPct && !errors.prefermentPct) {
    const hydrationPct = inputs.hydrationPct as number
    const prefermentPct = inputs[type].prefermentPct as number
    // Use the real batch size when it is valid, otherwise a 1 kg reference.
    const flour = totalFlour(inputs) ?? 1000
    if (finalWaterGrams(flour, hydrationPct, prefermentPct, type) < 0) {
      errors.prefermentPct = {
        code: 'prefermentWater',
        prefermentType: type,
        hydrationPct,
        maxPct: maxPrefermentPct(hydrationPct, type),
      }
    }
  }
  return errors
}

// ---------------------------------------------------------------------------
// Calculation

export interface Totals {
  flour: number
  whiteFlour: number
  wholeWheatFlour: number
  water: number
  salt: number
  yeast: number
  oil: number
  sugar: number
  malt: number
  /** Total dough weight to make, including bowl residue. */
  total: number
  balls: number
  ballWeight: number
  residuePct: number
}

export interface PrefermentResult {
  type: PrefermentType
  prefermentPct: number
  hydrationPct: number
  flour: number
  whiteFlour: number
  wholeWheatFlour: number
  water: number
  yeast: number
  total: number
}

export interface FinalMixResult {
  /** All of the preferment (its total weight). */
  preferment: number
  flour: number
  whiteFlour: number
  wholeWheatFlour: number
  water: number
  salt: number
  yeast: number
  oil: number
  sugar: number
  malt: number
  total: number
}

export interface DoughNote {
  code: 'prefermentUsesWholeWheat'
  message: string
}

export type DoughResult =
  | {
      valid: true
      errors: FieldErrors
      notes: DoughNote[]
      totals: Totals
      preferment: PrefermentResult | null
      finalMix: FinalMixResult | null
    }
  | {
      valid: false
      errors: FieldErrors
      notes: DoughNote[]
      totals: null
      preferment: null
      finalMix: null
    }

export function calculateDough(inputs: DoughInputs): DoughResult {
  const errors = validateInputs(inputs)
  if (Object.keys(errors).length > 0) {
    return { valid: false, errors, notes: [], totals: null, preferment: null, finalMix: null }
  }

  const type = inputs.doughType
  const pct = (key: NumberFieldKey) => (getFieldValue(inputs, key) as number) / 100
  const balls = inputs.balls as number
  const ballWeight = inputs.ballWeight as number
  const residuePct = inputs.residuePct as number

  const dough = balls * ballWeight * (1 + residuePct / 100)
  const preferment = isPreferment(type)
  const prefFraction = preferment ? pct('prefermentPct') : 0
  const prefYeastFraction = preferment ? pct('prefermentYeastPct') : 0
  const finalYeastFraction = preferment ? pct('finalYeastPct') : 0
  const yeastFraction = preferment ? prefYeastFraction * prefFraction + finalYeastFraction : pct('yeastPct')

  const sum = 1 + pct('hydrationPct') + pct('saltPct') + yeastFraction + pct('oilPct') + pct('sugarPct') + pct('maltPct')
  const flour = dough / sum
  const wholeWheatFlour = flour * pct('wholeWheatPct')
  const totals: Totals = {
    flour,
    whiteFlour: flour - wholeWheatFlour,
    wholeWheatFlour,
    water: flour * pct('hydrationPct'),
    salt: flour * pct('saltPct'),
    yeast: flour * yeastFraction,
    oil: flour * pct('oilPct'),
    sugar: flour * pct('sugarPct'),
    malt: flour * pct('maltPct'),
    total: dough,
    balls,
    ballWeight,
    residuePct,
  }

  if (!isPreferment(type)) {
    return { valid: true, errors, notes: [], totals, preferment: null, finalMix: null }
  }

  const notes: DoughNote[] = []
  // The preferment uses the main (white) flour first; any shortfall comes from whole wheat.
  const pfFlour = flour * prefFraction
  const shortfall = pfFlour - totals.whiteFlour
  let pfWhite = pfFlour
  let pfWholeWheat = 0
  if (shortfall > GRAM_TOLERANCE) {
    pfWhite = totals.whiteFlour
    pfWholeWheat = shortfall
    notes.push({
      code: 'prefermentUsesWholeWheat',
      message:
        totals.whiteFlour > GRAM_TOLERANCE
          ? `There is not enough white flour for the ${type}, so it also uses whole wheat flour.`
          : `There is no white flour in this dough, so the ${type} uses whole wheat flour only.`,
    })
  }
  const pfWater = pfFlour * (PREFERMENT_HYDRATION[type] / 100)
  const pfYeast = pfFlour * prefYeastFraction
  const pf: PrefermentResult = {
    type,
    prefermentPct: inputs[type].prefermentPct as number,
    hydrationPct: PREFERMENT_HYDRATION[type],
    flour: pfFlour,
    whiteFlour: pfWhite,
    wholeWheatFlour: pfWholeWheat,
    water: pfWater,
    yeast: pfYeast,
    total: pfFlour + pfWater + pfYeast,
  }

  const finalWhite = clean(totals.whiteFlour - pfWhite)
  const finalWholeWheat = clean(totals.wholeWheatFlour - pfWholeWheat)
  const finalWater = clean(totals.water - pfWater)
  const finalYeast = flour * finalYeastFraction
  const finalMix: FinalMixResult = {
    preferment: pf.total,
    flour: finalWhite + finalWholeWheat,
    whiteFlour: finalWhite,
    wholeWheatFlour: finalWholeWheat,
    water: finalWater,
    salt: totals.salt,
    yeast: finalYeast,
    oil: totals.oil,
    sugar: totals.sugar,
    malt: totals.malt,
    total: pf.total + finalWhite + finalWholeWheat + finalWater + totals.salt + finalYeast + totals.oil + totals.sugar + totals.malt,
  }

  return { valid: true, errors, notes, totals, preferment: pf, finalMix }
}

// ---------------------------------------------------------------------------
// Formatting

const formatterCache = new Map<string, Intl.NumberFormat>()

function formatter(locale: string | undefined, decimals: number, maxDecimals = decimals): Intl.NumberFormat {
  const cacheKey = `${locale ?? ''}|${decimals}|${maxDecimals}`
  let nf = formatterCache.get(cacheKey)
  if (!nf) {
    const options: Intl.NumberFormatOptions = {
      minimumFractionDigits: decimals,
      maximumFractionDigits: maxDecimals,
      useGrouping: false,
      // Latin digits everywhere (ar-EG would otherwise give "١٦٫٧"); the
      // decimal separator still follows the locale.
      numberingSystem: 'latn',
    }
    try {
      nf = new Intl.NumberFormat(locale, options)
    } catch {
      nf = new Intl.NumberFormat('en', options)
    }
    formatterCache.set(cacheKey, nf)
  }
  return nf
}

function decimalsFor(value: number): number {
  const abs = Math.abs(value)
  return abs >= 100 ? 0 : abs >= 10 ? 1 : 2
}

/**
 * Display rounding for grams: ≥ 100 g → whole grams, 10–100 g → 1 decimal,
 * < 10 g → 2 decimals. The band is picked from the value after rounding,
 * so 9.999 shows `10.0` and 99.96 shows `100`. No thousands grouping.
 */
export function formatGrams(grams: number, locale?: string): string {
  if (!Number.isFinite(grams)) return '—'
  let value = clean(grams)
  let decimals = decimalsFor(value)
  // Re-pick the band while rounding pushes the value into a higher band.
  for (;;) {
    const rounded = Number(formatter('en', decimals).format(value))
    const next = decimalsFor(rounded)
    if (next >= decimals) {
      if (rounded === 0) value = 0 // never show "-0.00"
      break
    }
    decimals = next
  }
  return formatter(locale, decimals).format(value)
}

/** Formats an input value for display in a field (up to 3 decimals, no grouping). */
export function formatNumber(value: number, locale?: string, maxDecimals = 3): string {
  if (!Number.isFinite(value)) return ''
  const v = Object.is(value, -0) ? 0 : value
  return formatter(locale, 0, maxDecimals).format(v)
}

/** Human-readable message for a field error. */
export function describeError(error: FieldError, locale?: string): string {
  switch (error.code) {
    case 'required':
      return 'Enter a number.'
    case 'range':
      return `Enter a value from ${formatNumber(error.min, locale)} to ${formatNumber(error.max, locale)}.`
    case 'integer':
      return 'Enter a whole number.'
    case 'prefermentWater':
      return (
        `The ${error.prefermentType} holds more water than the whole dough at ` +
        `${formatNumber(error.hydrationPct, locale)}% hydration. ` +
        `Use at most ${formatNumber(error.maxPct, locale, 1)}%.`
      )
  }
}
