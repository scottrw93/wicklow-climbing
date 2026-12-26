export function validMinutes(minutes) {
  return Number.isSafeInteger(minutes) && minutes > 0 && minutes <= 1440;
}

export function validPath(path) {
  const points = path?.coordinates;
  return (
    path?.type === 'LineString' &&
    Array.isArray(points) &&
    points.length >= 2 &&
    points.length <= 512 &&
    points.every(
      (pair, i) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        Number.isFinite(pair[0]) &&
        Math.abs(pair[0]) <= 180 &&
        Number.isFinite(pair[1]) &&
        Math.abs(pair[1]) <= 90 &&
        (!i || pair[0] !== points[i - 1][0] || pair[1] !== points[i - 1][1]),
    )
  );
}

export function walkingTime(minutes) {
  const hours = Math.floor(minutes / 60);
  return [hours && hours + ' hr', minutes % 60 && (minutes % 60) + ' min'].filter(Boolean).join(' ');
}

// Horizontal distance along the drawn line, without elevation gain.
export function pathDistance(points) {
  const rad = Math.PI / 180;
  let metres = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1];
    const [lon, lat] = points[i];
    const a =
      Math.sin(((lat - y) * rad) / 2) ** 2 +
      Math.cos(y * rad) * Math.cos(lat * rad) * Math.sin(((lon - x) * rad) / 2) ** 2;
    metres += 12742000 * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  return metres >= 1000 ? (metres / 1000).toFixed(1) + ' km' : Math.round(metres) + ' m';
}
