import type L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useMemo, useRef, useState } from 'react'
import { LayerPanel } from './components/LayerPanel.tsx'
import { TownMap, type Layers } from './components/TownMap.tsx'
import coverageJson from './data/coverage.json'
import townsJson from './data/towns.json'
import { whole } from './lib/format.ts'
import { DEFAULT_FILTERS, rankTowns } from './lib/ranking.ts'
import { coverageFileSchema, townsFileSchema } from './lib/schemas.ts'
import { DEFAULT_WEIGHTS } from './lib/scoring.ts'

// The data ships with the app, so a file in the wrong shape stops here with a clear error.
const { candidates, served: servedTowns, servedUnincorporated } = townsFileSchema.parse(townsJson)
const coverage = coverageFileSchema.parse(coverageJson)
const served = [...servedTowns, ...servedUnincorporated]

type View = 'next' | 'served'

const VIEW_LAYERS: Record<View, Layers> = {
  next: { ranked: true, served: true, coverage: true, filteredOut: false },
  served: { ranked: false, served: true, coverage: true, filteredOut: false },
}

const boundsOf = (points: { lat: number; lon: number }[]): L.LatLngBoundsLiteral => {
  const lats = points.map((p) => p.lat)
  const lons = points.map((p) => p.lon)
  return [
    [Math.min(...lats), Math.min(...lons)],
    [Math.max(...lats), Math.max(...lons)],
  ]
}

// Extra room on the right, where the town names are.
const FIT: L.FitBoundsOptions = { paddingTopLeft: [40, 40], paddingBottomRight: [90, 40] }
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function App() {
  const mapRef = useRef<L.Map>(null)
  const [view, setView] = useState<View>('next')
  const [layers, setLayers] = useState(VIEW_LAYERS.next)
  const [selectedGeoid, setSelectedGeoid] = useState<string | null>(null)

  const { ranked, filteredOut } = useMemo(
    () => rankTowns(candidates, DEFAULT_WEIGHTS, DEFAULT_FILTERS),
    [],
  )
  const viewBounds = (next: View) =>
    boundsOf(next === 'next' && ranked.length > 0 ? ranked.map((r) => r.town) : served)

  function showView(next: View) {
    setView(next)
    setLayers(VIEW_LAYERS[next])
    mapRef.current?.fitBounds(viewBounds(next), { ...FIT, animate: !prefersReducedMotion() })
  }

  function select(geoid: string) {
    setSelectedGeoid(geoid)
    const town = candidates.find((t) => t.geoid === geoid)
    if (town) mapRef.current?.panTo([town.lat, town.lon], { animate: !prefersReducedMotion() })
  }

  const selectedRanked = ranked.find((r) => r.town.geoid === selectedGeoid)
  const selectedFiltered = filteredOut.find((f) => f.town.geoid === selectedGeoid)
  const top = ranked[0]

  return (
    <div className="app">
      <header>
        <h1>Town Expansion Scorer</h1>
        <p>Which Kansas towns should a fiber provider look at next, and why?</p>
      </header>

      <main>
        <div className="sidebar">
          <div className="view-buttons" role="group" aria-label="Map view">
            <button type="button" aria-pressed={view === 'next'} onClick={() => showView('next')}>
              Where to look next
            </button>
            <button type="button" aria-pressed={view === 'served'} onClick={() => showView('served')}>
              Towns IdeaTek serves
            </button>
          </div>

          <p className="answer">
            {view === 'served' ? (
              <>
                <strong>{served.length} Kansas towns</strong> are on IdeaTek&rsquo;s public service list. Hover
                over a pin for its name.
              </>
            ) : top ? (
              <>
                <strong>{top.town.name}</strong> scores highest of the {ranked.length} towns within{' '}
                {DEFAULT_FILTERS.maxMiles} miles of reported IdeaTek service where fiber reaches under{' '}
                {DEFAULT_FILTERS.maxFiberPercent}% of homes.
              </>
            ) : (
              'No towns pass the filters.'
            )}
          </p>

          <section className="selection" aria-live="polite" aria-labelledby="selection-heading">
            <h2 id="selection-heading">Selected town</h2>
            {selectedRanked ? (
              <p>
                <strong>{selectedRanked.town.name}</strong>: rank {selectedRanked.rank ?? 'unknown'}, score{' '}
                {whole(selectedRanked.score.total)} of 100
              </p>
            ) : selectedFiltered ? (
              <>
                <p>
                  <strong>{selectedFiltered.town.name}</strong>: not ranked
                </p>
                <ul>
                  {selectedFiltered.reasons.map(({ kind, text }) => (
                    <li key={kind}>{text}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p>Click a numbered marker on the map.</p>
            )}
          </section>

          <LayerPanel
            layers={layers}
            counts={{ served: served.length, ranked: ranked.length, filteredOut: filteredOut.length }}
            onToggle={(layer) => setLayers((current) => ({ ...current, [layer]: !current[layer] }))}
          />
        </div>

        <TownMap
          mapRef={mapRef}
          initialBounds={viewBounds('next')}
          fitOptions={FIT}
          coverage={coverage}
          served={served}
          ranked={ranked}
          filteredOut={filteredOut}
          layers={layers}
          selectedGeoid={selectedGeoid}
          onSelect={select}
        />
      </main>

      <footer>
        Unofficial demo built from public information. Not affiliated with IdeaTek. Scoring ranges and
        weights are one person&rsquo;s judgment, and costs are rough estimates.
      </footer>
    </div>
  )
}
