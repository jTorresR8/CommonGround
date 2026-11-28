import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getProfiles,
  getProfileInterests,
  addProfileInterest,
  type UserProfile,
  addProfileArtist,
  addProfileMovie,
  addProfileBook,
  removeProfileInterest,
  getProfileCourses,
  type SavedCourse,
  addProfileCourse,
  removeProfileCourse,
} from '../api/profileService';
import {searchCourses, searchMovies, searchInterests, searchBooks, searchLocalMedia, searchMusic,} from '../api/searchService';
import SearchBar from './SearchBar';
import ResultCard from './ResultCard';

interface SearchResult {
  id?: string;
  externalId?: string;
  title?: string;
  name?: string;
  courseCode?: string;
  kind?: string;
  releaseDate?: string;
  overview?: string;
  artistType?: string | null;
  country?: string | null;
  disambiguation?: string;
  source?: string;
  authors?: string[];
  firstPublishYear?: number | null;
  imageUrl?: string | null;
}

interface ProfileInterestsProps {
  selectedProfileId?: string;
  onInterestsChanged?: () => void;
}

export default function ProfileInterests({
  selectedProfileId,
  onInterestsChanged,
}: ProfileInterestsProps = {}) {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [error, setError] = useState('');
  const [searchType, setSearchType] = useState('interests');
  const [savedSelections, setSavedSelections] = useState<SearchResult[]>([]);
  const [savedCourses, setSavedCourses] = useState<SavedCourse[]>([]);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [profileId, setProfileId] = useState('');
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [interestsLoading, setInterestsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const searchVersion = useRef(0);

  const activeProfile = profiles.find(
    (profile) => profile.id === (selectedProfileId ?? profileId),
  );
  const generalOnly = activeProfile?.mode === 'organizations';
  const isStudyBuddy = activeProfile?.mode === 'study_buddy';

  useEffect(() => {
    let cancelled = false;
    async function loadProfiles() {
      try {
        const data = await getProfiles();
        if (!cancelled) {
          setProfiles(data);
          setProfileId(selectedProfileId ?? data[0]?.id ?? '');
          setInterestsLoading(data.length > 0);
        }
      } catch (error) {
        if (!cancelled) setProfileError(
          error instanceof Error ? error.message : 'Unable to load profiles.',
        );
      } finally {
        if (!cancelled) setProfilesLoading(false);
      }
    }
    void loadProfiles();
    return () => { cancelled = true; };
  }, [selectedProfileId]);

  useEffect(() => {
    const activeProfileId = selectedProfileId ?? profileId;
    if (!activeProfileId) return;
    let cancelled = false;
    async function loadInterests() {
      try {
        const [interests, courses] = await Promise.all([
          getProfileInterests(activeProfileId),
          getProfileCourses(activeProfileId),
        ]);

        if (!cancelled) {
          setSavedSelections(interests);
          setSavedCourses(courses);
        }
      } catch (error) {
        if (!cancelled) setProfileError(
          error instanceof Error ? error.message : 'Unable to load saved interests.',
        );
      } finally {
        if (!cancelled) setInterestsLoading(false);
      }
    }
    void loadInterests();
    return () => { cancelled = true; };
  }, [profileId, selectedProfileId]);

  useEffect(() => {
    return () => {
      searchVersion.current += 1;
    };
  }, []);
  const handleSearch = async (query: string) => {
    const version = ++searchVersion.current;
    setSearchLoading(true);
    setHasSearched(true);
    setError('');
    setResults([]);

    try {
      if (searchType === 'books' || searchType === 'movies' || searchType === 'music') {
        const provider = { books: searchBooks, movies: searchMovies, music: searchMusic }[searchType];
        const externalRequest = provider(query).then(
          (data) => ({ ok: true as const, data }),
          (error: unknown) => ({ ok: false as const, error }),
        );
        let localResults: SearchResult[] = [];
        let localFailed = false;
        try {
          const local = await searchLocalMedia(searchType, query);
          localResults = local.results;
        } catch { localFailed = true; }
        if (version !== searchVersion.current) return;
        setResults(localResults);

        const external = await externalRequest;
        if (version !== searchVersion.current) return;
        if (!external.ok) {
          const reason = external.error instanceof Error
            ? external.error.message : 'The external catalog is unavailable.';
          setError(localResults.length
            ? `Saved results are shown. Couldn’t load additional results: ${reason}`
            : localFailed ? 'Unable to load saved or additional results. Please try again.' : reason);
          return;
        }
        const combined = new Map<string, SearchResult>();
        for (const item of localResults) {
          if (item.externalId) combined.set(item.externalId, item);
        }
        const externalResults: SearchResult[] = external.data.results;
        for (const item of externalResults) {
          if (!item.externalId) continue;
          const existing = combined.get(item.externalId);
          combined.set(item.externalId, {
            ...existing, ...item,
            id: existing?.id ?? item.id,
            authors: item.authors?.length ? item.authors : existing?.authors,
            firstPublishYear: item.firstPublishYear ?? existing?.firstPublishYear,
            imageUrl: existing?.imageUrl ?? item.imageUrl,
          });
        }
        setResults([...combined.values()]);
        if (localFailed) setError('Saved catalog search is unavailable. Showing external results.');
        return;
      }
      let data;
      if (searchType === 'courses') data = await searchCourses(query);
      else data = await searchInterests(query, generalOnly);
      if (version !== searchVersion.current) return;
      setResults(data.results);
    } catch (error) {
      if (version !== searchVersion.current) return;
      setError(error instanceof Error ? error.message : 'Unable to search. Please try again.');
    } finally {
      if (version === searchVersion.current) setSearchLoading(false);
    }
  };

  const handleAddToProfile = async (item: SearchResult) => {
    if (isSaving || interestsLoading || profilesLoading) return;
    const activeProfileId = selectedProfileId ?? profileId;
    if (!activeProfileId) {
      setProfileError('Create and select a profile first.');
      return;
    }

    if (item.courseCode && item.id) {
      if (!isStudyBuddy) {
        setProfileError('Courses are only available for Study Buddy profiles.');
        return;
      }

      if (savedCourses.some((course) => course.id === item.id)) return;

      setProfileError('');
      setIsSaving(true);

      try {
        const course = await addProfileCourse(activeProfileId, item.id);

        setSavedCourses((current) =>
          current.some((saved) => saved.id === course.id)
            ? current
            : [...current, course],
        );

        onInterestsChanged?.();
      } catch (error) {
        setProfileError(
          error instanceof Error ? error.message : 'Unable to save course.',
        );
      } finally {
        setIsSaving(false);
      }

      return;
    }
    // Course and external provider IDs are not local interest IDs.
    const isArtist = item.source === 'musicbrainz' && !!item.externalId;
    const isMovie = item.source === 'tmdb' && !!item.externalId;
    const isBook = item.source === 'openlibrary' && !!item.externalId;
    const isLocalInterest =
      !!item.id && !!item.kind && !item.source && !item.courseCode;

    if (!isArtist && !isMovie && !isBook && !isLocalInterest) {
      setProfileError('Choose a valid search result.');
      return;
    }

    if (
      isLocalInterest &&
      savedSelections.some((saved) => saved.id === item.id)
    ) {
      return;
    }
    setProfileError('');
    setIsSaving(true);
    try {
      const interest = item.id && (isArtist || isMovie || isBook)
        ? await addProfileInterest(activeProfileId, item.id)
        : isArtist
        ? await addProfileArtist(activeProfileId, item.externalId!)
        : isMovie
        ? await addProfileMovie(activeProfileId, item.externalId!)
        : isBook
          ? await addProfileBook(activeProfileId, item.externalId!)
          : await addProfileInterest(activeProfileId, item.id!);
      setSavedSelections((current) =>
        current.some((saved) => saved.id === interest.id)
          ? current : [...current, interest],
      );
      onInterestsChanged?.();
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Unable to save interest.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveCourse = async (courseId: string) => {
    const activeProfileId = selectedProfileId ?? profileId;
    if (!activeProfileId || isSaving || interestsLoading) return;

    setProfileError('');
    setIsSaving(true);

    try {
      await removeProfileCourse(activeProfileId, courseId);

      setSavedCourses((current) =>
        current.filter((course) => course.id !== courseId),
      );

      onInterestsChanged?.();
    } catch (error) {
      setProfileError(
        error instanceof Error ? error.message : 'Unable to remove course.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveInterest = async (item: SearchResult) => {
    const activeProfileId = selectedProfileId ?? profileId;
    if (!activeProfileId || !item.id || isSaving || interestsLoading) return;

    setProfileError('');
    setIsSaving(true);

    try {
      await removeProfileInterest(activeProfileId, item.id);

      setSavedSelections((current) =>
        current.filter((saved) => saved.id !== item.id),
      );
      onInterestsChanged?.();
    } catch (error) {
      setProfileError(
        error instanceof Error
          ? error.message
          : 'Unable to remove interest.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="profile-interests">
      <div className="profile-interests-panel profile-interests-search">
        <div className="profile-interests-heading">
          <div>
            <p className="profile-eyebrow">Personalize your profile</p>
            <h2>Manage interests</h2>
            <p>Find the things you enjoy and add them to your profile.</p>
          </div>
        </div>
        {profilesLoading ? (
          <p role="status">Loading profiles…</p>
        ) : profiles.length === 0 ? (
          <p><Link to="/profile">Create a profile</Link> to save interests.</p>
        ) : (
          <div className="profile-interest-profile-select">
            {!selectedProfileId && (
              <>
                <label htmlFor="active-profile">Save interests to:</label>
                <select
                  id="active-profile"
                  value={profileId}
                  disabled={isSaving}
                  onChange={(event) => {
                    searchVersion.current += 1;
                    setSearchType('interests');
                    setResults([]);
                    setError('');
                    setSearchLoading(false);
                    setHasSearched(false);
                    setSavedSelections([]);
                    setSavedCourses([]);
                    setProfileError('');
                    setInterestsLoading(true);
                    setProfileId(event.target.value);
                  }}
                >
                  {profiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.displayName} — {profile.mode.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        )}
        {profileError && <p role="alert">{profileError}</p>}
        {interestsLoading && <p role="status">Loading saved interests…</p>}
        {isSaving && <p role="status">Saving interest…</p>}

        {isStudyBuddy && savedCourses.length > 0 && (
          <section aria-label="Saved courses">
            <h3>Your courses</h3>
            <div className="profile-saved-interest-list">
              {savedCourses.map((course) => (
                <span className="profile-saved-interest" key={course.id}>
                  {course.courseCode} — {course.title}

                  <button
                    type="button"
                    aria-label={`Remove ${course.courseCode}`}
                    disabled={isSaving || interestsLoading}
                    onClick={() => void handleRemoveCourse(course.id)}
                    className="profile-saved-interest-remove"
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </span>
              ))}
            </div>
          </section>
        )}


        <div className="profile-interest-type">
          <select
            value={searchType}
            onChange={(event) => {
              searchVersion.current += 1;
              setSearchType(event.target.value);
              setResults([]);
              setError('');
              setSearchLoading(false);
              setHasSearched(false);
            }}
          >
            {!generalOnly && <option value="movies">Movies</option>}
            {isStudyBuddy && <option value="courses">Courses</option>}
            {!generalOnly && <option value="books">Books</option>}
            {!generalOnly && <option value="music">Music Artists</option>}
            <option value="interests">General Interests</option>
          </select>
        </div>

        <SearchBar
          onSearch={handleSearch}
          placeholder={`Search for ${searchType}...`}
          loading={searchLoading}
        />

        {searchLoading && (
          <p role="status">
            {searchType === 'books'
              ? 'Searching for more books…'
              : 'Searching… This may take a few seconds.'}
          </p>
        )}

        {error && (
          <p className="dashboard-alert" role="alert">
            {error}
          </p>
        )}

        {hasSearched && !searchLoading && !error && results.length === 0 && (
          <p role="status">
            No results found. Try another title, name, or keyword.
          </p>
        )}

        <div className="profile-interest-results">
          {results.map((item, index) => {
            const uniqueId = item.id || item.externalId || `fallback-${index}`;
            const subtitle = item.source === 'openlibrary' ? [
              item.authors?.join(', ') || 'Author unavailable',
              item.firstPublishYear
                ? `First published ${item.firstPublishYear}`
                : 'Year unavailable',
            ].join(' · ')
          : item.source === 'tmdb' ? `Released ${item.releaseDate?.slice(0, 4) || 'Year unavailable'}`
          : item.courseCode ||
            item.kind ||
            [item.artistType, item.country].filter(Boolean).join(' · ');
            return (
              <ResultCard
                key={uniqueId}
                id={uniqueId}
                title={item.title || item.name || 'Unknown'}
                subtitle={subtitle}
                imageUrl={item.imageUrl}
                description={item.overview || item.disambiguation}
                onAdd={() => handleAddToProfile(item)}
              />
            );
          })}
        </div>
      </div>

      <div className="profile-interests-panel profile-saved-interests">
        <h3>My Saved Interests ({savedSelections.length})</h3>
        <div className="profile-saved-interest-list">
          {savedSelections.map((item) => (
            <span
              key={item.id}
              className="profile-saved-interest"
            >
              {item.title || item.name}

              <button
                type="button"
                aria-label={`Remove ${item.title || item.name}`}
                disabled={isSaving || interestsLoading}
                onClick={() => void handleRemoveInterest(item)}
                className="profile-saved-interest-remove"
              >
                <span aria-hidden="true">×</span>
              </button>
            </span>
          ))}
          {!interestsLoading && savedSelections.length === 0 && (
            <span className="profile-interests-empty">
              Search and add items to see them here.
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
