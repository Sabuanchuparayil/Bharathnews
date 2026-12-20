import { NextResponse } from 'next/server';
import { SITE_URL } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

/** Legacy URL — permanent redirect to the English news sitemap. */
export async function GET() {
  return NextResponse.redirect(`${SITE_URL}/sitemap-news-en.xml`, 301);
}