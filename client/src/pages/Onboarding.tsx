import { useEffect, useState, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  createProfile,
  getAccountDetails,
  getProfiles,
  getProfileInterests,
  saveAccountDetails,
  type Gender,
  type ProfileMode,
  type UserProfile,
} from '../api/profileService';
import ProfileInterests from '../components/ProfileInterests';
import ProfilePhotoManager from '../components/ProfilePhotoManager';
import ProfileSocialLinks from '../components/ProfileSocialLinks';

const MODES: { value: ProfileMode; label: string; description: string }[] = [
  { value: 'dating', label: 'Dating', description: 'Meet someone special.' },
  { value: 'friends', label: 'Friends', description: 'Find your people.' },
  { value: 'study_buddy', label: 'Study buddy', description: 'Learn together.' },
  { value: 'organizations', label: 'Organizations', description: 'Build your community.' },
];

export default function Onboarding() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [displayName, setDisplayName] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [age, setAge] = useState('');
  const [mode, setMode] = useState<ProfileMode | ''>('');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([getProfiles(), getAccountDetails()])
      .then(async ([profiles, details]) => {
        if (cancelled) return;

        setDisplayName(details.displayName ?? '');
        setGender(details.gender ?? '');
        setAge(details.age ? String(details.age) : '');

        const existingProfile = profiles[0];
        if (!existingProfile) return;

        const interests = await getProfileInterests(existingProfile.id);
        if (cancelled) return;

        if (
          details.gender &&
          details.displayName &&
          details.age &&
          interests.length >= 3
        ) {
          navigate('/', { replace: true });
          return;
        }

        setProfile(existingProfile);
        setStep(interests.length >= 3 ? 4 : 3);
      })
      .catch(() => {
        // A new account may not have profiles yet; the first step will surface save errors.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  async function handleDetails(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const numericAge = Number(age);
    if (!displayName.trim() || !gender || !/^\d+$/.test(age) || numericAge < 13 || numericAge > 120) {
      setError('Enter your name, gender, and an age between 13 and 120.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await saveAccountDetails({
        displayName: displayName.trim(),
        gender,
        age: numericAge,
      });
      setStep(2);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save your details.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateProfile() {
    if (saving || !mode) {
      setError('Choose a profile type before continuing.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const createdProfile = await createProfile(mode);
      setProfile(createdProfile);
      setStep(3);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to create your profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleInterestsNext() {
    if (!profile || saving) return;

    setSaving(true);
    setError('');
    try {
      const interests = await getProfileInterests(profile.id);
      if (interests.length < 3) {
        setError(
          `Add ${3 - interests.length} more interest${interests.length === 2 ? '' : 's'} before continuing.`,
        );
        return;
      }
      setStep(4);
    } catch (interestError) {
      setError(interestError instanceof Error ? interestError.message : 'Unable to check your interests.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p role="status">Preparing your welcome experience…</p>;

  return (
    <section className="onboarding-page" aria-labelledby="onboarding-heading">
      <header className="onboarding-header">
        <p className="profile-eyebrow">Welcome to CommonGround</p>
        <h2 id="onboarding-heading">Let’s build your profile</h2>
        <p>Tell us a little about yourself so we can find better common ground.</p>
        <div className="onboarding-progress" aria-label={`Onboarding step ${step} of 5`}>
          {[1, 2, 3, 4, 5].map((item) => (
            <span key={item} className={item <= step ? 'active' : ''} />
          ))}
        </div>
      </header>

      <section className="onboarding-panel">
        {step === 1 && (
          <form onSubmit={handleDetails} className="onboarding-form">
            <p className="profile-eyebrow">Step 1</p>
            <h3>About you</h3>
            <label htmlFor="onboarding-name">Name</label>
            <input id="onboarding-name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required maxLength={100} />
            <label htmlFor="onboarding-gender">Gender</label>
            <select id="onboarding-gender" value={gender} onChange={(event) => setGender(event.target.value as Gender | '')} required>
              <option value="" disabled>Select your gender</option>
              <option value="man">Man</option>
              <option value="woman">Woman</option>
              <option value="other">Other</option>
            </select>
            <label htmlFor="onboarding-age">Age</label>
            <input id="onboarding-age" type="number" min="13" max="120" value={age} onChange={(event) => setAge(event.target.value)} required />
            <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Continue'}</button>
          </form>
        )}

        {step === 2 && (
          <div className="onboarding-form">
            <p className="profile-eyebrow">Step 2</p>
            <h3>What kind of profile do you want?</h3>
            <div className="onboarding-mode-grid">
              {MODES.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  className={mode === option.value ? 'selected' : ''}
                  onClick={() => setMode(option.value)}
                  aria-pressed={mode === option.value}
                >
                  <strong>{option.label}</strong>
                  <span>{option.description}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleCreateProfile()}
              disabled={saving || !mode}
            >
              {saving ? 'Creating profile…' : 'Create profile'}
            </button>
          </div>
        )}

        {step === 3 && profile && (
          <div className="onboarding-interests">
            <p className="profile-eyebrow">Step 3</p>
            <h3>Choose a few interests</h3>
            <p>Search for interests and add at least three to your new profile.</p>
            <ProfileInterests selectedProfileId={profile.id} />
            <button type="button" onClick={() => void handleInterestsNext()} disabled={saving}>
              {saving ? 'Checking…' : 'Continue'}
            </button>
          </div>
        )}

        {step === 4 && profile && (
          <div className="onboarding-form">
            <p className="profile-eyebrow">Step 4</p>
            <h3>Add a profile picture</h3>
            <ProfilePhotoManager
              profileId={profile.id}
              onCancel={() => setStep(5)}
              onSaved={() => setStep(5)}
            />
            <button type="button" className="onboarding-skip" onClick={() => setStep(5)}>
              Skip for now
            </button>
          </div>
        )}

        {step === 5 && (
          <div className="onboarding-form">
            <p className="profile-eyebrow">Step 5</p>
            <h3>Connect your social media</h3>
            <ProfileSocialLinks />
            <button type="button" onClick={() => navigate('/', { replace: true })}>
              Start matching
            </button>
          </div>
        )}

        {error && <p className="dashboard-alert" role="alert">{error}</p>}
      </section>
    </section>
  );
}
