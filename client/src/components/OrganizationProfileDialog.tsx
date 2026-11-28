import { useEffect, useState } from 'react';
import DiscoveryProfileDialog from './DiscoveryProfileDialog';

interface Details {
  description: string;
  announcement: string | null;
  photos: { url: string }[];
  interests: { id: string; name: string; isShared: number }[];
}

interface Props {
  club: { id: string; name: string; coverId: string | null; sharedCount: number };
  onClose: () => void;
}

export default function OrganizationProfileDialog({ club, onClose }: Props) {
  const [details, setDetails] = useState<Details | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/clubs/${club.id}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setDetails(data.club);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [club.id]);

  const photos = details?.photos.map(photo => photo.url) ?? (club.coverId ? [`/api/clubs/images/${club.coverId}`] : []);
  return (
    <DiscoveryProfileDialog name={club.name} photos={photos} onClose={onClose}>
      <div className="swipe-card-content">
        <span>Organization</span>
        <h3>{club.name}</h3>
        <strong>{club.sharedCount} shared {Number(club.sharedCount) === 1 ? 'interest' : 'interests'}</strong>
        {failed && <p role="alert">Unable to load organization details.</p>}
        {!details && !failed && <p role="status">Loading organization details…</p>}
        {details?.description && <p>{details.description}</p>}
        {details?.announcement && <section><h4>Announcement</h4><p>{details.announcement}</p></section>}
        {!!details?.interests.length && (
          <div className="swipe-card-interest-sections">
            <section>
              <h4>General interests</h4>
              <div className="swipe-card-interests">
                {details.interests.map(interest => <span className={`interest-bubble ${interest.isShared ? 'interest-bubble-shared' : 'interest-bubble-other'}`} key={interest.id}>{interest.isShared ? '✓ ' : ''}{interest.name}</span>)}
              </div>
            </section>
          </div>
        )}
      </div>
    </DiscoveryProfileDialog>
  );
}
