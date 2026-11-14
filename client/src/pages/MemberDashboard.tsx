import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getProfiles,
  getDiscovery,
  saveProfileDecision,
  type UserProfile,
  type DiscoveryResponse,
  getProfileMatches,
  type ProfileMatch,
  getProfileConversations,
  type ProfileConversation,
  unmatchProfile,
  blockMatchedUser,
} from '../api/profileService';
import type { User } from '../App';
import MatchCard from '../components/MatchCard';
import ChatPanel from '../components/ChatPanel';
import { io } from 'socket.io-client';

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
  const [decisionSaving, setDecisionSaving] = useState(false);
  const [decisionError, setDecisionError] = useState('');
  const [decisionMessage, setDecisionMessage] = useState('');
  const [matchesState, setMatchesState] = useState<{
    profileId: string;
    data?: ProfileMatch[];
    error?: string;
  } | null>(null);
  const [matchesRefresh, setMatchesRefresh] = useState(0);
  const [minScore, setMinScore] = useState(50);
  const [selectedChat, setSelectedChat] = useState<{
    matchId: string;
    name: string;
    profileId: string;
  } | null>(null);

  const [conversationsState, setConversationsState] = useState<{
    profileId: string;
    data?: ProfileConversation[];
    error?: string;
  } | null>(null);

  const [conversationsRefresh, setConversationsRefresh] = useState(0);

  const [liveRefresh, setLiveRefresh] = useState(0);
  const [liveConnected, setLiveConnected] = useState(false);

  const [unmatching, setUnmatching] = useState(false);
  const [matchActionError, setMatchActionError] = useState('');
  const [matchActionMessage, setMatchActionMessage] = useState('');

  const [blocking, setBlocking] = useState(false);
  const [discoveryRefresh, setDiscoveryRefresh] = useState(0);


  useEffect(() => {
    let disposed = false;

    const socket = io({
      autoConnect: false,
      withCredentials: true,
      transports: ['websocket'],
      auth: (callback) => {
        void fetch('/api/auth/csrf', {
          credentials: 'include',
          cache: 'no-store',
        })
          .then(async (response) => {
            if (!response.ok) throw new Error('Unable to authenticate.');

            const data = await response.json();

            if (typeof data.csrfToken !== 'string') {
              throw new Error('Missing request token.');
            }

            if (!disposed) callback({ csrfToken: data.csrfToken });
          })
          .catch(() => {
            if (!disposed) callback({ csrfToken: '' });
          });
      },
    });

    function refreshMessages() {
      setLiveRefresh((current) => current + 1);
      setConversationsRefresh((current) => current + 1);
      setMatchesRefresh((current) => current + 1);
    }

    socket.on('connect', () => {
      setLiveConnected(true);
      refreshMessages();
    });

    socket.on('disconnect', () => {
      setLiveConnected(false);
    });

    socket.on('connect_error', () => {
      setLiveConnected(false);
    });

    socket.on('messages:changed', refreshMessages);

    socket.on('relationships:changed', () => {
      setDiscovery(null);
      setDiscoveryRefresh((current) => current + 1);
    });

    socket.connect();

    return () => {
      disposed = true;
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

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
  }, [profileId, minScore, discoveryRefresh]);

    useEffect(() => {
    if (!profileId) return;

    let cancelled = false;

    async function loadMatches() {
      try {
        const data = await getProfileMatches(profileId);

        if (!cancelled) {
          setMatchesState({ profileId, data });
        }
      } catch (error) {
        if (!cancelled) {
          setMatchesState({
            profileId,
            error: error instanceof Error
              ? error.message
              : 'Unable to load matches.',
          });
        }
      }
    }

    void loadMatches();

    return () => {
      cancelled = true;
    };
  }, [profileId, matchesRefresh]);

  const currentMatches =
    matchesState?.profileId === profileId
      ? matchesState
      : undefined;

    useEffect(() => {
    if (!profileId || panel !== 'messages') return;

    let cancelled = false;

    async function loadConversations() {
      try {
        const data = await getProfileConversations(profileId);

        if (!cancelled) {
          setConversationsState({ profileId, data });
        }
      } catch (error) {
        if (!cancelled) {
          setConversationsState({
            profileId,
            error: error instanceof Error
              ? error.message
              : 'Unable to load conversations.',
          });
        }
      }
    }

    void loadConversations();

    return () => {
      cancelled = true;
    };
  }, [profileId, panel, conversationsRefresh]);

  const currentConversations =
    conversationsState?.profileId === profileId
      ? conversationsState
      : undefined;

  // Only display results belonging to the selected profile.
    const currentDiscovery =
    discovery?.profileId === profileId &&
    discovery.minimum === minScore
      ? discovery
      : undefined;

    async function handleDecision(
    targetProfileId: string,
    decision: 'connect' | 'skip',
  ) {
    if (decisionSaving || !profileId) return;

    const sourceProfileId = profileId;

    setDecisionSaving(true);
    setDecisionError('');
    setDecisionMessage('');

    try {
      const result = await saveProfileDecision(
        sourceProfileId,
        targetProfileId,
        decision,
      );

            if (result.matched) {
        setMatchesRefresh((current) => current + 1);
        setPanel('matches');
      }

      setDiscovery((current) => {
        if (
          current?.profileId !== sourceProfileId ||
          !current.data
        ) {
          return current;
        }

        const results = current.data.results.filter(
          (candidate) => candidate.profileId !== targetProfileId,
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
            ? 'Connection saved. A match forms if they connect too.'
            : 'Profile skipped for seven days.',
      );
    } catch (error) {
      setDecisionError(
        error instanceof Error
          ? error.message
          : 'Unable to save your choice.',
      );
    } finally {
      setDecisionSaving(false);
    }
  }    

  async function handleUnmatch(matchId: string, name: string) {
    if (unmatching || blocking) return;

    const confirmed = window.confirm(
      `Unmatch with ${name}? This ends this match for both of you, ` +
      'and you will no longer be able to message each other in this match.',
    );

    if (!confirmed) return;

    setUnmatching(true);
    setMatchActionError('');
    setMatchActionMessage('');

    try {
      await unmatchProfile(matchId);

      setSelectedChat((current) =>
        current?.matchId === matchId ? null : current,
      );

      setMatchesState((current) => {
        if (!current?.data) return current;

        return {
          ...current,
          data: current.data.filter(
            (match) => match.matchId !== matchId,
          ),
        };
      });

      setConversationsState((current) => {
        if (!current?.data) return current;

        return {
          ...current,
          data: current.data.filter(
            (conversation) => conversation.matchId !== matchId,
          ),
        };
      });

      setMatchesRefresh((current) => current + 1);
      setConversationsRefresh((current) => current + 1);
      setMatchActionMessage(`You unmatched with ${name}.`);
    } catch (error) {
      setMatchActionError(
        error instanceof Error
          ? error.message
          : 'Unable to end this match.',
      );
    } finally {
      setUnmatching(false);
    }
  }

  async function handleBlock(matchId: string, name: string) {
    if (blocking || unmatching) return;

    const confirmed = window.confirm(
      `Block ${name}? This ends all matches between your accounts ` +
      'and prevents discovery and messaging across every mode.',
    );

    if (!confirmed) return;

    setBlocking(true);
    setMatchActionError('');
    setMatchActionMessage('');

    try {
      await blockMatchedUser(matchId);

      setSelectedChat(null);
      setMatchesState(null);
      setConversationsState(null);
      setDiscovery(null);

      setMatchesRefresh((current) => current + 1);
      setConversationsRefresh((current) => current + 1);
      setDiscoveryRefresh((current) => current + 1);

      setMatchActionMessage(`You blocked ${name} across all modes.`);
    } catch (error) {
      setMatchActionError(
        error instanceof Error
          ? error.message
          : 'Unable to block this account.',
      );
    } finally {
      setBlocking(false);
    }
  }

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
                    <p role="status">
            {liveConnected
              ? 'Live messaging connected'
              : 'Live messaging offline — use Refresh for updates'}
          </p>

                    {matchActionError && (
            <p role="alert">{matchActionError}</p>
          )}

          {matchActionMessage && (
            <p role="status">{matchActionMessage}</p>
          )}

                    {panel === 'matches' ? (
            <>
              <button
                type="button"
                onClick={() =>
                  setMatchesRefresh((current) => current + 1)
                }
                disabled={!profileId}
              >
                Refresh matches
              </button>

              {!profileId ? (
                <p>Select a profile to view matches.</p>
              ) : !currentMatches ? (
                <p role="status">Loading matches…</p>
              ) : currentMatches.error ? (
                <p role="alert">{currentMatches.error}</p>
              ) : currentMatches.data?.length ? (
                <ul style={{ listStyle: 'none', padding: 0 }}>
                  {currentMatches.data.map((match) => (
                    <li
                      key={match.matchId}
                      style={{
                        padding: '16px',
                        marginTop: '12px',
                        border: '1px solid #ccc',
                        borderRadius: '8px',
                      }}
                    >
                      <strong>{match.displayName}</strong>
                                            <button
                        type="button"
                        onClick={() => {
                          setSelectedChat({
                            matchId: match.matchId,
                            name: match.displayName,
                            profileId,
                          });
                          setPanel('messages');
                        }}
                        style={{ marginLeft: '12px' }}
                      >
                        Message
                      </button>

                        <button
                        type="button"
                        disabled={blocking || unmatching}
                        onClick={() =>
                          void handleBlock(
                            match.matchId,
                            match.displayName,
                          )
                        }
                        style={{ marginLeft: '12px' }}
                      >
                        {blocking ? 'Blocking…' : 'Block'}
                      </button>

                        <button
                        type="button"
                        disabled={unmatching || blocking}
                        onClick={() =>
                          void handleUnmatch(
                            match.matchId,
                            match.displayName,
                          )
                        }
                        style={{ marginLeft: '12px' }}
                      >
                        {unmatching ? 'Please wait…' : 'Unmatch'}
                      </button>
                      <p style={{ margin: '6px 0 0' }}>
                        {match.mode.replaceAll('_', ' ')} · Mutual match
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  No mutual matches yet. When you both connect,
                  your match will appear here.
                </p>
              )}
            </>
          ) : (
                                    <>
              <button
                type="button"
                disabled={!profileId}
                onClick={() =>
                  setConversationsRefresh((current) => current + 1)
                }
              >
                Refresh conversations
              </button>

              {!profileId ? (
                <p>Select a profile to view conversations.</p>
              ) : !currentConversations ? (
                <p role="status">Loading conversations…</p>
              ) : currentConversations.error ? (
                <p role="alert">{currentConversations.error}</p>
              ) : currentConversations.data?.length ? (
                <ul style={{ listStyle: 'none', padding: 0 }}>
                  {currentConversations.data.map((conversation) => (
                    <li key={conversation.matchId}>
                      <button
                        type="button"
                        aria-pressed={
                          selectedChat?.profileId === profileId &&
                          selectedChat.matchId === conversation.matchId
                        }
                        onClick={() => {
                          setSelectedChat({
                            matchId: conversation.matchId,
                            name: conversation.displayName,
                            profileId,
                          });
                        }}
                        style={{
                          display: 'block',
                          width: '100%',
                          textAlign: 'left',
                          padding: '12px',
                          margin: '8px 0',
                          border: '1px solid #ccc',
                          borderRadius: '8px',
                        }}
                      >
                        <strong>{conversation.displayName}</strong>
                        <span
                          style={{
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            maxWidth: '100%',
                          }}
                        >
                          {conversation.lastSenderProfileId === profileId
                            ? 'You: '
                            : ''}
                          {conversation.lastMessage}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  No conversations yet. Open a match and send
                  the first message.
                </p>
              )}

              {selectedChat?.profileId === profileId && (
                <ChatPanel
                  key={`${profileId}:${selectedChat.matchId}`}
                  matchId={selectedChat.matchId}
                  name={selectedChat.name}
                  onMessageSent={() =>
                    setConversationsRefresh((current) => current + 1)
                  }
                  liveRefresh={liveRefresh}
                />
              )}
            </>
          )}
        </section>
      </div>

      <section aria-labelledby="discovery-heading" style={{ flex: '1 1 400px', maxWidth: '500px', backgroundColor: '#f4f4f4', padding: '20px', borderRadius: '8px' }}>
        <h3 id="discovery-heading">Discover Matches</h3>
        {decisionError && <p role="alert">{decisionError}</p>}
        {decisionMessage && <p role="status">{decisionMessage}</p>}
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
                  currentDiscovery.data.results.slice(0, 1).map((match) => (
                    <MatchCard
                      key={match.profileId}
                      name={match.displayName}
                      score={match.score}
                      sharedInterests={match.sharedInterests}
                      disabled={decisionSaving}
                      onConnect={() => void handleDecision(match.profileId, 'connect')}
                      onSkip={() => void handleDecision(match.profileId, 'skip')}
                      bio={match.bio}
                      photoUrl={match.photoUrl}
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
