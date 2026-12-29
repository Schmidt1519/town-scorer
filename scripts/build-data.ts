/**
 * Builds src/data/towns.json and src/data/coverage.json from the files in data-raw/.
 * Run with `npm run data`. Nothing is written unless every check at the bottom passes.
 */
import { createReadStream, existsSync } from 'node:fs'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { cellsToMultiPolygon, cellToLatLng } from 'h3-js'
import Papa from 'papaparse'
import { z } from 'zod'
import { nearest } from '../src/lib/geo.ts'
import {
  coverageFileSchema,
  townsFileSchema,
  type CandidateTown,
  type CoverageFile,
  type ServedPlace,
  type ServedTown,
  type TownsFile,
} from '../src/lib/schemas.ts'

const FCC_AS_OF = '2026-06-30'
const MIN_HOMES = 300
const ALREADY_SERVED_MILES = 1
// Over half of IdeaTek's hexagons hold fewer than 5 locations. A few scattered addresses are
// weak evidence of a network to extend, so distance ignores them. The map still shows them.
const MIN_LOCATIONS = 5
// Same precision the app shows, so a town reading "15.0 miles" always passes a 15-mile filter.
// Cherryvale is the live case: 15.008 miles from Parsons.
const MILES_DECIMALS = 1
// Exact match. Wave Wireless files separately and is left out on purpose: see ASSUMPTIONS.md.
const BRAND = 'IdeaTek'

const raw = (name: string) => new URL(`../data-raw/${name}`, import.meta.url)
const data = (name: string) => new URL(`../src/data/${name}`, import.meta.url)
const FIBER_FILE = raw('bdc_20_FibertothePremises_fixed_broadband_J26_22dec2026.csv')
const PLACE_FILE = raw('bdc_20_fixed_broadband_summary_by_geography_place_J26_22dec2026.csv')

const CENSUS_URL =
  'https://api.censusreporter.org/1.0/data/show/latest?table_ids=B01003,B19013,B25001,B28002&geo_ids=160%7C04000US20'
const TIGER_URL =
  'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer/4/query?where=STATE%3D%2720%27&outFields=GEOID,BASENAME,CENTLAT,CENTLON&returnGeometry=false&f=json'
// Unincorporated places aren't in the Census town file, so their coordinates come from the USGS.
const gnisUrl = (names: string[]) => {
  const list = names.map((name) => `'${name.replaceAll("'", "''")}'`).join(',')
  const query = new URLSearchParams({
    where: `state_alpha='KS' AND gaz_name IN (${list})`,
    outFields: 'gaz_name,county_name',
    outSR: '4326',
    f: 'json',
  })
  return `https://carto.nationalmap.gov/arcgis/rest/services/geonames/MapServer/3/query?${query}`
}

const round = (value: number, places: number) => Number(value.toFixed(places))

// ---------- Input shapes ----------

const estimate = z.number().nullable()
const censusSchema = z.object({
  release: z.object({ name: z.string(), years: z.string() }),
  data: z.record(
    z.string(),
    z.object({
      B01003: z.object({ estimate: z.object({ B01003001: estimate }) }),
      B19013: z.object({ estimate: z.object({ B19013001: estimate }) }),
      B25001: z.object({ estimate: z.object({ B25001001: estimate }) }),
      B28002: z.object({ estimate: z.object({ B28002001: estimate, B28002007: estimate }) }),
    }),
  ),
})

// Coordinates arrive as text such as "+37.2652758".
const coordinate = z.string().regex(/^[+-]\d+\.\d+$/).transform(Number)
const tigerSchema = z.object({
  features: z.array(
    z.object({
      attributes: z.object({
        GEOID: z.string().length(7),
        BASENAME: z.string(),
        CENTLAT: coordinate,
        CENTLON: coordinate,
      }),
    }),
  ),
})

const servedListSchema = z.object({ towns: z.array(z.string()), unincorporated: z.array(z.string()) })
const gnisSchema = z.object({
  features: z.array(
    z.object({
      attributes: z.object({ gaz_name: z.string() }),
      geometry: z.object({ points: z.array(z.tuple([z.number(), z.number()])).length(1) }),
    }),
  ),
})
const firstPassSchema = z.object({
  towns: z.array(z.object({ geoid: z.string(), name: z.string(), fiberPctRange: z.string().nullable() })),
})

const placeRowSchema = z.object({
  geography_id: z.string().length(7),
  total_units: z.string().regex(/^\d+$/).transform(Number),
  speed_100_20: z.string().regex(/^[\d.]+$/).transform(Number),
})
const fiberRowSchema = z.object({
  technology: z.literal('50'),
  h3_res8_id: z.string().regex(/^88[0-9a-f]{13}$/),
})

// ---------- Reading ----------

async function readJson(file: URL): Promise<unknown> {
  return JSON.parse(await readFile(file, 'utf8'))
}

