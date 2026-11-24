interface MatchCardProps {
  name: string;
  score: number;
  sharedInterests: string[];
  disabled: boolean;
  onConnect: () => void;
  onSkip: () => void;
  bio: string;
}

export default function MatchCard({
  name,
  bio,
  score,
  sharedInterests,
  disabled,
  onConnect,
  onSkip,
}: MatchCardProps) {
  return (
    <article className="dashboard-recommendation">
      <div className="dashboard-recommendation-placeholder" aria-hidden="true">
        <span className="user-placeholder-icon" />
      </div>
      <div className="dashboard-recommendation-heading">
        <h3>{name}</h3>
        <span>{score}% match</span>
      </div>
      {bio && <p className="dashboard-recommendation-bio">{bio}</p>}
      {sharedInterests.length > 0 && (
        <div className="dashboard-shared-interests">
          <p>Shared interests</p>
          <div>
            {sharedInterests.map((interest, index) => (
              <span key={index}>{interest}</span>
            ))}
          </div>
        </div>
      )}
      <div className="dashboard-recommendation-actions">
        <button type="button" disabled={disabled} onClick={onConnect}>
          Connect
        </button>
        <button type="button" disabled={disabled} onClick={onSkip}>
          Skip
        </button>
      </div>
    </article>
  );
}
