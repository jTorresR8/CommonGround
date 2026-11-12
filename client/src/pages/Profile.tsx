import { useEffect, useState, type SubmitEvent } from 'react';
import {
  createProfile,
  getProfiles,
  type ProfileMode,
  type UserProfile,
  getAccountDetails,
  saveAccountDetails,
  type Gender,
} from '../api/profileService';
import ProfileInterests from '../components/ProfileInterests';
const MODES: { value: ProfileMode; label: string }[] = [
  { value: 'friends', label: 'Friends' },
  { value: 'dating', label: 'Dating' },
  { value: 'study_buddy', label: 'Study buddy' },
  { value: 'organizations', label: 'Organizations' },
];

function Profile() {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [displayName, setDisplayName] = useState('');
  const [mode, setMode] = useState<ProfileMode>('friends');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [message, setMessage] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [detailsError, setDetailsError] = useState('');
  const [detailsMessage, setDetailsMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadProfiles() {
      try {
        const [savedProfiles, details] = await Promise.all([
            getProfiles(),
            getAccountDetails(),
          ]);

          if (!cancelled) {
            setProfiles(savedProfiles);
            setGender(details.gender ?? '');
          }
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Unable to load profiles.',
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadProfiles();

    return () => {
      cancelled = true;
    };
  }, []);

  const modeExists = profiles.some((profile) => profile.mode === mode);
  const allModesCreated = MODES.every((option) =>
    profiles.some((profile) => profile.mode === option.value),
  );

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving || modeExists) return;

    setIsSaving(true);
    setSaveError('');
    setMessage('');

    try {
      const profile = await createProfile(displayName, mode);

      setProfiles((current) => [...current, profile]);
      setDisplayName('');
      setMessage('Profile created successfully!');

      const nextMode = MODES.find(
        (option) =>
          option.value !== profile.mode &&
          !profiles.some((saved) => saved.mode === option.value),
      );

      if (nextMode) setMode(nextMode.value);
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Unable to create your profile.',
      );
    } finally {
      setIsSaving(false);
    }
  };

    const handleSaveDetails = async (
    event: SubmitEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!gender || detailsSaving) return;

    setDetailsSaving(true);
    setDetailsError('');
    setDetailsMessage('');

    try {
      const details = await saveAccountDetails(gender);
      setGender(details.gender ?? '');
      setDetailsMessage('Account details saved.');
    } catch (error) {
      setDetailsError(
        error instanceof Error
          ? error.message
          : 'Unable to save account details.',
      );
    } finally {
      setDetailsSaving(false);
    }
  };

  if (isLoading) {
    return <p role="status">Loading your profiles…</p>;
  }

  if (loadError) {
    return (
      <div>
        <p role="alert">{loadError}</p>
        <button type="button" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <section
      style={{ maxWidth: '1200px', margin: '0 auto', padding: '20px' }}
    >
      <h2>My Profiles</h2>

            <form
        onSubmit={handleSaveDetails}
        aria-busy={detailsSaving}
        style={{ marginBottom: '24px' }}
      >
        <h3>About you</h3>
        <p>These details apply to all your profiles.</p>

        <label htmlFor="account-gender">Gender</label>
        <select
          id="account-gender"
          value={gender}
          required
          disabled={detailsSaving}
          onChange={(event) => {
            setGender(event.target.value as Gender | '');
            setDetailsMessage('');
            setDetailsError('');
          }}
          style={{
            display: 'block',
            padding: '8px',
            margin: '8px 0 12px',
          }}
        >
          <option value="" disabled>Select your gender</option>
          <option value="man">Man</option>
          <option value="woman">Woman</option>
          <option value="other">Other</option>
        </select>

        <button type="submit" disabled={!gender || detailsSaving}>
          {detailsSaving ? 'Saving…' : 'Save details'}
        </button>

        {detailsError && <p role="alert">{detailsError}</p>}
        {detailsMessage && <p role="status">{detailsMessage}</p>}
      </form>

      {profiles.length === 0 ? (
        <p>Create your first profile to get started.</p>
      ) : (
        <ul>
          {profiles.map((profile) => (
            <li key={profile.id}>
              <strong>{profile.displayName}</strong>
              {' — '}
              {MODES.find((option) => option.value === profile.mode)?.label}
            </li>
          ))}
        </ul>
      )}

      {message && <p role="status">{message}</p>}

      {allModesCreated ? (
        <p>You have a profile for every mode.</p>
      ) : (
        <form onSubmit={handleSubmit} aria-busy={isSaving}>
          <h3>Create a profile</h3>

          <label htmlFor="display-name">Display name</label>
          <input
            id="display-name"
            name="displayName"
            autoComplete="nickname"
            required
            maxLength={100}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            disabled={isSaving}
            style={{
              display: 'block',
              width: '100%',
              boxSizing: 'border-box',
              margin: '10px 0',
              padding: '8px',
            }}
          />

          <label htmlFor="profile-mode">Mode</label>
          <select
            id="profile-mode"
            value={mode}
            onChange={(event) =>
              setMode(event.target.value as ProfileMode)
            }
            disabled={isSaving}
            style={{
              display: 'block',
              width: '100%',
              margin: '10px 0',
              padding: '8px',
            }}
          >
            {MODES.map((option) => (
              <option
                key={option.value}
                value={option.value}
                disabled={profiles.some(
                  (profile) => profile.mode === option.value,
                )}
              >
                {option.label}
              </option>
            ))}
          </select>

          {saveError && <p role="alert">{saveError}</p>}

          <button
            type="submit"
            disabled={isSaving || modeExists || !displayName.trim()}
          >
            {isSaving ? 'Creating…' : 'Create profile'}
          </button>
        </form>
      )}

    {profiles.length > 0 && (
  <ProfileInterests key={profiles.map((profile) => profile.id).join(',')} />
)}
    </section>
  );
}

export default Profile;