import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

interface Organization { directoryOrganizationId: string; name: string }

export default function AddClub() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Organization[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setResults([]);
    setError('');
    if (!open || query.trim().length < 2) return;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/clubs/directory?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setResults(data.organizations);
      } catch {
        if (!controller.signal.aborted) setError('Unable to search the UF directory.');
      }
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, open]);

  async function create(directoryOrganizationId: string) {
    setBusy(true);
    setError('');
    try {
      const token = await fetch('/api/auth/csrf');
      if (!token.ok) throw new Error('Could not prepare your request.');
      const { csrfToken } = await token.json();
      const response = await fetch('/api/clubs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        body: JSON.stringify({ directoryOrganizationId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not create the club.');
      navigate(`/clubs/${data.club.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the club.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) return <button className="profile-action-button" onClick={() => setOpen(true)}>+ Add club</button>;
  return (
    <section className="profile-interests-panel profile-editor-details">
      <label htmlFor="club-directory">Search the UF organization directory</label>
      <input id="club-directory" value={query} disabled={busy} onChange={e => setQuery(e.target.value)} placeholder="Enter at least two characters" />
      {results.map(org => <button key={org.directoryOrganizationId} type="button" className="profile-action-button"
        disabled={busy} onClick={() => void create(org.directoryOrganizationId)}>Create board for {org.name}</button>)}
      {error && <p role="alert">{error}</p>}
      <button type="button" className="profile-action-button" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
    </section>
  );
}
