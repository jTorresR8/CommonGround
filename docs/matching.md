# Matching rules at this checkpoint

## Scoring

`matching-v2.js` is the current baseline. `matching.js` remains the legacy weighted
Dice implementation for regression comparisons; production-facing integration
should use v2 through `matching-data.js`.

Only explicit selections are paired. Shared ancestors determine pair similarity:

- Exact selection: 1.00.
- Shared non-category grouping: 0.15 + 0.55 × Jaccard overlap of grouping ancestors.
- Shared broad category only: 0.15.
- No shared category/grouping: 0.

Categories stay broad; genres and non-category nodes with children are groupings.
Other nodes are specific selections. This structural mapping means changes to the
catalog hierarchy can change scores. Media and Activities are UI sections, not
scored ancestors. A broad Writing node has not yet been added to this catalog.

A canonical matrix orientation makes tie cases symmetric when the profile order
is reversed. Maximum-weight one-to-one assignment prevents one selection from matching many
of the other person's selections. For the chosen pairs:

- Meaningful pairs have similarity greater than 0.15.
- Strength = average similarity of meaningful pairs.
- Balanced coverage = 2 × meaningful-pair count / total explicit selections in both profiles.
- Smaller-profile overlap = meaningful-pair count / the smaller explicit selection count.
- Coverage = 0.6 × smaller-profile overlap + 0.4 × balanced coverage.
  This reduces the penalty for unequal list sizes while preserving equal-size scores.
- Score = 100 × strength × (0.7 + 0.3 × coverage) × sqrt(coverage).
- If only broad pairs exist: score = 15 × 2 × broad-pair count / total selections.
- Empty selections score 0. Identical nonempty selection sets score 100; other
  results are rounded and capped at 99. Duplicates do not count twice.

Broad-only pairs are reported but currently do not increase a score when meaningful
pairs exist. This is a deliberate limitation to revisit during calibration.
Assignment maximizes pair similarity, not the final nonlinear profile formula.
Weights are product heuristics, not validated predictions of personal compatibility.
Rank positions are stored but currently ignored by v2. No age, gender, location,
or habit field affects the score.

## Discovery order

`discoverProfiles` reads a database snapshot supplied by its caller, then:

1. Excludes the viewer's account, inactive/different-mode profiles, account blocks
   in either direction, and unexpired outgoing profile skips.
2. Requires saved discovery settings, a gender value, and three distinct explicit
   interests on Friends/Dating profiles. Missing birth dates/coordinates fail an
   active age/distance restriction; location is not required when unrestricted.
3. Checks both parties' age, gender, distance and habit preferences.
4. Scores eligible candidates.
5. Applies the **viewer's** minimum score OR an explicit shared interest override.
6. Sorts by score descending, with numeric profile ID as a stable tie breaker;
   paginates after scoring/filtering (20 default, 100 maximum per page).

Other gender appears only to Everyone. Undisclosed drinking/smoking passes yes,
no, or any preferences. Habits and preferences are independent. Distance is
straight-line great-circle miles, not driving distance. Age is calculated by UTC
date. A minimum of 0 allows zero-overlap profiles if all other conditions pass.

Overrides must be selected explicitly on the viewer and candidate. They bypass
only the threshold, never hard filters, blocks, or cooldowns. The other person's
threshold affects their discovery list, not whether they can appear in yours.

Blocks apply account-wide. Skips apply to an ordered pair of profiles and expire
at a stored UTC datetime. No default cooldown duration has been decided. Blocking
in messaging and block/skip action endpoints are separate, unfinished work.

## Integration boundaries and scale

The CLI takes a profile ID for local testing. It is not a public endpoint.
An eventual HTTP endpoint must get identity from authentication and verify profile
ownership; do not trust a supplied user/profile ID by itself. Do not return raw
birth dates, coordinates or other people's preferences in discovery responses.

The current service loads the catalog and same-mode candidates per call and scores
in memory. It is suitable for a small class-project dataset, not a large live
population. One-to-one assignment is O(n³) in the larger selection count. Future
work should bound profile selection counts, narrow SQL candidates, cache versioned
catalog data, and calibrate parent/child double selections and category balance.
Pagination is live, not a stable cursor across edits. Study Buddy and organization
matching intentionally remain unsupported by this Friends/Dating service.
