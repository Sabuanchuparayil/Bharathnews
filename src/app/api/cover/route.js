import { NextResponse } from 'next/server';
import { clampCoverWidth, isStoredCoverUrl } from '@/lib/public-cover';

export const runtime = 'nodejs';

const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function notFound() {
  return new NextResponse('Not found', { status: 404 });
}

async function readImage(response) {
  const type = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_TYPES.has(type)) return null;
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length || buffer.length > MAX_BYTES) return null;
  return { type, buffer };
}

async function resizeCover(buffer, width) {
  try {
    const sharp = (await import('sharp')).default;
    const output = await sharp(buffer)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    return { type: 'image/webp', buffer: output };
  } catch {
    return null;
  }
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const src = searchParams.get('src') || '';
  if (!isStoredCoverUrl(src)) return notFound();

  const width = clampCoverWidth(searchParams.get('w'));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const upstream = await fetch(src, {
      signal: controller.signal,
      redirect: 'error',
      headers: { Accept: 'image/jpeg,image/png,image/webp,image/gif' },
    });
    if (!upstream.ok) return notFound();

    const image = await readImage(upstream);
    if (!image) return notFound();

    const resized = await resizeCover(image.buffer, width);
    const body = resized?.buffer || image.buffer;
    const type = resized?.type || image.type;

    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return notFound();
  } finally {
    clearTimeout(timer);
  }
}
