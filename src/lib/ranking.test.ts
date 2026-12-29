import { describe, expect, it } from 'vitest'
import townsJson from '../data/towns.json'
import { DEFAULT_FILTERS, filterReasons, rankTowns } from './ranking.ts'
import { townsFileSchema, type CandidateTown } from './schemas.ts'
import { DEFAULT_WEIGHTS } from './scoring.ts'

/** A made-up town that passes every filter; each test changes only what it is about. */
function town(changes: Partial<CandidateTown> = {}): CandidateTown {
  return {
    geoid: '2000000',
    name: 'Testville',
    lat: 38,
    lon: -97,
    population: 2000,
    homes: 900,
    medianIncome: 60_000,
    households: 800,
    wiredHouseholds: 600,
    fccUnits: 900,
    fiberShare: 0,
    cableShare: 0.9,
    milesToCoverage: 5,
    milesToServedTown: 6,
    nearestServedTown: 'Elsewhere',
    mayAlreadyServe: false,
    ...changes,
  }
}

const kinds = (changes: Partial<CandidateTown>, filters = DEFAULT_FILTERS) =>
  filterReasons(town(changes), filters).map((reason) => reason.kind)

describe('filterReasons', () => {
  it('gives no reasons for a town that passes', () => {
    expect(kinds({})).toEqual([])
  })

  it('hides a town at exactly the fiber limit', () => {
    expect(kinds({ fiberShare: 0.5 })).toEqual(['fiber'])
  })

  it('keeps a town just under the fiber limit', () => {
    expect(kinds({ fiberShare: 0.49 })).toEqual([])
  })

  it('compares whole percents, so a town shown as 50% is treated as 50%', () => {
    expect(kinds({ fiberShare: 0.496 })).toEqual(['fiber'])
  })

  it('keeps a town at exactly the distance limit', () => {
    expect(kinds({ milesToCoverage: 15 })).toEqual([])
  })

  it('hides a town just past the distance limit', () => {
    expect(kinds({ milesToCoverage: 15.1 })).toEqual(['distance'])
  })

  it('hides a town the provider may already serve', () => {
    expect(kinds({ mayAlreadyServe: true })).toEqual(['mayAlreadyServe'])
  })

  it('hides a town with unknown fiber, because it cannot be shown to pass', () => {
    expect(kinds({ fiberShare: null })).toEqual(['fiberUnknown'])
  })

  it('hides a town with unknown distance', () => {
    expect(kinds({ milesToCoverage: null })).toEqual(['distanceUnknown'])
  })

  it('gives every reason that applies', () => {
    expect(kinds({ fiberShare: 0.8, milesToCoverage: 40 })).toEqual(['fiber', 'distance'])
  })

  it('uses the limits it is given', () => {
    expect(kinds({ fiberShare: 0.6, milesToCoverage: 20 }, { maxFiberPercent: 70, maxMiles: 25 })).toEqual([])
  })

  it('states the number and the limit in plain words', () => {
    const texts = filterReasons(town({ fiberShare: 0.745, milesToCoverage: 25.9 }), DEFAULT_FILTERS).map((r) => r.text)
    expect(texts).toEqual([
      'Already has fiber: reported at 75% of homes (limit: under 50%)',
      'Too far: 25.9 miles from reported coverage (limit: 15)',
    ])
  })
})

describe('rankTowns', () => {
  const small = town({ geoid: '1', name: 'Small', homes: 400 })
  const large = town({ geoid: '2', name: 'Large', homes: 1400 })
  const fibered = town({ geoid: '3', name: 'Fibered', homes: 1500, fiberShare: 1 })

  it('ranks passing towns from the highest score down', () => {
    const { ranked } = rankTowns([small, large], DEFAULT_WEIGHTS, DEFAULT_FILTERS)
    expect(ranked.map((r) => [r.rank, r.town.name])).toEqual([[1, 'Large'], [2, 'Small']])
  })

  it('never gives a filtered-out town a rank, however well it would score', () => {
    const { ranked, filteredOut } = rankTowns([small, fibered], DEFAULT_WEIGHTS, DEFAULT_FILTERS)
    expect(ranked.map((r) => r.town.name)).toEqual(['Small'])
    expect(filteredOut.map((f) => [f.town.name, f.reasons[0].kind])).toEqual([['Fibered', 'fiber']])
  })

  it("doesn't change a town's score when the filters change", () => {
    const strict = rankTowns([small, fibered], DEFAULT_WEIGHTS, DEFAULT_FILTERS)
    const loose = rankTowns([small, fibered], DEFAULT_WEIGHTS, { maxFiberPercent: 101, maxMiles: 15 })
    expect(loose.ranked.find((r) => r.town.name === 'Fibered')?.score).toEqual(strict.filteredOut[0].score)
  })

  it('breaks ties by name, so the order never depends on the file', () => {
    const b = town({ geoid: '4', name: 'Beta' })
    const a = town({ geoid: '5', name: 'Alpha' })
    const { ranked } = rankTowns([b, a], DEFAULT_WEIGHTS, DEFAULT_FILTERS)
    expect(ranked.map((r) => r.town.name)).toEqual(['Alpha', 'Beta'])
  })

  it('gives no ranks when every weight is zero, because there is nothing to rank by', () => {
    const none = { homes: 0, cost: 0, unwired: 0, income: 0 }
    const { ranked } = rankTowns([small, large], none, DEFAULT_FILTERS)
    expect(ranked.map((r) => [r.rank, r.town.name])).toEqual([[null, 'Large'], [null, 'Small']])
  })

  it('leaves the list it was given in its original order', () => {
    const towns = [small, large]
    rankTowns(towns, DEFAULT_WEIGHTS, DEFAULT_FILTERS)
    expect(towns).toEqual([small, large])
  })
})

describe('the real data', () => {
  const { candidates } = townsFileSchema.parse(townsJson)

  it('ranks six towns by default, matching a separate dry run', () => {
    const { ranked, filteredOut } = rankTowns(candidates, DEFAULT_WEIGHTS, DEFAULT_FILTERS)
    expect(ranked.map((r) => [r.rank, r.town.name, Math.round(r.score.total ?? NaN)])).toEqual([
      [1, 'Silver Lake', 58],
      [2, 'Peabody', 49],
      [3, 'Auburn', 46],
      [4, 'Perry', 36],
      [5, 'Meriden', 32],
      [6, 'Lecompton', 17],
    ])
    expect(filteredOut).toHaveLength(186)
  })

  // The distance limit decides the answer: Herington is 23.6 miles out and Coffeyville 25.9.
  it.each([
    [23, 'Silver Lake'],
    [24, 'Herington'],
    [25, 'Herington'],
    [26, 'Coffeyville'],
  ])('at a %i mile limit, puts %s first', (maxMiles, first) => {
    const { ranked } = rankTowns(candidates, DEFAULT_WEIGHTS, { ...DEFAULT_FILTERS, maxMiles })
    expect(ranked[0].town.name).toBe(first)
  })
})
