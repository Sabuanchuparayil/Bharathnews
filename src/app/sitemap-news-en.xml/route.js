import { buildNewsSitemapXml, newsSitemapResponse } from '@/lib/news-sitemap-xml';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const xml = await buildNewsSitemapXml('en');
  return newsSitemapResponse(xml);
}