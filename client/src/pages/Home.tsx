import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getDiscovery,
  getProfiles,
  reportProfile,
  saveProfileDecision,
  type DiscoveryResponse,
  type UserProfile,
  type DiscoveryInterest,
} from '../api/profileService';
import type { User } from '../App';
import ProfilePhotoImage from '../components/ProfilePhotoImage';

interface HomeProps {
  user: User | null;
}

interface DiscoveryState {
  profileId: string;
  minimum: number;
  data?: DiscoveryResponse;
  error?: string;
  loadMoreError?: string;
}

type SwipeDirection = 'left' | 'right' | null;

function getInterestCategory(interest: DiscoveryInterest) {
  const { kind, slug } = interest;

  if (
    kind === 'artist' ||
    kind === 'song' ||
    slug.startsWith('music-') ||
    slug.startsWith('musicbrainz-') ||
    slug.startsWith('topic-jazz') ||
    slug.startsWith('topic-k-pop') ||
    slug.startsWith('topic-j-pop')
  ) {
    return 'Music';
  }

  if (
    kind === 'movie' ||
    slug.startsWith('tmdb-') ||
    slug.startsWith('movie-')
  ) {
    return 'Movies';
  }

  if (
    kind === 'book' ||
    slug.startsWith('openlibrary-') ||
    slug.startsWith('book-') ||
    slug === 'topic-mystery-fiction'
  ) {
    return 'Books';
  }

  if (kind === 'course') return 'Courses';

  return 'General Interests';
}

