const assert = require('node:assert/strict');
const { calculateCompatibility } = require('../services/matching');

const movies = {
  slug: 'category-movies',
  level: 'category',
};

const hereditary = {
  selectedSlugs: ['tmdb-movie-493922'],
  expandedInterests: [
    movies,
    { slug: 'tmdb-movie-genre-27', level: 'grouping' },
    { slug: 'tmdb-movie-genre-9648', level: 'grouping' },
    { slug: 'tmdb-movie-genre-53', level: 'grouping' },
    { slug: 'tmdb-movie-493922', level: 'specific' },
  ],
};

// Fictional test movie: shares Horror, but not the exact movie.
const anotherHorrorMovie = {
  selectedSlugs: ['test-horror-movie'],
  expandedInterests: [
    movies,
    { slug: 'tmdb-movie-genre-27', level: 'grouping' },
    { slug: 'test-horror-movie', level: 'specific' },
  ],
};

// Fictional test movie: only shares the Movies category.
const comedyMovie = {
  selectedSlugs: ['test-comedy-movie'],
  expandedInterests: [
    movies,
    { slug: 'tmdb-movie-genre-35', level: 'grouping' },
    { slug: 'test-comedy-movie', level: 'specific' },
  ],
};

const empty = {
  selectedSlugs: [],
  expandedInterests: [],
};

const identical = calculateCompatibility(hereditary, hereditary);
const sharedGenre = calculateCompatibility(hereditary, anotherHorrorMovie);
const sharedCategory = calculateCompatibility(hereditary, comedyMovie);

assert.equal(identical.score, 100);
assert.equal(sharedGenre.score, 31);
assert.equal(sharedCategory.score, 8);
assert.equal(calculateCompatibility(empty, empty).score, 0);

// Switching the profile order must not change the score.
assert.equal(
  calculateCompatibility(comedyMovie, hereditary).score,
  sharedCategory.score,
);

// Repeated parent categories must not increase the score.
assert.deepEqual(
  calculateCompatibility(
    {
      ...hereditary,
      expandedInterests: [...hereditary.expandedInterests, movies],
    },
    comedyMovie,
  ),
  sharedCategory,
);

console.table([
  { comparison: 'Same selections', score: identical.score },
  { comparison: 'Shared horror genre', score: sharedGenre.score },
  { comparison: 'Only shared Movies category', score: sharedCategory.score },
]);

console.log('All matching checks passed.');
