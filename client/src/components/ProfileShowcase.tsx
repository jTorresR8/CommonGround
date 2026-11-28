import { useEffect, useState } from 'react';
import {
  getProfileInterests,
  getProfilePhotos,
  type ProfileMode,
  type ProfilePhoto,
  type SavedInterest,
} from '../api/profileService';
import ProfilePhotoImage from './ProfilePhotoImage';

interface ProfileShowcaseProps {
  profileId: string;
  displayName: string;
  mode: ProfileMode;
  gender?: string;
  phoneNumber?: string;
  email?: string;
  age?: string;
  compact?: boolean;
  refreshKey?: number;
  onAddPhoto?: () => void;
  onEditDetails?: () => void;
  photoEditing?: boolean;
}

const MODE_LABELS: Record<ProfileMode, string> = {
  dating: 'Dating',
  friends: 'Friends',
  study_buddy: 'Study buddy',
  organizations: 'Organizations',
};

const MODE_DESCRIPTIONS: Record<ProfileMode, string> = {
  dating: 'Meet someone special',
  friends: 'Find your people',
  study_buddy: 'Learn together',
  organizations: 'Build your community',
};

const INTEREST_GROUPS = [
  { key: 'music', label: 'Music' },
  { key: 'movies', label: 'Movies' },
  { key: 'books', label: 'Books' },
  { key: 'interests', label: 'General Interests' },
] as const;

function getInterestGroup(interest: SavedInterest) {
  if (
    interest.kind === 'artist' ||
    interest.slug.startsWith('music-') ||
    interest.slug.startsWith('musicbrainz-') ||
    interest.slug.startsWith('topic-jazz') ||
    interest.slug.startsWith('topic-k-pop') ||
    interest.slug.startsWith('topic-j-pop')
  ) {
    return 'music';
  }

  if (interest.kind === 'movie' || interest.slug.startsWith('tmdb-')) {
    return 'movies';
  }

  if (interest.kind === 'book' || interest.slug.startsWith('openlibrary-')) {
    return 'books';
  }

  return 'interests';
}

export default function ProfileShowcase({
  profileId,
  displayName,
  mode,
  gender,
  phoneNumber,
  email,
  age,
  compact = false,
  refreshKey = 0,
  onAddPhoto,
  onEditDetails,
  photoEditing = false,
}: ProfileShowcaseProps) {
  const [interests, setInterests] = useState<SavedInterest[]>([]);
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [selectedPhotoId, setSelectedPhotoId] = useState<ProfilePhoto['id'] | null>(null);
  const photoIndex = Math.max(0, photos.findIndex(photo => photo.id === selectedPhotoId));
  const currentPhoto = photos[photoIndex];

  function stepPhoto(direction: number) {
    const nextIndex = (photoIndex + direction + photos.length) % photos.length;
    setSelectedPhotoId(photos[nextIndex].id);
  }

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadShowcase() {
      try {
        const [savedInterests, savedPhotos] = await Promise.all([
          getProfileInterests(profileId),
          getProfilePhotos(profileId),
        ]);

        if (!cancelled) {
          setInterests(savedInterests);
          setPhotos(savedPhotos);
          setError('');
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load your profile preview.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadShowcase();

    return () => {
      cancelled = true;
    };
  }, [profileId, refreshKey]);

  const groupedInterests = INTEREST_GROUPS.map((group) => ({
    ...group,
    items: interests.filter(
      (interest) => getInterestGroup(interest) === group.key,
    ),
  })).filter((group) => group.items.length > 0);

  return (
    <article
      className={`profile-showcase${compact ? ' profile-showcase-compact' : ''}`}
      aria-label={`${displayName}'s ${MODE_LABELS[mode]} profile preview`}
    >
      <div className="profile-showcase-hero">
        {currentPhoto ? (
          <ProfilePhotoImage
            src={currentPhoto.url}
            alt={`${displayName}'s profile photo ${photoIndex + 1}`}
            className="profile-showcase-photo"
          />
        ) : (
          <div className="profile-showcase-placeholder">
            <span className="user-placeholder-icon" aria-hidden="true" />
            {!compact && onAddPhoto && (
              <button type="button" className="profile-showcase-add-photo" onClick={onAddPhoto}>
                + Add photo
              </button>
            )}
          </div>
        )}
        <div className="profile-showcase-gradient" />
        {!compact && photos.length > 1 && (
          <div className="profile-photo-navigation" role="group" aria-label="Profile photos">
            <button type="button" aria-label="Previous photo" onClick={() => stepPhoto(-1)}>‹</button>
            <span aria-live="polite" aria-atomic="true">{photoIndex + 1} of {photos.length}</span>
            <button type="button" aria-label="Next photo" onClick={() => stepPhoto(1)}>›</button>
          </div>
        )}
        <div className="profile-showcase-heading">
          {!photoEditing && (
            <div className="profile-showcase-type">
              <span className="profile-showcase-mode">{MODE_LABELS[mode]}</span>
              {compact && (
                <span className="profile-showcase-type-description">
                  {MODE_DESCRIPTIONS[mode]}
                </span>
              )}
            </div>
          )}
          <h4>
            {displayName}
            {compact && age && (
              <span className="profile-showcase-compact-age"> {age}</span>
            )}
          </h4>
          {!compact && !photoEditing && (
            <div className="profile-showcase-details">
              {gender && <span>{gender}</span>}
              {age && <span>{age}</span>}
              {phoneNumber && <span>{phoneNumber}</span>}
              {email && <span>{email}</span>}
              {photos.length > 0 && onAddPhoto && (
                <button type="button" onClick={onAddPhoto}>
                  {photos.length < 9 ? '+ Add photo' : 'Manage photos'} ({photos.length}/9)
                </button>
              )}
              {onEditDetails && (
                <button type="button" onClick={onEditDetails}>
                  Edit details
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {!photoEditing && <div className="profile-showcase-content">
        {loading ? (
          <p role="status">Loading interests…</p>
        ) : error ? (
          <p role="alert">{error}</p>
        ) : groupedInterests.length > 0 ? (
          groupedInterests.map((group) => (
            <section key={group.key} className="profile-showcase-group">
              <h5>{group.label}</h5>
              <div className="profile-interest-bubbles">
                {group.items.map((interest) => (
                  <span className="profile-interest-bubble" key={interest.id}>
                    {interest.name}
                  </span>
                ))}
              </div>
            </section>
          ))
        ) : (
          <p className="profile-showcase-empty">
            Add interests to personalize this profile.
          </p>
        )}
      </div>}
    </article>
  );
}
