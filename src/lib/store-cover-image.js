import { lookup } from 'node:dns/promises';
import { Agent } from 'undici';
import { getSupabaseAdmin } from '@/lib/supabase-server';
import { storedCoverUrl } from '@/lib/public-cover';

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function storedHost() {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || '').hostname;
  } catch {
    return '';
  }
}

function isPrivateAddress(address) {
  const ip = String(address || '').toLowerCase();
  if (!ip) return true;
  if (ip.includes(':')) {
    if (ip === '::1') return true;
    if (ip.startsWith('::ffff:')) return isPrivateAddress(ip.slice(7));
    return ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:');
  }
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return false;
  if (ip === '0.0.0.0') return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(ip)) return true;
  return /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip);
}

function safeRemoteUrl(value) {
  try {
    const parsed = new URL(String(value || ''));
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host === '::1') return '';
    if (isPrivateAddress(host)) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

async function resolvePublicHost(hostname) {
  const records = await lookup(hostname, { all: true, verbatim: true });
  if (!records.length || records.some(record => isPrivateAddress(record.address))) return null;
  return records[0];
}

async function publicHttpsUrl(value) {
  const source = safeRemoteUrl(value);
  if (!source) return '';
  try {
    const record = await resolvePublicHost(new URL(source).hostname);
    return record ? source : '';
  } catch {
    return '';
  }
}

function pinnedAgent(hostname, record) {
  return new Agent({
    connect: {
      servername: hostname,
      lookup(_host, options, callback) {
        if (options?.all) {
          callback(null, [{ address: record.address, family: record.family }]);
          return;
        }
        callback(null, record.address, record.family);
      },
    },
  });
}

async function fetchPublicImage(source, signal) {
  let current = source;
  for (let hop = 0; hop < 4; hop += 1) {
    const safe = await publicHttpsUrl(current);
    if (!safe) return null;
    const hostname = new URL(safe).hostname;
    let record;
    try {
      record = await resolvePublicHost(hostname);
    } catch {
      return null;
    }
    if (!record) return null;
    const agent = pinnedAgent(hostname, record);
    try {
      const response = await fetch(safe, {
        signal,
        headers: { Accept: 'image/jpeg,image/png,image/webp' },
        redirect: 'manual',
        dispatcher: agent,
      });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        await response.body?.cancel();
        await agent.close();
        if (!location) return null;
        current = new URL(location, safe).toString();
        continue;
      }
      return { response, agent };
    } catch (err) {
      await agent.close();
      throw err;
    }
  }
  return null;
}

/** Copy a remote cover into article-images. Returns the original URL if the copy fails. */
export async function storeCoverImage(imageUrl) {
  const source = await publicHttpsUrl(storedCoverUrl(imageUrl));
  if (!source) return String(imageUrl || '');
  const host = storedHost();
  if (host && new URL(source).hostname === host) return source;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const fetched = await fetchPublicImage(source, controller.signal);
    const response = fetched?.response;
    try {
      if (!response?.ok) return source;
      const type = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const ext = TYPES[type];
      if (!ext) return source;
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!buffer.length || buffer.length > MAX_BYTES) return source;

      const path = `covers/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const supabase = getSupabaseAdmin();
      const { error } = await supabase.storage.from('article-images').upload(path, buffer, {
        contentType: type,
        upsert: false,
      });
      if (error) {
        console.error('[cover-store]', error.message);
        return source;
      }
      return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/article-images/${path}`;
    } finally {
      await fetched?.agent?.close();
    }
  } catch (err) {
    console.error('[cover-store]', err?.message || err);
    return source;
  } finally {
    clearTimeout(timer);
  }
}
