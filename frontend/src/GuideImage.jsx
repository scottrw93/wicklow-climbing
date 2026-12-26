import React, { useEffect, useState } from 'react';
import { localPhoto } from './draftPhotos.js';
import { uploadRoot } from './uploads.js';

export default function GuideImage({ src, ...props }) {
  const [preview, setPreview] = useState(null);
  const uploaded = src?.startsWith(uploadRoot);
  useEffect(() => {
    if (!uploaded) return;
    let active = true;
    let url;
    localPhoto(src).catch(() => null).then(blob => {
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
  return <img {...props} src={uploaded ? preview.url : src} />;
}
