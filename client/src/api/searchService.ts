async function searchProvider(
  path: string,
  query: string,
  fallbackError: string,
) {
  let response: Response;

  try {
    response = await fetch(
      `${path}?q=${encodeURIComponent(query.trim())}`,
    );
  } catch {
    throw new Error(
      'Unable to reach search. Check your connection and try again.',
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : fallbackError,
    );
  }

  if (!Array.isArray(data?.results)) {
    throw new Error(
      'Search returned an unexpected response. Please try again.',
    );
  }

  return data;
}

export const searchCourses = (query: string) =>
  searchProvider(
    '/api/courses/search',
    query,
    'Course search is temporarily unavailable.',
  );

export const searchMovies = (query: string) =>
  searchProvider(
    '/api/movies/search',
    query,
    'Movie search is temporarily unavailable.',
  );

export const searchInterests = (query: string) =>
  searchProvider(
    '/api/interests/search',
    query,
    'Interest search is temporarily unavailable.',
  );

export const searchBooks = (query: string) =>
  searchProvider(
    '/api/books/search',
    query,
    'Book search is temporarily unavailable.',
  );

export const searchMusic = (query: string) =>
  searchProvider(
    '/api/music/search',
    query,
    'Music search is temporarily unavailable.',
  );

export const searchLocalBooks = (query: string) =>
  searchProvider(
    '/api/books/local-search',
    query,
    'Unable to search saved books right now.',
  );
