# Database setup and test fixtures

The database runs in MariaDB, not on GitHub. Git stores the schema scripts and
catalog inputs so each teammate can recreate their local database.

## Schema

Connect using a MariaDB administrator account. Create the database:

```sql
CREATE DATABASE commonground CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE commonground;
```

From a MariaDB session started in the repository root, run migrations in order:

```sql
SOURCE server/db/migrations/001_create_users.sql;
SOURCE server/db/migrations/002_create_profiles.sql;
SOURCE server/db/migrations/003_create_interests.sql;
SOURCE server/db/migrations/004_create_interest_relationships.sql;
SOURCE server/db/migrations/005_create_interest_sources.sql;
SOURCE server/db/migrations/006_create_profile_interests.sql;
SOURCE server/db/migrations/007_create_courses.sql;
SOURCE server/db/migrations/008_create_discovery_settings.sql;
SOURCE server/db/migrations/009_create_discovery_exclusions.sql;
```

For the devcontainer, use its existing `commonground_dev` database instead.
Migrations are **one-time**, ordered scripts, not an automatic migration runner.
Do not rerun them against an initialized database. DDL is not transactionally
rolled back by these scripts. If an error occurs, inspect it before continuing.

Create a dedicated local app user. Replace the password placeholder before running:

```sql
CREATE USER 'commonground_app'@'127.0.0.1' IDENTIFIED BY 'choose-a-local-password';
GRANT SELECT, INSERT, UPDATE, DELETE ON commonground.*
TO 'commonground_app'@'127.0.0.1';
```

Use these credentials in the ignored `server/.env`. App credentials do not need
permission to create tables. Future registration/profile creation must initialize
`user_details` and `profile_discovery_settings`; migration 008 only backfills
profiles that already exist when it runs.

## Catalog import

From the repository root, in a regular shell (not the MariaDB monitor):

```sh
node server/scripts/import-courses.js
node server/scripts/import-general-interests.js
```

The supplied course snapshot contains 5,076 courses. The general catalog has 564
entries, including 505 automatic candidates still needing editorial review.
Imports upsert by stable identifiers; rerunning does not duplicate selections.
They add/update records and relationships but do not remove obsolete relationships.
Aliases, evidence and review status remain in JSON; they are not imported into
separate DB fields yet. Do not infer that imported candidates are reviewed.

Start the backend in another terminal and configure a TMDB read token, then:

```sh
node server/scripts/import-movie-genres.js
node server/scripts/import-movie.js 493922
node server/scripts/import-movie.js 8835
node server/scripts/import-movie.js 10625
```

These import genres, Hereditary, Legally Blonde, and Mean Girls. Movie imports
fetch TMDB details directly; the genre importer calls the running backend.
Source IDs distinguish different movies with identical titles.

## Test profiles

Run these commands from the CommonGround folder.

```sh
node server/scripts/seed-discovery-fixtures.js
```

Creates Alex, Maya, Sam and Jordan with five selections each. All are fictional
Friends profiles with June 15, 2004 birth dates and sample locations. The command
prints their actual IDs, which can differ between databases. Existing fixture
accounts are preserved rather than overwritten. Login is disabled using a clearly
invalid password-hash placeholder; these are not real authentication accounts.

```sh
node server/scripts/test-discovery-exclusions.js
```

Requires the unmodified Alex/Sam fixtures, imported catalogs and migrations 001–009.
The test temporarily creates blocks/skips and edits a preference, then rolls back
even on failure. Age checks use a fixed date; expiry checks use MariaDB's UTC clock.
It refuses to replace preexisting blocks/skips for the fixture pair.

The manually created Movie/Horror test profiles are not required for this seed.
Never commit database dumps containing real users or a copy of `.env`.
