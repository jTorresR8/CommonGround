export const searchCourses = async (query: string) => {
  const response = await fetch(`/api/courses/search?q=${encodeURIComponent(query)}`);
  if (!response.ok) throw new Error('Course search failed');
  return response.json();
};

export const searchMovies = async (query: string) => {
  const response = await fetch(`/api/movies/search?q=${encodeURIComponent(query)}`);
  if (!response.ok) throw new Error('Movie search failed');
  return response.json();
};

export const searchInterests = async (query: string) => {
  const response = await fetch(`/api/interests/search?q=${encodeURIComponent(query)}`);
  if (!response.ok) throw new Error('Interest search failed');
  return response.json();
};