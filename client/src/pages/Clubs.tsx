import { useEffect, useState } from 'react';
import AddClub from '../components/AddClub';
import { Link } from 'react-router-dom';

type Club = {
  id: string;
  name: string;
};

type ClubView = 'matched' | 'managed';

export default function Clubs() {
  const [view, setView] = useState<ClubView>('matched');
  const [lists, setLists] = useState<Record<ClubView, Club[]> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function loadClubs(path: string): Promise<Club[]> {
      const response = await fetch(`/api/clubs/${path}`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Unable to load your clubs.');
      const data = await response.json();
      return data.clubs;
    }

    async function load() {
      try {
        const [matched, managed] = await Promise.all([
          loadClubs('joined'),
          loadClubs('managed'),
        ]);
        if (!controller.signal.aborted) setLists({ matched, managed });
      } catch {
        if (!controller.signal.aborted) setError('Unable to load your clubs.');
      }
    }

    void load();
    return () => controller.abort();
  }, []);

  return (
    <section>
      <h1>Clubs</h1>

      <div className="theme-toggle" role="group" aria-label="Choose a club list">
        <button
          type="button"
          className={`theme-button${view === 'matched' ? ' active' : ''}`}
          aria-pressed={view === 'matched'}
          onClick={() => setView('matched')}
        >
          Matched clubs
        </button>
        <button
          type="button"
          className={`theme-button${view === 'managed' ? ' active' : ''}`}
          aria-pressed={view === 'managed'}
          onClick={() => setView('managed')}
        >
          Clubs I manage
        </button>
      </div>

      {view === 'managed' && <AddClub />}
      {error && <p role="alert">{error}</p>}
      {!error && !lists && <p>Loading clubs…</p>}
      {lists && (
        lists[view].length > 0 ? (
          <ul className="clubs-list">
            {lists[view].map((club) => (
              <li key={club.id}>
                <Link className="profile-action-button club-board-link" to={`/clubs/${club.id}`}>{club.name}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="profile-interests-panel profile-interests-empty">
            {view === 'matched'
              ? 'You haven’t connected with any clubs yet.'
              : 'You don’t manage any clubs yet.'}
          </p>
        )
      )}
    </section>
  );
}