export default function Home({ user }: HomeProps) {
  const profileDialog = useRef<HTMLDialogElement>(null);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [profileId, setProfileId] = useState('');
  const [profilesLoading, setProfilesLoading] = useState(Boolean(user));
  const [profileError, setProfileError] = useState('');
  const [discovery, setDiscovery] = useState<DiscoveryState | null>(null);
  const [discoveryRefresh, setDiscoveryRefresh] = useState(0);
  const [minimumScore, setMinimumScore] = useState(50);
  const [swipeDirection, setSwipeDirection] = useState<SwipeDirection>(null);
  const [decisionMessage, setDecisionMessage] = useState('');
  const [decisionError, setDecisionError] = useState('');
  const [decisionSaving, setDecisionSaving] = useState(false);
  const decidedProfiles = useRef(new Set<string>());

  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    async function loadProfiles() {
      try {
        const data = await getProfiles();
        if (!cancelled) {
        const activeProfiles = data.filter((profile) => profile.isActive);

        setProfiles(activeProfiles);
        setProfileId(activeProfiles[0]?.id ?? '');
        }
      } catch (error) {
        if (!cancelled) {
          setProfileError(
            error instanceof Error ? error.message : 'Unable to load profiles.',
          );
        }
      } finally {
        if (!cancelled) setProfilesLoading(false);
      }
    }

    void loadProfiles();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!profileId) return;

    let cancelled = false;
    const timeout = window.setTimeout(async () => {
      try {
        const data = await getDiscovery(profileId, minimumScore);
        if (!cancelled) setDiscovery({ profileId, minimum: minimumScore, data });
      } catch (error) {
        if (!cancelled) {
          setDiscovery({
            profileId,
            minimum: minimumScore,
            error: error instanceof Error
              ? error.message
              : 'Unable to load recommendations.',
          });
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [profileId, minimumScore, discoveryRefresh]);

  const selectedProfile = profiles.find((profile) => profile.id === profileId);
  const currentDiscovery =
    discovery?.profileId === profileId && discovery.minimum === minimumScore
      ? discovery
      : undefined;
  const candidate = currentDiscovery?.data?.results[0];

  const remainingCards = currentDiscovery?.data?.results.length ?? 0;
  const hasMoreCards = currentDiscovery?.data?.hasMore ?? false;
  const loadMoreError = currentDiscovery?.loadMoreError;

  useEffect(() => {
    if (
      !profileId ||
      !hasMoreCards ||
      remainingCards > 5 ||
      decisionSaving ||
      loadMoreError
    ) {
      return;
    }

    let cancelled = false;

    async function preloadProfiles() {
      try {
        const incoming = await getDiscovery(profileId, minimumScore);
        if (cancelled) return;

        // Read the ref outside the state updater.
        const decided = new Set(decidedProfiles.current);

        setDiscovery((current) => {
          if (
            current?.profileId !== profileId ||
            current.minimum !== minimumScore ||
            !current.data
          ) {
            return current;
          }

          const existingIds = new Set(
            current.data.results.map((profile) => profile.profileId),
          );

          const additions = incoming.results.filter(
            (profile) =>
              !existingIds.has(profile.profileId) &&
              !decided.has(`${profileId}:${profile.profileId}`),
          );

          const results = [
            ...current.data.results,
            ...additions,
          ];

          return {
            ...current,
            loadMoreError: undefined,
            data: {
              ...current.data,
              results,
              total: Math.max(
                results.length,
                Math.min(current.data.total, incoming.total),
              ),
              hasMore: incoming.hasMore,
            },
          };
        });
      } catch (error) {
        if (cancelled) return;

        setDiscovery((current) => {
          if (
            current?.profileId !== profileId ||
            current.minimum !== minimumScore
          ) {
            return current;
          }

          return {
            ...current,
            loadMoreError: error instanceof Error
              ? error.message
              : 'Unable to load more profiles.',
          };
        });
      }
    }

    void preloadProfiles();

    return () => {
      cancelled = true;
    };
  }, [
    profileId,
    minimumScore,
    remainingCards,
    hasMoreCards,
    decisionSaving,
    loadMoreError,
  ]);

  const interestSections = [
    'Music',
    'Movies',
    'Books',
    'Courses',
    'General Interests',
  ].map((label) => ({
    label,
    items: (candidate?.interests ?? [])
      .filter((interest) => getInterestCategory(interest) === label)
      .sort(
        (first, second) =>
          Number(second.isShared) - Number(first.isShared) ||
          first.name.localeCompare(second.name),
      ),
  })).filter((section) => section.items.length > 0);

  async function handleDecision(decision: 'connect' | 'skip') {
    if (!candidate || !profileId || decisionSaving) return;

    const sourceProfileId = profileId;
    const targetProfileId = candidate.profileId;
    const minimum = minimumScore;

    setDecisionSaving(true);
    setDecisionError('');
    setDecisionMessage('');

    try {
      const result = await saveProfileDecision(
        sourceProfileId,
        targetProfileId,
        decision,
      );

      decidedProfiles.current.add(
        `${sourceProfileId}:${targetProfileId}`,
      );

      setSwipeDirection(decision === 'connect' ? 'right' : 'left');

      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 280);
      });

      setDiscovery((current) => {

        if (
          current?.profileId !== sourceProfileId ||
          current.minimum !== minimum ||
          !current.data
        ) {
          return current;
        }

        const results = current.data.results.filter(
          (profile) => profile.profileId !== targetProfileId,
        );

        const removed = current.data.results.length - results.length;

        return {
          ...current,
          data: {
            ...current.data,
            results,
            total: Math.max(0, current.data.total - removed),
          },
        };
      });

      setDecisionMessage(
        result.matched
          ? "It's a match! You both chose Connect."
          : decision === 'connect'
            ? 'Connection saved.'
            : 'Profile skipped.',
      );
    } catch (error) {
      setDecisionError(
        error instanceof Error
          ? error.message
          : 'Unable to save your choice.',
      );
    } finally {
      setSwipeDirection(null);
      setDecisionSaving(false);
    }
  }

  async function handleReport() {
    if (!candidate) return;
    const comment = window.prompt('Add an optional comment for the administrator:');
    if (comment === null) return;
    try {
      await reportProfile(
        candidate.profileId,
        'Inappropriate or suspicious profile',
        comment,
      );
      setDecisionMessage('Profile reported for administrator review.');
    } catch (reportError) {
      setDecisionError(
        reportError instanceof Error ? reportError.message : 'Unable to report profile.',
      );
    }
  }

  if (!user) {
    return (
      <section className="home-landing">
        <p className="profile-eyebrow">Find your common ground</p>
        <h2>Meet people who share what matters to you.</h2>
        <p>Create a profile for dating, friendship, study, or community.</p>
        <div className="home-landing-actions">
          <Link to="/register">Create an account</Link>
          <Link to="/login">Log in</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="matching-page">
      <header className="matching-hero">
        <div>
          <p className="profile-eyebrow">Discover your people</p>
          <h2>Find your match</h2>
          <p>Choose a profile mode and explore people with shared interests.</p>
        </div>
      </header>

      <div className="matching-workspace">
        <main className="matching-stage" aria-live="polite">
          {profilesLoading ? (
            <p role="status">Loading your profiles…</p>
          ) : profileError ? (
            <p className="dashboard-alert" role="alert">{profileError}</p>
          ) : profiles.length === 0 ? (
            <p>Create a <Link to="/profile">profile</Link> to start matching.</p>
          ) : !selectedProfile ? (
            <p>Select a profile to begin.</p>
          ) : !currentDiscovery ? (
            <p role="status">Finding people for your {selectedProfile.mode.replaceAll('_', ' ')} profile…</p>
          ) : currentDiscovery.error ? (
            <div className="dashboard-alert" role="alert">
              <p>{currentDiscovery.error}</p>
              <button
                type="button"
                onClick={() => {
                  setDiscovery(null);
                  setDiscoveryRefresh((current) => current + 1);
                }}
              >
                Try again
              </button>
            </div>
          ) : candidate ? (
            <>
              <button
                key={candidate.profileId}
                type="button"
                className={`swipe-card discovery-photo-card${swipeDirection ? ` swipe-${swipeDirection}` : ''}`}
                disabled={decisionSaving}
                aria-label={`View ${candidate.displayName}'s full profile`}
                onClick={() => profileDialog.current?.showModal()}
              >
                {candidate.photoUrl ? (
                  <ProfilePhotoImage
                    key={candidate.photoUrl}
                    src={candidate.photoUrl}
                    alt={`${candidate.displayName}'s profile photo`}
                    className="discovery-card-photo"
                  />
                ) : (
                  <span className="discovery-card-placeholder" aria-hidden="true">
                    <span className="user-placeholder-icon" />
                  </span>
                )}
                <span className="discovery-card-overlay">
                  <span className="discovery-card-mode">{selectedProfile.mode.replaceAll('_', ' ')}</span>
                  <span className="discovery-card-name">{candidate.displayName}</span>
                  <span className="discovery-card-score">{candidate.score}% compatible</span>
                  <span className="discovery-card-shared">
                    {candidate.interests.filter((interest) => interest.isShared).slice(0, 3).map((interest) => (
                      <span key={interest.id}>{interest.name}</span>
                    ))}
                  </span>
                  <span className="discovery-card-hint">View full profile ↗</span>
                </span>
              </button>
              <dialog
                key={`profile-${candidate.profileId}`}
                ref={profileDialog}
                className="discovery-profile-dialog"
                aria-label={`${candidate.displayName}'s full profile`}
              >
                <form method="dialog" className="discovery-dialog-toolbar">
                  <button type="submit">Close</button>
                </form>
                <article className="discovery-expanded-profile">
              {'photoUrl' in candidate &&
                typeof candidate.photoUrl === 'string' &&
                candidate.photoUrl.length > 0 ? (
                <ProfilePhotoImage
                  key={candidate.photoUrl}
                  src={candidate.photoUrl}
                  alt={`${candidate.displayName}'s profile photo`}
                />
              ) : (
                <div
                  className="swipe-card-placeholder"
                  aria-hidden="true"
                >
                  <span className="user-placeholder-icon" />
                </div>
              )}
              <div className="swipe-card-content">
                <span>{selectedProfile.mode.replaceAll('_', ' ')}</span>
                <h3>{candidate.displayName}</h3>
                <strong>{candidate.score}% compatible</strong>
                {candidate.bio && <p>{candidate.bio}</p>}
                {interestSections.length > 0 && (
                  <div className="swipe-card-interest-sections">
                    {interestSections.map((section) => (
                      <section key={section.label}>
                        <h4>{section.label}</h4>
                        <div className="swipe-card-interests">
                          {section.items.map((interest) => (
                            <span
                              key={interest.id}
                              className={[
                                'interest-bubble',
                                interest.isShared
                                  ? 'interest-bubble-shared'
                                  : 'interest-bubble-other',
                                ['book', 'movie'].includes(interest.kind)
                                  ? 'interest-bubble-book'
                                  : '',
                              ].join(' ')}
                              title={
                                interest.isShared
                                  ? 'You both selected this interest'
                                  : 'An interest on their profile'
                              }
                            >
                              {['book', 'movie'].includes(interest.kind) && interest.imageUrl && (
                                <img
                                  key={interest.imageUrl}
                                  className="interest-book-cover"
                                  src={interest.imageUrl}
                                  alt={
                                    interest.kind === 'movie'
                                      ? `Poster for ${interest.name}`
                                      : `Cover of ${interest.name}`
                                  }
                                  loading="lazy"
                                  onError={(event) => {
                                    event.currentTarget.hidden = true;
                                  }}
                                />
                              )}

                              <span className="interest-bubble-details">
                                <span className="interest-bubble-name">
                                  {interest.isShared && <span aria-hidden="true">✓ </span>}
                                  {interest.name}
                                </span>

                                {interest.kind === 'book' && (
                                  <span className="interest-book-subtitle">
                                    {[
                                      interest.authors?.join(', '),
                                      interest.firstPublishYear,
                                    ].filter(Boolean).join(' · ')}
                                  </span>
                                )}

                                {interest.kind === 'movie' && interest.releaseDate && (
                                  <span className="interest-book-subtitle">
                                    {interest.releaseDate.slice(0, 4)}
                                  </span>
                                )}
                              </span>
                            </span>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>
                <button
                  type="button"
                  className="matching-report-button"
                  onClick={() => void handleReport()}
                  disabled={decisionSaving}
                >
                  Report profile
                </button>
                </article>
              </dialog>
            </>
          ) : currentDiscovery.data?.hasMore ? (
            <p role="status">
              {currentDiscovery.loadMoreError
                ? 'More profiles are available. Please retry loading them below.'
                : 'Loading more profiles…'}
            </p>
          ) : (
            <div className="matching-empty">
              <span aria-hidden="true">✦</span>
              <h3>You’re all caught up</h3>
              <p>No more profiles meet this compatibility score right now.</p>
            </div>
          )}
        </main>

        <aside className="matching-compatibility" aria-label="Matching controls">
          <div className="matching-profile-control">
            <label htmlFor="matching-profile">Match as</label>
            <select
              id="matching-profile"
              value={profileId}
              onChange={(event) => {
                setDiscovery(null);
                setSwipeDirection(null);
                setProfileId(event.target.value);
              }}
              disabled={profilesLoading || profiles.length === 0 || decisionSaving}
            >
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.displayName} — {profile.mode.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </div>
          <div className="matching-score-control">
            <p className="profile-eyebrow">Compatibility</p>
            <label htmlFor="matching-score">Minimum score</label>
            <strong>{minimumScore}%</strong>
            <input
              id="matching-score"
              type="range"
              min="0"
              max="100"
              value={minimumScore}
              onChange={(event) => {
                setSwipeDirection(null);
                setMinimumScore(Number(event.target.value));
              }}
            />
            <p>Show profiles that meet or exceed this score.</p>
          </div>
        </aside>
      </div>

      {candidate && (
        <div className="swipe-actions" aria-label="Match decision">
          <button
            type="button"
            className="swipe-decline"
            aria-label="Decline profile"
            disabled={decisionSaving}
            onClick={() => void handleDecision('skip')}
          >
            ×
          </button>
          <span>
            {currentDiscovery?.data?.total ?? 0}
            {' '}people to explore
          </span>
          <button
            type="button"
            className="swipe-accept"
            aria-label="Accept profile"
            disabled={decisionSaving}
            onClick={() => void handleDecision('connect')}
          >
            ✓
          </button>
        </div>
      )}
      {currentDiscovery?.loadMoreError && (
        <div className="dashboard-alert" role="alert">
          <p>{currentDiscovery.loadMoreError}</p>
          <button
            type="button"
            onClick={() => {
              setDiscovery((current) =>
                current
                  ? { ...current, loadMoreError: undefined }
                  : current,
              );
            }}
          >
            Retry loading more profiles
          </button>
        </div>
      )}


      {decisionError && <p className="dashboard-alert" role="alert">{decisionError}</p>}
      {decisionMessage && <p className="dashboard-success" role="status">{decisionMessage}</p>}
    </section>
  );
}
