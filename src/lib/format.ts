/** Display formats. A missing value always reads "unknown", never zero. */
const show = (value: number | null, format: (value: number) => string) =>
  value === null ? 'unknown' : format(value)

export const whole = (value: number | null) =>
  show(value, (v) => Math.round(v).toLocaleString('en-US'))

/** Takes a share from 0 to 1. */
export const percent = (share: number | null) => show(share, (v) => `${Math.round(v * 100)}%`)

export const dollars = (value: number | null) =>
  show(value, (v) => `$${Math.round(v).toLocaleString('en-US')}`)
