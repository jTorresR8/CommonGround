import { useEffect, useState, type SubmitEvent } from 'react';
import {
  getProfilePreferences,
  saveProfilePreferences,
  type LifestylePreference,
  type GenderPreference,
  type ProfileMode,
} from '../api/profileService';

interface Props {
  profileId: string;
  mode: ProfileMode;
}

export default function ProfilePreferencesForm({ profileId, mode }: Props) {
  const [smoking, setSmoking] = useState<LifestylePreference>('any');
  const [drinking, setDrinking] = useState<LifestylePreference>('any');
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(60);
  const [maxDistance, setMaxDistance] = useState(100);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const lifestyleAllowed = mode === 'dating' || mode === 'friends';
  const [genderPreference, setGenderPreference] =
  useState<GenderPreference>('everyone');

  useEffect(() => {
    let cancelled = false;

    async function loadPreferences() {
      try {
        const preferences = await getProfilePreferences(profileId);

        if (!cancelled) {
          setSmoking(preferences.smokingPreference);
          setGenderPreference(preferences.genderPreference);
          setDrinking(preferences.drinkingPreference);
          setMinAge(Math.min(60, Math.max(18, preferences.minAge ?? 18)));
          setMaxAge(Math.min(60, Math.max(18, preferences.maxAge ?? 60)));
      setMaxDistance(Math.min(100, Math.max(1, Number(preferences.maxDistanceMiles ?? 100))));

          setLoaded(true);
        }
      } catch (error) {
        if (!cancelled) {
          setError(
            error instanceof Error
              ? error.message
              : 'Unable to load preferences.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPreferences();

    return () => {
      cancelled = true;
    };
  }, [profileId]);

  async function handleSave(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!loaded || saving) return;

    setSaving(true);
    setError('');
    setMessage('');

    try {
      const preferences = await saveProfilePreferences(profileId, {
        maxDistanceMiles: maxDistance === 100 ? null : maxDistance,
        ...(mode !== 'organizations' ? { genderPreference } : {}),
        ...(lifestyleAllowed
            ? {
                smokingPreference: smoking,
                drinkingPreference: drinking,
                minAge,
                maxAge: maxAge === 60 ? null : maxAge,
            }
            : {}),
        });

      setSmoking(preferences.smokingPreference);
      setGenderPreference(preferences.genderPreference);
      setDrinking(preferences.drinkingPreference);
      setMinAge(Math.min(60, Math.max(18, preferences.minAge ?? 18)));
      setMaxAge(Math.min(60, Math.max(18, preferences.maxAge ?? 60)));
      setMaxDistance(Math.min(100, Math.max(1, Number(preferences.maxDistanceMiles ?? 100))));

      setMessage('Preferences saved. They apply when you browse discovery.');
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Unable to save preferences.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="profile-editor-details"
      onSubmit={handleSave}
      aria-busy={loading || saving}
    >
      <h3>Who you’d like to meet</h3>
      <p>These preferences apply only to this profile mode.</p>

      {loading ? (
        <p role="status">Loading preferences…</p>
      ) : (
        <>
          <div className="age-range-control">
            <label htmlFor={`distance-preference-${profileId}`}>
              Maximum distance: <strong>{maxDistance === 100 ? '100+' : maxDistance} miles</strong>
            </label>
            <div className="age-range-slider distance-range-slider">
              <div className="age-range-track" aria-hidden="true" />
              <input
                id={`distance-preference-${profileId}`}
                type="range"
                min={1}
                max={100}
                step={1}
                value={maxDistance}
                aria-valuetext={maxDistance === 100 ? '100+ miles, no distance limit' : `${maxDistance} miles`}
                disabled={!loaded || saving}
                onChange={(event) => {
                  setMaxDistance(Number(event.target.value));
                  setMessage('');
                }}
              />
            </div>
            <p className="profile-editor-note">
              100+ means no distance limit. For a smaller range, save your location
              above. Profiles without a location won’t appear, and both profiles
              must meet each other’s distance preferences.
            </p>
          </div>

          {mode !== 'organizations' && (
            <>
        <label htmlFor={`gender-preference-${profileId}`}>
            Who would you like to meet?
            </label>
            <select
            id={`gender-preference-${profileId}`}
            value={genderPreference}
            disabled={!loaded || saving}
            onChange={(event) => {
                setGenderPreference(event.target.value as GenderPreference);
                setMessage('');
            }}
            >
            <option value="everyone">Everyone</option>
            <option value="men">Men</option>
            <option value="women">Women</option>
            </select>
            </>
          )}
        {lifestyleAllowed && (
          <>

            <div className="age-range-control">
  <p id={`age-range-label-${profileId}`}>
    Age range: <strong>{minAge}–{maxAge === 60 ? '60+' : maxAge}</strong>
  </p>

  <div
    className="age-range-slider"
    role="group"
    aria-labelledby={`age-range-label-${profileId}`}
  >
    <div className="age-range-track" aria-hidden="true" />

    <input
      type="range"
      aria-label="Minimum age"
      min={18}
      max={60}
      step={1}
      value={minAge}
      disabled={!loaded || saving}
      onChange={(event) => {
        setMinAge(Math.min(Number(event.target.value), maxAge));
        setMessage('');
      }}
    />

    <input
      type="range"
      aria-label="Maximum age"
      min={18}
      max={60}
      step={1}
      value={maxAge}
      disabled={!loaded || saving}
      onChange={(event) => {
        setMaxAge(Math.max(Number(event.target.value), minAge));
        setMessage('');
      }}
    />
  </div>
</div>
          <label htmlFor={`smoking-preference-${profileId}`}>
            Smoking preference
          </label>
          <select
            id={`smoking-preference-${profileId}`}
            value={smoking}
            disabled={!loaded || saving}
            onChange={(event) => {
              setSmoking(event.target.value as LifestylePreference);
              setMessage('');
            }}
          >
            <option value="any">No preference</option>
            <option value="no">Non-smokers</option>
            <option value="yes">Smokers</option>
          </select>

          <label htmlFor={`drinking-preference-${profileId}`}>
            Drinking preference
          </label>
          <select
            id={`drinking-preference-${profileId}`}
            value={drinking}
            disabled={!loaded || saving}
            onChange={(event) => {
              setDrinking(event.target.value as LifestylePreference);
              setMessage('');
            }}
          >
            <option value="any">No preference</option>
            <option value="no">Non-drinkers</option>
            <option value="yes">Drinkers</option>
          </select>

          <p className="profile-editor-note">
            People who haven’t disclosed these habits may still appear.
            Both profiles must meet each other’s preferences.
          </p>
          </>
        )}

          <button type="submit" disabled={!loaded || saving}>
            {saving ? 'Saving…' : 'Save preferences'}
          </button>
        </>
      )}

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </form>
  );
}