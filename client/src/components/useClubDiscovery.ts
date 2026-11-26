import { useEffect, useState } from 'react';

interface Club {
  id: string;
  name: string;
  coverId: string | null;
  sharedCount: number;
}

export default function useClubDiscovery(profileId?: string) {
  const [clubs, setClubs] = useState<Club[] | null>(null);
  const [matchedName, setMatchedName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setClubs(null);
    setMatchedName('');
    setError('');
    if (!profileId) return;
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch('/api/clubs/discovery', { signal: controller.signal });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!controller.signal.aborted) setClubs(data.clubs);
      } catch {
        if (!controller.signal.aborted) setError('Unable to load clubs.');
      }
    }
    void load();
    return () => controller.abort();
  }, [profileId]);

  async function matchClub(club: Club) {
    setBusy(true);
    setMatchedName('');
    setError('');
    try {
      const token = await fetch('/api/auth/csrf');
      if (!token.ok) throw new Error();
      const { csrfToken } = await token.json();
      const result = await fetch(`/api/clubs/${club.id}/join`, {
        method: 'POST', headers: { 'X-CSRF-Token': csrfToken },
      });
      if (!result.ok) throw new Error();
      setMatchedName(club.name);
      setClubs(current => current?.filter(item => item.id !== club.id) ?? []);
    } catch {
      setError('Unable to join this club. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function skip(id: string) {
    setError('');
    setMatchedName('');
    setClubs(current => current?.filter(item => item.id !== id) ?? []);
  }

  return { clubs, matchedName, busy, error, matchClub, skip };
}
