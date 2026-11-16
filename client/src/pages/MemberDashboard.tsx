import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getProfiles,
  getProfileMatches,
  type ProfileMatch,
  getProfileConversations,
  type ProfileConversation,
  unmatchProfile,
  blockMatchedUser,
} from '../api/profileService';
import type { User } from '../App';
import ChatPanel from '../components/ChatPanel';
import { io } from 'socket.io-client';

interface DashboardProps {
  user: User;
}

const MOCK_MATCHES: ProfileMatch[] = [
  {
    matchId: 'mock-match-riley',
    profileId: 'mock-friends-1',
    displayName: 'Riley',
    mode: 'friends',
    matchedAt: '2026-01-01T12:00:00.000Z',
  },
  {
    matchId: 'mock-match-maya',
    profileId: 'mock-dating-1',
    displayName: 'Maya',
    mode: 'dating',
    matchedAt: '2026-01-02T12:00:00.000Z',
  },
];

const MOCK_CONVERSATIONS: ProfileConversation[] = [
  {
    matchId: 'mock-match-riley',
    profileId: 'mock-friends-1',
    displayName: 'Riley',
    mode: 'friends',
    lastMessage: 'Hey! I’m Riley. We should compare interests sometime.',
    lastMessageAt: '2026-01-01T12:00:00.000Z',
    lastSenderProfileId: 'mock-friends-1',
  },
  {
    matchId: 'mock-match-maya',
    profileId: 'mock-dating-1',
    displayName: 'Maya',
    mode: 'dating',
    lastMessage: 'Coffee and live music are a great combination.',
    lastMessageAt: '2026-01-02T12:00:00.000Z',
    lastSenderProfileId: 'mock-dating-1',
  },
];

function isMockMatch(matchId: string) {
  return matchId.startsWith('mock-match-');
}

