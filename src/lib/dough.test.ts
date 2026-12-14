import { describe, expect, test } from 'vitest'
import {
  DEFAULT_INPUTS,
  FIELD_SPECS,
  PREFERMENT_DEFAULTS,
  calculateDough,
  createDefaultInputs,
  describeError,
  formatGrams,
  formatNumber,
  maxPrefermentPct,
  parseNumber,
  stepValue,
  validateInputs,
  visibleFields,
  type DoughInputs,
  type DoughResult,
  type DoughType,
  type PrefermentType,
} from './dough'

function make(overrides: Partial<DoughInputs> = {}): DoughInputs {
  return { ...createDefaultInputs(), ...overrides }
}

function preferment(
  type: PrefermentType,
  prefermentPct: number,
  prefermentYeastPct: number,
  overrides: Partial<DoughInputs> = {},
): DoughInputs {
  return make({ doughType: type, [type]: { prefermentPct, prefermentYeastPct }, ...overrides })
}

function valid(result: DoughResult) {
  if (!result.valid) throw new Error(`expected valid result, got errors ${JSON.stringify(result.errors)}`)
  return result
}

const ingredientSum = (r: ReturnType<typeof valid>) =>
  r.totals.flour + r.totals.water + r.totals.salt + r.totals.yeast + r.totals.oil + r.totals.sugar + r.totals.malt

describe('worked examples', () => {
  test('FR-01 FR-02 FR-04 FR-06 FR-11 worked example 1: direct dough 4 × 250 g', () => {
    const r = valid(calculateDough(make()))
    expect(r.totals.flour).toBeCloseTo(594.884, 2)
    expect(r.totals.water).toBeCloseTo(386.675, 2)
    expect(r.totals.salt).toBeCloseTo(16.657, 2)
    expect(r.totals.yeast).toBeCloseTo(1.785, 2)
    expect(ingredientSum(r)).toBeCloseTo(1000, 9)
    expect(r.totals.total).toBe(1000)
    expect(r.preferment).toBeNull()
    expect(r.finalMix).toBeNull()
    expect(formatGrams(r.totals.flour, 'en')).toBe('595')
    expect(formatGrams(r.totals.water, 'en')).toBe('387')
    expect(formatGrams(r.totals.salt, 'en')).toBe('16.7')
    expect(formatGrams(r.totals.yeast, 'en')).toBe('1.78')
  })

  test('FR-08 FR-11 worked example 2: poolish 30%', () => {
    const r = valid(calculateDough(preferment('poolish', 30, 0.1, { finalYeastPct: 0.05 })))
    expect(r.totals.flour).toBeCloseTo(595.664, 2)
    const pf = r.preferment!
    const fm = r.finalMix!
    expect(pf.flour).toBeCloseTo(178.699, 2)
    expect(pf.water).toBeCloseTo(178.699, 2)
    expect(pf.yeast).toBeCloseTo(0.179, 2)
    expect(pf.hydrationPct).toBe(100)
    expect(fm.flour).toBeCloseTo(416.964, 2)
    expect(fm.water).toBeCloseTo(208.482, 2)
    expect(fm.salt).toBeCloseTo(16.679, 2)
    expect(fm.yeast).toBeCloseTo(0.298, 2)
    expect(fm.total).toBeCloseTo(1000, 9)
    expect(r.notes).toEqual([])
    expect([pf.flour, pf.water, pf.yeast].map((g) => formatGrams(g, 'en'))).toEqual(['179', '179', '0.18'])
    expect([fm.flour, fm.water, fm.salt, fm.yeast].map((g) => formatGrams(g, 'en'))).toEqual(['417', '208', '16.7', '0.30'])
  })

  test('FR-05 FR-09 FR-10 FR-11 worked example 3: biga 100% with 20% whole wheat', () => {
    const r = valid(calculateDough(preferment('biga', 100, 0.4, { wholeWheatPct: 20, finalYeastPct: 0 })))
    expect(r.totals.flour).toBeCloseTo(594.53, 2)
    expect(r.totals.whiteFlour).toBeCloseTo(475.624, 2)
    expect(r.totals.wholeWheatFlour).toBeCloseTo(118.906, 2)
    const pf = r.preferment!
    const fm = r.finalMix!
    expect(pf.flour).toBeCloseTo(594.53, 2)
    expect(pf.whiteFlour).toBeCloseTo(475.624, 2)
    expect(pf.wholeWheatFlour).toBeCloseTo(118.906, 2)
    expect(pf.water).toBeCloseTo(326.992, 2)
    expect(pf.yeast).toBeCloseTo(2.378, 2)
    expect(pf.hydrationPct).toBe(55)
    expect(fm.flour).toBe(0)
    expect(fm.whiteFlour).toBe(0)
    expect(fm.wholeWheatFlour).toBe(0)
    expect(fm.water).toBeCloseTo(59.453, 2)
    expect(fm.salt).toBeCloseTo(16.647, 2)
    expect(fm.yeast).toBe(0)
    expect(ingredientSum(r)).toBeCloseTo(1000, 9)
    expect(fm.total).toBeCloseTo(1000, 9)
    expect(r.notes.map((n) => n.code)).toEqual(['prefermentUsesWholeWheat'])
    expect(r.notes[0].message).toBe('There is not enough white flour for the biga, so it also uses whole wheat flour.')
  })

  test('FR-10 at 100% whole wheat the note says there is no white flour (not "also uses")', () => {
    for (const type of ['poolish', 'biga'] as PrefermentType[]) {
      const r = calculateDough(preferment(type, 30, 0.1, { wholeWheatPct: 100 }))
      expect(r.valid).toBe(true)
      expect(r.totals!.whiteFlour).toBe(0)
      expect(r.preferment!.whiteFlour).toBe(0)
      expect(r.preferment!.wholeWheatFlour).toBe(r.preferment!.flour)
      expect(r.finalMix!.whiteFlour).toBe(0)
      expect(r.notes).toEqual([
        {
          code: 'prefermentUsesWholeWheat',
          message: `There is no white flour in this dough, so the ${type} uses whole wheat flour only.`,
        },
      ])
    }
  })
})

