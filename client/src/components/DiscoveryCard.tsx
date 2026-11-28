import ProfilePhotoImage from './ProfilePhotoImage';

interface CardProps {
  name: string;
  mode: string;
  isDemo?: boolean;
  age?: number | null;
  photoUrl: string | null;
  summary: string;
  interests?: { id: string; name: string }[];
  swipeDirection?: 'left' | 'right' | null;
  busy: boolean;
  onOpen: () => void;
}

export function DiscoveryCard({ name, mode, isDemo, age, photoUrl, summary, interests = [], swipeDirection, busy, onOpen }: CardProps) {
  return (
    <button
      type="button"
      className={`swipe-card discovery-photo-card${swipeDirection ? ` swipe-${swipeDirection}` : ''}`}
      disabled={busy}
      aria-label={`View ${name}'s full profile${isDemo ? ' (fictional demo profile)' : ''}`}
      onClick={onOpen}
    >
      {photoUrl ? (
        <ProfilePhotoImage
          key={photoUrl}
          src={photoUrl}
          alt={`${name}'s profile photo`}
          className="discovery-card-photo"
        />
      ) : (
        <span className="discovery-card-placeholder" aria-hidden="true">
          <span className="user-placeholder-icon" />
        </span>
      )}
      <span className="discovery-card-overlay">
        {isDemo && <span>Fictional demo profile</span>}
        <span className="discovery-card-mode">{mode}</span>
        <span className="discovery-card-name">{name}{age != null && `, ${age}`}</span>
        <span className="discovery-card-score">{summary}</span>
        <span className="discovery-card-shared">
          {interests.slice(0, 3).map((interest) => (
            <span key={interest.id}>{interest.name}</span>
          ))}
        </span>
        <span className="discovery-card-hint">View full profile ↗</span>
      </span>
    </button>
  );
}

interface DecisionProps {
  countLabel: string;
  acceptLabel: string;
  skipLabel: string;
  busy: boolean;
  onAccept: () => void;
  onSkip: () => void;
}

export function DiscoveryActions({ countLabel, acceptLabel, skipLabel, busy, onAccept, onSkip }: DecisionProps) {
  return (
    <div className="swipe-actions" aria-label="Match decision">
      <button type="button" className="swipe-decline" aria-label={skipLabel} disabled={busy} onClick={onSkip}>×</button>
      <span>{countLabel}</span>
      <button type="button" className="swipe-accept" aria-label={acceptLabel} disabled={busy} onClick={onAccept}>✓</button>
    </div>
  );
}
