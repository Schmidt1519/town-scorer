import { describe, expect, it } from 'vitest'
import { milesBetween, nearest } from './geo.ts'

const topeka = { name: 'Topeka', lat: 39.0473, lon: -95.6752 }
const wichita = { name: 'Wichita', lat: 37.6872, lon: -97.3301 }

describe('milesBetween', () => {
  it('is zero for the same point', () => {
    expect(milesBetween(topeka, topeka)).toBe(0)
  })

  it('gives about 69 miles for one degree of latitude', () => {
    expect(milesBetween({ lat: 38, lon: -97 }, { lat: 39, lon: -97 })).toBeCloseTo(69.1, 1)
  })

  it('shrinks a degree of longitude by the cosine of the latitude', () => {
    // 69.09 * cos(38 degrees) = 54.4. A flat-map formula would wrongly give 69.
    expect(milesBetween({ lat: 38, lon: -97 }, { lat: 38, lon: -98 })).toBeCloseTo(54.4, 1)
  })

  it('is the same in both directions', () => {
    expect(milesBetween(topeka, wichita)).toBeCloseTo(milesBetween(wichita, topeka), 10)
  })
})

describe('nearest', () => {
  it('returns the closest point and its distance', () => {
    const result = nearest({ lat: 39, lon: -95.7 }, [wichita, topeka])
    expect(result?.point.name).toBe('Topeka')
    expect(result?.miles).toBeLessThan(5)
  })

  it('returns null, not zero, when there is nothing to measure to', () => {
    expect(nearest(topeka, [])).toBeNull()
  })
})
