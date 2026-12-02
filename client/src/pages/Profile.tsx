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
  setProfileActive,
} from '../api/profileService';
import ProfileBioEditor from '../components/ProfileBioEditor';
import ProfileInterests from '../components/ProfileInterests';
import ProfilePhotoManager from '../components/ProfilePhotoManager';
import ProfileShowcase from '../components/ProfileShowcase';
import ProfileSocialLinks from '../components/ProfileSocialLinks';
import ProfilePreferencesForm from '../components/ProfilePreferencesForm';
import LocationSettings from '../components/LocationSettings';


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
  const [socialsOpen, setSocialsOpen] = useState(() =>
    new URLSearchParams(window.location.search).has('social')
  );
  const { profileId: routeProfileId } = useParams<{ profileId?: string }>();
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [updatingMode, setUpdatingMode] = useState<ProfileMode | null>(null);
  const [message, setMessage] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [accountDisplayName, setAccountDisplayName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [age, setAge] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [detailsError, setDetailsError] = useState('');
  const [detailsMessage, setDetailsMessage] = useState('');
  const [detailsEditorOpen, setDetailsEditorOpen] = useState(false);
  const [profileRefreshKey, setProfileRefreshKey] = useState(0);
  const [photoManagerOpen, setPhotoManagerOpen] = useState(false);
  const [profileDeleting, setProfileDeleting] = useState(false);
  const [profileDeleteError, setProfileDeleteError] = useState('');
  const [smokes, setSmokes] = useState<boolean | null>(null);
  const [drinks, setDrinks] = useState<boolean | null>(null);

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
          setSmokes(details.smokes ?? null);
          setDrinks(details.drinks ?? null);
          setAccountDisplayName(details.displayName ?? '');
          setPhoneNumber(details.phoneNumber ?? '');
          setEmail(details.email);
          setProfileEmail(details.profileEmail ?? '');
          setAge(details.age ? String(details.age) : '');
          setBirthDate(details.birthDate ?? '');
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
  const selectedProfile = profiles.find(
    (profile) => profile.id === routeProfileId,
  );

  const handleToggleMode = async (targetMode: ProfileMode) => {
    if (updatingMode) return;

    const existing = profiles.find(
      (profile) => profile.mode === targetMode,
    );

    setUpdatingMode(targetMode);
    setSaveError('');
    setMessage('');

    try {
      if (!existing) {
        const created = await createProfile(targetMode);

        setProfiles((current) => [...current, created]);

        setMessage(
          `${getModeLabel(targetMode)} enabled. Open it to finish setting up your profile.`,
        );
      } else {
        const isActive = await setProfileActive(
          existing.id,
          !existing.isActive,
        );

        setProfiles((current) =>
          current.map((profile) =>
            profile.id === existing.id
              ? { ...profile, isActive }
              : profile,
          ),
        );

        setMessage(
          isActive
            ? `${getModeLabel(targetMode)} enabled.`
            : `${getModeLabel(targetMode)} paused. Existing chats remain available.`,
        );
      }
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Unable to update this profile.',
      );
    } finally {
      setUpdatingMode(null);
    }
  };

  const handleSaveDetails = async (
    event: SubmitEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!gender || detailsSaving) return;

    const trimmedProfileEmail = profileEmail.trim();

    setDetailsSaving(true);
    setDetailsError('');
    setDetailsMessage('');

    try {
      const details = await saveAccountDetails({
        gender,
        smokes,
        drinks,
        displayName: accountDisplayName.trim(),
        phoneNumber: phoneNumber.trim(),
        profileEmail: trimmedProfileEmail,
        birthDate: birthDate || null,
      });

      setGender(details.gender ?? '');
      setSmokes(details.smokes ?? null);
      setDrinks(details.drinks ?? null);
      setAccountDisplayName(details.displayName ?? '');
      setPhoneNumber(details.phoneNumber ?? '');
      setProfileEmail(trimmedProfileEmail);
      setBirthDate(details.birthDate ?? '');
      setAge(details.age == null ? '' : String(details.age));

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
    <section
      className={`profile-page${routeProfileId ? '' : ' profile-overview'}`}
    >
      <div className="profile-page-content">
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
          <div className="profile-mode-grid">
            {MODES.map((option) => {
              const profile = profiles.find(
                (saved) => saved.mode === option.value,
              );
              const active = profile?.isActive ?? false;

              return (
                <article
                  key={option.value}
                  className={`profile-mode-card${active ? '' : ' is-paused'}`}
                >
                  <div className="profile-mode-card-header">
                    <h3>{option.label}</h3>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={active}
                      aria-label={`Enable ${option.label} profile`}
                      disabled={updatingMode !== null}
                      onClick={() => void handleToggleMode(option.value)}
                      className="profile-mode-switch"
                    >
                      <span aria-hidden="true" />
                      {updatingMode === option.value
                        ? 'Saving…'
                        : active ? 'On' : 'Off'}
                    </button>
                  </div>

                  {profile ? (
                    <Link
                      className="profile-card-trigger"
                      to={`/profile/${encodeURIComponent(profile.id)}`}
                      aria-label={`Edit your ${option.label} profile`}
                    >
                      <ProfileShowcase
                        profileId={profile.id}
                        displayName={profile.displayName}
                        mode={profile.mode}
                        age={age}
                        compact
                      />
                    </Link>
                  ) : (
                    <div className="profile-mode-empty">
                      <span className="user-placeholder-icon" aria-hidden="true" />
                      <p>Turn on {option.label} to set up this profile.</p>
                    </div>
                  )}

                  <p className="profile-mode-status">
                    {active
                      ? 'Enabled — complete profiles can appear in discovery.'
                      : profile
                        ? 'Paused — hidden from discovery. Your details and chats are kept.'
                        : 'Not enabled yet.'}
                  </p>
                </article>
              );
            })}
          </div>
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
                  key={selectedProfile.id}
                  profileId={selectedProfile.id}
                  onCancel={() => setPhotoManagerOpen(false)}
                  onSaved={() => {
                    setProfileRefreshKey((current) => current + 1);
                  }}
                />
              )}
              <div className="profile-editor-card-column">
                <ProfileShowcase
                  key={selectedProfile.id}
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

                <label htmlFor="account-smokes">Do you smoke?</label>
                <select
                  id="account-smokes"
                  value={smokes === null ? '' : smokes ? 'yes' : 'no'}
                  disabled={detailsSaving}
                  onChange={(event) => {
                    const value = event.target.value;
                    setSmokes(value === '' ? null : value === 'yes');
                  }}
                >
                  <option value="">Prefer not to say</option>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>

                <label htmlFor="account-drinks">Do you drink?</label>
                <select
                  id="account-drinks"
                  value={drinks === null ? '' : drinks ? 'yes' : 'no'}
                  disabled={detailsSaving}
                  onChange={(event) => {
                    const value = event.target.value;
                    setDrinks(value === '' ? null : value === 'yes');
                  }}
                >
                  <option value="">Prefer not to say</option>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>

                <p className="profile-editor-note">
                  Smoking and drinking details are shared across all your profiles.
                  Matching preferences can be different for each mode.
                </p>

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

                <label htmlFor="profile-birth-date">Birth date (optional)</label>
                <input
                  id="profile-birth-date"
                  type="date"
                  value={birthDate}
                  onChange={(event) => setBirthDate(event.target.value)}
                  disabled={detailsSaving}
                />
                <p>Your birth date stays private. Your profile displays your age.</p>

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

            {detailsEditorOpen && selectedProfile.mode !== 'organizations' && (
              <ProfileBioEditor key={`bio-${selectedProfile.id}`} profile={selectedProfile}
                onSaved={bio => setProfiles(current => current.map(profile =>
                  profile.id === selectedProfile.id ? { ...profile, bio } : profile
                ))} />
            )}

            <LocationSettings />

            <ProfilePreferencesForm
              key={`preferences-${selectedProfile.id}`}
              profileId={selectedProfile.id}
              mode={selectedProfile.mode}
            />

            <ProfileInterests
              key={selectedProfile.id}
              selectedProfileId={selectedProfile.id}

            />
          </section>
        )}

        {message && <p role="status">{message}</p>}
        {saveError && <p role="alert">{saveError}</p>}
        <button
          className="dashboard-action-button profile-social-toggle"
          type="button"
          aria-expanded={socialsOpen}
          aria-controls="profile-social-panel"
          onClick={() => setSocialsOpen(open => !open)}
        >
          {socialsOpen ? 'Hide socials' : 'Connect your socials'}
        </button>
      </div>
      <div id="profile-social-panel" hidden={!socialsOpen}>
        {socialsOpen && <ProfileSocialLinks email={email} />}
      </div>
    </section>
  );
}

export default Profile;
