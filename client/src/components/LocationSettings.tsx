import { useRef, useState } from 'react';
import { saveAccountLocation } from '../api/profileService';

export default function LocationSettings() {
  const busyRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function handleUpdateLocation() {
    if (busyRef.current) return;

    setError('');
    setMessage('');

    if (!window.isSecureContext || !navigator.geolocation) {
      setError(
        'Location requires HTTPS, or localhost when testing on your Mac.',
      );
      return;
    }

    busyRef.current = true;
    setSaving(true);

    try {
      const position = await new Promise<GeolocationPosition>(
        (resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            resolve,
            reject,
            {
              enableHighAccuracy: false,
              timeout: 15000,
              maximumAge: 60000,
            },
          );
        },
      );

      await saveAccountLocation(
        position.coords.latitude,
        position.coords.longitude,
      );

      setMessage('Location updated for all your profiles.');
    } catch (failure) {
      if (
        typeof failure === 'object' &&
        failure !== null &&
        'code' in failure
      ) {
        setError(
          failure.code === 1
            ? 'Location permission was denied. Allow location in your browser settings and try again.'
            : 'Unable to get your location. Check your device’s location settings and try again.',
        );
      } else {
        setError(
          failure instanceof Error
            ? failure.message
            : 'Unable to save your location.',
        );
      }
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="profile-editor-details" aria-busy={saving}>
      <h3>Your location</h3>
      <p>
        Your location is shared across your profiles and used for
        distance filtering. Your exact coordinates stay private.
      </p>

      <button
        type="button"
        className="profile-location-button"
        disabled={saving}
        onClick={() => void handleUpdateLocation()}
      >
        {saving ? 'Updating location…' : 'Use my location'}
      </button>

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}