import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import {
  getMatchMessages,
  sendMatchMessage,
  type ChatMessage,
} from '../api/profileService';

interface ChatPanelProps {
  matchId: string;
  name: string;
  liveRefresh: number;
  onMessageSent: () => void;
  mock?: boolean;
}

interface HistoryState {
  version: number;
  messages: ChatMessage[];
  myProfileId: string;
  error?: string;
}

export default function ChatPanel({
  matchId,
  name,
  onMessageSent,
  liveRefresh,
  mock = false,
}: ChatPanelProps) {
  const [history, setHistory] = useState<HistoryState | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');

  const sendingRef = useRef(false);
  const pendingMessage = useRef<{
    body: string;
    id: string;
  } | null>(null);

  const loading = history?.version !== refresh;

  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      try {
        if (mock) {
          setHistory({
            version: refresh,
            myProfileId: 'mock-current-user',
            messages: [
              {
                id: '1',
                senderProfileId: matchId,
                clientMessageId: 'mock-welcome',
                body: `Hey! I’m ${name}. We should compare interests sometime.`,
                createdAt: new Date().toISOString(),
              },
            ],
          });
          return;
        }

        const messages: ChatMessage[] = [];
        let after = '0';
        let myProfileId = '';

        while (true) {
          const page = await getMatchMessages(matchId, after);
          if (cancelled) return;

          messages.push(...page.messages);
          myProfileId = page.myProfileId;

          if (!page.hasMore) break;

          if (page.nextCursor === after) {
            throw new Error('Unable to load the remaining messages.');
          }

          after = page.nextCursor;
        }

        if (!cancelled) {
            setHistory((current) => {
                const combined = new Map<string, ChatMessage>();

                for (const message of current?.messages ?? []) {
                combined.set(message.id, message);
                }

                for (const message of messages) {
                combined.set(message.id, message);
                }

                return {
                version: refresh,
                myProfileId,
                messages: [...combined.values()].sort((a, b) =>
                    BigInt(a.id) < BigInt(b.id)
                    ? -1
                    : BigInt(a.id) > BigInt(b.id)
                        ? 1
                        : 0,
                ),
                };
            });
        }
      } catch (error) {
        if (!cancelled) {
          setHistory({
            version: refresh,
            messages: [],
            myProfileId: '',
            error: error instanceof Error
              ? error.message
              : 'Unable to load messages.',
          });
        }
      }
    }

    void loadHistory();

    return () => {
      cancelled = true;
    };
  }, [matchId, name, mock, refresh, liveRefresh]);

  async function handleSend(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const body = draft.trim();

    if (
      !body ||
      Array.from(body).length > 2000 ||
      sendingRef.current ||
      loading ||
      !history ||
      history.error
    ) {
      return;
    }

    if (pendingMessage.current?.body !== body) {
      pendingMessage.current = {
        body,
        id: crypto.randomUUID(),
      };
    }

    sendingRef.current = true;
    setSending(true);
    setSendError('');

    try {
      if (mock) {
        const message: ChatMessage = {
          id: String(Date.now()),
          senderProfileId: 'mock-current-user',
          clientMessageId: pendingMessage.current.id,
          body,
          createdAt: new Date().toISOString(),
        };

        setHistory((current) =>
          current
            ? { ...current, messages: [...current.messages, message] }
            : current,
        );
        setDraft('');
        pendingMessage.current = null;
        onMessageSent();
        return;
      }

      const message = await sendMatchMessage(
        matchId,
        body,
        pendingMessage.current.id,
      );

      setHistory((current) => {
        if (!current) return current;

        return {
          ...current,
          messages: current.messages.some(
            (saved) => saved.id === message.id,
          )
            ? current.messages
            : [...current.messages, message],
        };
      });

        setDraft('');
        pendingMessage.current = null;
        onMessageSent();
    } catch (error) {
      setSendError(
        error instanceof Error
          ? error.message
          : 'Unable to send your message.',
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return (
    <section className="dashboard-chat" aria-label={`Conversation with ${name}`}>
      <div className="dashboard-chat-heading">
        <div>
          <p className="profile-eyebrow">Conversation</p>
          <h3>{name}</h3>
        </div>

      <button
        className="dashboard-action-button"
        type="button"
        disabled={sending || loading}
        onClick={() => setRefresh((current) => current + 1)}
      >
        Refresh messages
      </button>
      </div>

      {loading ? (
        <p role="status">Loading messages…</p>
      ) : history?.error ? (
        <p role="alert">{history.error}</p>
      ) : (
        <div className="dashboard-chat-history">
          {history?.messages.length ? (
            history.messages.map((message) => (
              <div
                key={message.id}
                className={`dashboard-chat-message ${
                  message.senderProfileId === history.myProfileId ? 'mine' : ''
                }`}
              >
                <strong>
                  {message.senderProfileId === history.myProfileId
                    ? 'You'
                    : name}
                </strong>
                <p>{message.body}</p>
              </div>
            ))
          ) : (
            <p>No messages yet. Say hello!</p>
          )}
        </div>
      )}

      <form className="dashboard-chat-form" onSubmit={handleSend}>
        <label htmlFor="chat-message">Message</label>
        <textarea
          id="chat-message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={sending || loading || Boolean(history?.error)}
          maxLength={2000}
          rows={3}
        />

        <button
          type="submit"
          disabled={
            sending ||
            loading ||
            Boolean(history?.error) ||
            !draft.trim()
          }
        >
          {sending ? 'Sending…' : 'Send'}
        </button>

        {sendError && <p role="alert">{sendError}</p>}
      </form>
    </section>
  );
}