import { ImageResponse } from 'next/og';

export const runtime = 'edge';

const AMARANTH_URL = 'https://cdn.jsdelivr.net/npm/@fontsource/amaranth/files/amaranth-latin-700-normal.woff';
const MANJARI_URL = 'https://cdn.jsdelivr.net/npm/@fontsource/manjari/files/manjari-malayalam-400-normal.woff';

function clean(value, max) {
  return String(value || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, max);
}

async function loadFont(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

function safeImageUrl(value) {
  try {
    const parsed = new URL(String(value || ''));
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host === '::1') return '';
    if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host)) return '';
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const title = clean(searchParams.get('title'), 140) || 'The Bharath News';
  const category = clean(searchParams.get('cat'), 40) || 'News';
  const lang = searchParams.get('lang') === 'ml' ? 'ml' : 'en';
  const photo = safeImageUrl(searchParams.get('img'));
  const fontData = await loadFont(lang === 'ml' ? MANJARI_URL : AMARANTH_URL);
  const fontName = lang === 'ml' ? 'Manjari' : 'Amaranth';

  const titleSize = lang === 'ml' ? (photo ? 42 : 54) : (photo ? 48 : 62);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          background: 'linear-gradient(145deg, #0D7377 0%, #1A1A2E 70%)',
          color: '#FAFAF7',
          fontFamily: fontData ? fontName : 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            width: photo ? 680 : 1200,
            height: 630,
            padding: '56px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: 28 }}>
            <div
              style={{
                display: 'flex',
                background: '#E8A838',
                color: '#1C1917',
                borderRadius: 999,
                padding: '8px 18px',
                fontSize: 22,
                fontWeight: 700,
              }}
            >
              {category}
            </div>
            <div style={{ display: 'flex', opacity: 0.85 }}>The Bharath News</div>
          </div>
          <div style={{ display: 'flex', fontSize: titleSize, fontWeight: 700, lineHeight: 1.15 }}>
            {title}
          </div>
          <div style={{ display: 'flex', fontSize: 24, color: '#E8A838' }}>
            Your window to India from the Gulf
          </div>
        </div>
        {photo ? (
          <img
            src={photo}
            alt=""
            width={520}
            height={630}
            style={{ width: 520, height: 630, objectFit: 'cover' }}
          />
        ) : null}
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: fontData
        ? [{ name: fontName, data: fontData, weight: lang === 'ml' ? 400 : 700, style: 'normal' }]
        : undefined,
      headers: {
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
    },
  );
}