/** Uses the copy in data-raw/, downloading it only when missing, so reruns give the same answer. */
async function readOrDownload(name: string, url: string): Promise<unknown> {
  if (!existsSync(raw(name))) {
    console.log(`Downloading ${name}`)
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${name}: download failed with status ${response.status}`)
    await writeFile(raw(name), await response.text())
  }
  return readJson(raw(name))
}

/** Streams a CSV one row at a time: the fiber file is 140 MB and need not fit in memory. */
function eachRow(
  file: URL,
  requiredColumns: string[],
  onRow: (row: Record<string, string>) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const input = createReadStream(file, 'utf8')
    input.on('error', reject)
    let columnsChecked = false
    Papa.parse<Record<string, string>>(input, {
      header: true,
      skipEmptyLines: true,
      step: ({ data: row, errors }, parser) => {
        try {
          if (errors.length > 0) throw new Error(`${file.pathname}: ${errors[0].message}`)
          if (!columnsChecked) {
            const missing = requiredColumns.filter((column) => !(column in row))
            if (missing.length > 0) throw new Error(`${file.pathname}: missing columns ${missing.join(', ')}`)
            columnsChecked = true
          }
          onRow(row)
        } catch (error) {
          reject(error)
          parser.abort()
        }
      },
      complete: () => resolve(),
      error: reject,
    })
  })
}

interface PlaceFacts {
  units: number
  fiber: number | null
  cable: number | null
}

async function readPlaces(): Promise<Map<string, PlaceFacts>> {
  const places = new Map<string, PlaceFacts>()
  const columns = ['area_data_type', 'geography_id', 'total_units', 'biz_res', 'technology', 'speed_100_20']
  await eachRow(PLACE_FILE, columns, (row) => {
    if (row.area_data_type !== 'Total' || row.biz_res !== 'R') return
    if (row.technology !== 'Fiber' && row.technology !== 'Cable') return
    const { geography_id, total_units, speed_100_20 } = placeRowSchema.parse(row)
    const place = places.get(geography_id) ?? { units: total_units, fiber: null, cable: null }
    if (row.technology === 'Fiber') place.fiber = speed_100_20
    else place.cable = speed_100_20
    places.set(geography_id, place)
  })
  return places
}

/** Number of reported IdeaTek locations in each hexagon. */
async function readCoverage(): Promise<Map<string, number>> {
  const locationsByHexagon = new Map<string, number>()
  await eachRow(FIBER_FILE, ['brand_name', 'technology', 'h3_res8_id'], (row) => {
    if (row.brand_name !== BRAND) return
    const { h3_res8_id } = fiberRowSchema.parse(row)
    locationsByHexagon.set(h3_res8_id, (locationsByHexagon.get(h3_res8_id) ?? 0) + 1)
  })
  return locationsByHexagon
}

// ---------- Building ----------

const census = censusSchema.parse(await readOrDownload('census-reporter.json', CENSUS_URL))
const tiger = tigerSchema.parse(await readOrDownload('tigerweb.json', TIGER_URL))
const servedList = servedListSchema.parse(await readJson(data('served-towns.json')))
const servedNames = new Set(servedList.towns)
const gnis = gnisSchema.parse(await readOrDownload('usgs-places.json', gnisUrl(servedList.unincorporated)))
const firstPass = firstPassSchema.parse(await readJson(data('first-pass.json')))
const places = await readPlaces()
const locationsByHexagon = await readCoverage()

const hexagons = [...locationsByHexagon].map(([id, locations]) => {
  const [lat, lon] = cellToLatLng(id)
  return { lat, lon, locations }
})
const denseHexagons = hexagons.filter((hexagon) => hexagon.locations >= MIN_LOCATIONS)

const allTowns: ServedTown[] = tiger.features.map(({ attributes: a }) => ({
  geoid: a.GEOID,
  name: a.BASENAME,
  lat: a.CENTLAT,
  lon: a.CENTLON,
}))
const served = allTowns.filter((town) => servedNames.has(town.name))
const servedUnincorporated: ServedPlace[] = gnis.features
  .map(({ attributes, geometry }) => {
    const [lon, lat] = geometry.points[0]
    return { name: attributes.gaz_name, lat: round(lat, 5), lon: round(lon, 5) }
  })
  .sort((a, b) => a.name.localeCompare(b.name))

const candidates: CandidateTown[] = []
for (const town of allTowns) {
  if (servedNames.has(town.name)) continue
  const facts = census.data[`16000US${town.geoid}`]
  if (!facts) throw new Error(`${town.name} (${town.geoid}) is missing from the Census file`)
  const homes = facts.B25001.estimate.B25001001
  if (homes === null) throw new Error(`${town.name} has no housing count, so the size cutoff can't be applied`)
  if (homes < MIN_HOMES) continue

  const place = places.get(town.geoid)
  const toServed = nearest(town, served)
  const toAnyHexagon = nearest(town, hexagons)
  const toDenseHexagon = nearest(town, denseHexagons)
  if (!toServed) throw new Error('No served towns to measure to')

  candidates.push({
    ...town,
    population: facts.B01003.estimate.B01003001,
    homes,
    medianIncome: facts.B19013.estimate.B19013001,
    households: facts.B28002.estimate.B28002001,
    wiredHouseholds: facts.B28002.estimate.B28002007,
    fccUnits: place?.units ?? null,
    fiberShare: place?.fiber ?? null,
    cableShare: place?.cable ?? null,
    milesToCoverage: toDenseHexagon ? round(toDenseHexagon.miles, MILES_DECIMALS) : null,
    milesToServedTown: round(toServed.miles, MILES_DECIMALS),
    nearestServedTown: toServed.point.name,
    mayAlreadyServe: toAnyHexagon !== null && toAnyHexagon.miles <= ALREADY_SERVED_MILES,
  })
}
candidates.sort((a, b) => a.name.localeCompare(b.name))

const townsFile: TownsFile = {
  censusRelease: `${census.release.name} (${census.release.years})`,
  fccAsOf: FCC_AS_OF,
  minHomes: MIN_HOMES,
  minLocations: MIN_LOCATIONS,
  served,
  servedUnincorporated,
  candidates,
}

// `true` asks h3-js for GeoJSON order, [longitude, latitude]. Four decimals is about 11 meters.
const shapes = cellsToMultiPolygon([...locationsByHexagon.keys()], true)
const coverageFile: CoverageFile = {
  type: 'Feature',
  properties: {
    source: 'FCC Broadband Data Collection, Kansas, Fiber to the Premises',
    asOf: FCC_AS_OF,
    brand: BRAND,
    hexagons: hexagons.length,
    locations: hexagons.reduce((sum, hexagon) => sum + hexagon.locations, 0),
  },
  geometry: {
    type: 'MultiPolygon',
    coordinates: shapes.map((polygon) =>
      polygon.map((ring) => ring.map(([lon, lat]): [number, number] => [round(lon, 4), round(lat, 4)])),
    ),
  },
}

// ---------- Checks ----------
// Expected values are for the June 2026 FCC files and the 2020-2024 Census survey.
// Newer downloads should trip these: review the change, then update the numbers.

const failures: string[] = []
function check(label: string, actual: number | undefined | null, expected: number, tolerance = 0) {
  const ok = actual !== undefined && actual !== null && Math.abs(actual - expected) <= tolerance
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${actual} (expected ${expected})`)
  if (!ok) failures.push(label)
}
const milesFor = (name: string) => candidates.find((town) => town.name === name)?.milesToCoverage

check('incorporated towns', allTowns.length, 626)
check('served towns matched by name', served.length, servedNames.size)
check('unincorporated served places found', servedUnincorporated.length, servedList.unincorporated.length)
check('of those, different names', new Set(servedUnincorporated.map((p) => p.name)).size, servedList.unincorporated.length)
check('candidate towns', candidates.length, 192)
check('within 15 miles of a served town', candidates.filter((t) => t.milesToServedTown <= 15).length, 25)
check('hexagons with reported IdeaTek fiber', hexagons.length, 4786)
check('Silver Lake miles to coverage', milesFor('Silver Lake'), 9.2, 0.05)
check('Peabody miles to coverage', milesFor('Peabody'), 8.8, 0.05)
check('Auburn miles to coverage', milesFor('Auburn'), 6.9, 0.05)

// The first-pass ranges were read off charts, so a mismatch is reported but the FCC file wins.
for (const { geoid, name, fiberPctRange } of firstPass.towns) {
  const fiberShare = candidates.find((town) => town.geoid === geoid)?.fiberShare
  if (fiberShare === undefined || fiberShare === null) {
    failures.push(`${name} has no fiber share`)
    continue
  }
  if (fiberPctRange === null) continue
  const [low, high = low] = fiberPctRange.split('-').map(Number)
  const percent = fiberShare * 100
  if (percent < low || percent > high) {
    console.log(`note ${name}: FCC file says ${percent.toFixed(2)}% fiber, first pass read ${fiberPctRange}%`)
  }
}

if (failures.length > 0) {
  console.error(`\nNothing written. Failed: ${failures.join('; ')}`)
  process.exit(1)
}

await writeFile(data('towns.json'), `${JSON.stringify(townsFileSchema.parse(townsFile), null, 1)}\n`)
await writeFile(data('coverage.json'), `${JSON.stringify(coverageFileSchema.parse(coverageFile))}\n`)
for (const name of ['towns.json', 'coverage.json']) {
  console.log(`Wrote src/data/${name}, ${Math.round((await stat(data(name))).size / 1024)} KB`)
}
