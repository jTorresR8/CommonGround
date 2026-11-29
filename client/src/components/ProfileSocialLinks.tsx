import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  getSocialConnections,
  startSocialConnection,
  removeSocialConnection,
  type SocialConnections,
  type SocialProvider,
} from '../api/profileService';

const providers = [
  { id: 'instagram', label: 'Instagram', icon: 'IG', detail: 'Business or creator account' },
  { id: 'linkedin', label: 'LinkedIn', icon: 'in', detail: 'LinkedIn account' },
  { id: 'github', label: 'GitHub', icon: 'GH', detail: 'GitHub account' },
  { id: 'discord', label: 'Discord', icon: 'DC', detail: 'Discord account' },
] as const;

const messages: Record<string, string> = {
  connected: 'Account connected.',
  canceled: 'Connection canceled.',
  'already-linked': 'This account or another account from the same provider is already linked.',
  failed: 'Could not connect your account. Please try again.',
};

export default function ProfileSocialLinks() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<SocialConnections | null>(null);
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(() => {
    const result = params.get('social');
    return result && Object.hasOwn(messages, result) ? messages[result] : '';
  });

  useEffect(() => {
    let active = true;
    getSocialConnections()
      .then(result => { if (active) setData(result); })
      .catch((error: Error) => { if (active) setError(error.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const result = params.get('social');
    if (!result) return;


    const next = new URLSearchParams(params);
    next.delete('social');
    setParams(next, { replace: true });
  }, [params, setParams]);

  async function handleClick(provider: SocialProvider, connected: boolean) {
    setBusy(provider);
    setError('');
    setMessage('');

    try {
      if (connected) {
        await removeSocialConnection(provider);
        setData(current => current && ({
          ...current,
          connections: current.connections.filter(link => link.provider !== provider),
        }));
        setMessage('Account disconnected.');
      } else {
        window.location.assign(await startSocialConnection(provider));
        return;
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to update this connection.');
    }
    setBusy(null);
  }

  return (
    <section className="profile-social-links" aria-labelledby="social-links-heading">
      <div className="profile-social-links-heading">
        <div>
          <h3 id="social-links-heading">Connect your socials</h3>
          <p>Linked accounts are only visible to you.</p>
        </div>
      </div>
      <div className="profile-social-grid">
        {providers.map(({ id, label, icon, detail }) => {
          const link = data?.connections.find(connection => connection.provider === id);
          const available = data?.availableProviders.includes(id);
          let status = data ? 'Unavailable' : '-';
          if (available) status = 'Connect';
          if (link) status = 'Disconnect';
          if (busy === id) status = 'Working...';
          return (
            <button
              key={id}
              type="button"
              className="profile-social-card"
              disabled={busy !== null || (!link && !available)}
              onClick={() => void handleClick(id, Boolean(link))}
            >
              <span className="profile-social-icon" aria-hidden="true">{icon}</span>
              <span>
                <strong>{label}</strong>
                <small>{link ? link.displayName || 'Connected' : detail}</small>
              </span>
              <span className="profile-social-status">
                {status}
              </span>
            </button>
          );
        })}
      </div>
      {!data && !error && <p role="status">Loading connections...</p>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
