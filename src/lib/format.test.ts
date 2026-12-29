import { describe, expect, it } from 'vitest'
import { dollars, percent, whole } from './format.ts'

describe('formatting', () => {
  it('writes numbers the way people read them', () => {
    expect(whole(44098)).toBe('44,098')
    expect(percent(0.745)).toBe('75%')
    expect(dollars(2711.55)).toBe('$2,712')
  })

  it('shows a real zero as zero', () => {
    expect(percent(0)).toBe('0%')
  })

  it.each([whole, percent, dollars])('says "unknown" for a missing value, never zero', (format) => {
    expect(format(null)).toBe('unknown')
  })
})
