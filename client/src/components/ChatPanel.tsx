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
}

interface HistoryState {
  version: number;
  messages: ChatMessage[];
  myProfileId: string;
  error?: string;
}

export default function ChatPanel({ matchId, name, onMessageSent, liveRefresh,}: ChatPanelProps) {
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
  }, [matchId, refresh, liveRefresh]);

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
    <section aria-label={`Conversation with ${name}`}>
      <h3>{name}</h3>

      <button
        type="button"
        disabled={sending || loading}
        onClick={() => setRefresh((current) => current + 1)}
      >
        Refresh messages
      </button>

      {loading ? (
        <p role="status">Loading messages…</p>
      ) : history?.error ? (
        <p role="alert">{history.error}</p>
      ) : (
        <div
          style={{
            maxHeight: '360px',
            overflowY: 'auto',
            padding: '12px 0',
          }}
        >
          {history?.messages.length ? (
            history.messages.map((message) => (
              <div
                key={message.id}
                style={{
                  padding: '10px 14px',
                  margin: '8px 0',
                  borderRadius: '12px',
                  backgroundColor:
                    message.senderProfileId === history.myProfileId
                      ? '#e9e3ff'
                      : '#eee',
                  color: '#18202b',
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'anywhere',
                }}
              >
                <strong>
                  {message.senderProfileId === history.myProfileId
                    ? 'You'
                    : name}
                </strong>
                <p style={{ margin: '6px 0 0' }}>{message.body}</p>
              </div>
            ))
          ) : (
            <p>No messages yet. Say hello!</p>
          )}
        </div>
      )}

      <form onSubmit={handleSend}>
        <label htmlFor="chat-message">Message</label>
        <textarea
          id="chat-message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={sending || loading || Boolean(history?.error)}
          maxLength={2000}
          rows={3}
          style={{
            display: 'block',
            width: '100%',
            boxSizing: 'border-box',
            padding: '10px',
            margin: '8px 0',
          }}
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