// A grid of scenarios used by the invariant tests below.
const SCENARIOS: Array<{ name: string; inputs: DoughInputs }> = []
for (const type of ['direct', 'poolish', 'biga'] as DoughType[]) {
  for (const [balls, ballWeight] of [
    [1, 50],
    [4, 250],
    [7, 333],
    [100, 2000],
  ]) {
    for (const residuePct of [0, 5]) {
      for (const wholeWheatPct of [0, 20, 100]) {
        for (const extras of [0, 1]) {
          for (const prefermentPct of [1, 30, 50, 100]) {
            if (type === 'direct' && prefermentPct !== 30) continue
            const hydrationPct = type === 'poolish' && prefermentPct === 100 ? 100 : 70
            SCENARIOS.push({
              name: `${type} ${balls}×${ballWeight} res ${residuePct} ww ${wholeWheatPct} extras ${extras} pf ${prefermentPct}`,
              inputs: make({
                doughType: type,
                balls,
                ballWeight,
                residuePct,
                wholeWheatPct,
                hydrationPct,
                oilPct: extras * 3,
                sugarPct: extras * 2,
                maltPct: extras * 0.5,
                finalYeastPct: extras * 0.1,
                poolish: { prefermentPct, prefermentYeastPct: 0.1 },
                biga: { prefermentPct, prefermentYeastPct: 0.4 },
              }),
            })
          }
        }
      }
    }
  }
}

