# Source catalogs

- `uf-courses.json`: UF undergraduate course catalog snapshot (2026–2027),
  5,076 unique course codes. Source URLs and snapshot information are in the file.
  It is a catalog, not a semester schedule; students supply terms and sections.
- `general-interests.json`: 564 categories/interests extracted/curated from the UF
  organization directory. Includes aliases, source evidence and review labels.
  505 entries require review; coverage is not a claim to include every interest.
- `uf-organizations.json`: snapshot of 1,189 UF directory organizations with public
  descriptions and source metadata. These are catalog records, not app accounts.
- `organization-interest-map.json`: candidate links from organizations to interest
  slugs; the organization flow has not been imported/implemented yet.

Public source pages: https://catalog.ufl.edu/UGRD/courses/ and
https://gatorconnect.ufl.edu/Organizations . Preserve provenance when editing.
These are snapshots and may become stale. The repository's code license does not
replace the original providers' terms for source content.

TMDB movie/genre data is retrieved through server-side scripts rather than a
checked-in complete movie database. Before release, implement TMDB's required
attribution and confirm provider terms. MusicBrainz, Open Library and RAWG are
planned integrations, not completed features.
