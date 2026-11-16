import { useState } from 'react';
import {
  type AdminAccount,
  type AdminProfile,
  type AdminReport,
} from '../api/profileService';
import { type User } from '../App';

interface DashboardProps {
  user: User;
}

type DemoAdminProfile = AdminProfile;

const DEMO_ACCOUNTS: AdminAccount[] = [
  {
    userId: 'demo-user-1',
    email: 'maya.demo@example.com',
    profileId: 'demo-profile-1',
    mode: 'friends',
    displayName: 'Maya Chen',
  },
  {
    userId: 'demo-user-2',
    email: 'jordan.demo@example.com',
    profileId: 'demo-profile-2',
    mode: 'dating',
    displayName: 'Jordan Brooks',
  },
  {
    userId: 'demo-user-3',
    email: 'alex.demo@example.com',
    profileId: 'demo-profile-3',
    mode: 'study_buddy',
    displayName: 'Alex Rivera',
  },
];

const DEMO_REPORTS: AdminReport[] = [
  {
    id: 'demo-report-1',
    profileId: 'demo-profile-2',
    mode: 'dating',
    displayName: 'Jordan Brooks',
    reporterEmail: 'demo.reporter@example.com',
    reason: 'Inappropriate or suspicious profile',
    comment: 'The profile appears to use copied information.',
    createdAt: '2026-11-15T10:30:00.000Z',
  },
  {
    id: 'demo-report-2',
    profileId: 'demo-profile-3',
    mode: 'study_buddy',
    displayName: 'Alex Rivera',
    reporterEmail: 'sam.demo@example.com',
    reason: 'Inappropriate or suspicious profile',
    comment: 'Please review the profile details.',
    createdAt: '2026-11-14T15:00:00.000Z',
  },
];

const DEMO_PROFILES: Record<string, DemoAdminProfile> = {
  'demo-profile-1': {
    profileId: 'demo-profile-1',
    mode: 'friends',
    displayName: 'Maya Chen',
    gender: 'woman',
    age: 27,
    bio: 'Looking for creative people to explore the city with.',
    email: 'maya.demo@example.com',
    interests: ['Photography', 'Coffee', 'Museums'],
  },
  'demo-profile-2': {
    profileId: 'demo-profile-2',
    mode: 'dating',
    displayName: 'Jordan Brooks',
    gender: 'man',
    age: 30,
    bio: 'Weekend hikes, live music, and good conversation.',
    email: 'jordan.demo@example.com',
    interests: ['Hiking', 'Music', 'Cooking'],
  },
  'demo-profile-3': {
    profileId: 'demo-profile-3',
    mode: 'study_buddy',
    displayName: 'Alex Rivera',
    gender: 'other',
    age: 24,
    bio: 'Preparing for exams and always happy to share study tips.',
    email: 'alex.demo@example.com',
    interests: ['Technology', 'Reading', 'Languages'],
  },
};

interface AdminProfileViewProps {
  profile: DemoAdminProfile;
  reports: AdminReport[];
  onBack: () => void;
  onDelete: () => void;
}

function AdminProfileView({
  profile,
  reports,
  onBack,
  onDelete,
}: AdminProfileViewProps) {
  return (
    <section className="admin-profile-view">
      <button className="admin-back-button" type="button" onClick={onBack}>
        ← Back to dashboard
      </button>
      <div className="admin-profile-view-header">
        <div>
          <p className="profile-eyebrow">Profile inspection</p>
          <h2>{profile.displayName}</h2>
          <p>{profile.mode.replaceAll('_', ' ')} · {profile.age} · {profile.gender}</p>
        </div>
        <button className="dashboard-action-button dashboard-danger-button" type="button" onClick={onDelete}>
          Delete profile
        </button>
      </div>

      <div className="admin-profile-view-grid">
        <article className="swipe-card admin-inspection-card" aria-label={`${profile.displayName}'s profile`}>
          <div className="swipe-card-placeholder" aria-hidden="true">
            <span className="user-placeholder-icon" />
          </div>
          <div className="swipe-card-content">
            <span>{profile.mode.replaceAll('_', ' ')}</span>
            <h3>{profile.displayName}{profile.age ? `, ${profile.age}` : ''}</h3>
            <strong>Profile under review</strong>
            <p>{profile.bio || 'No bio provided.'}</p>
            <p className="admin-profile-email">{profile.email}</p>
            <div className="swipe-card-interest-sections">
              <section>
                <h4>Interests</h4>
                <div className="swipe-card-interests">
                  {profile.interests.map((interest) => (
                    <span key={interest}>{interest}</span>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </article>
        <div className="admin-profile-details">
          <div className="admin-profile-detail-card">
            <p className="profile-eyebrow">Reports</p>
            {reports.length === 0 ? <p>No open reports for this profile.</p> : reports.map((report) => (
              <p key={report.id}>{report.reason}{report.comment ? ` — ${report.comment}` : ''}</p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function AdminDashboard({ user }: DashboardProps) {
  const [accounts, setAccounts] = useState<AdminAccount[]>(() => [...DEMO_ACCOUNTS]);
  const [reports, setReports] = useState<AdminReport[]>(() => [...DEMO_REPORTS]);
  const [selectedProfile, setSelectedProfile] = useState<DemoAdminProfile | null>(null);

  function handleDelete(profileId: string) {
    if (!window.confirm('Delete this profile?')) return;
    setAccounts((current) => current.filter((account) => account.profileId !== profileId));
    setReports((current) => current.filter((report) => report.profileId !== profileId));
    setSelectedProfile((current) => current?.profileId === profileId ? null : current);
  }

  function handleDismiss(reportId: string) {
    setReports((current) => current.filter((report) => report.id !== reportId));
  }

  function handleInspect(profileId: string) {
    setSelectedProfile(DEMO_PROFILES[profileId] ?? null);
  }

  if (selectedProfile) {
    return (
      <div className="admin-page">
        <AdminProfileView
          profile={selectedProfile}
          reports={reports.filter((report) => report.profileId === selectedProfile.profileId)}
          onBack={() => setSelectedProfile(null)}
          onDelete={() => handleDelete(selectedProfile.profileId)}
        />
      </div>
    );
  }

  return (
    <div className="admin-page">
      <header className="dashboard-hero">
        <p className="profile-eyebrow">Administration</p>
        <h2>Administrator Dashboard</h2>
        <p>Welcome, {user.email || 'Admin'}.</p>
      </header>
      <p className="dashboard-success">Showcase data resets when you log out of the administrator account.</p>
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
    </div>
  );
}

export default AdminDashboard;