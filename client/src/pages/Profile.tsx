import { useEffect, useState, type SubmitEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  createProfile,
  deleteProfile,
  getProfiles,
  type ProfileMode,
  type UserProfile,
  getAccountDetails,
  saveAccountDetails,
  type Gender,
} from '../api/profileService';
import ProfileInterests from '../components/ProfileInterests';
import ProfilePhotoManager from '../components/ProfilePhotoManager';
import ProfileShowcase from '../components/ProfileShowcase';
import ProfileSocialLinks from '../components/ProfileSocialLinks';

const MODES: { value: ProfileMode; label: string }[] = [
  { value: 'friends', label: 'Friends' },
  { value: 'dating', label: 'Dating' },
  { value: 'study_buddy', label: 'Study buddy' },
  { value: 'organizations', label: 'Organizations' },
];

function getModeLabel(mode: ProfileMode) {
  return MODES.find((option) => option.value === mode)?.label ?? mode;
}

function Profile() {
  const { profileId: routeProfileId } = useParams<{ profileId?: string }>();
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [mode, setMode] = useState<ProfileMode>('friends');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [message, setMessage] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [accountDisplayName, setAccountDisplayName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [age, setAge] = useState('');
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [detailsError, setDetailsError] = useState('');
  const [detailsMessage, setDetailsMessage] = useState('');
  const [detailsEditorOpen, setDetailsEditorOpen] = useState(false);
  const [profileRefreshKey, setProfileRefreshKey] = useState(0);
  const [photoManagerOpen, setPhotoManagerOpen] = useState(false);
  const [profileDeleting, setProfileDeleting] = useState(false);
  const [profileDeleteError, setProfileDeleteError] = useState('');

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
          setAccountDisplayName(details.displayName ?? '');
          setPhoneNumber(details.phoneNumber ?? '');
          setEmail(details.email);
          setProfileEmail(details.profileEmail ?? '');
          setAge(details.age ? String(details.age) : '');
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error ? error.message : 'Unable to load profiles.',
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
  const selectedProfile = profiles.find(
    (profile) => profile.id === routeProfileId,
  );

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving || modeExists) return;

    setIsSaving(true);
    setSaveError('');
    setMessage('');

    try {
      const profile = await createProfile(mode);

      setProfiles((current) => [...current, profile]);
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

    const trimmedProfileEmail = profileEmail.trim();
    const trimmedAge = age.trim();
    if (
      trimmedAge &&
      (!/^\d+$/.test(trimmedAge) ||
        Number(trimmedAge) < 13 ||
        Number(trimmedAge) > 120)
    ) {
      setDetailsError('Age must be a whole number between 13 and 120.');
      return;
    }

    setDetailsSaving(true);
    setDetailsError('');
    setDetailsMessage('');

    try {
      const details = await saveAccountDetails({
        gender,
        displayName: accountDisplayName.trim(),
        phoneNumber: phoneNumber.trim(),
        profileEmail: trimmedProfileEmail,
        age: trimmedAge ? Number(trimmedAge) : null,
      });

      setGender(details.gender ?? '');
      setAccountDisplayName(details.displayName ?? '');
      setPhoneNumber(details.phoneNumber ?? '');
      setProfileEmail(trimmedProfileEmail);
      setAge(trimmedAge);

      if (details.displayName) {
        const savedName = details.displayName;
        setProfiles((current) =>
          current.map((profile) => ({
            ...profile,
            displayName: savedName,
          })),
        );
      }

      setDetailsMessage('Profile details saved.');
      setDetailsEditorOpen(false);
    } catch (error) {
      setDetailsError(
        error instanceof Error
          ? error.message
          : 'Unable to save profile details.',
      );
    } finally {
      setDetailsSaving(false);
    }
  };

  const handleDeleteProfile = async () => {
    if (!selectedProfile || profileDeleting) return;

    const confirmed = window.confirm(
      `Delete your ${getModeLabel(selectedProfile.mode)} profile? This will remove its photos, interests, and connections.`,
    );
    if (!confirmed) return;

    setProfileDeleting(true);
    setProfileDeleteError('');

    try {
      await deleteProfile(selectedProfile.id);
      setProfiles((current) =>
        current.filter((profile) => profile.id !== selectedProfile.id),
      );
      navigate('/profile', { replace: true });
    } catch (error) {
      setProfileDeleteError(
        error instanceof Error ? error.message : 'Unable to delete this profile.',
      );
    } finally {
      setProfileDeleting(false);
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
    <section className="profile-page">
      <header className="profile-page-header">
        <div>
          <p className="profile-eyebrow">Your space</p>
          <h2>{routeProfileId ? 'Edit profile' : 'My Profiles'}</h2>
          <p>
            {routeProfileId
              ? 'Update your photos, details, and interests.'
              : 'Choose a profile to open its editor.'}
          </p>
        </div>
      </header>

      {!routeProfileId && (
        profiles.length === 0 ? (
          <p>Create your first profile to get started.</p>
        ) : (
          <div className="profile-card-grid">
            {profiles.map((profile) => (
              <Link
                className="profile-card-trigger"
                key={profile.id}
                to={`/profile/${encodeURIComponent(profile.id)}`}
                aria-label={`Open your ${getModeLabel(profile.mode)} profile editor`}
              >
                <ProfileShowcase
                  profileId={profile.id}
                  displayName={profile.displayName}
                  mode={profile.mode}
                  age={age}
                  compact
                />
              </Link>
            ))}
          </div>
        )
      )}

      {routeProfileId && !selectedProfile && (
        <div className="profile-editor">
          <p role="alert">That profile could not be found.</p>
          <Link to="/profile">Back to profiles</Link>
        </div>
      )}

      {selectedProfile && (
        <section className="profile-editor profile-editor-page" aria-labelledby="profile-editor-heading">
          <div className="profile-editor-header">
            <div>
              <p className="profile-eyebrow">Editing {getModeLabel(selectedProfile.mode)}</p>
              <h3 id="profile-editor-heading">Your profile</h3>
            </div>
            <div className="profile-editor-header-actions">
              <Link to="/profile">All profiles</Link>
              <button
                type="button"
                className="profile-delete-button"
                onClick={() => void handleDeleteProfile()}
                disabled={profileDeleting}
              >
                {profileDeleting ? 'Deleting…' : 'Delete profile'}
              </button>
            </div>
          </div>
          {profileDeleteError && <p role="alert">{profileDeleteError}</p>}

          <div className={`profile-editor-workspace${photoManagerOpen ? ' photo-manager-open' : ''}`}>
            {photoManagerOpen && (
              <ProfilePhotoManager
                profileId={selectedProfile.id}
                onCancel={() => setPhotoManagerOpen(false)}
                onSaved={() => {
                  setPhotoManagerOpen(false);
                  setProfileRefreshKey((current) => current + 1);
                }}
              />
            )}
            <div className="profile-editor-card-column">
              <ProfileShowcase
                profileId={selectedProfile.id}
                displayName={selectedProfile.displayName}
                mode={selectedProfile.mode}
                gender={gender}
                phoneNumber={phoneNumber}
                email={profileEmail}
                age={age}
                refreshKey={profileRefreshKey}
                onAddPhoto={() => setPhotoManagerOpen(true)}
                onEditDetails={() => setDetailsEditorOpen(true)}
              />
            </div>
          </div>

          {detailsEditorOpen && (
            <form
              className="profile-editor-details"
              onSubmit={handleSaveDetails}
              aria-busy={detailsSaving}
            >
              <div className="profile-editor-details-header">
                <p className="profile-editor-note">
                  Your name, phone number, and gender are shared across your profiles.
                </p>
                <button
                  type="button"
                  onClick={() => setDetailsEditorOpen(false)}
                  disabled={detailsSaving}
                >
                  Cancel
                </button>
              </div>
              <label htmlFor="account-display-name">Display name</label>
              <input
                id="account-display-name"
                autoComplete="nickname"
                value={accountDisplayName}
                onChange={(event) => setAccountDisplayName(event.target.value)}
                required
                maxLength={100}
                disabled={detailsSaving}
              />

              <label htmlFor="account-phone">Phone number (optional)</label>
              <input
                id="account-phone"
                type="tel"
                autoComplete="tel"
                value={phoneNumber}
                onChange={(event) => setPhoneNumber(event.target.value)}
                maxLength={32}
                disabled={detailsSaving}
              />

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
              >
                <option value="" disabled>Select your gender</option>
                <option value="man">Man</option>
                <option value="woman">Woman</option>
                <option value="other">Other</option>
              </select>

              <label htmlFor="profile-email">Public email (optional)</label>
              <input
                id="profile-email"
                type="email"
                autoComplete="email"
                placeholder={email || 'name@example.com'}
                value={profileEmail}
                onChange={(event) => setProfileEmail(event.target.value)}
                maxLength={254}
                disabled={detailsSaving}
              />

              <label htmlFor="profile-age">Age (optional)</label>
              <input
                id="profile-age"
                type="number"
                min="13"
                max="120"
                inputMode="numeric"
                value={age}
                onChange={(event) => setAge(event.target.value)}
                disabled={detailsSaving}
              />

              <button
                type="submit"
                disabled={!gender || !accountDisplayName.trim() || detailsSaving}
              >
                {detailsSaving ? 'Saving…' : 'Save profile details'}
              </button>

              {detailsError && <p role="alert">{detailsError}</p>}
              {detailsMessage && <p role="status">{detailsMessage}</p>}
            </form>
          )}

          <ProfileInterests
            key={selectedProfile.id}
            selectedProfileId={selectedProfile.id}
            onInterestsChanged={() =>
              setProfileRefreshKey((current) => current + 1)
            }
          />
          <ProfileSocialLinks email={email} />
        </section>
      )}

      {message && <p role="status">{message}</p>}

      {!allModesCreated && (
        <form className="profile-create-form" onSubmit={handleSubmit} aria-busy={isSaving}>
          <div>
            <p className="profile-eyebrow">Add another</p>
            <h3>Create a profile</h3>
            <p>Each mode gets its own photos, interests, and profile card.</p>
          </div>

          <label htmlFor="profile-mode">Profile mode</label>
          <select
            id="profile-mode"
            value={mode}
            onChange={(event) => setMode(event.target.value as ProfileMode)}
            disabled={isSaving}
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

          <button type="submit" disabled={isSaving || modeExists}>
            {isSaving ? 'Creating…' : 'Create profile'}
          </button>
        </form>
      )}
    </section>
  );
}

export default Profile;
