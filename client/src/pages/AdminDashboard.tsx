import { useEffect, useState } from 'react';
import {
  getAdminAccounts,
  getAdminReports,
  deleteAdminProfile,
  dismissAdminReport,
  getAdminProfile,
  type AdminAccount,
  type AdminProfile,
  type AdminReport,
} from '../api/profileService';
import type { User } from '../App';
import DiscoveryProfileDialog from '../components/DiscoveryProfileDialog';

interface DashboardProps {
  user: User;
}

function AdminDashboard({ user }: DashboardProps) {
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedProfile, setSelectedProfile] = useState<AdminProfile | null>(null);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const [accounts, reports] = await Promise.all([
          getAdminAccounts(),
          getAdminReports(),
        ]);

        if (active) {
          setAccounts(accounts);
          setReports(reports);
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : 'Could not load admin data.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => { active = false; };
  }, []);

    async function handleDismiss(reportId: string) {
    setActionError('');
    try {
      await dismissAdminReport(reportId);
      setReports(current => current.filter(report => report.id !== reportId));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not dismiss the report.');
    }
  }

  async function handleDelete(profileId: string) {
    const profile = accounts.find(account => account.profileId === profileId);
    const name = profile?.displayName ?? 'this user';
    const mode = profile?.mode?.replaceAll('_', ' ') ?? 'selected';

    if (!window.confirm(
      `Permanently delete the ${mode} profile for ${name}? ` +
      'This also removes its matches and messages.'
    )) return;

    setActionError('');
    try {
      await deleteAdminProfile(profileId);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not delete the profile.');
      return;
    }

    setSelectedProfile(null);
    setAccounts(current => current.filter(account => account.profileId !== profileId));
    setReports(current => current.filter(report => report.profileId !== profileId));

    try {
      setAccounts(await getAdminAccounts());
    } catch {
      setActionError('Profile deleted. Refresh to reload the account list.');
    }
  }

  async function handleInspect(profileId: string) {
    setActionError('');
    try {
      setSelectedProfile(await getAdminProfile(profileId));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not open the profile.');
    }
  }
  if (loading) return <p>Loading accounts and reports…</p>;
  if (loadError) return <p role="alert">{loadError}</p>;

  return (
    <div className="admin-page">
      <header className="dashboard-hero">
        <p className="profile-eyebrow">Administration</p>
        <h2>Administrator Dashboard</h2>
        <p>Welcome, {user.email || 'Admin'}.</p>
      </header>
      {actionError && <p role="alert">{actionError}</p>}

        {selectedProfile && (
          <DiscoveryProfileDialog
            key={selectedProfile.profileId}
            name={selectedProfile.displayName}
            photos={selectedProfile.photoUrls}
            onClose={() => setSelectedProfile(null)}
          >
            <div className="swipe-card-content">
              <span>{selectedProfile.mode.replaceAll('_', ' ')}</span>
              <h3>
                {selectedProfile.displayName}
                {selectedProfile.age != null && `, ${selectedProfile.age}`}
              </h3>
              {selectedProfile.bio && <p>{selectedProfile.bio}</p>}
              <p>{selectedProfile.email}</p>

              {selectedProfile.interests.length > 0 && (
                <section>
                  <h4>Interests</h4>
                  <div className="swipe-card-interests">
                    {selectedProfile.interests.map(interest => (
                      <span key={interest}>{interest}</span>
                    ))}
                  </div>
                </section>
              )}

              {reports.filter(report => report.profileId === selectedProfile.profileId)
                .map(report => (
                  <p key={report.id}>
                    <strong>Reported for {report.reason}</strong>
                    {report.comment && ` — ${report.comment}`}
                  </p>
                ))}
            </div>
          </DiscoveryProfileDialog>
        )}
      <section className="admin-panel">
        <p className="profile-eyebrow">Review queue</p>
        <h3>Reported profiles</h3>
        {reports.length === 0 ? <p>No open reports.</p> : (
          <ul className="dashboard-list">
            {reports.map((report) => (
              <li className="admin-account-row" key={report.id}>
                <div>
                  <strong>{report.displayName}</strong>
                  <p>{report.mode.replaceAll('_', ' ')} · Reported by {report.reporterEmail}</p>
                  <p>{report.reason}{report.comment ? ` — ${report.comment}` : ''}</p>
                </div>
                <div>
                  <button className="dashboard-action-button" type="button" onClick={() => handleInspect(report.profileId)}>Inspect</button>
                  <button className="dashboard-action-button" type="button" onClick={() => handleDismiss(report.id)}>Dismiss</button>
                  <button className="dashboard-action-button dashboard-danger-button" type="button" onClick={() => void handleDelete(report.profileId)}>Delete profile</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="admin-panel">
        <p className="profile-eyebrow">User accounts</p>
        <h3>Created profiles</h3>
        {accounts.length === 0 ? <p>No profiles found.</p> : (
          <ul className="dashboard-list">
            {accounts.map((account) => (
              <li className="admin-account-row" key={`${account.userId}-${account.profileId ?? 'account'}`}>
                <div>
                  <strong>{account.displayName || account.email}</strong>
                  <p>{account.email} {account.mode ? `· ${account.mode.replaceAll('_', ' ')}` : '· No profile yet'}</p>
                </div>
                {account.profileId && (
                  <div>
                    <button className="dashboard-action-button" type="button"                     onClick={() => handleInspect(account.profileId!)}>
                      Inspect
                    </button>
                    <button className="dashboard-action-button dashboard-danger-button" type="button" onClick={() => void handleDelete(account.profileId!)}>
                      Delete profile
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default AdminDashboard;