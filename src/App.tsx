import type L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DetailPanel } from './components/DetailPanel.tsx'
import { FilteredList } from './components/FilteredList.tsx'
import { FilterPanel } from './components/FilterPanel.tsx'
import { LayerPanel } from './components/LayerPanel.tsx'
import { RankedList } from './components/RankedList.tsx'
import { TownMap, type Layers } from './components/TownMap.tsx'
import { WeightPanel } from './components/WeightPanel.tsx'
import briefsJson from './data/briefs.json'
import coverageJson from './data/coverage.json'
import townsJson from './data/towns.json'
import { DEFAULT_FILTERS, rankTowns } from './lib/ranking.ts'
import { briefFor, briefsFileSchema } from './lib/briefs.ts'
import { coverageFileSchema, townsFileSchema } from './lib/schemas.ts'
import { DEFAULT_WEIGHTS } from './lib/scoring.ts'

// The data ships with the app, so a file in the wrong shape stops here with a clear error.
const { candidates, served: servedTowns, servedUnincorporated } = townsFileSchema.parse(townsJson)
const coverage = coverageFileSchema.parse(coverageJson)
const { briefs } = briefsFileSchema.parse(briefsJson)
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

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// On wide screens the detail panel covers this much of the map's right side (see index.css).
// On small screens it sits below the map and covers nothing.
const PANEL_WIDTH = 390
const coveredWidth = (panelOpen: boolean) =>
  panelOpen && window.matchMedia('(min-width: 761px)').matches ? PANEL_WIDTH : 0

// Extra room on the right, where the town names are. The zoom cap matters when one town is left.
const fitOptions = (panelOpen: boolean): L.FitBoundsOptions => ({
  paddingTopLeft: [40, 40],
  paddingBottomRight: [90 + coveredWidth(panelOpen), 40],
  maxZoom: 11,
})

export default function App() {
  const mapRef = useRef<L.Map>(null)
  const openedFrom = useRef<Element>(null)
  const [view, setView] = useState<View>('next')
  const [layers, setLayers] = useState(VIEW_LAYERS.next)
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS)
  const [selectedGeoid, setSelectedGeoid] = useState<string | null>(null)

  const { ranked, filteredOut } = useMemo(
    () => rankTowns(candidates, weights, filters),
    [weights, filters],
  )
  const viewBounds = (next: View) =>
    boundsOf(next === 'next' && ranked.length > 0 ? ranked.map((r) => r.town) : served)

  function showView(next: View) {
    setView(next)
    setLayers(VIEW_LAYERS[next])
    mapRef.current?.fitBounds(viewBounds(next), {
      ...fitOptions(selectedGeoid !== null),
      animate: !prefersReducedMotion(),
    })
  }

  function select(geoid: string) {
    openedFrom.current = document.activeElement
    setSelectedGeoid(geoid)
    // Picking a town from a list must show it, even if its layer was switched off.
    const layer = ranked.some((r) => r.town.geoid === geoid) ? 'ranked' : 'filteredOut'
    setLayers((current) => ({ ...current, [layer]: true }))
    const town = candidates.find((t) => t.geoid === geoid)
    const map = mapRef.current
    if (!town || !map) return
    // Center the town in the part of the map the panel leaves visible.
    const center = map.project([town.lat, town.lon]).add([coveredWidth(true) / 2, 0])
    map.panTo(map.unproject(center), { animate: !prefersReducedMotion() })
  }

  function closeDetails() {
    setSelectedGeoid(null)
    // Without this, keyboard users would be sent back to the top of the page.
    if (openedFrom.current instanceof HTMLElement) openedFrom.current.focus({ preventScroll: true })
  }

  function selectFromList(geoid: string) {
    select(geoid)
    // On a phone the map is above the list, so bring it back into view.
    mapRef.current?.getContainer().scrollIntoView({ block: 'nearest' })
  }

  const selectedRanked = ranked.find((r) => r.town.geoid === selectedGeoid)
  const selectedFiltered = filteredOut.find((f) => f.town.geoid === selectedGeoid)
  const selected = selectedRanked ?? selectedFiltered
  const top = ranked[0]

  useEffect(() => {
    if (selectedGeoid === null) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeDetails()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedGeoid])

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

          <p className="answer" role="status">
            {view === 'served' ? (
              <>
                <strong>{served.length} Kansas towns</strong> are on IdeaTek&rsquo;s public service list. Hover
                over a pin for its name.
              </>
            ) : top && top.rank === null ? (
              'Every weight is at zero, so there is nothing to rank by.'
            ) : top ? (
              <>
                <strong>{top.town.name}</strong> scores highest of the {ranked.length}{' '}
                {ranked.length === 1 ? 'town' : 'towns'} within{' '}
                {filters.maxMiles} miles of reported IdeaTek service where fiber reaches under{' '}
                {filters.maxFiberPercent}% of homes.
              </>
            ) : (
              'No towns pass the filters.'
            )}
          </p>

          {/* Above the ranking, so a growing list can't push a slider away while it's dragged. */}
          <FilterPanel filters={filters} onChange={setFilters} />
          <WeightPanel weights={weights} onChange={setWeights} />

          <section aria-labelledby="ranking-heading">
            <h2 id="ranking-heading">Ranking</h2>
            <RankedList ranked={ranked} selectedGeoid={selectedGeoid} onSelect={selectFromList} />
          </section>

          <FilteredList filteredOut={filteredOut} selectedGeoid={selectedGeoid} onSelect={selectFromList} />

          <LayerPanel
            layers={layers}
            counts={{ served: served.length, ranked: ranked.length, filteredOut: filteredOut.length }}
            onToggle={(layer) => setLayers((current) => ({ ...current, [layer]: !current[layer] }))}
          />
        </div>

        {/* Tells screen readers what opened, since focus stays on the town they picked. */}
        <p className="visually-hidden" role="status">
          {selected && `Details for ${selected.town.name} are open.`}
        </p>
        {selected && (
          <DetailPanel
            // A new town starts at the top of the panel, not at the old scroll position.
            key={selected.town.geoid}
            town={selected.town}
            score={selected.score}
            rank={selectedRanked?.rank ?? null}
            rankedCount={ranked.length}
            reasons={selectedFiltered?.reasons ?? []}
            brief={briefFor(selected.town, briefs)}
            onClose={closeDetails}
          />
        )}

        <TownMap
          mapRef={mapRef}
          initialBounds={viewBounds('next')}
          fitOptions={fitOptions(false)}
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
