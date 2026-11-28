interface ResultCardProps {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string | null;
  addLabel?: string;
  disabled?: boolean;
  onAdd?: (id: string) => void;
}

export default function ResultCard({ id, title, subtitle, description, imageUrl, onAdd, disabled, addLabel = 'Add to Profile' }: ResultCardProps) {
  return (
    <div style={{ border: '1px solid #ddd', padding: '16px', borderRadius: '8px', marginBottom: '12px' }}>
      {imageUrl && (
        <img
          src={imageUrl}
          alt={`Cover for ${title}`}
          loading="lazy"
          style={{
            width: '80px',
            height: '120px',
            objectFit: 'contain',
            marginBottom: '12px',
            borderRadius: '4px',
          }}
        />
      )}
      <h3 style={{ margin: '0 0 8px 0' }}>{title}</h3>
      
      {subtitle && <h4 style={{ margin: '0 0 8px 0', color: '#555', fontWeight: 'normal' }}>{subtitle}</h4>}
      {description && <p style={{ margin: '0 0 12px 0', fontSize: '0.9em' }}>{description}</p>}
      
      <button 
        type="button" disabled={disabled}
        onClick={() => onAdd && onAdd(id)}
        style={{ backgroundColor: '#007bff', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer' }}
      >
        {addLabel}
      </button>
    </div>
  );
}