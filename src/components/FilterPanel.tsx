import { DEFAULT_FILTERS, type Filters } from '../lib/ranking.ts'

interface Props {
  filters: Filters
  onChange: (filters: Filters) => void
}

export function FilterPanel({ filters, onChange }: Props) {
  const isDefault =
    filters.maxFiberPercent === DEFAULT_FILTERS.maxFiberPercent &&
    filters.maxMiles === DEFAULT_FILTERS.maxMiles

  return (
    <section aria-labelledby="filters-heading">
      <div className="section-heading">
        <h2 id="filters-heading">Filters</h2>
        <button type="button" className="small-button" disabled={isDefault} onClick={() => onChange(DEFAULT_FILTERS)}>
          Reset filters
        </button>
      </div>

      <div className="slider">
        <label htmlFor="max-miles">
          Within <strong>{filters.maxMiles} miles</strong> of reported IdeaTek service
        </label>
        <input
          id="max-miles"
          type="range"
          min={5}
          max={50}
          step={1}
          value={filters.maxMiles}
          aria-valuetext={`${filters.maxMiles} miles`}
          onChange={(event) => onChange({ ...filters, maxMiles: event.target.valueAsNumber })}
        />
      </div>

      <div className="slider">
        <label htmlFor="max-fiber">
          Fiber reaches under <strong>{filters.maxFiberPercent}%</strong> of homes
        </label>
        <input
          id="max-fiber"
          type="range"
          min={5}
          max={100}
          step={5}
          value={filters.maxFiberPercent}
          aria-valuetext={`${filters.maxFiberPercent} percent`}
          onChange={(event) => onChange({ ...filters, maxFiberPercent: event.target.valueAsNumber })}
        />
      </div>
    </section>
  )
}
