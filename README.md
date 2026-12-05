# Sado Tracker 2026

A live tracker for supporters following friends in the
[Sado International Triathlon](https://www.scsf.jp/triathlon/). The official
timing site publishes raw checkpoint times; this reads them and answers the
questions a supporter actually has: where is my friend right now, how are they
doing against their division and age group, and when will they finish.

Race day: 6 September 2026. Type A starts at 06:00 JST, Type B at 07:30.

Live at [sado-tracker-2026.teraren.com](https://sado-tracker-2026.teraren.com/).

## What it shows

- **Bookmarks** — follow athletes by bib or name. Bookmarks live in the
  browser only; nothing about who a person follows leaves their device.
  Each card separates what the timing system measured from what the app
  estimated: recorded splits and ranks on one side, position on the course and
  predicted finish on the other.
- **In-page notifications** — a bell counts checkpoint passes the reader has
  not seen. Unread is tracked per checkpoint, not by timestamp, so a pass that
  the timing site publishes late still counts as new.
- **Leaderboard** — the front of each division, ordered by how far along the
  course each athlete is, since ranks taken at different checkpoints are not
  comparable.
- **Athlete detail** — discipline table, every timing point on the course
  whether reached or not, prediction with a collapsible explanation of how it
  was computed and how accurate the method has been,
  the athlete's place among age-group rivals on a course strip, rank
  progression, every split, and results from past years matched by name.
- **Division rankings** — swim, bike, run and total, filterable by age group,
  with differences relative to a chosen athlete.
- **Field map** — every athlete's estimated position across the course,
  ordered by how far along they are.
- **Weather** — Open-Meteo forecast for the finish area and the latest JMA
  AMeDAS observation from Aikawa on Sado.
- **Help** — where the data comes from, what a rank's denominator means, how
  far the prediction can be trusted, and where to report a problem.

## How the numbers are produced

The timing site exposes a CSV export holding every athlete in every division,
so no page scraping is needed. The server downloads it once a minute, decodes
it (Shift_JIS through the 2026 race, UTF-8 since December 2026; the site has
also answered HTTP 500 with the full export since then, so the body decides),
merges each timing column with the millisecond column that follows
it, and recomputes the whole field. Pages poll a small endpoint and refetch
only when the update time changes, so nothing reloads under the reader.

Correctness is checked against the source rather than asserted:

- Every finisher's `FINISH − START` must reproduce the published 総合記録.
  3,820 rows from 2023 to 2025 match exactly, which is what fixes the
  rounding rule as truncation.
- Ranks always carry the size of the population they were taken against, and
  that population is the exact set of athletes measured at the same checkpoint.

**Position** advances from the last recorded checkpoint at the athlete's own
recent speed, falls back to the live field median, then a historical median.
It is capped just short of the next timing point, because passing it would
have produced a record.

**Finish prediction** finds the twenty past finishers whose pace pattern at the
same checkpoint most resembles the athlete and adds the median of what they
had left to run, reporting the quartile range. A backtest predicts a held-out
year from the others; the resulting median error is shown to the reader, since
a prediction from the bike is worth much less than one from 30 km into the run.

| Checkpoint | Median error | Within 25 min |
|---|---|---|
| A 住吉 (bike 100 km) | 26 min | 49 % |
| A ランS (run start) | 24 min | 52 % |
| A ラン20km | 9 min | 92 % |
| A ラン34km | 3 min | 100 % |
| B ランS (run start) | 24 min | 54 % |
| B ラン14km | 3 min | 100 % |

Distances are configured per year and per division. The 2025 B swim was
shortened to 1.35 km, so for the B division the swim enters the prediction as
a within-year percentile rather than an absolute pace.

## How we know it works

Correctness is measured, not asserted. This is the evidence behind the numbers
on screen, as of v1.0.0.

**Checked against the timing site.** Every finisher's `FINISH − START` must
reproduce the published 総合記録: 3,820 of 3,820 rows from 2023 to 2025 match
to the second (`tests/integration/reference.test.ts`). The parser is run over
every real export from 2022 to 2026, and each year has to yield the expected
divisions and a unique bib per athlete.

**Tested on every push.** 467 unit and integration tests in 43 files cover the
parser, the year configs, ranking, positions, prediction, formatting, the API
contract and the components. Twelve Playwright journeys drive the built app in
replay mode against an anonymised copy of the 2025 race: adding a friend,
notifications, refreshing in place, the athlete page with ranks, splits and a
prediction, paging through standings, the map, and search. CI also runs Biome,
`tsc --strict`, knip for dead code, and the production build.

**Coverage, with a ratchet.** Measured over all of `src/` except the Next.js
route shells (v8 provider):

| | Covered |
|---|---|
| Statements | 83.97 % (2,421 / 2,883) |
| Branches | 71.01 % (1,541 / 2,170) |
| Functions | 81.80 % (589 / 720) |
| Lines | 86.78 % (2,122 / 2,445) |

CI fails below 82 / 68 / 80 / 85. The thresholds only move up.

**Predictions, measured after the fact.** Beyond the backtest above, the 2026
race was scored once it had finished: each prediction was recomputed with the
later checkpoints hidden, exactly as it was shown live, and compared with the
athlete's actual finish.

| Checkpoint | n | Median error (signed) | Median abs error | Within 25 min | Actual inside p25–p75 |
|---|---|---|---|---|---|
| A 住吉 (bike 100 km) | 812 | +5 min | 27 min | 47 % | 39 % |
| A ランS (run start) | 813 | +8 min | 26 min | 49 % | 36 % |
| A ラン20km | 813 | −6 min | 10 min | 89 % | 36 % |
| A ラン39km | 811 | 0 min | 0 min | 100 % | 46 % |
| B 住吉 (bike 18 km) | 665 | +28 min | 33 min | 39 % | 36 % |
| B ランS (run start) | 665 | +9 min | 17 min | 69 % | 45 % |
| B ラン10km | 665 | +2 min | 5 min | 100 % | 44 % |
| B ラン19km | 665 | 0 min | 0 min | 100 % | 42 % |

A positive error means the prediction was late. The bike-stage figures match
the backtest; the B 住吉 bias comes from the 2026 swim being shortened to
1.0 km, which sent athletes onto the bike fresher than any past finisher.
The quartile range is slightly too narrow: it should hold half of the actual
finishes and holds about four in ten.

**In production.** The tracker served about 1,000 supporters on race day,
6 September 2026, from a single container, and every deployment since has
been checked against the live page.

## Running it

Tool versions come from `mise.toml` (Node 24, Bun 1.4).

```sh
mise install
bun install
mise run replay     # replay the finished 2025 race at 60x on :3111
mise run dev        # follow the live 2026 feed
mise run test
mise run accuracy   # print the prediction backtest table
```

Replay mode reveals a past race gradually, which is how the live code paths
are exercised before race day.

### Showing it to someone else

Use a production build, not `mise run dev`. The dev server refuses to serve
its own client bundle to any host it does not recognise, so opening it through
a LAN address or a Tailscale name returns HTML that never hydrates and looks
like a broken page.

```sh
mise run serve-replay   # builds, then serves on 0.0.0.0:3111
```

Over Tailscale, `tailscale serve --bg --https=443 http://127.0.0.1:3111`
publishes it at `https://<host>.<tailnet>.ts.net/` for the tailnet only.

### Environment

| Variable | Meaning |
|---|---|
| `RACE_YEAR` | Race to display, default 2026 |
| `DATA_DIR` | Where past exports are cached, default `.data`. Mount a volume here in production, or every start downloads the past races again |
| `HISTORY_DOWNLOAD` | `off` to use only the past races already on disk, never downloading a missing year |
| `POLL_INTERVAL_MS` | How often the field is recomputed, default 60000 |
| `FETCH_FROM_HOUR` | First hour of race day the timing site is asked, default 7 |
| `FETCH_TO_HOUR` | Hour it stops, exclusive, default 23 |
| `FETCH_WINDOW` | `off` to poll around the clock |
| `REFRESH_TOKEN` | Bearer token for `POST /api/refresh`. Required in production; the endpoint refuses without it |
| `NEXT_PUBLIC_GA_ID` | GA4 measurement id, e.g. `G-XXXXXXXXXX`. Analytics is off when unset |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for Open Graph tags, default the production domain |
| `REPLAY_START` | Virtual start time; set to enable replay mode |
| `REPLAY_SPEED` | Replay multiplier, default 60 |
| `REPLAY_HOURS` | Race hours covered before looping, default 14 |

Production runs with `RACE_YEAR`, `TZ`, `DATA_DIR` and `REFRESH_TOKEN` only.
Setting any `REPLAY_*` variable switches the server to a past race, so they
must be absent on race day.

`NEXT_PUBLIC_GA_ID` is read at build time, not at run time, so it has to be a
build variable wherever this is deployed. Setting it after a build has no
effect until the next one.

The timing site is only asked between the hours set by `FETCH_FROM_HOUR` and
`FETCH_TO_HOUR` (Tokyo time, defaulting to 07:00 and 23:00) and only on the race
date itself: outside that the file cannot have changed, and polling it is load
on someone else's server for nothing. Set `FETCH_FROM_HOUR` to the hour the
first wave actually goes off; in 2026 that was 06. A start-up always fetches
once whatever the hour, so a server brought up the night before still serves the
entry list.

`POST /api/refresh` fetches on demand, ignoring those hours. It takes the
`REFRESH_TOKEN` as `Authorization: Bearer <token>`. In production the
endpoint refuses to run until the token is set, so a public host can never be
made to fetch by a stranger; in development, with no token, it is open.

The past races are downloaded on the first start and kept under `DATA_DIR`.
That directory has to survive a redeploy, or every container start depends on
the timing site being up; `GET /api/race` reports the years actually loaded
in `historyYears`, so an empty list there means the model has nothing to
predict from.

### Deploying

Production is a Dockerfile build on Coolify. A push to `main` deploys it: the
repository has a push webhook pointing at Coolify's GitHub webhook endpoint,
and the application has auto deploy switched on. A build takes about three
minutes, and the switch-over is rolling, so for a minute or two after it
finishes two containers answer in turn and a page load may still show the old
build. CI runs alongside, not in front, so a red run does not stop a deploy.

## Data

Timing data comes from [systemway.jp](https://systemway.jp/26sado?di=1).
Test fixtures are anonymized copies of the real exports: every timestamp is
preserved, names and bibs are replaced, so no athlete's name enters this
repository. To rebuild them after a race:

```sh
mise run fetch-history          # real exports into .data/history, never committed
mise run make-fixtures          # anonymized UTF-8 copies in tests/fixtures/*.utf8.csv
for y in 2023 2024 2025; do     # the app reads Shift_JIS, as the timing site serves it
  iconv -f UTF-8 -t CP932 "tests/fixtures/history-$y.utf8.csv" > "tests/fixtures/history-$y.csv"
done
bun run make-test-csv           # the hand-made 2026 sample, converted the same way
iconv -f UTF-8 -t CP932 tests/fixtures/sample-2026.utf8.csv > tests/fixtures/sample-2026.csv
rm tests/fixtures/*.utf8.csv
```

Powered by [AI TRI+](https://ai-triathlon-result.teraren.com/).

## Licence

Copyright (c) 2026 Yuki Matsukura. All rights reserved. See [LICENSE](LICENSE).

The source is published to be read and audited, not to be reused: publication
is not a grant of licence. Forking to open a pull request here is welcome, and
a contribution offered that way is offered under the same terms. For any other
use, [ask](https://github.com/matsubo/sado-tracker-2026/issues).