describe('invariants', () => {
  test('FR-02 FR-03 FR-07 FR-11 ingredient sum always equals the target dough weight', () => {
    expect(SCENARIOS.length).toBeGreaterThan(200)
    for (const { name, inputs } of SCENARIOS) {
      const r = valid(calculateDough(inputs))
      const target = inputs.balls! * inputs.ballWeight! * (1 + inputs.residuePct! / 100)
      expect(r.totals.total, name).toBeCloseTo(target, 6)
      expect(ingredientSum(r), name).toBeCloseTo(target, 6)
      expect(r.totals.whiteFlour + r.totals.wholeWheatFlour, name).toBeCloseTo(r.totals.flour, 6)
    }
  })

  test('FR-04 FR-08 FR-09 FR-11 preferment + final mix equals the totals for every ingredient, nothing negative', () => {
    let checked = 0
    for (const { name, inputs } of SCENARIOS) {
      const r = valid(calculateDough(inputs))
      const values = Object.values(r.totals)
      if (r.preferment && r.finalMix) {
        const pf = r.preferment
        const fm = r.finalMix
        checked++
        expect(pf.whiteFlour + fm.whiteFlour, name).toBeCloseTo(r.totals.whiteFlour, 6)
        expect(pf.wholeWheatFlour + fm.wholeWheatFlour, name).toBeCloseTo(r.totals.wholeWheatFlour, 6)
        expect(pf.flour + fm.flour, name).toBeCloseTo(r.totals.flour, 6)
        expect(pf.water + fm.water, name).toBeCloseTo(r.totals.water, 6)
        expect(pf.yeast + fm.yeast, name).toBeCloseTo(r.totals.yeast, 6)
        expect(fm.salt, name).toBe(r.totals.salt)
        expect(fm.oil, name).toBe(r.totals.oil)
        expect(fm.sugar, name).toBe(r.totals.sugar)
        expect(fm.malt, name).toBe(r.totals.malt)
        expect(fm.preferment, name).toBeCloseTo(pf.total, 9)
        expect(fm.total, name).toBeCloseTo(r.totals.total, 6)
        expect(pf.water / pf.flour, name).toBeCloseTo(pf.hydrationPct / 100, 9)
        values.push(...Object.values(fm), pf.flour, pf.whiteFlour, pf.wholeWheatFlour, pf.water, pf.yeast, pf.total)
      }
      // Total water / total flour is the hydration, counting the preferment's water.
      expect(r.totals.water / r.totals.flour, name).toBeCloseTo(inputs.hydrationPct! / 100, 9)
      for (const v of values) {
        expect(typeof v === 'number' && v >= 0 && !Object.is(v, -0), name).toBe(true)
      }
    }
    expect(checked).toBeGreaterThan(100)
  })

  test('FR-01 FR-12 the default inputs pass validation for direct, poolish and biga', () => {
    for (const doughType of ['direct', 'poolish', 'biga'] as DoughType[]) {
      expect(validateInputs(make({ doughType })), doughType).toEqual({})
      expect(calculateDough(make({ doughType })).valid, doughType).toBe(true)
    }
    expect(DEFAULT_INPUTS.poolish).toEqual({ prefermentPct: 30, prefermentYeastPct: 0.1 })
    expect(DEFAULT_INPUTS.biga).toEqual({ prefermentPct: 50, prefermentYeastPct: 0.4 })
    expect(PREFERMENT_DEFAULTS.poolish.prefermentPct).toBe(30)
    expect(PREFERMENT_DEFAULTS.biga.prefermentPct).toBe(50)
  })
})

