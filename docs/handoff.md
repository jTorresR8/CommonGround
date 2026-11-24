# Backend handoff

This branch adds the catalogs, database structure, search routes, and first version of matching. Friends and Dating discovery work through local scripts. The frontend and login still need to be connected.

## Start here

1. Follow [database.md](database.md) to create the database, run migrations 001–009 once, and import the catalogs.
2. Create your own `server/.env` using `server/.env.example`. Set your database connection, `PORT`, and `TMDB_READ_ACCESS_TOKEN`. Keep real credentials out of Git.
3. From the CommonGround folder, run `npm install --prefix server`, then `npm run dev --prefix server`. Use Node 20 or newer. If your Mac uses port 5000, set `PORT=5001`. Vite reads that port for its API proxy.
4. Import movie genres before individual movies. Import Legally Blonde (8835) and Mean Girls (10625) before running the fixture seed.

The database runs locally or on a hosted MariaDB server. GitHub holds the scripts and catalog files, not the running database.

## Get your own TMDB token

Each teammate using movie search or movie imports should configure their own token for local development.

1. Create an account or log in at [TMDB](https://www.themoviedb.org/).
2. Open [Settings > API](https://www.themoviedb.org/settings/api) in a desktop browser and complete the API registration form. Describe CommonGround as a college course project, answer the usage questions accurately, and review the terms before accepting them.
3. Once registered, copy the **API Read Access Token** from the API settings page. Our backend uses this long token, rather than the shorter API Key.
4. Add it to your local `server/.env`, replacing the placeholder below with your token. Do not include the word `Bearer`; the backend adds it.

```dotenv
TMDB_READ_ACCESS_TOKEN=PASTE_YOUR_READ_ACCESS_TOKEN_HERE
```

5. Save the file and restart the backend. If nodemon is running, enter `rs` in that terminal; otherwise start it again with `npm run dev --prefix server` from the CommonGround folder.
6. Open `http://localhost:5001/api/movies/search?q=Hereditary` (use your configured port). A `results` array confirms movie search works. If the backend logs TMDB status 401, check that you copied the full Read Access Token and restarted the server.

Keep the token in `server/.env`, which is ignored by Git. Leave `server/.env.example` token-free. Do not put it in frontend code or share screenshots containing it. Local catalog search and scoring saved records work without TMDB credentials; movie searches and imports require them.

Reference: [TMDB registration guide](https://developer.themoviedb.org/docs/getting-started) and [application authentication](https://developer.themoviedb.org/docs/authentication-application).

## Available endpoints

All routes below use GET. Replace the example port with your backend port. Searches return options; they do not save profile selections.

| Request | What it returns |
| --- | --- |
| `http://localhost:5001/api/health` | `{ "status": "ok", "db": "connected" }` when the database is reachable |
| `http://localhost:5001/api/interests/search?q=climbing` | `{ "results": [{ "id": "32", "slug": "activity-rock-climbing", "name": "Rock Climbing", "kind": "activity" }] }` |
| `http://localhost:5001/api/courses/search?q=CEN3031` | `{ "results": [...] }` with string IDs, institutionCode, courseCode, title, credits, and catalogYear |
| `http://localhost:5001/api/movies/search?q=Hereditary` | `{ "results": [...], "page": 1, "totalPages": 1 }` with source, externalId, title, releaseDate, overview, and genreIds |
| `http://localhost:5001/api/movies/genres` | `{ "genres": [{ "id": 27, "name": "Horror" }, ...] }` |

Database IDs vary between installs; use the IDs returned by search. Interest/course queries allow 1–100 trimmed characters; movie queries allow 1–200. Invalid queries return 400. Catalog database errors return 500. TMDB routes return 503 without a token, 502 on service failure, or 504 on timeout. Error responses use an `error` field. Local searches return up to 25 results; movie search currently retrieves page 1 only.

## Matching and tests

Run from the CommonGround folder:

```sh
node server/scripts/test-matching.js
node server/scripts/test-matching-v2.js
node server/scripts/test-matching-data.js
node server/scripts/test-eligibility.js
node server/scripts/test-discovery.js
node server/scripts/test-catalog-routes.js
```

These checks do not need a populated MariaDB database. For database examples, follow the import steps first, then:

```sh
node server/scripts/seed-discovery-fixtures.js
node server/scripts/test-discovery-exclusions.js
```

The seed prints the profile IDs for your database. Use those IDs in these examples:

```sh
node server/scripts/compare-profiles.js PROFILE_A_ID PROFILE_B_ID
node server/scripts/discover-profiles.js VIEWER_PROFILE_ID
node server/scripts/discover-profiles.js VIEWER_PROFILE_ID 90 activity-rock-climbing
```

Replace the uppercase placeholders. The last command means at least 90% OR explicitly shared Rock Climbing, while still enforcing hard filters. CLI overrides are temporary. Comparison prints a score; discovery also checks eligibility. Fixture logins are disabled. The exclusions test needs the original Alex/Sam fixtures and rolls back its temporary changes.

Use `server/services/discovery.js` for discovery and `matching-data.js` with `matching-v2.js` for scoring. `matching.js` is the older implementation kept for regression tests. See [matching.md](matching.md) for the formula, filter rules, and current limitations. Discovery callers must supply a consistent read-only database transaction, as the CLI does.

## What still needs connecting

- **Backend/auth:** Add authenticated endpoints to save/remove profile interests, update discovery settings, and retrieve matches. Verify profile ownership. Initialize user_details and profile_discovery_settings for new accounts/profiles. Never return other users' raw birth dates, coordinates, or private settings.
- **Frontend:** Connect search and profile selections, profile toggles, filters, the compatibility slider, interest overrides, and match cards. These controls need the save/discovery endpoints above.
- **Movie selection:** Search currently calls TMDB, and movie imports run through scripts. Move the import behavior into a reusable service so selecting a movie can save it, its genres, and the profile link. Do not create duplicates.
- **Unified search:** Combine local and provider results, label their types, and deduplicate by source/entity type/external ID. This is planned, not implemented.
- **Other modes/sources:** Study Buddy course/term/section discovery, actual organization recruiting, MusicBrainz, and other media providers still need implementation. Organization JSON and mappings are saved but not imported into organization tables.
- **Blocks/skips:** Discovery exclusions work. Authenticated action endpoints and frontend controls still need implementation; the default skip duration is undecided.
- **Catalog review/testing:** Review generated interest candidates, test connected user flows, and calibrate scores with team examples. The score is a heuristic, not a probability. Current discovery loads candidates and scores them in memory, so larger datasets will need optimization.
