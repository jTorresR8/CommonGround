interface ProfileSocialLinksProps {
  email?: string;
}

export default function ProfileSocialLinks({
  email,
}: ProfileSocialLinksProps) {
  return (
    <section className="profile-social-links" aria-labelledby="social-links-heading">
      <div className="profile-social-links-heading">
        <div>
          <p className="profile-eyebrow">Stay connected</p>
          <h3 id="social-links-heading">Connect your socials</h3>
          <p>Bring your community with you. Social connections will be available soon.</p>
        </div>
      </div>
      <div className="profile-social-grid">
        <button type="button" className="profile-social-card" disabled>
          <span className="profile-social-icon" aria-hidden="true">◎</span>
          <span>
            <strong>Instagram</strong>
            <small>Connect your photos and profile</small>
          </span>
          <span className="profile-social-status">Coming soon</span>
        </button>
        <button type="button" className="profile-social-card" disabled>
          <span className="profile-social-icon" aria-hidden="true">in</span>
          <span>
            <strong>LinkedIn</strong>
            <small>Share your professional profile</small>
          </span>
          <span className="profile-social-status">Coming soon</span>
        </button>
      </div>
      {email && (
        <p className="profile-social-note">
          Connections will be linked to your account email when this feature is enabled.
        </p>
      )}
    </section>
  );
}