describe('preferment limits', () => {
  test('FR-09 biga 100% at 60% hydration works', () => {
    const r = valid(calculateDough(preferment('biga', 100, 0.4, { hydrationPct: 60 })))
    expect(r.preferment!.flour).toBeCloseTo(r.totals.flour, 9)
    expect(r.finalMix!.flour).toBe(0)
    expect(r.finalMix!.water).toBeCloseTo(r.totals.flour * 0.05, 9)
  })

  test('FR-08 FR-12 poolish 100% at 65% hydration gives the max-% error with 65%', () => {
    const r = calculateDough(preferment('poolish', 100, 0.1, { hydrationPct: 65 }))
    expect(r.valid).toBe(false)
    expect(r.totals).toBeNull()
    expect(r.errors.prefermentPct).toEqual({ code: 'prefermentWater', prefermentType: 'poolish', hydrationPct: 65, maxPct: 65 })
    expect(describeError(r.errors.prefermentPct!, 'en')).toBe(
      'The poolish holds more water than the whole dough at 65% hydration. Use at most 65%.',
    )
  })

  test('FR-09 FR-12 biga 100% at 50% hydration gives the max-% error with 90.9%', () => {
    const r = calculateDough(preferment('biga', 100, 0.4, { hydrationPct: 50 }))
    expect(r.valid).toBe(false)
    expect(r.errors.prefermentPct).toMatchObject({ code: 'prefermentWater', maxPct: 90.9 })
    expect(describeError(r.errors.prefermentPct!, 'en')).toContain('Use at most 90.9%.')
    expect(describeError(r.errors.prefermentPct!, 'nl')).toContain('Use at most 90,9%.')
  })

  test('FR-08 FR-09 FR-12 the suggested max preferment % always works and +0.1 does not (every 0.1% hydration)', () => {
    for (const type of ['poolish', 'biga'] as PrefermentType[]) {
      // Integer loop so the hydration values are exactly what a user types (50, 50.1, …, 100).
      for (let tenths = 500; tenths <= 1000; tenths++) {
        const h = tenths / 10
        const max = maxPrefermentPct(h, type)
        expect(max).toBeLessThanOrEqual(100)
        expect(calculateDough(preferment(type, max, 0.2, { hydrationPct: h })).valid, `${type} ${h}% → ${max}`).toBe(true)
        if (max < 100) {
          const over = Math.round((max + 0.1) * 10) / 10
          expect(calculateDough(preferment(type, over, 0.2, { hydrationPct: h })).valid, `${type} ${h}% → ${over}`).toBe(false)
        }
      }
    }
    expect(maxPrefermentPct(55, 'biga')).toBe(100)
    expect(maxPrefermentPct(100, 'poolish')).toBe(100)
  })

  test('FR-08 FR-12 the suggestion is not 0.1 too low at hydrations like 64.1% (floating-point floor)', () => {
    // 64.1 * 1000 is 64099.99999999999 in floating point, which used to floor to 64.0.
    expect(maxPrefermentPct(64.1, 'poolish')).toBe(64.1)
    expect(maxPrefermentPct(64.6, 'poolish')).toBe(64.6)
    expect(maxPrefermentPct(65.1, 'poolish')).toBe(65.1)
    expect(calculateDough(preferment('poolish', 64.1, 0.1, { hydrationPct: 64.1 })).valid).toBe(true)
    const r = calculateDough(preferment('poolish', 100, 0.1, { hydrationPct: 64.1 }))
    expect(describeError(r.errors.prefermentPct!, 'en')).toBe(
      'The poolish holds more water than the whole dough at 64.1% hydration. Use at most 64.1%.',
    )
  })

  test('FR-08 FR-12 final-mix water exactly 0 is valid: poolish % = hydration % from 50 to 100%', () => {
    let count = 0
    for (let h = 50; h <= 100; h += 0.5) {
      for (const [balls, ballWeight, wholeWheatPct, residuePct] of [
        [1, 50, 0, 0],
        [4, 250, 20, 0],
        [9, 285, 0, 3.5],
        [100, 2000, 50, 10],
      ]) {
        const r = calculateDough(
          preferment('poolish', h, 0.1, { hydrationPct: h, balls, ballWeight, wholeWheatPct, residuePct, finalYeastPct: 0.05 }),
        )
        expect(r.errors, `${h}% ${balls}×${ballWeight}`).toEqual({})
        expect(Object.is(r.finalMix!.water, 0), `${h}% ${balls}×${ballWeight}`).toBe(true)
        expect(formatGrams(r.finalMix!.water, 'en')).toBe('0.00')
        count++
      }
    }
    expect(count).toBe(101 * 4)
  })
})

