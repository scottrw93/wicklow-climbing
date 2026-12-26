import type { ImgHTMLAttributes } from 'react';
import { useEffect, useState } from 'react';
import { localPhoto } from '../editing/draftPhotos.js';
import { uploadRoot } from '../editing/uploads.js';

export default function GuideImage({ src, ...props }: ImgHTMLAttributes<HTMLImageElement> & { src: string }) {
  const [preview, setPreview] = useState<{ src: string; url: string } | null>(null);
  const uploaded = src?.startsWith(uploadRoot);
  useEffect(() => {
    if (!uploaded) return;
    let active = true;
    let url: string | undefined;
    localPhoto(src)
      .catch(() => null)
      .then((blob) => {
        if (!active) return;
        if (blob) url = URL.createObjectURL(blob);
        setPreview({ src, url: url ?? src });
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, uploaded]);
  if (uploaded && preview?.src !== src) return null;
  return <img {...props} src={uploaded ? preview?.url : src} />;
}
