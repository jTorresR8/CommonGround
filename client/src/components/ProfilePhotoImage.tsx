import { useEffect, useState } from 'react';

interface Props {
  src: string;
  alt: string;
  className?: string;
}

export default function ProfilePhotoImage({ src, alt, className }: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed) return <div className={className}>Photo unavailable</div>;
  return <img src={src} alt={alt} className={className} onError={() => setFailed(true)} />;
}