describe('whole wheat and residue', () => {
  test('FR-05 FR-10 20% whole wheat with 30% poolish puts all the whole wheat in the final mix', () => {
    const r = valid(calculateDough(preferment('poolish', 30, 0.1, { wholeWheatPct: 20 })))
    expect(r.totals.wholeWheatFlour).toBeCloseTo(r.totals.flour * 0.2, 9)
    expect(r.preferment!.wholeWheatFlour).toBe(0)
    expect(r.preferment!.whiteFlour).toBeCloseTo(r.totals.flour * 0.3, 9)
    expect(r.finalMix!.wholeWheatFlour).toBeCloseTo(r.totals.wholeWheatFlour, 9)
    expect(r.notes).toEqual([])
  })

  test('FR-05 FR-10 100% biga with 20% whole wheat takes whole wheat into the preferment and adds the note', () => {
    const r = valid(calculateDough(preferment('biga', 100, 0.4, { wholeWheatPct: 20 })))
    expect(r.preferment!.wholeWheatFlour).toBeCloseTo(r.totals.wholeWheatFlour, 9)
    expect(r.preferment!.whiteFlour).toBeCloseTo(r.totals.whiteFlour, 9)
    expect(r.notes).toHaveLength(1)
    expect(r.notes[0].message).toContain('whole wheat')
  })

  test('FR-05 0% whole wheat means white flour only', () => {
    const r = valid(calculateDough(make()))
    expect(r.totals.wholeWheatFlour).toBe(0)
    expect(r.totals.whiteFlour).toBe(r.totals.flour)
  })

  test('FR-10 the preferment exactly using all white flour does not add the note', () => {
    // 80% biga with 20% whole wheat uses exactly all the white flour.
    const r = valid(calculateDough(preferment('biga', 80, 0.4, { wholeWheatPct: 20 })))
    expect(r.notes).toEqual([])
    expect(r.preferment!.wholeWheatFlour).toBe(0)
    expect(r.finalMix!.whiteFlour).toBe(0)
  })

  test('FR-03 5% residue makes the total 5% bigger', () => {
    const base = valid(calculateDough(make()))
    const more = valid(calculateDough(make({ residuePct: 5 })))
    expect(more.totals.total).toBeCloseTo(1050, 9)
    for (const key of ['flour', 'water', 'salt', 'yeast'] as const) {
      expect(more.totals[key] / base.totals[key]).toBeCloseTo(1.05, 9)
    }
  })

  test('FR-02 every quantity scales with balls and ball weight', () => {
    const base = valid(calculateDough(make()))
    const big = valid(calculateDough(make({ balls: 8, ballWeight: 300 })))
    for (const key of ['flour', 'water', 'salt', 'yeast', 'total'] as const) {
      expect(big.totals[key] / base.totals[key]).toBeCloseTo(2.4, 9)
    }
  })

  test('FR-06 salt and yeast percentages are applied to the flour', () => {
    const r = valid(calculateDough(make({ saltPct: 3, yeastPct: 1 })))
    expect(r.totals.salt / r.totals.flour).toBeCloseTo(0.03, 12)
    expect(r.totals.yeast / r.totals.flour).toBeCloseTo(0.01, 12)
  })

  test('FR-07 oil, sugar and malt are baker’s percentages in the final mix, 0 by default', () => {
    const plain = valid(calculateDough(make()))
    expect([plain.totals.oil, plain.totals.sugar, plain.totals.malt]).toEqual([0, 0, 0])
    const r = valid(calculateDough(preferment('poolish', 30, 0.1, { oilPct: 3, sugarPct: 2, maltPct: 0.5 })))
    expect(r.totals.oil / r.totals.flour).toBeCloseTo(0.03, 12)
    expect(r.totals.sugar / r.totals.flour).toBeCloseTo(0.02, 12)
    expect(r.totals.malt / r.totals.flour).toBeCloseTo(0.005, 12)
    expect(r.finalMix!.oil).toBe(r.totals.oil)
  })
})

