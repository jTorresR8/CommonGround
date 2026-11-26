import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import ProfilePhotoManager from '../components/ProfilePhotoManager';
import type { ProfilePhoto } from '../api/profileService';
import ClubInterests, { type ClubInterest } from '../components/ClubInterests';

type Board = {
  photos: ProfilePhoto[];
  name: string;
  description: string;
  announcement: string | null;
  canManage: boolean;
  meetingDetails: string | null;
  contactEmail: string | null;
  interests: ClubInterest[];
};

export default function ClubBoard() {
  const { clubId } = useParams();
  return <BoardContent key={clubId} clubId={clubId ?? ''} />;
}

function BoardContent({ clubId }: { clubId: string }) {
    const navigate = useNavigate();
    const [managePhotos, setManagePhotos] = useState(false);
    const [revision, setRevision] = useState(0);
    const [photoIndex, setPhotoIndex] = useState(0);
    const [board, setBoard] = useState<Board | null>(null);
    const [error, setError] = useState('');
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState({
        name: '',
        description: '',
        announcement: '',
    });
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');

    async function deleteBoard() {
        if (!board?.canManage || saving) return;
        if (!window.confirm(`Delete the board for ${board.name}? Its photos and club memberships will be removed.`)) return;

        setSaving(true);
        setError('');
        try {
            const tokenResponse = await fetch('/api/auth/csrf');
            if (!tokenResponse.ok) throw new Error('Refresh the page and try again.');
            const { csrfToken } = await tokenResponse.json();
            const response = await fetch(`/api/clubs/${encodeURIComponent(clubId)}`, {
                method: 'DELETE',
                headers: { 'X-CSRF-Token': csrfToken },
            });
            if (!response.ok) throw new Error('Could not delete the board.');
            navigate('/clubs', { replace: true });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not delete the board.');
            setSaving(false);
        }
    }

    async function saveDetails() {
        if (!board?.canManage || saving) return;

        setSaving(true);
        setSaveError('');

        try {
            const tokenResponse = await fetch('/api/auth/csrf');
            if (!tokenResponse.ok) throw new Error('Refresh the page and try again.');
            const { csrfToken } = await tokenResponse.json();

            const response = await fetch(`/api/clubs/${encodeURIComponent(clubId)}/details`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': csrfToken,
            },
            body: JSON.stringify(draft),
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not save club details.');

            setBoard(current => current ? { ...current, ...data.club } : current);
            setEditing(false);
        } catch (err) {
            setSaveError(err instanceof Error ? err.message : 'Could not save club details.');
        } finally {
            setSaving(false);
        }
        }

  useEffect(() => {
    const controller = new AbortController();

    async function loadBoard() {
      try {
        const response = await fetch(`/api/clubs/${encodeURIComponent(clubId)}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(
            response.status === 404 ? 'Club board not found.' : 'Unable to load the club board.'
          );
        }

        const { club } = await response.json();
        if (!controller.signal.aborted) setBoard(club);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Unable to load the club board.');
        }
      }
    }

    void loadBoard();
    return () => controller.abort();
  }, [clubId, revision]);

  return (
    <section>
      <Link to="/clubs">← Back to clubs</Link>
      {error && <p role="alert">{error}</p>}
      {!board && !error && <p>Loading board…</p>}

      {board && (
        <>
          <div className="profile-interests-panel">
            {board.photos.length > 0 && (
              <div className="club-gallery">
                <img src={(board.photos[photoIndex] ?? board.photos[0]).url} alt={board.name} />
                {board.photos.length > 1 && (
                  <div className="profile-photo-navigation" aria-label="Club photos" role="group">
                    <button type="button" aria-label="Previous photo" onClick={() => setPhotoIndex(i => (i + board.photos.length - 1) % board.photos.length)}>‹</button>
                    <span aria-live="polite">{photoIndex + 1} of {board.photos.length}</span>
                    <button type="button" aria-label="Next photo" onClick={() => setPhotoIndex(i => (i + 1) % board.photos.length)}>›</button>
                  </div>
                )}
              </div>
            )}
            {board.canManage && (managePhotos ? (
              <ProfilePhotoManager profileId={clubId} scope="club-media"
                onSaved={() => { setRevision(n => n + 1); setPhotoIndex(0); }}
                onCancel={() => setManagePhotos(false)} />
            ) : (
              <button className="profile-action-button" onClick={() => setManagePhotos(true)}>
                {board.photos.length ? 'Manage photos' : '+ Add photo'}
              </button>
            ))}
            {board.canManage && editing ? (
                <form
                className="profile-editor-details"
                onSubmit={event => {
                    event.preventDefault();
                    void saveDetails();
                }}
                >
                <h1>Edit club details</h1>

                <label htmlFor="club-name">Club name</label>
                <input
                    id="club-name"
                    value={draft.name}
                    maxLength={100}
                    required
                    disabled={saving}
                    onChange={event => setDraft({ ...draft, name: event.target.value })}
                />

                <label htmlFor="club-bio">Bio</label>
                <textarea
                    id="club-bio"
                    rows={5}
                    value={draft.description}
                    disabled={saving}
                    onChange={event => setDraft({ ...draft, description: event.target.value })}
                />

                <label htmlFor="club-announcement">Announcement</label>
                <textarea
                    id="club-announcement"
                    rows={3}
                    maxLength={2000}
                    value={draft.announcement}
                    disabled={saving}
                    onChange={event => setDraft({ ...draft, announcement: event.target.value })}
                />

                {saveError && <p role="alert">{saveError}</p>}
                <button type="submit" disabled={saving || !draft.name.trim()}>
                    {saving ? 'Saving…' : 'Save club details'}
                </button>
                <button className="profile-action-button" type="button" disabled={saving} onClick={() => setEditing(false)}>
                    Cancel
                </button>
                </form>
            ) : (
                <>
                <h1>{board.name}</h1>
                <p>{board.description}</p>
                <h2>Announcement</h2>
                <p>{board.announcement || 'No announcement yet.'}</p>

                {board.canManage && (
                  <div>
                  <button disabled={saving} className="profile-action-button" type="button" onClick={() => {
                    setDraft({ name: board.name, description: board.description, announcement: board.announcement ?? '' });
                    setSaveError('');
                    setEditing(true);
                  }}>Edit club details</button>
                  <button className="profile-delete-button" type="button" disabled={saving} onClick={deleteBoard}>Delete board</button>
                  </div>
                )}
                </>
            )}
              <ClubInterests
                clubId={clubId}
                interests={board.interests}
                editable={board.canManage && editing}
                onChange={interests => setBoard(current => current ? { ...current, interests } : current)}
              />
            </div>

          {board.meetingDetails && (
            <>
              <h2>Meeting details</h2>
              <p>{board.meetingDetails}</p>
            </>
          )}

          {board.contactEmail && (
            <p>Contact: <a href={`mailto:${board.contactEmail}`}>{board.contactEmail}</a></p>
          )}


        </>
      )}
    </section>
  );
}