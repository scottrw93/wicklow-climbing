import React, { useEffect, useRef, useState } from 'react';

const width = 880;
const height = 780;
const project = (latitude, longitude) => ({
  x: (longitude + 6.51) / 0.26 * width,
  y: (53.111 - latitude) / 0.181 * height,
});

const hills = [
  [106, 92, 230, 160, 2], [332, 63, 205, 133, 8], [622, 105, 248, 144, 3],
  [105, 365, 250, 193, 4], [299, 294, 157, 124, 2], [690, 323, 208, 165, 5],
  [223, 553, 205, 145, 1], [531, 594, 231, 168, 6], [794, 613, 175, 143, 7],
  [86, 747, 178, 132, 2], [399, 807, 227, 119, 5],
];

function drawTerrain(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e9ead9';
  ctx.fillRect(0, 0, width, height);

  for (const [x, y, rx, ry, phase] of hills) {
    for (let ring = 0; ring < 18; ring++) {
      const scale = 1 - ring * 0.049;
      ctx.beginPath();
      for (let step = 0; step <= 100; step++) {
        const angle = step * Math.PI / 50;
        const ripple = 1 + 0.14 * Math.sin(3 * angle + phase + scale) + 0.075 * Math.cos(5 * angle - phase);
        const px = x + Math.cos(angle) * rx * scale * ripple;
        const py = y + Math.sin(angle) * ry * scale * ripple;
        if (step === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (ring % 5 === 0) {
        ctx.fillStyle = 'rgba(119, 146, 107, 0.09)';
        ctx.fill();
      }
      ctx.strokeStyle = ring % 5 === 0 ? '#9da98b' : '#b7bea5';
      ctx.lineWidth = ring % 5 === 0 ? 1.1 : 0.65;
      ctx.stroke();
    }
  }

  function strokePath(points, color, size, dash = []) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  strokePath([[60, 231], [163, 253], [275, 312], [338, 334], [443, 350], [544, 408], [623, 424], [759, 420], [880, 437]], '#bab7a0', 3, [5, 5]);
  strokePath([[588, 0], [546, 96], [556, 177], [568, 263], [605, 356], [623, 424], [649, 485], [721, 545], [744, 616], [778, 780]], '#fcfaf0', 5);
  strokePath([[588, 0], [546, 96], [556, 177], [568, 263], [605, 356], [623, 424], [649, 485], [721, 545], [744, 616], [778, 780]], '#c3bea3', 1.1);
  strokePath([[0, 651], [117, 641], [207, 606], [338, 618], [444, 678], [582, 696], [683, 735], [758, 780]], '#fcfaf0', 4);

  ctx.fillStyle = '#a5c9c3';
  ctx.beginPath();
  ctx.moveTo(455, 492);
  ctx.bezierCurveTo(479, 475, 506, 475, 526, 471);
  ctx.bezierCurveTo(549, 461, 579, 459, 588, 466);
  ctx.bezierCurveTo(580, 475, 553, 478, 534, 487);
  ctx.bezierCurveTo(498, 500, 474, 501, 455, 492);
  ctx.fill();
  strokePath([[589, 468], [617, 462], [648, 447], [664, 442]], '#a5c9c3', 3);
}

export default function Terrain({ crags, crag, sector, onCrag, onSector }) {
  const canvas = useRef(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => drawTerrain(canvas.current), []);

  const view = crag ? project(crag.latitude, crag.longitude) : { x: width / 2, y: height / 2 };
  const points = crag ? crag.sectors : crags;

  return (
    <section className="map" aria-label="Climbing overview map">
      <div className="map-plane" style={{
        transformOrigin: `${view.x / width * 100}% ${view.y / height * 100}%`,
        transform: `scale(${(crag ? 1.65 : 1) * zoom})`,
      }}>
        <canvas ref={canvas} width={width} height={height} aria-hidden="true" />
        <span className="terrain-label mountains" aria-hidden="true">Wicklow Mountains</span>
        <span className="terrain-label laragh" aria-hidden="true">Laragh</span>
        <span className="terrain-label lake" aria-hidden="true">Upper Lake</span>
        {points.map(point => {
          const { x, y } = project(point.latitude, point.longitude);
          const selected = point.id === sector?.id;
          return (
            <button key={point.id} type="button"
              className={`map-pin ${selected ? 'selected' : ''}`}
              style={{ left: `${x / width * 100}%`, top: `${y / height * 100}%` }}
              aria-pressed={crag ? selected : undefined}
              onClick={() => crag ? onSector(point) : onCrag(point)}>
              <span className="pin-dot" aria-hidden="true">{crag ? '•' : point.sectors.length}</span>
              <span className="pin-name">{point.name}</span>
            </button>
          );
        })}
      </div>
      <div className="map-caption"><span className="map-key" />{crag ? 'Sector map' : 'Crag map'}</div>
      <div className="compass" aria-hidden="true"><span>▲</span>N</div>
      <div className="map-controls">
        <button type="button" aria-label="Zoom in" disabled={zoom >= 1.4} onClick={() => setZoom(Math.min(1.4, zoom + 0.2))}>+</button>
        <button type="button" aria-label="Zoom out" disabled={zoom <= 0.8} onClick={() => setZoom(Math.max(0.8, zoom - 0.2))}>−</button>
        <button type="button" aria-label="Reset map zoom" onClick={() => setZoom(1)}>↺</button>
      </div>
      <div className="map-credit">Illustrated map · Approximate locations</div>
    </section>
  );
}