describe('validation', () => {
  test('FR-12 empty, NaN, negative, out-of-range and fractional ball counts are rejected without throwing', () => {
    const cases: Array<[Partial<DoughInputs>, keyof typeof FIELD_SPECS, string]> = [
      [{ hydrationPct: null }, 'hydrationPct', 'required'],
      [{ saltPct: Number.NaN }, 'saltPct', 'required'],
      [{ saltPct: Number.POSITIVE_INFINITY }, 'saltPct', 'required'],
      [{ ballWeight: -250 }, 'ballWeight', 'range'],
      [{ residuePct: -1 }, 'residuePct', 'range'],
      [{ hydrationPct: 101 }, 'hydrationPct', 'range'],
      [{ hydrationPct: 49.9 }, 'hydrationPct', 'range'],
      [{ balls: 0 }, 'balls', 'range'],
      [{ balls: 101 }, 'balls', 'range'],
      [{ balls: 2.5 }, 'balls', 'integer'],
      [{ yeastPct: 3.01 }, 'yeastPct', 'range'],
      [{ maltPct: 4 }, 'maltPct', 'range'],
    ]
    for (const [overrides, key, code] of cases) {
      let result: DoughResult | undefined
      expect(() => {
        result = calculateDough(make(overrides))
      }).not.toThrow()
      expect(result!.valid, JSON.stringify(overrides)).toBe(false)
      expect(result!.totals).toBeNull()
      expect(result!.errors[key]?.code, JSON.stringify(overrides)).toBe(code)
      expect(Object.keys(result!.errors)).toEqual([key])
      expect(describeError(result!.errors[key]!, 'en').length).toBeGreaterThan(0)
    }
    expect(describeError({ code: 'range', min: 50, max: 100 }, 'en')).toBe('Enter a value from 50 to 100.')
    expect(describeError({ code: 'integer' }, 'en')).toBe('Enter a whole number.')
    expect(describeError({ code: 'required' }, 'en')).toBe('Enter a number.')
  })

  test('FR-12 boundary values are valid', () => {
    for (const [key, spec] of Object.entries(FIELD_SPECS)) {
      for (const value of [spec.min, spec.max]) {
        const inputs = make({ doughType: key.startsWith('preferment') || key === 'finalYeastPct' ? 'poolish' : 'direct', hydrationPct: 100 })
        if (key === 'prefermentPct' || key === 'prefermentYeastPct') inputs.poolish[key] = value
        else (inputs as unknown as Record<string, number>)[key] = value
        expect(validateInputs(inputs), `${key}=${value}`).toEqual({})
      }
    }
  })

  test('FR-12 an invalid hidden field does not block the results', () => {
    // Direct dough: preferment fields and final-mix yeast are hidden.
    const direct = make({ finalYeastPct: null, poolish: { prefermentPct: 500, prefermentYeastPct: null } })
    expect(calculateDough(direct).valid).toBe(true)
    // Poolish / biga: the direct yeast field is hidden.
    expect(calculateDough(make({ doughType: 'poolish', yeastPct: Number.NaN })).valid).toBe(true)
    expect(calculateDough(make({ doughType: 'biga', yeastPct: -4, poolish: { prefermentPct: null, prefermentYeastPct: 9 } })).valid).toBe(true)
    expect(visibleFields('direct')).toContain('yeastPct')
    expect(visibleFields('direct')).not.toContain('prefermentPct')
    expect(visibleFields('biga')).not.toContain('yeastPct')
    expect(visibleFields('biga')).toContain('finalYeastPct')
  })
})

describe('parseNumber', () => {
  test('FR-19 accepts a decimal comma or dot and surrounding spaces', () => {
    expect(parseNumber('2,8')).toBe(2.8)
    expect(parseNumber(' 2.8 ')).toBe(2.8)
    expect(parseNumber('65')).toBe(65)
    expect(parseNumber('0,05')).toBe(0.05)
    expect(parseNumber('.5')).toBe(0.5)
    expect(parseNumber('2,')).toBe(2)
  })

  test('FR-19 returns null for empty or invalid text', () => {
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('   ')).toBeNull()
    expect(parseNumber('abc')).toBeNull()
    expect(parseNumber('1.2.3')).toBeNull()
    expect(parseNumber('1,2,3')).toBeNull()
    expect(parseNumber('12a')).toBeNull()
    expect(parseNumber('1e3')).toBeNull()
  })

  test('FR-19 accepts native digits (Arabic-Indic, Persian, Devanagari, Bengali) and the Arabic decimal separator', () => {
    expect(parseNumber('٢٫٨')).toBe(2.8) // ar-EG
    expect(parseNumber('۲٫۸')).toBe(2.8) // fa
    expect(parseNumber('२.८')).toBe(2.8) // mr
    expect(parseNumber('১২')).toBe(12) // bn
    expect(parseNumber('٦٥')).toBe(65)
    expect(parseNumber('٢,٨')).toBe(2.8)
    expect(parseNumber('٢٫')).toBe(2) // half-typed, like "2,"
    expect(parseNumber('\u200f٢٫٨\u200f')).toBe(2.8) // right-to-left marks around the number
    expect(parseNumber('٢٬٨٠٠')).toBeNull() // Arabic thousands separator: no grouping accepted
    expect(parseNumber('٢٫٨٫١')).toBeNull()
  })

  test('FR-11 FR-19 what formatNumber writes, parseNumber reads back in every locale', () => {
    for (const locale of ['en-US', 'nl-NL', 'de-DE', 'fr-FR', 'ar-EG', 'ar-SA', 'fa-IR', 'mr-IN', 'bn-BD', 'hi-IN']) {
      for (const value of [0, 0.05, 0.3, 2.8, 65, 72.5, 250, 2000]) {
        expect(parseNumber(formatNumber(value, locale)), `${locale} ${value}`).toBe(value)
      }
    }
  })
})

