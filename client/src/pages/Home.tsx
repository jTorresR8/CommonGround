import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getDiscovery,
  getProfiles,
  reportProfile,
  saveProfileDecision,
  type DiscoveryResponse,
  type UserProfile,
} from '../api/profileService';
import type { User } from '../App';

interface HomeProps {
  user: User | null;
}

interface DiscoveryState {
  profileId: string;
  minimum: number;
  data?: DiscoveryResponse;
  error?: string;
}

type SwipeDirection = 'left' | 'right' | null;
interface MockCandidate {
  profileId: string;
  displayName: string;
  bio: string;
  score: number;
  sharedInterests: string[];
  isMock: true;
}

type MatchCandidate = DiscoveryResponse['results'][number] | MockCandidate;

const MOCK_PROFILES: Record<UserProfile['mode'], MockCandidate[]> = {
  dating: [
    {
      profileId: 'mock-dating-1',
      displayName: 'Maya',
      bio: 'Coffee walks, live music, and finding the best hidden food spots.',
      score: 55,
      sharedInterests: ['Live music', 'Coffee', 'Travel'],
      isMock: true,
    },
    {
      profileId: 'mock-dating-2',
      displayName: 'Jordan',
      bio: 'Looking for someone who is curious, kind, and always up for an adventure.',
      score: 90,
      sharedInterests: ['Rock climbing', 'Movies', 'Cooking'],
      isMock: true,
    },
    {
      profileId: 'mock-dating-3',
      displayName: 'Avery',
      bio: 'Bookstores, weekend road trips, and trying every dessert on the menu.',
      score: 20,
      sharedInterests: ['Books', 'Road trips', 'Baking'],
      isMock: true,
    },
  ],
  friends: [
    {
      profileId: 'mock-friends-1',
      displayName: 'Riley',
      bio: 'Always looking for a new hiking trail or a new group to join.',
      score: 55,
      sharedInterests: ['Hiking', 'Photography', 'Music'],
      isMock: true,
    },
    {
      profileId: 'mock-friends-2',
      displayName: 'Sam',
      bio: 'Board game enthusiast, movie quote collector, and brunch explorer.',
      score: 90,
      sharedInterests: ['Board games', 'Movies', 'Brunch'],
      isMock: true,
    },
    {
      profileId: 'mock-friends-3',
      displayName: 'Taylor',
      bio: 'Making new connections through art, food, and spontaneous plans.',
      score: 20,
      sharedInterests: ['Painting', 'Food', 'Concerts'],
      isMock: true,
    },
  ],
  study_buddy: [
    {
      profileId: 'mock-study-1',
      displayName: 'Nina',
      bio: 'Focused study sessions with plenty of breaks for tea and good conversation.',
      score: 55,
      sharedInterests: ['Psychology', 'Tea', 'Flashcards'],
      isMock: true,
    },
    {
      profileId: 'mock-study-2',
      displayName: 'Leo',
      bio: 'Working through difficult subjects together and celebrating small wins.',
      score: 90,
      sharedInterests: ['Computer science', 'Coding', 'Podcasts'],
      isMock: true,
    },
    {
      profileId: 'mock-study-3',
      displayName: 'Priya',
      bio: 'Organized notes, shared accountability, and a quiet library corner.',
      score: 20,
      sharedInterests: ['Biology', 'Reading', 'Libraries'],
      isMock: true,
    },
  ],
  organizations: [
    {
      profileId: 'mock-org-1',
      displayName: 'Green City Collective',
      bio: 'A local group creating cleaner, greener neighborhoods together.',
      score: 55,
      sharedInterests: ['Volunteering', 'Sustainability', 'Community'],
      isMock: true,
    },
    {
      profileId: 'mock-org-2',
      displayName: 'Creative Makers',
      bio: 'Artists and builders sharing skills, resources, and project ideas.',
      score: 90,
      sharedInterests: ['Design', 'Workshops', 'Entrepreneurship'],
      isMock: true,
    },
    {
      profileId: 'mock-org-3',
      displayName: 'Neighborhood Runners',
      bio: 'An inclusive running community for every pace and experience level.',
      score: 20,
      sharedInterests: ['Running', 'Wellness', 'Local events'],
      isMock: true,
    },
  ],
};

const MOCK_INTEREST_SECTIONS: Record<string, { label: string; items: string[] }[]> = {
  'mock-dating-1': [
    { label: 'Music', items: ['Live music'] },
    { label: 'General Interests', items: ['Coffee', 'Travel'] },
  ],
  'mock-dating-2': [
    { label: 'Movies', items: ['Movies'] },
    { label: 'General Interests', items: ['Rock climbing', 'Cooking'] },
  ],
  'mock-dating-3': [
    { label: 'Books', items: ['Books'] },
    { label: 'General Interests', items: ['Road trips', 'Baking'] },
  ],
  'mock-friends-1': [
    { label: 'Music', items: ['Music'] },
    { label: 'General Interests', items: ['Hiking', 'Photography'] },
  ],
  'mock-friends-2': [
    { label: 'Movies', items: ['Movies'] },
    { label: 'General Interests', items: ['Board games', 'Brunch'] },
  ],
  'mock-friends-3': [
    { label: 'General Interests', items: ['Painting', 'Food', 'Concerts'] },
  ],
  'mock-study-1': [
    { label: 'General Interests', items: ['Psychology', 'Tea', 'Flashcards'] },
  ],
  'mock-study-2': [
    { label: 'Music', items: ['Podcasts'] },
    { label: 'General Interests', items: ['Computer science', 'Coding'] },
  ],
  'mock-study-3': [
    { label: 'Books', items: ['Reading'] },
    { label: 'General Interests', items: ['Biology', 'Libraries'] },
  ],
  'mock-org-1': [
    { label: 'General Interests', items: ['Volunteering', 'Sustainability', 'Community'] },
  ],
  'mock-org-2': [
    { label: 'General Interests', items: ['Design', 'Workshops', 'Entrepreneurship'] },
  ],
  'mock-org-3': [
    { label: 'General Interests', items: ['Running', 'Wellness', 'Local events'] },
  ],
};

