import { describe, expect, it } from 'vitest'
import firstPass from '../data/first-pass.json'
import {
  costPerHome,
  DEFAULT_WEIGHTS,
  factorPoints,
  factorValues,
  scoreTown,
  unwiredShare,
  type FactorValues,
} from './scoring.ts'

/** 50, 100, 50 and 0 points, so the default score is .35*50 + .35*100 + .20*50 + .10*0 = 62.5 */
const example: FactorValues = { homes: 900, cost: 2000, unwired: 0.3, income: 40_000 }

describe('worked examples from December 23', () => {
  it.each([
    ['Silver Lake', 2773, 57],
    ['Peabody', 3094, 50],
    ['Auburn', 3711, 39],
    ['Meriden', 5411, 29],
  ])('%s costs about $%i per home and scores about %i', (name, expectedCost, expectedScore) => {
    const town = firstPass.towns.find((t) => t.name === name)
    if (!town) throw new Error(`${name} is missing from first-pass.json`)
    const cost = costPerHome(town.miles, town.homes)
    const { total } = scoreTown({
      homes: town.homes,
      cost,
      unwired: town.pctNoWired / 100,
      income: town.medianIncome,
    })
    expect(Math.abs((cost ?? NaN) - expectedCost)).toBeLessThanOrEqual(expectedCost * 0.02)
    expect(Math.abs((total ?? NaN) - expectedScore)).toBeLessThanOrEqual(2)
  })
})

describe('costPerHome', () => {
  it('adds the in-town cost to a share of the line needed to reach the town', () => {
    // 3,000,000 / 1,900 = 1,578.95, plus 5 miles * 5,280 ft * $18 / 528 homes = 900
    expect(costPerHome(5, 528)).toBeCloseTo(2478.95, 2)
  })

  it('is unknown when the distance is unknown', () => {
    expect(costPerHome(null, 528)).toBeNull()
  })

  it('is unknown, not infinite, when there are no homes to share the cost', () => {
    expect(costPerHome(5, 0)).toBeNull()
  })
})

describe('unwiredShare', () => {
  it('is the share of households without a wired subscription', () => {
    expect(unwiredShare(400, 300)).toBe(0.25)
  })

  it.each([
    ['households are unknown', null, 300],
    ['wired households are unknown', 400, null],
    ['there are no households', 0, 0],
  ])('is unknown when %s', (_case, households, wired) => {
    expect(unwiredShare(households, wired)).toBeNull()
  })
})

describe('factorPoints', () => {
  it.each([
    ['homes', 300, 0],
    ['homes', 900, 50],
    ['homes', 1500, 100],
    ['cost', 6000, 0],
    ['cost', 4000, 50],
    ['cost', 2000, 100],
    ['unwired', 0.1, 0],
    ['unwired', 0.5, 100],
    ['income', 40_000, 0],
    ['income', 90_000, 100],
  ] as const)('gives %s of %d a score of %d', (key, value, points) => {
    expect(factorPoints(key, value)).toBeCloseTo(points, 10)
  })

  it.each([
    ['homes', 44_098, 100],
    ['homes', 100, 0],
    ['cost', 25_854, 0],
    ['cost', 1579, 100],
  ] as const)('holds %s of %d at %d, the end of its range', (key, value, points) => {
    expect(factorPoints(key, value)).toBe(points)
  })
})

describe('scoreTown', () => {
  it('combines the four factors using the default weights', () => {
    expect(scoreTown(example).total).toBeCloseTo(62.5, 10)
  })

  it('normalizes weights, so only their proportions matter', () => {
    const doubled = { homes: 70, cost: 70, unwired: 40, income: 20 }
    expect(scoreTown(example, doubled).total).toBeCloseTo(62.5, 10)
  })

  it('leaves out an unknown factor and reweights the rest, rather than scoring it zero', () => {
    // 62.5 points came from factors holding 90% of the weight: 62.5 / 0.9
    const score = scoreTown({ ...example, income: null })
    expect(score.total).toBeCloseTo(69.44, 2)
    expect(score.factors.find((f) => f.key === 'income')).toEqual({
      key: 'income',
      value: null,
      points: null,
      weight: 0,
      contribution: null,
    })
  })

  it('explains itself: weights add to 1 and contributions add to the total', () => {
    const { total, factors } = scoreTown({ ...example, unwired: null })
    expect(factors.reduce((sum, f) => sum + f.weight, 0)).toBeCloseTo(1, 10)
    expect(factors.reduce((sum, f) => sum + (f.contribution ?? 0), 0)).toBeCloseTo(total ?? NaN, 10)
  })

  it('is unknown when every weight is zero', () => {
    expect(scoreTown(example, { homes: 0, cost: 0, unwired: 0, income: 0 }).total).toBeNull()
  })

  it('is unknown when the only weighted factor is unknown', () => {
    const onlyIncome = { homes: 0, cost: 0, unwired: 0, income: 100 }
    expect(scoreTown({ ...example, income: null }, onlyIncome).total).toBeNull()
  })
})

describe('factorValues', () => {
  it('turns the raw facts in towns.json into the four scored values', () => {
    const values = factorValues({
      homes: 528,
      milesToCoverage: 5,
      households: 400,
      wiredHouseholds: 300,
      medianIncome: 50_000,
    })
    expect(values.homes).toBe(528)
    expect(values.cost).toBeCloseTo(2478.95, 2)
    expect(values.unwired).toBe(0.25)
    expect(values.income).toBe(50_000)
  })
})

it('has default weights that add to 100', () => {
  expect(Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100)
})