describe('stepValue', () => {
  test('FR-19 steppers move by the step and round away floating-point noise', () => {
    const yeast = FIELD_SPECS.yeastPct
    expect(stepValue(0.25, 1, yeast)).toBe(0.3)
    expect(stepValue(0.2, 1, yeast)).toBe(0.25)
    expect(stepValue(0.3, -1, yeast)).toBe(0.25)
    expect(stepValue(2.8, 1, FIELD_SPECS.saltPct)).toBe(2.9)
    expect(stepValue(2.8, -1, FIELD_SPECS.saltPct)).toBe(2.7)
    expect(stepValue(65, 1, FIELD_SPECS.hydrationPct)).toBe(66)
    // Off-grid values move to the next multiple of the step.
    expect(stepValue(2.83, 1, FIELD_SPECS.saltPct)).toBe(2.9)
    expect(stepValue(2.83, -1, FIELD_SPECS.saltPct)).toBe(2.8)
    let v = 0
    for (let i = 0; i < 60; i++) {
      v = stepValue(v, 1, yeast)
      expect(String(v).length, String(v)).toBeLessThanOrEqual(4)
    }
    expect(v).toBe(3)
  })

  test('FR-19 steppers clamp to the range and bring empty or out-of-range values into it', () => {
    expect(stepValue(5, 1, FIELD_SPECS.saltPct)).toBe(5)
    expect(stepValue(4.95, 1, FIELD_SPECS.saltPct)).toBe(5)
    expect(stepValue(0, -1, FIELD_SPECS.saltPct)).toBe(0)
    expect(stepValue(1, -1, FIELD_SPECS.prefermentPct)).toBe(1)
    expect(stepValue(1, 1, FIELD_SPECS.prefermentPct)).toBe(5)
    expect(stepValue(100, 1, FIELD_SPECS.balls)).toBe(100)
    expect(stepValue(150, -1, FIELD_SPECS.hydrationPct)).toBe(100)
    expect(stepValue(20, 1, FIELD_SPECS.hydrationPct)).toBe(50)
    expect(stepValue(null, 1, FIELD_SPECS.ballWeight)).toBe(50)
  })
})

describe('formatGrams', () => {
  test('FR-11 display rounding picks the band after rounding', () => {
    expect(formatGrams(9.994, 'en')).toBe('9.99')
    expect(formatGrams(9.999, 'en')).toBe('10.0')
    expect(formatGrams(10, 'en')).toBe('10.0')
    expect(formatGrams(99.94, 'en')).toBe('99.9')
    expect(formatGrams(99.96, 'en')).toBe('100')
    expect(formatGrams(100, 'en')).toBe('100')
    expect(formatGrams(0.298, 'en')).toBe('0.30')
    expect(formatGrams(386.675, 'en')).toBe('387')
  })

  test('FR-11 uses the locale decimal separator and no thousands grouping', () => {
    expect(formatGrams(16.68, 'nl')).toBe('16,7')
    expect(formatGrams(1234.4, 'en')).toBe('1234')
    expect(formatGrams(1234.4, 'nl')).toBe('1234')
    expect(formatGrams(1.785, 'de')).toBe('1,79')
  })

  test('FR-11 FR-19 always uses Latin digits, also in locales with native digits (ar, fa, mr, bn)', () => {
    expect(formatGrams(16.657, 'ar-EG')).toBe('16.7')
    expect(formatGrams(386.675, 'fa-IR')).toBe('387')
    expect(formatGrams(1.785, 'mr-IN')).toBe('1.79')
    expect(formatGrams(1.785, 'bn-BD')).toBe('1.79')
    expect(formatNumber(2.8, 'ar-EG')).toBe('2.8')
    expect(formatNumber(0.05, 'fa-IR')).toBe('0.05')
    expect(formatNumber(65, 'mr-IN')).toBe('65')
    expect(formatNumber(2.8, 'nl-NL')).toBe('2,8') // the separator still follows the locale
  })

  test('FR-11 never shows -0.00 for tiny negative values', () => {
    expect(formatGrams(-1e-13, 'en')).toBe('0.00')
    expect(formatGrams(-0, 'en')).toBe('0.00')
    expect(formatGrams(-0.001, 'en')).toBe('0.00')
  })
})
