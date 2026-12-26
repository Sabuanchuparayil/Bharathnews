/** Stable ASCII slugs for all articles — required for Facebook/dlvr.it link previews. */

const ML_VOWELS = {
  'അ': 'a', 'ആ': 'aa', 'ഇ': 'i', 'ഈ': 'ee', 'ഉ': 'u', 'ഊ': 'oo', 'ഋ': 'ru',
  'എ': 'e', 'ഏ': 'e', 'ഐ': 'ai', 'ഒ': 'o', 'ഓ': 'o', 'ഔ': 'au',
};

const ML_CONSONANTS = {
  'ക': 'k', 'ഖ': 'kh', 'ഗ': 'g', 'ഘ': 'gh', 'ങ': 'ng',
  'ച': 'ch', 'ഛ': 'chh', 'ജ': 'j', 'ഝ': 'jh', 'ഞ': 'nj',
  'ട': 't', 'ഠ': 'th', 'ഡ': 'd', 'ഢ': 'dh', 'ണ': 'n',
  'ത': 'th', 'ഥ': 'th', 'ദ': 'd', 'ധ': 'dh', 'ന': 'n',
  'പ': 'p', 'ഫ': 'ph', 'ബ': 'b', 'ഭ': 'bh', 'മ': 'm',
  'യ': 'y', 'ര': 'r', 'ല': 'l', 'വ': 'v', 'ശ': 'sh', 'ഷ': 'sh', 'സ': 's', 'ഹ': 'h',
  'ള': 'l', 'ഴ': 'zh', 'റ': 'r',
};

const ML_SIGNS = {
  'ാ': 'aa', 'ി': 'i', 'ീ': 'ee', 'ു': 'u', 'ൂ': 'oo', 'ൃ': 'ru',
  'െ': 'e', 'േ': 'e', 'ൈ': 'ai', 'ൊ': 'o', 'ോ': 'o', 'ൌ': 'au', 'ൗ': 'au',
};

const ML_CHILLU = {
  'ൺ': 'n', 'ൻ': 'n', 'ർ': 'r', 'ൽ': 'l', 'ൾ': 'l', 'ൿ': 'k',
};

function transliterateMalayalam(text) {
  const chars = Array.from(String(text || '').normalize('NFC'));
  let out = '';
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (ch === '\u200c' || ch === '\u200d') continue;
    if (ML_CHILLU[ch]) {
      out += ML_CHILLU[ch];
      continue;
    }
    if (ML_VOWELS[ch]) {
      out += ML_VOWELS[ch];
      continue;
    }
    if (ML_CONSONANTS[ch]) {
      const next = chars[i + 1];
      out += ML_CONSONANTS[ch];
      if (next === '്') {
        i += 1;
        continue;
      }
      if (next && ML_SIGNS[next]) {
        out += ML_SIGNS[next];
        i += 1;
        continue;
      }
      out += 'a';
      continue;
    }
    if (ch === 'ം') {
      out += 'm';
      continue;
    }
    if (ch === 'ഃ') {
      out += 'h';
      continue;
    }
    out += ch;
  }
  return out;
}

function hashStr(input) {
  let h = 0;
  const s = String(input || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}

function trimSlug(slug, max) {
  if (slug.length <= max) return slug;
  const cut = slug.slice(0, max);
  const boundary = cut.lastIndexOf('-');
  return (boundary >= 24 ? cut.slice(0, boundary) : cut).replace(/-+$/g, '');
}

export function slugifyArticle(title, { language = 'en', sourceUrl = '', id = '' } = {}) {
  const ascii = trimSlug(
    transliterateMalayalam(title || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, ''),
    111,
  );

  const idPart = String(id || '').replace(/-/g, '').slice(0, 8);
  const suffix = idPart || hashStr(sourceUrl || title).slice(0, 8);
  const lang = (language || 'en').replace(/[^a-z]/gi, '').slice(0, 4).toLowerCase() || 'en';

  if (ascii.length >= 10) {
    return `${ascii}-${suffix}`.slice(0, 120);
  }

  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `${lang}-news-${datePart}-${suffix}`.slice(0, 120);
}

export function isAsciiSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}
