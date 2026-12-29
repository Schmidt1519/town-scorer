# Spec: Town Expansion Scorer (about 5 hours, map first)

Question it answers: which towns should a fiber provider look at next, and why?

The map is the main screen. A viewer should understand the answer from it within ten seconds.

## Before the clock starts
Put these in `data-raw/` (git-ignored: the fiber file may be large).

From https://broadbandmap.fcc.gov/data-download/nationwide-data
1. Summary panel: Fixed Broadband Summary by Geography Type, **Census Place, Kansas**
2. State panel: **Kansas, Fixed Broadband Availability Data, Fiber to the Premises**

From https://www.kansascommerce.gov/officeofbroadbanddevelopment/route-maps-and-planning-files/
3. The Freestate planning map (`Final186.zip`, contains the KMZ)

Also create a Claude API key with a low spending limit and put it in `.env.local` as `ANTHROPIC_API_KEY`.

## Build order
| Time | Slice | Done when |
|---|---|---|
| 0:00-0:15 | Plan mode | Plan approved |
| 0:15-1:15 | Data scripts: towns, fiber share, reported coverage | `towns.json` passes the checks; `coverage.json` written |
| 1:15-1:45 | Scoring functions and tests | Tests pass |
| 1:45-3:00 | Map: coverage, served towns, ranked towns, tooltip, click | Hover and click work on real data |
| 3:00-3:40 | Ranked list beside the map, filters | List and map always agree |
| 3:40-4:10 | Detail panel, weight sliders | Every score can be explained on screen |
| 4:10-4:40 | AI briefs | Reviewed briefs show in the panel |
| 4:40-5:00 | Click through, fix, commit | No known wrong numbers |

The state route layer goes in whenever a slice finishes early. **If the map isn't working by 3:15,** skip the route layer and sliders. Never cut the detail panel or the caveats.

## The map
| Layer | Source | Label it exactly |
|---|---|---|
| Reported coverage: shaded hexagons | FCC fiber file | "Where IdeaTek reports fiber service (FCC, June 2026)" |
| Served towns: small neutral dots | `src/data/served-towns.json` | "Towns on IdeaTek's public service list" |
| Ranked towns: numbered markers, color and size by score | Our scoring | "Candidate towns" |
| Filtered-out towns: faint, off by default | Our scoring | "Filtered out: already has fiber, or too far" |
| State network routes: lines, off by default | Freestate KMZ | "Freestate network planning map, August 2024. Existing route owned by IdeaTek shown solid; planned routes dashed" |

**There is no public map of all of IdeaTek's fiber lines that I could find.** Coverage shows where service is reported, not where cable runs. The only routes we can draw are on the state planning map. Never call the coverage layer "routes" or "fiber lines".

- **Hover:** town, rank, score, homes, share with fiber, estimated cost per home
- **Click a marker or a list row:** both highlight, the map pans, the detail panel opens
- Color is never the only signal: markers carry their rank number
- The list does everything the map does, for keyboard users and small screens
- OpenStreetMap tiles with attribution. If tiles fail to load, all our layers still draw
- Layer switcher and a short legend

## Other must-haves
1. Ranked list beside the map
2. Filters: existing fiber (hide towns at or above 50%) and distance (15 miles), both adjustable. Filtered-out towns show their reason
3. Four weight sliders, always normalized to 100%
4. Detail panel: each factor's raw value, points and weight, cost estimate, caveats, AI brief

## Data
`npm run data` builds everything in `src/data/`. Commit the results. The app makes no data calls when it runs.

| Data | Where |
|---|---|
| Census | https://api.censusreporter.org/1.0/data/show/latest?table_ids=B01003,B19013,B25001,B28002&geo_ids=160%7C04000US20 |
| Coordinates | https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer/4/query?where=STATE%3D%2720%27&outFields=GEOID,BASENAME,CENTLAT,CENTLON&returnGeometry=false&f=json |

- Include every Kansas town with 300+ housing units that is not on the served list. Join on GEOID; Census Reporter keys are `16000US` + the 7-digit GEOID.
- Population `B01003001`, median income `B19013001`, housing units `B25001001`, households `B28002001`, households with cable, fiber or DSL `B28002007`.

