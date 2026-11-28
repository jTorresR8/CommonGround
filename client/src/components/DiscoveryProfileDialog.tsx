import { useEffect, useRef, useState, type ReactNode } from 'react';
import ProfilePhotoImage from './ProfilePhotoImage';

interface Props {
  name: string;
  photos: string[];
  onClose: () => void;
  children: ReactNode;
}

export default function DiscoveryProfileDialog({ name, photos, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const activePhoto = photos[photoIndex] ?? photos[0];
  useEffect(() => { dialog.current?.showModal(); }, []);

  return (
    <dialog ref={dialog} className="discovery-profile-dialog" aria-label={`${name}'s full profile`} onClose={onClose}>
        <form method="dialog" className="discovery-dialog-toolbar">
          {photos.length > 1 && (
            <div className="profile-photo-navigation" role="group" aria-label="Profile photos">
              <button type="button" aria-label="Previous photo"
                onClick={() => setPhotoIndex(i => (i + photos.length - 1) % photos.length)}>‹</button>
              <span aria-live="polite" aria-atomic="true">{photoIndex + 1} of {photos.length}</span>
              <button type="button" aria-label="Next photo"
                onClick={() => setPhotoIndex(i => (i + 1) % photos.length)}>›</button>
            </div>
          )}
          <button type="submit">Close</button>
        </form>
        <article className="discovery-expanded-profile">
      {activePhoto ? (
        <ProfilePhotoImage
          key={activePhoto}
          src={activePhoto}
          alt={`${name}, photo ${photoIndex + 1} of ${photos.length}`}
        />
      ) : (
        <div
          className="swipe-card-placeholder"
          aria-hidden="true"
        >
          <span className="user-placeholder-icon" />
        </div>
      )}
        {children}
      </article>
    </dialog>
  );
}
