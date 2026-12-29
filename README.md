# Town Expansion Scorer

Which Kansas towns should a fiber provider look at next, and why? This map ranks candidate towns using public data and shows the working behind every score.

**Unofficial demo built from public information. Not affiliated with IdeaTek.** The scoring ranges and weights are one person's judgment, and costs are rough estimates.

![The map with six ranked towns. Silver Lake is selected, and a panel shows how its score adds up.](docs/screenshot.png)

## What it shows

With the default settings, six towns are within 15 miles of reported IdeaTek service and have fiber available to under half their homes. Silver Lake scores highest, at 58 of 100.

- **Map:** candidate towns numbered by rank, the towns on IdeaTek's public service list, and the areas where it reports fiber service
- **Ranked list:** everything the map does, for keyboards and small screens
- **Filters:** distance and existing fiber, both adjustable. Every town left out shows its reason
- **Weights:** four sliders that always add to 100%
- **Detail panel:** each factor's value, points and weight, the cost estimate, the caveats, and a short case for and against

## How a town is scored

Each factor earns 0 to 100 points on a fixed range, so a town's score doesn't move when a filter changes.

| Factor | 0 points | 100 points | Default weight |
|---|---|---|---|
| Homes | 300 | 1,500 | 35% |
| Estimated cost per home | $6,000 | $2,000 | 35% |
| Homes without a wired internet subscription | 10% | 50% | 20% |
| Median household income | $40,000 | $90,000 | 10% |

Cost per home is $3,000,000 / 1,900 (a published figure for one Kansas build), plus $18 a foot for a straight line to the town, shared across its homes.

If a value is missing, the app shows "unknown", leaves that factor out and reweights the rest. It never counts as zero.

## What it can't tell you

- Coverage is what the provider reported to the FCC as of June 30, 2026. Newer builds won't appear.
- It shows where service is reported, not where cable runs. Real cost depends on actual routes, which aren't public.
- Distance runs to the nearest area with 5 or more reported locations. Smaller areas may be closer.
- "Without a wired subscription" doesn't mean unserved. Cable is available to most homes in all six ranked towns.
- Census figures for small towns have wide margins of error.

## The AI briefs

Nine towns have a short case for and against, drafted by Claude ahead of time. The site makes no AI calls and holds no API key.

1. A script sends one town's figures and caveats, and nothing else.
2. It rejects any brief with a number that wasn't in the input.
3. A person reads each brief. A test fails until every one is marked as reviewed.
4. If a town's data changes later, the app says its brief is out of date instead of showing it.

The number check has limits. An early brief used a real distance with a misleading label, and only a comparison with the source data caught it. That story and others are in [docs/AI_NOTES.md](docs/AI_NOTES.md).

## Run it

Built and tested with Node 24.

```
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run lint` | Checks code style |
| `npm run build` | Type checks and builds the site |
| `npm run data` | Rebuilds the data files. Needs the FCC downloads in `data-raw/` |
| `npm run briefs` | Writes missing or outdated briefs. Needs an `ANTHROPIC_API_KEY` |

The data and briefs are already in the repo, so the last two are optional.

## How it's built

Vite, React and TypeScript, with Leaflet for the map and Zod to check every data file. There is no backend. The scoring, filter and brief rules are plain tested functions in `src/lib/`, and the components only display the results.

- [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md): each judgment call, and why
- [docs/SPEC.md](docs/SPEC.md): the original plan

## Data sources

- [FCC National Broadband Map](https://broadbandmap.fcc.gov/data-download/nationwide-data): fiber and cable availability, as of June 30, 2026
- US Census Bureau, through [Census Reporter](https://censusreporter.org) and TIGERweb: homes, income, subscriptions and town locations
- USGS place names: locations of unincorporated towns
- IdeaTek's public list of service areas
- Map tiles from [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
