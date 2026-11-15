interface MatchCardProps {
  name: string;
  score: number;
  sharedInterests: string[];
  disabled: boolean;
  onConnect: () => void;
  onSkip: () => void;
  bio: string;
  photoUrl: string | null;
}


export default function MatchCard({
  name,
  bio,
  photoUrl,
  score,
  sharedInterests,
  disabled,
  onConnect,
  onSkip,
  }: MatchCardProps) {
  return (
    <div style={{ border: '2px solid #4CAF50', padding: '16px', borderRadius: '8px', marginBottom: '12px', backgroundColor: '#f9fff9' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        {photoUrl ? (
        <img
          src={photoUrl}
          alt={`${name}'s profile photo`}
          style={{
            display: 'block',
            width: '100%',
            aspectRatio: '3 / 4',
            objectFit: 'cover',
            borderRadius: '12px',
            marginBottom: '16px',
          }}
        />
      ) : (
        <div
          style={{
            padding: '48px 16px',
            textAlign: 'center',
            backgroundColor: '#eee',
            color: '#555',
            borderRadius: '12px',
            marginBottom: '16px',
          }}
        >
          No photo yet
        </div>
      )}
        <h3 style={{ margin: 0 }}>{name}</h3>
        <span style={{ backgroundColor: '#4CAF50', color: 'white', padding: '4px 8px', borderRadius: '12px', fontWeight: 'bold' }}>
          {score}% Match
        </span>
      </div>

            {bio && (
        <p
          style={{
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere',
            color: '#333',
          }}
        >
          {bio}
        </p>
      )}
      {sharedInterests.length > 0 && (
      <>
      <p style={{ margin: '0 0 8px 0', fontSize: '0.9em', color: '#555' }}>Shared Interests:</p>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {sharedInterests.map((interest, index) => (
          <span key={index} style={{ backgroundColor: '#e0e0e0', padding: '4px 8px', borderRadius: '4px', fontSize: '0.8em' }}>
            {interest}
          </span>
        ))}
      </div>
      </>
      )}
      <div style={{ marginTop: '16px', display: 'flex', gap: '8px' }}>
        <button
          type="button"
          disabled={disabled}
          onClick={onConnect}
          style={{
            flex: 1,
            padding: '8px',
            backgroundColor: '#007bff',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: disabled ? 'wait' : 'pointer',
            opacity: disabled ? 0.6 : 1,
          }}
        >
          Connect
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={onSkip}
          style={{
            flex: 1,
            padding: '8px',
            backgroundColor: '#ccc',
            color: '#333',
            border: 'none',
            borderRadius: '4px',
            cursor: disabled ? 'wait' : 'pointer',
            opacity: disabled ? 0.6 : 1,
          }}
        >
          Skip
        </button>
      </div>
    </div>
  );
}