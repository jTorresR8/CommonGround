import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getProfiles,
  getProfileInterests,
  addProfileInterest,
  type UserProfile,
  addProfileMovie,
  addProfileBook,
  removeProfileInterest,
} from '../api/profileService';
import {searchCourses, searchMovies, searchInterests, searchBooks, searchMusic,} from '../api/searchService';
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
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [profileId, setProfileId] = useState('');
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [interestsLoading, setInterestsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [profileError, setProfileError] = useState('');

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
        const interests = await getProfileInterests(activeProfileId);
        if (!cancelled) setSavedSelections(interests);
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


  const handleSearch = async (query: string) => {
    try {
      setError('');
      let data;
      if (searchType === 'courses') data = await searchCourses(query);
      else if (searchType === 'movies') data = await searchMovies(query);
      else if (searchType === 'books') data = await searchBooks(query);
      else if (searchType === 'music') data = await searchMusic(query);
      else data = await searchInterests(query);
      setResults(data.results || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch results');
      setResults([]);
    }
  };

  const handleAddToProfile = async (item: SearchResult) => {
    if (isSaving || interestsLoading || profilesLoading) return;
    const activeProfileId = selectedProfileId ?? profileId;
    if (!activeProfileId) {
      setProfileError('Create and select a profile first.');
      return;
    }
    // Course and external provider IDs are not local interest IDs.
    const isMovie = item.source === 'tmdb' && !!item.externalId;
    const isBook = item.source === 'openlibrary' && !!item.externalId;
    const isLocalInterest =
      !!item.id && !!item.kind && !item.source && !item.courseCode;

    if (!isMovie && !isBook && !isLocalInterest) {
      setProfileError('Saving music and courses is coming next.');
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
      const interest = isMovie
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
                    setSavedSelections([]);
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


        <div className="profile-interest-type">
          <select
            value={searchType}
            onChange={(e) => { setSearchType(e.target.value); setResults([]); setError(''); }}
          >
            <option value="movies">Movies</option>
            <option value="courses">Courses</option>
            <option value="books">Books</option>
            <option value="music">Music Artists</option>
            <option value="interests">General Interests</option>
          </select>
        </div>

        <SearchBar onSearch={handleSearch} placeholder={`Search for ${searchType}...`} />
        {error && <p style={{ color: 'red' }}>{error}</p>}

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
