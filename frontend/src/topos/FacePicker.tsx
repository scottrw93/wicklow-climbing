import type { Photo } from '../guide/types.ts';
import { useLayoutEffect, useRef } from 'react';
import GuideImage from '../photos/GuideImage.tsx';
import { faceLabel } from './topoGeometry.js';

interface Props {
  labels: Map<string, string>;
  photos: Photo[];
  current: Photo;
  sharedLines: Map<string, { routeNumber?: number }[]>;
  choose: (src: string) => void;
}
export default function FacePicker({ labels, photos, current, sharedLines, choose }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = strip.current;
    if (!list) return;
    const active = list.querySelector('[aria-pressed=true]');
    if (!active) return;
    const outer = list.getBoundingClientRect();
    const inner = active.getBoundingClientRect();
    if (inner.left < outer.left || inner.right > outer.right)
      list.scrollLeft += inner.left - outer.left - (outer.width - inner.width) / 2;
  }, [current]);
  return (
    <div ref={strip} className="face-picker" role="group" aria-label="Topo image">
      {photos.map((photo, index) => {
        const { label, range } = faceLabel(photo, index, sharedLines.get(photo.src));
        return (
          <button
            key={photo.src}
            type="button"
            aria-pressed={current === photo}
            onClick={() => choose(photo.src)}
          >
            <GuideImage src={photo.src} alt="" />
            <span>
              {labels.get(photo.src) ?? label}
              {range && (
                <small>
                  {/^\d+$/.test(range) ? 'Route' : 'Routes'} {range}
                </small>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
