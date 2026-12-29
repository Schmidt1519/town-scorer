import L from 'leaflet'
import { useMemo, useState, type Ref } from 'react'
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Marker,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import { dollars, percent, whole } from '../lib/format.ts'
import { markerRadius, scoreBand, showsName, spreadOverlaps } from '../lib/markers.ts'
import type { FilteredTown, RankedTown } from '../lib/ranking.ts'
import type { CoverageFile, ServedPlace } from '../lib/schemas.ts'
import { costPerHome } from '../lib/scoring.ts'

export interface Layers {
  served: boolean
  coverage: boolean
  ranked: boolean
  filteredOut: boolean
}

interface Props {
  mapRef: Ref<L.Map>
  initialBounds: L.LatLngBoundsExpression
  fitOptions: L.FitBoundsOptions
  coverage: CoverageFile
  served: ServedPlace[]
  ranked: RankedTown[]
  filteredOut: FilteredTown[]
  layers: Layers
  selectedGeoid: string | null
  onSelect: (geoid: string) => void
}

const SERVED_PIN = L.divIcon({
  className: 'served-pin',
  html: '<svg viewBox="0 0 20 28" aria-hidden="true"><path d="M10 1a9 9 0 0 0-9 9c0 6.5 9 17 9 17s9-10.500 9-17a9 9 0 0 0-9-9z"/><circle cx="10" cy="10" r="3.500"/></svg>',
  iconSize: [16, 22],
  iconAnchor: [8, 22],
  tooltipAnchor: [0, -18],
})

/** A numbered circle with the town's name beside it. */
function rankedIcon({ town, rank, score }: RankedTown, selected: boolean, nudge: L.Point): L.DivIcon {
  const radius = markerRadius(score.total)
  const band = scoreBand(score.total ?? 0)

  const circle = document.createElement('span')
  circle.className = selected ? 'rank-circle selected' : 'rank-circle'
  circle.style.background = band.fill
  circle.style.color = band.text
  circle.textContent = rank === null ? '?' : String(rank)

  const content = document.createElement('div')
  content.className = 'rank-content'
  content.append(circle)

  const name = document.createElement('span')
  name.className = showsName(rank, selected) ? 'rank-name' : 'visually-hidden'
  name.textContent = town.name
  content.append(name)

  return L.divIcon({
    className: 'rank-marker',
    html: content,
    iconSize: [radius * 2, radius * 2],
    // The anchor is the point of the icon that sits on the town, so subtracting moves it over.
    iconAnchor: [radius - nudge.x, radius - nudge.y],
    tooltipAnchor: [nudge.x, nudge.y - radius],
  })
}

function RankedMarkers({
  ranked,
  selectedGeoid,
  onSelect,
}: Pick<Props, 'ranked' | 'selectedGeoid' | 'onSelect'>) {
  const map = useMap()
  const [zoom, setZoom] = useState(() => map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })

  // Overlap depends on the zoom level, so work out the nudges again each time it changes.
  const icons = useMemo(() => {
    const points = ranked.map(({ town }) => map.project([town.lat, town.lon], zoom))
    const spread = spreadOverlaps(
      points.map(({ x, y }, i) => ({ x, y, r: markerRadius(ranked[i].score.total) })),
    )
    return ranked.map((entry, i) =>
      rankedIcon(
        entry,
        entry.town.geoid === selectedGeoid,
        L.point(spread[i].x - points[i].x, spread[i].y - points[i].y),
      ),
    )
  }, [map, zoom, ranked, selectedGeoid])

  return ranked.map(({ town, rank, score }, i) => (
    <Marker
      key={town.geoid}
      position={[town.lat, town.lon]}
      icon={icons[i]}
      // Leaflet stacks markers by latitude. Outweigh that so the better rank is always on top.
      zIndexOffset={(ranked.length - i) * 1000}
      riseOnHover
      riseOffset={1_000_000}
      eventHandlers={{
        click: () => onSelect(town.geoid),
        // Leaflet makes markers focusable but doesn't turn Enter into a click.
        keypress: ({ originalEvent }) => {
          if (originalEvent.key === 'Enter') onSelect(town.geoid)
        },
      }}
    >
      <Tooltip direction="top">
        <strong>{town.name}</strong>
        <dl>
          <dt>Rank</dt>
          <dd>{rank === null ? 'unknown' : `${rank} of ${ranked.length}`}</dd>
          <dt>Score</dt>
          <dd>{whole(score.total)} of 100</dd>
          <dt>Homes</dt>
          <dd>{whole(town.homes)}</dd>
          <dt>Homes with fiber</dt>
          <dd>{percent(town.fiberShare)}</dd>
          <dt>Cost per home (rough estimate)</dt>
          <dd>{dollars(costPerHome(town.milesToCoverage, town.homes))}</dd>
        </dl>
      </Tooltip>
    </Marker>
  ))
}

export function TownMap(props: Props) {
  const { mapRef, initialBounds, fitOptions, coverage, served, filteredOut, layers, selectedGeoid, onSelect } =
    props
  const [tilesFailed, setTilesFailed] = useState(false)

  return (
    <div className="map-frame">
      {/* Half-step zoom lets each view fill the map instead of dropping back a whole level. */}
      <MapContainer
        ref={mapRef}
        bounds={initialBounds}
        boundsOptions={fitOptions}
        className="map"
        minZoom={6}
        maxZoom={14}
        zoomSnap={0.5}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          eventHandlers={{ tileerror: () => setTilesFailed(true), tileload: () => setTilesFailed(false) }}
        />

        {layers.coverage && (
          <GeoJSON
            data={coverage}
            interactive={false}
            style={{ color: '#2a78d6', weight: 1, opacity: 0.6, fillColor: '#2a78d6', fillOpacity: 0.28 }}
          />
        )}

        {layers.filteredOut &&
          filteredOut.map(({ town, reasons }) => (
            <CircleMarker
              key={town.geoid}
              center={[town.lat, town.lon]}
              radius={5}
              pathOptions={
                town.geoid === selectedGeoid
                  ? { color: '#1c1c1a', weight: 4, fillColor: '#ffffff', fillOpacity: 1 }
                  : { color: '#6b6b6b', weight: 1.5, fillColor: '#ffffff', fillOpacity: 0.7 }
              }
              eventHandlers={{ click: () => onSelect(town.geoid) }}
            >
              <Tooltip direction="top">
                <strong>{town.name}</strong>
                <ul>
                  {reasons.map(({ kind, text }) => (
                    <li key={kind}>{text}</li>
                  ))}
                </ul>
              </Tooltip>
            </CircleMarker>
          ))}

        {layers.served &&
          served.map(({ name, lat, lon }) => (
            // Not in the tab order: 122 stops would bury the ranked towns for keyboard users.
            <Marker key={name} position={[lat, lon]} icon={SERVED_PIN} keyboard={false}>
              <Tooltip direction="top">
                <strong>{name}</strong>
                <br />
                On IdeaTek&rsquo;s public service list
              </Tooltip>
            </Marker>
          ))}

        {layers.ranked && <RankedMarkers {...props} />}
      </MapContainer>

      {tilesFailed && (
        <p className="map-notice" role="status">
          Background map unavailable. Towns and coverage are still shown.
        </p>
      )}
    </div>
  )
}