**FCC place file** (share of homes with fiber). Expected columns, from the FCC's June 2024 specification: `area_data_type`, `geography_id`, `geography_desc`, `total_units`, `biz_res`, `technology`, `speed_100_20`. Use area_data_type Total, biz_res R, technology Fiber. Speed values are fractions from 0 to 1.

**FCC fiber file** (reported coverage). Expected columns: `provider_id`, `brand_name`, `location_id`, `technology` (50 = fiber), `h3_res8_id`, `block_geoid`.
- Stream it; don't load it all into memory.
- Keep rows where the brand is IdeaTek, collect the unique `h3_res8_id` values, and turn them into merged shapes with h3-js. Save only the shapes.
- List every brand name that could be a company IdeaTek acquired (Velocity, Epic Touch, Wave Wireless) and ask me before including any.

Confirm the real columns in both files before coding. The specification I used is from 2024.

## Calculations
- Unwired share = 1 - B28002007 / B28002001
- Distance = straight line from town center to the center of the nearest hexagon with reported IdeaTek fiber, in miles
- A town with reported IdeaTek fiber within 1 mile of its center is flagged "IdeaTek may already serve this town" and left out of the ranking
- Cost per home = $3,000,000 / 1,900 + (distance x 5,280 x $18) / housing units

Each factor scores 0 to 100 on a fixed range, clamped at the ends:

| Factor | 0 points | 100 points | Default weight |
|---|---|---|---|
| Homes | 300 | 1,500 | 35% |
| Cost per home | $6,000 | $2,000 | 35% |
| Unwired share | 10% | 50% | 20% |
| Median income | $40,000 | $90,000 | 10% |

If a value is missing, show "unknown", leave that factor out, and reweight the rest.

## Decisions already made: tell me if one looks wrong
- **Fixed ranges, not relative ones,** so a town's score doesn't move when a filter changes.
- **Distance is shown but not scored.** It already drives cost, so scoring both would count it twice.
- **Income is a small plus,** for ability to pay. It could also signal less need, so its weight is low.
- **Distance runs to reported coverage, not to the nearest town on the list.** It is closer to the truth, but still not a real cable route.
- The ranges and weights are my judgment, not industry standards. The app must say so.

Copy these into `docs/ASSUMPTIONS.md`.

## Checks
`src/data/first-pass.json` holds results worked out by hand on December 23.
These used distance to the nearest served TOWN, so feed that file's own numbers into the scoring functions as a unit test. The finished app will differ, because it measures to reported coverage.
- As a pipeline check, distance to the nearest served town should give 25 towns within 15 miles, before the fiber filter
- Four show no residential fiber. Expected cost and default score:

| Town | Cost per home | Score |
|---|---|---|
| Silver Lake | $2,773 | 57 |
| Peabody | $3,094 | 50 |
| Auburn | $3,711 | 39 |
| Meriden | $5,411 | 29 |

- Allow about 2% on cost and 2 points on score, because these used rounded inputs.
- Fiber ranges in that file were read off charts. If the FCC file disagrees, the file wins: tell me which towns changed.

## Caveats to show in the app
- Coverage is what the provider reported to the FCC as of June 30, 2026. Newer builds won't appear.
- Real cost depends on actual fiber routes, which aren't public.
- Census figures for small towns have wide margins of error.
- Silver Lake and Auburn are in Shawnee County, where a state grant already funds 336 unnamed locations.

## AI briefs
A short case for and against each town, about 120 words, shown in the detail panel.
- `npm run briefs` runs on my computer, calls the Claude API for each ranked town, and saves `src/data/briefs.json`. The site ships only the text: no key exposed, no cost per visitor, nothing to fail live.
- Send only that town's computed numbers and caveats. Use nothing else, state what is unknown, and end with one question to check on the ground.
- An automated test fails if a brief contains a number that isn't in its input.
- I read every brief before committing. Label them "Drafted by Claude from the data shown, reviewed by Leighton".
- Briefs describe the town's facts and cost, not its rank or score, because those change with the sliders.
- Save the inputs with each brief. If the data changes, mark the brief out of date instead of showing it.
- Check Anthropic's current docs for the SDK and model name. No key yet? Hide the brief section and carry on.

## Later, not in this build
Live AI questions, margins of error, aerial cost option, competitor coverage layer
