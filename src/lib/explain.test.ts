import { describe, expect, it } from 'vitest'
import townsJson from '../data/towns.json'
import { caveatsFor, roundToSum, weightPercents } from './explain.ts'
import { townsFileSchema } from './schemas.ts'
import { costParts, costPerHome, factorValues, scoreTown } from './scoring.ts'

const { candidates } = townsFileSchema.parse(townsJson)
const add = (values: number[]) => values.reduce((a, b) => a + b, 0)

describe('roundToSum', () => {
  it('makes rounded parts add to the rounded total', () => {
    // Rounding each on its own gives 33 + 33 + 33 = 99
    expect(roundToSum([100 / 3, 100 / 3, 100 / 3], 0)).toEqual([34, 33, 33])
  })

  it('gives the spare unit to the part closest to rounding up', () => {
    expect(roundToSum([10.2, 10.7, 79.1], 0)).toEqual([10, 11, 79])
  })

  it('works to one decimal', () => {
    const parts = roundToSum([13.76, 28.77, 12.03, 3.37], 1)
    expect(add(parts)).toBeCloseTo(57.9, 10)
  })

  it('leaves zeros at zero', () => {
    expect(roundToSum([0, 0, 0], 0)).toEqual([0, 0, 0])
  })
})

describe('weightPercents', () => {
  it('shows the default weights as they are', () => {
    expect(weightPercents({ homes: 35, cost: 35, unwired: 20, income: 10 })).toEqual({
      homes: 35,
      cost: 35,
      unwired: 20,
      income: 10,
    })
  })

  it('always adds to 100, wherever the sliders are', () => {
    const percents = weightPercents({ homes: 100, cost: 35, unwired: 5, income: 65 })
    expect(add(Object.values(percents ?? {}))).toBe(100)
  })

  it('is unknown when every slider is at zero', () => {
    expect(weightPercents({ homes: 0, cost: 0, unwired: 0, income: 0 })).toBeNull()
  })
})

describe('costParts', () => {
  it('splits the cost into wiring the town and reaching it', () => {
    const parts = costParts(5, 528)
    expect(parts?.inTown).toBeCloseTo(1578.95, 2)
    expect(parts?.reachingTown).toBeCloseTo(900, 2)
  })

  it('is unknown when the distance is unknown', () => {
    expect(costParts(null, 528)).toBeNull()
  })

  it('adds to the cost used for scoring, for every town', () => {
    for (const town of candidates) {
      const parts = costParts(town.milesToCoverage, town.homes)
      expect((parts?.inTown ?? NaN) + (parts?.reachingTown ?? NaN)).toBe(
        costPerHome(town.milesToCoverage, town.homes),
      )
    }
  })
})

it('shows contributions that add to the total for every town', () => {
  for (const town of candidates) {
    const { total, factors } = scoreTown(factorValues(town))
    const shown = roundToSum(factors.map((f) => f.contribution ?? 0), 1)
    expect(Math.abs(add(shown) - (total ?? NaN))).toBeLessThanOrEqual(0.0501)
  }
})

describe('caveatsFor', () => {
  const named = (name: string) => {
    const town = candidates.find((t) => t.name === name)
    if (!town) throw new Error(`${name} is missing from towns.json`)
    return town
  }
  const mentionsGrant = (name: string) => caveatsFor(named(name)).some((c) => c.includes('336'))

  it('mentions the Shawnee County grant for Silver Lake and Auburn only', () => {
    const towns = candidates.filter((t) => mentionsGrant(t.name)).map((t) => t.name)
    expect(towns).toEqual(['Auburn', 'Silver Lake'])
  })

  it('gives every town the three general caveats', () => {
    const caveats = caveatsFor(named('Peabody'))
    expect(caveats).toHaveLength(3)
    expect(caveats[0]).toContain('June 30, 2026')
    expect(caveats[1]).toContain('actual fiber routes')
    expect(caveats[2]).toContain('margins of error')
  })
})