export default function MemberDashboard({ user }: DashboardProps) {
  const navigate = useNavigate();
  const [profileId, setProfileId] = useState('');
  const [matchesState, setMatchesState] = useState<{
    profileId: string;
    data?: ProfileMatch[];
    error?: string;
  } | null>(null);
  const [matchesRefresh, setMatchesRefresh] = useState(0);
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

  useEffect(() => {
    let disposed = false;

    const socket = io({
      autoConnect: false,
      withCredentials: true,
      transports: ['websocket'],
      auth: (callback: (data: { csrfToken: string }) => void) => {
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

    socket.connect();

    return () => {
      disposed = true;
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadProfile() {
      try {
        const data = await getProfiles();
        if (!cancelled) {
          if (data.length === 0) {
            navigate('/onboarding', { replace: true });
            return;
          }
          setProfileId(data[0].id);
        }
      } catch {
        if (!cancelled) setProfileId('');
      }
    }

    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

    useEffect(() => {
    if (!profileId) return;

    let cancelled = false;

    async function loadMatches() {
      try {
        const data = await getProfileMatches(profileId);

        if (!cancelled) {
          setMatchesState({ profileId, data: [...MOCK_MATCHES, ...data] });
        }
      } catch (error) {
        if (!cancelled) {
          setMatchesState({ profileId, data: MOCK_MATCHES });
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
    if (!profileId) return;

    let cancelled = false;

    async function loadConversations() {
      try {
        const data = await getProfileConversations(profileId);

        if (!cancelled) {
          setConversationsState({
            profileId,
            data: [...MOCK_CONVERSATIONS, ...data],
          });
        }
      } catch (error) {
        if (!cancelled) {
          setConversationsState({ profileId, data: MOCK_CONVERSATIONS });
        }
      }
    }

    void loadConversations();

    return () => {
      cancelled = true;
    };
  }, [profileId, conversationsRefresh]);

  const currentConversations =
    conversationsState?.profileId === profileId
      ? conversationsState
      : undefined;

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
      if (isMockMatch(matchId)) {
        setMatchesState((current) =>
          current?.data
            ? {
                ...current,
                data: current.data.filter((match) => match.matchId !== matchId),
              }
            : current,
        );
        setConversationsState((current) =>
          current?.data
            ? {
                ...current,
                data: current.data.filter(
                  (conversation) => conversation.matchId !== matchId,
                ),
              }
            : current,
        );
        setSelectedChat(null);
        setMatchActionMessage(`You unmatched with ${name}.`);
        return;
      }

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
      if (isMockMatch(matchId)) {
        setSelectedChat(null);
        setMatchesState((current) =>
          current?.data
            ? {
                ...current,
                data: current.data.filter((match) => match.matchId !== matchId),
              }
            : current,
        );
        setConversationsState((current) =>
          current?.data
            ? {
                ...current,
                data: current.data.filter(
                  (conversation) => conversation.matchId !== matchId,
                ),
              }
            : current,
        );
        setMatchActionMessage(`You blocked ${name} across all modes.`);
        return;
      }

      await blockMatchedUser(matchId);

      setSelectedChat(null);
      setMatchesState(null);
      setConversationsState(null);

      setMatchesRefresh((current) => current + 1);
      setConversationsRefresh((current) => current + 1);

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
    <div className="dashboard-page">
      <header className="dashboard-hero">
        <p className="profile-eyebrow">Your space</p>
        <h2>Member Dashboard</h2>
        <p>Welcome back, {user.email || 'Member'}.</p>
      </header>
      <div className="dashboard-layout">
        <section className="dashboard-panel dashboard-activity" aria-label="Matches">
          <div className="dashboard-section-heading">
            <div>
              <p className="profile-eyebrow">Stay connected</p>
              <h3>Your matches</h3>
            </div>
          </div>
          {matchActionError && (
            <p className="dashboard-alert" role="alert">{matchActionError}</p>
          )}
          {matchActionMessage && (
            <p className="dashboard-success" role="status">{matchActionMessage}</p>
          )}
              <button
                type="button"
                className="dashboard-action-button dashboard-refresh-button"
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
                <ul className="dashboard-list">
                  {currentMatches.data.map((match) => (
                    <li
                      key={match.matchId}
                      className="dashboard-match-row"
                    >
                      <div className="dashboard-match-photo dashboard-match-placeholder" aria-hidden="true">
                        <span className="user-placeholder-icon" />
                      </div>
                      <div className="dashboard-match-content">
                        <strong>{match.displayName}</strong>
                        <p className="dashboard-match-meta">
                          {match.mode.replaceAll('_', ' ')} · Mutual match
                        </p>
                        <div className="dashboard-match-actions">
                          <button
                        type="button"
                        onClick={() => {
                          setSelectedChat({
                            matchId: match.matchId,
                            name: match.displayName,
                            profileId,
                          });
                        }}
                        className="dashboard-action-button"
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
                        className="dashboard-action-button dashboard-danger-button"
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
                        className="dashboard-action-button dashboard-danger-button"
                      >
                        {unmatching ? 'Please wait…' : 'Unmatch'}
                        </button>
                      </div>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  No mutual matches yet. When you both connect,
                  your match will appear here.
                </p>
              )}
        </section>

        <section className="dashboard-panel dashboard-messages" aria-label="Messages">
          <div className="dashboard-section-heading">
            <div>
              <p className="profile-eyebrow">Stay connected</p>
              <h3>Your conversations</h3>
            </div>
          </div>
          <p className={`dashboard-live-status${liveConnected ? ' connected' : ''}`} role="status">
            {liveConnected
              ? 'Live messaging connected'
              : 'Live messaging offline — use Refresh for updates'}
          </p>
              <button
                type="button"
                className="dashboard-action-button dashboard-refresh-button"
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
                <ul className="dashboard-list">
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
                        className="dashboard-conversation-row"
                      >
                        <strong>{conversation.displayName}</strong>
                        <span
                          className="dashboard-conversation-preview"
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
                  mock={isMockMatch(selectedChat.matchId)}
                  onMessageSent={() =>
                    setConversationsRefresh((current) => current + 1)
                  }
                  liveRefresh={liveRefresh}
                />
              )}
        </section>
      </div>
    </div>
  );
}
