import { NextResponse } from 'next/server';
import {
  getArticlesPageServerList,
  getSectionArticlesPageServer,
  serializeFeedPage,
} from '@/lib/articles-list-server';

export const dynamic = 'force-dynamic';

function safeToken(value, max = 40) {
  const text = String(value || '');
  return /^[a-z0-9-]{1,40}$/.test(text) && text.length <= max ? text : '';
}

function safeLeadSlugs(value) {
  return String(value || '')
    .split(',')
    .map(item => item.trim())
    .filter(item => /^[a-z0-9-]{1,90}$/.test(item))
    .slice(0, 8);
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const pageSize = Math.min(Math.max(parseInt(searchParams.get('pageSize') || '20', 10) || 20, 1), 40);
  const offset = Math.max(parseInt(searchParams.get('offset') || '0', 10) || 0, 0);
  const skipLead = searchParams.get('led') === '1';
  const leadSlugs = skipLead ? safeLeadSlugs(searchParams.get('leads')) : [];
  const languageRaw = searchParams.get('language') || '';
  const language = languageRaw === 'all' || /^[a-z]{2}$/.test(languageRaw) ? languageRaw : null;
  const section = safeToken(searchParams.get('section'));
  const subcategory = safeToken(searchParams.get('sub')) || 'all';
  const category = safeToken(searchParams.get('category'));

  const page = section
    ? await getSectionArticlesPageServer(section, subcategory, offset, pageSize, language, skipLead, leadSlugs)
    : await getArticlesPageServerList(category || null, offset, pageSize, language, skipLead, leadSlugs);

  return NextResponse.json(serializeFeedPage(page), {
    headers: { 'Cache-Control': 'public, max-age=30, s-maxage=30' },
  });
}
