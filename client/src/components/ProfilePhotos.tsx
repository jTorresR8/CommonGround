import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  getProfilePhotos,
  uploadProfilePhoto,
  deleteProfilePhoto,
  type ProfilePhoto,
} from '../api/profileService';

interface ProfilePhotosProps {
  profileId: string;
  modeLabel: string;
}

export default function ProfilePhotos({
  profileId,
  modeLabel,
}: ProfilePhotosProps) {
  const inputId = useId();
  const busyRef = useRef(false);

  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadPhotos() {
      try {
        const saved = await getProfilePhotos(profileId);

        if (!cancelled) {
          setPhotos(saved);
          setError('');
        }
      } catch (error) {
        if (!cancelled) {
          setError(
            error instanceof Error
              ? error.message
              : 'Unable to load photos.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPhotos();

    return () => {
      cancelled = true;
    };
  }, [profileId]);

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';

    if (!file || busyRef.current || loading) return;

    setError('');
    setMessage('');

    if (photos.length >= 9) {
      setError('You can upload up to nine photos per profile.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('Choose a photo smaller than 10 MB.');
      return;
    }

    busyRef.current = true;
    setBusy(true);

    try {
      const photo = await uploadProfilePhoto(profileId, file);

      setPhotos((current) =>
        [...current, photo].sort((a, b) => a.position - b.position),
      );

      setMessage(`Photo added to your ${modeLabel} profile.`);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Unable to upload your photo.',
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleRemove(photoId: string) {
    if (busyRef.current) return;

    if (!window.confirm(`Remove this ${modeLabel} profile photo?`)) {
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setError('');
    setMessage('');

    try {
      await deleteProfilePhoto(profileId, photoId);

      setPhotos((current) =>
        current.filter((photo) => photo.id !== photoId),
      );

      setMessage('Photo removed.');
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Unable to remove this photo.',
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <section
      aria-label={`${modeLabel} profile photos`}
      aria-busy={busy || loading}
      style={{
        margin: '20px 0',
        padding: '20px',
        border: '1px solid #ccc',
        borderRadius: '16px',
      }}
    >
      <h3>{modeLabel} photos ({photos.length}/9)</h3>
      <p>
        These photos appear only on your {modeLabel} profile.
        Upload JPG, PNG, or WebP images up to 10 MB each.
      </p>

      {loading ? (
        <p role="status">Loading photos…</p>
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
              gap: '16px',
              marginBottom: '16px',
            }}
          >
            {photos.map((photo, index) => (
              <div key={photo.id}>
                <img
                  src={photo.url}
                  alt={`${modeLabel} profile photo ${index + 1}`}
                  loading="lazy"
                  style={{
                    display: 'block',
                    width: '100%',
                    aspectRatio: '3 / 4',
                    objectFit: 'cover',
                    borderRadius: '12px',
                  }}
                />

                {index === 0 && <p>Main photo</p>}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRemove(photo.id)}
                  style={{ marginTop: '8px' }}
                >
                  Remove photo {index + 1}
                </button>
              </div>
            ))}
          </div>

          {photos.length === 0 && (
            <p>No photos yet. Add the first photo for this mode.</p>
          )}

          <label htmlFor={inputId}>Add a {modeLabel} photo</label>
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy || photos.length >= 9}
            onChange={(event) => void handleUpload(event)}
            style={{ display: 'block', margin: '8px 0' }}
          />

          {photos.length >= 9 && <p>All nine photo slots are filled.</p>}
        </>
      )}

      {busy && <p role="status">Saving photo changes…</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