export default function Home({ user }: HomeProps) {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [profileId, setProfileId] = useState('');
  const [profilesLoading, setProfilesLoading] = useState(Boolean(user));
  const [profileError, setProfileError] = useState('');
  const [discovery, setDiscovery] = useState<DiscoveryState | null>(null);
  const [minimumScore, setMinimumScore] = useState(50);
  const [swipeDirection, setSwipeDirection] = useState<SwipeDirection>(null);
  const [decisionMessage, setDecisionMessage] = useState('');
  const [decisionError, setDecisionError] = useState('');
  const [decisionSaving, setDecisionSaving] = useState(false);
  const [mockIndex, setMockIndex] = useState(0);

  useEffect(() => {
    if (!user) {
      setProfilesLoading(false);
      return;
    }

    let cancelled = false;
    async function loadProfiles() {
      try {
        const data = await getProfiles();
        if (!cancelled) {
          setProfiles(data);
          setProfileId(data[0]?.id ?? '');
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
  }, [profileId, minimumScore]);

  useEffect(() => {
    setMockIndex(0);
    setSwipeDirection(null);
  }, [profileId, minimumScore]);

  const selectedProfile = profiles.find((profile) => profile.id === profileId);
  const currentDiscovery =
    discovery?.profileId === profileId && discovery.minimum === minimumScore
      ? discovery
      : undefined;
  const mockCandidates = selectedProfile && minimumScore > 0
    ? MOCK_PROFILES[selectedProfile.mode].filter(
      (mockProfile) => mockProfile.score >= minimumScore,
    )
    : [];
  const mockCandidate = mockCandidates[mockIndex];
  const candidate: MatchCandidate | undefined =
    minimumScore > 0
      ? mockCandidate ?? currentDiscovery?.data?.results[0]
      : undefined;
  const interestSections = candidate
    ? candidate.profileId.startsWith('mock-')
      ? MOCK_INTEREST_SECTIONS[candidate.profileId] ?? []
      : [{ label: 'Shared Interests', items: candidate.sharedInterests }]
    : [];

  async function handleDecision(decision: 'connect' | 'skip') {
    if (!candidate || decisionSaving) return;

    setDecisionSaving(true);
    setDecisionError('');
    setDecisionMessage('');
    setSwipeDirection(decision === 'connect' ? 'right' : 'left');

    try {
      const result = candidate.profileId.startsWith('mock-')
        ? { matched: false }
        : await saveProfileDecision(profileId, candidate.profileId, decision);
      window.setTimeout(() => {
        if (candidate.profileId.startsWith('mock-')) {
          setMockIndex((current) => current + 1);
        } else {
          setDiscovery((current) => {
            if (!current?.data) return current;
            return {
              ...current,
              data: {
                ...current.data,
                results: current.data.results.filter(
                  (match) => match.profileId !== candidate.profileId,
                ),
                total: Math.max(0, current.data.total - 1),
              },
            };
          });
        }

        setSwipeDirection(null);
      }, 280);
      setDecisionMessage(
        result.matched
          ? "It's a match! You both chose Connect."
          :           decision === 'connect'
            ? 'Connection saved.'
            : 'Profile skipped.',
      );
    } catch (error) {
      setSwipeDirection(null);
      setDecisionError(
        error instanceof Error ? error.message : 'Unable to save your choice.',
      );
    } finally {
      setDecisionSaving(false);
    }
  }

  async function handleReport() {
    if (!candidate || candidate.profileId.startsWith('mock-')) return;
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
            <p className="dashboard-alert" role="alert">{currentDiscovery.error}</p>
          ) : candidate ? (
            <article className={`swipe-card${swipeDirection ? ` swipe-${swipeDirection}` : ''}`}>
              <div className="swipe-card-placeholder" aria-hidden="true">
                <span className="user-placeholder-icon" />
              </div>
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
                            <span key={interest}>{interest}</span>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>
              {!candidate.profileId.startsWith('mock-') && (
                <button type="button" className="matching-report-button" onClick={() => void handleReport()}>
                  Report profile
                </button>
              )}
            </article>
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
                setProfileId(event.target.value);
              }}
              disabled={profilesLoading || profiles.length === 0}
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
              onChange={(event) => setMinimumScore(Number(event.target.value))}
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
            {mockCandidates.length - mockIndex + (currentDiscovery?.data?.total ?? 0)}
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
      {decisionError && <p className="dashboard-alert" role="alert">{decisionError}</p>}
      {decisionMessage && <p className="dashboard-success" role="status">{decisionMessage}</p>}
    </section>
  );
}
