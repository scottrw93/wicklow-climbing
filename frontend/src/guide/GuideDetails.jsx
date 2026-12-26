import { coordinatesLink } from './climbMarkers.ts';

function safeLink(value) {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.origin);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export default function GuideDetails({ title, entry, details = [] }) {
  const mapsUrl = coordinatesLink(entry);
  if (!details.length && !mapsUrl) return null;

  return (
    <section className="guide-details" aria-label={title}>
      <h2>{title}</h2>
      <dl>
        {details.map(({ label, text, url, linkText }, index) => {
          const href = safeLink(url);
          if (href && !text && !linkText)
            return (
              <div key={`${label}-${index}`}>
                <dt>
                  <a href={href}>{label} ↗</a>
                </dt>
              </div>
            );
          return (
            <div key={`${label}-${index}`}>
              <dt>{label}</dt>
              <dd>
                {text && <span>{text}</span>}
                {href && (
                  <a href={href} target={linkText ? '_blank' : undefined} rel="noopener noreferrer">
                    {linkText ?? 'Open link'}
                  </a>
                )}
              </dd>
            </div>
          );
        })}
        {mapsUrl && (
          <div>
            <dt>Coordinates</dt>
            <dd>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${entry.latitude}, ${entry.longitude} in Google Maps`}
              >
                {entry.latitude}, {entry.longitude} ↗
              </a>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
