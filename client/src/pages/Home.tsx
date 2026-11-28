import useClubDiscovery from '../components/useClubDiscovery';
import { DiscoveryCard, DiscoveryActions } from '../components/DiscoveryCard';
import OrganizationProfileDialog from '../components/OrganizationProfileDialog';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getDiscovery,
  getProfiles,
  saveProfileDecision,
  type DiscoveryResponse,
  type UserProfile,
} from '../api/profileService';
import type { User } from '../App';
import PersonProfileDialog from '../components/PersonProfileDialog';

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

function savedMinimum(profileId: string) {
  try {
    const value = localStorage.getItem(`discovery.minimumScore.${profileId}`);
    if (value !== null && /^(100|[1-9]?[0-9])$/.test(value)) return Number(value);
  } catch {
    // Storage may be unavailable in private browsing.
  }
  return 50;
}

export default function Home({ user }: HomeProps) {
  const [openProfile, setOpenProfile] = useState<string | null>(null);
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
        setMinimumScore(savedMinimum(activeProfiles[0]?.id ?? ''));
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

  const [matchingOnly, setMatchingOnly] = useState(true);
  const selectedProfile = profiles.find(profile => profile.id === profileId);
  const showingClubs = selectedProfile?.mode === 'organizations';

  useEffect(() => {
    if (!profileId || showingClubs) return;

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
  }, [profileId, minimumScore, discoveryRefresh, showingClubs]);


  const clubDeck = useClubDiscovery(showingClubs ? profileId : undefined);
  const eligibleClubs = matchingOnly ? clubDeck.clubs?.filter(item => Number(item.sharedCount) > 0) : clubDeck.clubs;
  const club = eligibleClubs?.[0];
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
          <p className="profile-eyebrow">{showingClubs ? 'Discover organizations' : 'Discover your people'}</p>
          <h2>Find your match</h2>
          {!showingClubs && <p>Choose a profile mode and explore people with shared interests.</p>}
        </div>
      </header>

      <div className="matching-workspace">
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
                setMinimumScore(savedMinimum(event.target.value));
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
          {selectedProfile?.mode === 'organizations' && (
            <div className="matching-profile-control">
              <div role="group" aria-label="Filter organizations" className="organization-filters">
                <button type="button" className={`theme-button${matchingOnly ? ' active' : ''}`}
                  aria-pressed={matchingOnly} onClick={() => setMatchingOnly(true)}>Matching interest organizations</button>
                <button type="button" className={`theme-button${matchingOnly ? '' : ' active'}`}
                  aria-pressed={!matchingOnly} onClick={() => setMatchingOnly(false)}>All organizations</button>
              </div>
            </div>
          )}
          {!showingClubs && <div className="matching-score-control">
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
                try {
                  localStorage.setItem(`discovery.minimumScore.${profileId}`, event.target.value);
                } catch {
                  // The current session can still use the selected score.
                }
              }}
            />
            <p>Show profiles that meet or exceed this score.</p>
          </div>}
        </aside>
        <main className="matching-stage" aria-live="polite">
          {showingClubs ? (
            club ? <><DiscoveryCard key={club.id} name={club.name} mode="Organization"
              photoUrl={club.coverId ? `/api/clubs/images/${club.coverId}` : null}
              summary={`${club.sharedCount} shared ${Number(club.sharedCount) === 1 ? 'interest' : 'interests'}`}
              busy={clubDeck.busy} onOpen={() => setOpenProfile(`club-${club.id}`)} />
              {openProfile === `club-${club.id}` && <OrganizationProfileDialog club={club} onClose={() => setOpenProfile(null)} />}
            </>
            : clubDeck.clubs ? <div className="matching-empty"><h3>{matchingOnly ? 'No new organizations share your interests.' : 'No new organizations to discover.'}</h3></div>
            : !clubDeck.error && <p role="status">Finding clubs…</p>
          ) : profilesLoading ? (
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
              <DiscoveryCard key={candidate.profileId} name={candidate.displayName} age={candidate.age} isDemo={candidate.isDemo} mode={selectedProfile.mode.replaceAll('_', ' ')}
                photoUrl={candidate.photoUrl} summary={`${candidate.score}% compatible`}
                interests={candidate.interests.filter(interest => interest.isShared)}
                swipeDirection={swipeDirection} busy={decisionSaving}
                onOpen={() => setOpenProfile(`person-${candidate.profileId}`)} />
              {openProfile === `person-${candidate.profileId}` && (
                <PersonProfileDialog candidate={candidate} mode={selectedProfile.mode} busy={decisionSaving}
                  onClose={() => setOpenProfile(null)} onMessage={setDecisionMessage} onError={setDecisionError} />
              )}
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

      </div>

      {showingClubs && club && eligibleClubs && (
        <DiscoveryActions busy={clubDeck.busy} countLabel={`${eligibleClubs.length} ${eligibleClubs.length === 1 ? 'club' : 'clubs'} to explore`}
          acceptLabel={`Match with ${club.name}`} skipLabel={`Skip ${club.name}`}
          onAccept={() => void clubDeck.matchClub(club)} onSkip={() => clubDeck.skip(club.id)} />
      )}
      {showingClubs && clubDeck.error && <p className="dashboard-alert" role="alert">{clubDeck.error}</p>}
      {showingClubs && clubDeck.matchedName && <p className="dashboard-success" role="status">Matched with {clubDeck.matchedName}. <Link to="/clubs">View matched clubs</Link></p>}
      {!showingClubs && candidate && (
        <DiscoveryActions busy={decisionSaving} countLabel={`${currentDiscovery?.data?.total ?? 0} people to explore`}
          acceptLabel="Accept profile" skipLabel="Decline profile"
          onAccept={() => void handleDecision('connect')} onSkip={() => void handleDecision('skip')} />
      )}
      {!showingClubs && currentDiscovery?.loadMoreError && (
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
