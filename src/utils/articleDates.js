/** When the article appeared on The Bharath News (ingest time), not the source RSS date. */

function toMs(value) {
  if (!value) return 0;
  if (typeof value === 'object' && 'seconds' in value) return value.seconds * 1000;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function articleFreshnessMs(article) {
  const created = toMs(article?.createdAt);
  const published = toMs(article?.publishedAt);
  return Math.max(created, published);
}

export function articleDisplayDate(article) {
  const published = article?.publishedAt;
  if (published) return published;
  return article?.createdAt || null;
}

const DUBAI_TZ = 'Asia/Dubai';

function toIsoString(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof value === 'object' && 'seconds' in value) {
    return new Date(value.seconds * 1000).toISOString();
  }
  return null;
}

export function articlePublishedIso(article) {
  return article?._publishedAtIso || toIsoString(article?.publishedAt) || toIsoString(article?.createdAt);
}

export function articleModifiedIso(article) {
  const corrected = article?._correctedAtIso || toIsoString(article?.correctedAt);
  if (corrected) return corrected;
  return articlePublishedIso(article);
}

/** "21 Dec 2026, 7:00 AM GST (Asia/Dubai)" */
export function formatArticleDateDubai(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { iso: new Date().toISOString(), label: '' };
  }
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: DUBAI_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'shortOffset',
  });
  const parts = formatter.formatToParts(d);
  const pick = (type) => parts.find(p => p.type === type)?.value || '';
  const hour = pick('hour');
  const minute = pick('minute');
  const dayPeriod = pick('dayPeriod').toUpperCase();
  const label = `${pick('day')} ${pick('month')} ${pick('year')}, ${hour}:${minute} ${dayPeriod} GST (Asia/Dubai)`;
  const dubaiOffset = formatDubaiOffsetIso(d);
  return { iso: dubaiOffset, label };
}

function formatDubaiOffsetIso(date) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: DUBAI_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const pick = (type) => parts.find(p => p.type === type)?.value || '00';
  const hour = pick('hour') === '24' ? '00' : pick('hour');
  return `${pick('year')}-${pick('month')}-${pick('day')}T${hour}:${pick('minute')}:${pick('second')}+04:00`;
}
