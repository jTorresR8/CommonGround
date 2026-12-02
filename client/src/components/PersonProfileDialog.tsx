import DiscoveryProfileDialog from './DiscoveryProfileDialog';
import { reportProfile, type DiscoveryInterest, type ProfileMatch } from '../api/profileService';

function getInterestCategory(interest: DiscoveryInterest) {
  const { kind, slug } = interest;

  if (
    kind === 'artist' ||
    kind === 'song' ||
    slug.startsWith('music-') ||
    slug.startsWith('musicbrainz-') ||
    slug.startsWith('topic-jazz') ||
    slug.startsWith('topic-k-pop') ||
    slug.startsWith('topic-j-pop')
  ) {
    return 'Music';
  }

  if (
    kind === 'movie' ||
    slug.startsWith('tmdb-') ||
    slug.startsWith('movie-')
  ) {
    return 'Movies';
  }

  if (
    kind === 'book' ||
    slug.startsWith('openlibrary-') ||
    slug.startsWith('book-') ||
    slug === 'topic-mystery-fiction'
  ) {
    return 'Books';
  }

  if (kind === 'course') return 'Courses';

  return 'General Interests';
}

interface Props {
  candidate: Pick<ProfileMatch, 'sharedCourses' | 'socialLinks' | 'isDemo' | 'profileId' | 'displayName' | 'age' | 'bio' | 'score' | 'interests' | 'photoUrls' | 'photoUrl'>;
  mode: string;
  busy?: boolean;
  onClose: () => void;
  onMessage: (message: string) => void;
  onError: (message: string) => void;
}

export default function PersonProfileDialog({ candidate, mode, busy, onClose, onMessage, onError }: Props) {
  const photos = candidate?.photoUrls?.length
    ? candidate.photoUrls
    : candidate?.photoUrl ? [candidate.photoUrl] : [];

  const interestSections = [
    'Music',
    'Movies',
    'Books',
    'Courses',
    'General Interests',
  ].map((label) => ({
    label,
    items: (candidate?.interests ?? [])
      .filter((interest) => getInterestCategory(interest) === label)
      .sort(
        (first, second) =>
          Number(second.isShared) - Number(first.isShared) ||
          first.name.localeCompare(second.name),
      ),
  })).filter((section) => section.items.length > 0);

  async function handleReport() {
    const comment = window.prompt('Add an optional comment for the administrator:');
    if (comment === null) return;
    try {
      await reportProfile(
        candidate.profileId,
        'Inappropriate or suspicious profile',
        comment,
      );
      onMessage('Profile reported for administrator review.');
    } catch (reportError) {
      onError(
        reportError instanceof Error ? reportError.message : 'Unable to report profile.',
      );
    }
  }

  return (
    <DiscoveryProfileDialog name={candidate.displayName} photos={photos} onClose={() => onClose()}>
              <div className="swipe-card-content">
                <span>{mode.replaceAll('_', ' ')}</span>
                {candidate.isDemo && <p>Fictional demo profile. Any photo is for illustration only.</p>}
                <h3>{candidate.displayName}{candidate.age != null && `, ${candidate.age}`}</h3>
                <strong>{candidate.score}% compatible</strong>
                {candidate.bio && <p>{candidate.bio}</p>}
                {mode === 'study_buddy' && candidate.sharedCourses?.length > 0 && (
                  <section>
                    <h4>Shared courses</h4>
                    <div className="swipe-card-interests">
                      {candidate.sharedCourses.map(course => (
                        <span key={course.id} className="interest-bubble interest-bubble-shared">
                          {course.courseCode} — {course.title}
                        </span>
                      ))}
                    </div>
                  </section>
                )}
                {!!candidate.socialLinks?.length && (
                  <section>
                    <h4>Social links</h4>
                    <div className="discovery-social-links">
                      {candidate.socialLinks.map(({ provider, url }) => (
                        <a key={provider} href={url} target="_blank" rel="noopener noreferrer">
                          {{ github: 'GitHub', discord: 'Discord', linkedin: 'LinkedIn', instagram: 'Instagram' }[provider]}
                        </a>
                      ))}
                    </div>
                  </section>
                )}
                {interestSections.length > 0 && (
                  <div className="swipe-card-interest-sections">
                    {interestSections.map((section) => (
                      <section key={section.label}>
                        <h4>{section.label}</h4>
                        <div className="swipe-card-interests">
                          {section.items.map((interest) => (
                            <span
                              key={interest.id}
                              className={[
                                'interest-bubble',
                                interest.isShared
                                  ? 'interest-bubble-shared'
                                  : 'interest-bubble-other',
                                ['book', 'movie', 'artist'].includes(interest.kind)
                                  ? 'interest-bubble-book'
                                  : '',
                              ].join(' ')}
                              title={
                                interest.isShared
                                  ? 'You both selected this interest'
                                  : 'An interest on their profile'
                              }
                            >
                              {['book', 'movie', 'artist'].includes(interest.kind) && interest.imageUrl && (
                                <img
                                  key={interest.imageUrl}
                                  className="interest-book-cover"
                                  src={interest.imageUrl}
                                  alt={
                                    interest.kind === 'movie'
                                      ? `Poster for ${interest.name}`
                                      : interest.kind === 'artist' ? interest.name : `Cover of ${interest.name}`
                                  }
                                  loading="lazy"
                                  onError={(event) => {
                                    event.currentTarget.hidden = true;
                                  }}
                                />
                              )}

                              <span className="interest-bubble-details">
                                <span className="interest-bubble-name">
                                  {interest.isShared && <span aria-hidden="true">✓ </span>}
                                  {interest.name}
                                </span>

                                {interest.kind === 'book' && (
                                  <span className="interest-book-subtitle">
                                    {[
                                      interest.authors?.join(', '),
                                      interest.firstPublishYear,
                                    ].filter(Boolean).join(' · ')}
                                  </span>
                                )}

                                {interest.kind === 'movie' && interest.releaseDate && (
                                  <span className="interest-book-subtitle">
                                    {interest.releaseDate.slice(0, 4)}
                                  </span>
                                )}
                              </span>
                            </span>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>
                <button
                  type="button"
                  className="matching-report-button"
                  onClick={() => void handleReport()}
                  disabled={busy}
                >
                  Report profile
                </button>
                </DiscoveryProfileDialog>
  );
}
