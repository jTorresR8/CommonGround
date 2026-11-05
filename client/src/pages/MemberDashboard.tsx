import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getProfiles, getDiscovery, type UserProfile, type DiscoveryResponse, } from '../api/profileService';
import type { User } from '../App';
import MatchCard from '../components/MatchCard';

interface DashboardProps {
  user: User;
}

interface DiscoveryState {
  profileId: string;
  minimum: number;
  data?: DiscoveryResponse;
  error?: string;
}

export default function MemberDashboard({ user }: DashboardProps) {
  const [discovery, setDiscovery] = useState<DiscoveryState | null>(null);
  const [panel, setPanel] = useState<'matches' | 'messages'>('messages');
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [profileId, setProfileId] = useState('');
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [minScore, setMinScore] = useState(50);

  useEffect(() => {
    let cancelled = false;
    async function loadProfiles() {
      try {
        const data = await getProfiles();
        if (!cancelled) {
          setProfiles(data);
          setProfileId(data[0]?.id ?? '');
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
  }, []);

    useEffect(() => {
    if (!profileId) return;

    let cancelled = false;

    async function loadDiscovery() {
      try {
        const data = await getDiscovery(profileId, minScore);

        if (!cancelled) {
          setDiscovery({ profileId, minimum: minScore, data });
        }
      } catch (error) {
        if (!cancelled) {
          setDiscovery({
            profileId,
            minimum: minScore,
            error: error instanceof Error
              ? error.message
              : 'Unable to load recommendations.',
          });
        }
      }
    }

    const timeout = window.setTimeout(() => {
      void loadDiscovery();
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [profileId, minScore]);

  // Only display results belonging to the selected profile.
    const currentDiscovery =
    discovery?.profileId === profileId &&
    discovery.minimum === minScore
      ? discovery
      : undefined;

  return (
    <div style={{ padding: '20px', display: 'flex', gap: '40px', flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 400px', maxWidth: '600px' }}>
        <h2>Member Dashboard</h2>
        <p>Welcome, {user.email || 'Member'}!</p>
        <section aria-label="Matches and messages" style={{ border: '1px solid #ccc', padding: '20px', borderRadius: '8px', minHeight: '350px' }}>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button type="button" aria-pressed={panel === 'matches'} onClick={() => setPanel('matches')}>Matches</button>
            <button type="button" aria-pressed={panel === 'messages'} onClick={() => setPanel('messages')}>Messages</button>
          </div>
          <h3>{panel === 'matches' ? 'Your matches' : 'Your conversations'}</h3>
          <p>{panel === 'matches'
            ? 'Mutual matches will appear here once connecting is available.'
            : 'Conversations will appear here once messaging is available.'}</p>
        </section>
      </div>

      <section aria-labelledby="discovery-heading" style={{ flex: '1 1 400px', maxWidth: '500px', backgroundColor: '#f4f4f4', padding: '20px', borderRadius: '8px' }}>
        <h3 id="discovery-heading">Discover Matches</h3>
        {profilesLoading ? (
          <p role="status">Loading profiles…</p>
        ) : profileError ? (
          <p role="alert">{profileError}</p>
        ) : profiles.length === 0 ? (
          <p><Link to="/profile">Create a profile</Link> to get started.</p>
        ) : (
          <>
            <label htmlFor="discovery-profile">Discover as:</label>
            <select
              id="discovery-profile"
              value={profileId}
              onChange={(event) => {
                setDiscovery(null);
                setProfileId(event.target.value)}}
              style={{ display: 'block', width: '100%', padding: '8px', margin: '8px 0 16px' }}
            >
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.displayName} — {profile.mode.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
            <p><Link to="/profile">Manage interests and preferences</Link></p>
                <div style={{ marginBottom: '20px' }}>
              <label
                htmlFor="minimum-compatibility"
                style={{
                  display: 'block',
                  marginBottom: '8px',
                  fontWeight: 'bold',
                }}
              >
                Minimum Compatibility Score: {minScore}%
              </label>

              <input
                id="minimum-compatibility"
                type="range"
                min={0}
                max={100}
                step={1}
                value={minScore}
                onChange={(event) => {
                  setMinScore(Number(event.target.value));
                }}
                style={{ width: '100%', accentColor: '#007bff' }}
              />
            </div>
                        {!currentDiscovery ? (
              <p role="status">Finding profiles…</p>
            ) : currentDiscovery.error ? (
              <p role="alert">{currentDiscovery.error}</p>
            ) : currentDiscovery.data ? (
              <>
                <p>
                  {currentDiscovery.data.total} eligible profiles
                </p>

                {currentDiscovery.data.results.length === 0 ? (
                  <p>No profiles to discover yet.</p>
                ) : (
                  currentDiscovery.data.results.map((match) => (
                    <MatchCard
                      key={match.profileId}
                      name={match.displayName}
                      score={match.score}
                      sharedInterests={match.sharedInterests}
                    />
                  ))
                )}

                {currentDiscovery.data.hasMore && (
                  <p>
                    Showing the first batch of recommendations.
                    Additional results are available.
                  </p>
                )}
              </>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
