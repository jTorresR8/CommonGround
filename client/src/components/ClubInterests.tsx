import { useState } from 'react';
import { searchInterests } from '../api/searchService';
import SearchBar from './SearchBar';
import ResultCard from './ResultCard';

export type ClubInterest = { id: string; slug: string; name: string; kind: string };

type Props = {
  clubId: string;
  interests: ClubInterest[];
  editable: boolean;
  onChange: (items: ClubInterest[]) => void;
};

export default function ClubInterests({ clubId, interests, editable, onChange }: Props) {
  const [results, setResults] = useState<ClubInterest[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function search(query: string) {
    setSearching(true);
    setError('');
    try {
      const data = await searchInterests(query, true);
      setResults(data.results);
    } catch {
      setError('Could not search general interests. Please try again.');
    } finally {
      setSearching(false);
    }
  }

  async function update(item: ClubInterest, remove: boolean) {
    if (saving || !editable) return;
    setSaving(true);
    setError('');
    try {
      const token = await fetch('/api/auth/csrf');
      if (!token.ok) throw new Error();
      const { csrfToken } = await token.json();
      const endpoint = `/api/clubs/${clubId}/interests`;
      const response = await fetch(remove ? `${endpoint}/${item.id}` : endpoint, {
        method: remove ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        body: remove ? undefined : JSON.stringify({ interestId: item.id }),
      });
      if (!response.ok) throw new Error();
      onChange(remove ? interests.filter(i => i.id !== item.id) : [...interests, item]);
    } catch {
      setError('Could not update club interests. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={editable ? 'profile-interests' : undefined}>
      {editable && (
        <div className="profile-interests-panel profile-interests-search">
          <h2>Manage interests</h2>
          <div className="profile-interest-type">
            <select aria-label="Interest type" disabled><option>General Interests</option></select>
          </div>
          <SearchBar onSearch={search} loading={searching} placeholder="Search for interests..." />
          {results?.length === 0 && <p role="status">No matching interests.</p>}
          <div className="profile-interest-results">
            {results?.map(item => {
              const added = interests.some(saved => saved.id === item.id);
              return <ResultCard key={item.id} id={item.id} title={item.name} subtitle={item.kind}
                disabled={saving || added} addLabel={added ? 'Added' : 'Add to club'}
                onAdd={() => update(item, false)} />;
            })}
          </div>
        </div>
      )}
      <div className={editable ? 'profile-interests-panel profile-saved-interests' : undefined}>
        <h3>{editable ? `Saved interests (${interests.length})` : 'General interests'}</h3>
        {error && <p role="alert">{error}</p>}
        {interests.length === 0 && <p>No saved interests yet.</p>}
        <div className="profile-saved-interest-list">
          {interests.map(item => (
            <span className="profile-saved-interest" key={item.id}>
              {item.name}
              {editable && <button type="button" className="profile-saved-interest-remove"
                disabled={saving} aria-label={`Remove ${item.name}`}
                onClick={() => update(item, true)}>×</button>}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
