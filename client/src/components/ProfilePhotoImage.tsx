import { useState } from 'react';

interface Props {
  src: string;
  alt: string;
  className?: string;
}

function Photo({ src, alt, className }: Props) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <div className={className}>Photo unavailable</div>;
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}

export default function ProfilePhotoImage(props: Props) {
  return <Photo key={props.src} {...props} />;
}