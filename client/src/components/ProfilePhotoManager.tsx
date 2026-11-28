import { useEffect, useState, type ChangeEvent } from 'react';
import {
  deleteProfilePhoto,
  getProfilePhotos,
  uploadProfilePhoto,
  type ProfilePhoto,
} from '../api/profileService';
import ProfilePhotoImage from './ProfilePhotoImage';

interface Props {
  profileId: string;
  scope?: 'profiles' | 'club-media';
  onCancel: () => void;
  onSaved: () => void;
}

export default function ProfilePhotoManager({ profileId, onCancel, onSaved, scope = 'profiles' }: Props) {
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void getProfilePhotos(profileId, scope).then(setPhotos).catch((loadError) => {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load photos.');
    }).finally(() => setLoading(false));
  }, [profileId, scope]);

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const photo = await uploadProfilePhoto(profileId, file, scope);
      setPhotos((current) => [...current, photo]);
      onSaved();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload photo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(photoId: string) {
    setBusy(true);
    try {
      await deleteProfilePhoto(profileId, photoId, scope);
      setPhotos((current) => current.filter((photo) => photo.id !== photoId));
      onSaved();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to remove photo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="profile-photo-manager">
      <div className="profile-photo-manager-header">
        <div><p className="profile-eyebrow">Media</p><h3>{scope === 'club-media' ? 'Club photos' : 'Profile photos'}</h3><p>Upload up to 9 JPG, PNG, or WebP images.</p></div>
        <button type="button" onClick={onCancel} disabled={busy}>Close</button>
      </div>
      <div className="profile-photo-grid">
        {photos.map((photo) => (
          <div className="profile-photo-slot" key={photo.id}>
            <ProfilePhotoImage src={photo.url} alt={`Profile photo ${photo.position}`} className="profile-photo-slot-image" />
            <button type="button" className="profile-photo-remove" onClick={() => void handleDelete(photo.id)} disabled={busy}>×</button>
          </div>
        ))}
        {loading && <p role="status">Loading photos…</p>}
        {!loading && photos.length < 9 && (
          <label className="profile-photo-slot-add">
            <span aria-hidden="true">+</span><span>Add photo</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void handleUpload(event)} disabled={busy} />
          </label>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </aside>
  );
}
