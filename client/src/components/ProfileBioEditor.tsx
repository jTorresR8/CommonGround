import { useState, type FormEvent } from 'react';
import { saveProfileBio, type UserProfile } from '../api/profileService';

export default function ProfileBioEditor({ profile, onSaved }: {
  profile: UserProfile;
  onSaved: (bio: string) => void;
}) {
  const [draft, setDraft] = useState(profile.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setStatus('');
    const bio = draft.trim();
    try {
      await saveProfileBio(profile.id, bio);
      onSaved(bio);
      setDraft(bio);
      setStatus(bio ? 'Bio saved.' : 'Bio removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your bio.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="profile-editor-details" aria-busy={saving} onSubmit={save}>
      <label htmlFor="profile-bio">Bio for your {profile.mode.replaceAll('_', ' ')} profile</label>
      <textarea id="profile-bio" rows={4} value={draft} disabled={saving}
        onChange={event => { setDraft(event.target.value); setStatus(''); setError(''); }} />
      <button type="submit" disabled={saving || draft.trim() === (profile.bio ?? '')}>
        {saving ? 'Saving…' : 'Save bio'}
      </button>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
