const fs = require('fs');
const path = require('path');
const axios = require('axios');
const config = require('../config');

const IN_FLIGHT_TRANSLATIONS = new Map();

/**
 * Sanitizes a BCP-47 tag into a safe filename stem.
 * @param {string} code
 * @returns {string}
 */
function sanitizeCodeFilename(code) {
  return String(code || 'en').replace(/[^a-zA-Z0-9_-]/g, '_');
}

/**
 * Replaces `{var}` placeholders and inline code blocks with numbered markers
 * so translation engines do not corrupt template tokens or slash command names.
 *
 * @param {string} text
 * @returns {{ masked: string, tokens: string[] }}
 */
function protectTokens(text) {
  const tokens = [];
  const masked = text.replace(/(\{[a-zA-Z0-9_]+\}|`[^`]+`)/g, (match) => {
    const id = tokens.length;
    tokens.push(match);
    return `__T${id}__`;
  });
  return { masked, tokens };
}

/**
 * Restores masked placeholders and code tokens after translation.
 * @param {string} translated
 * @param {string[]} tokens
 * @returns {string}
 */
function restoreTokens(translated, tokens) {
  let result = translated;
  tokens.forEach((tok, idx) => {
    const pattern = new RegExp(`__\\s*T\\s*${idx}\\s*__`, 'gi');
    result = result.replace(pattern, tok);
  });
  return result;
}

/**
 * Translates an array of texts via configured LibreTranslate or public endpoints.
 * Returns null if translation is unavailable or rate-limited.
 *
 * @param {string[]} texts
 * @param {string} targetLang
 * @returns {Promise<string[]|null>}
 */
async function translateBatch(texts, targetLang) {
  const cleanTarget = targetLang.toLowerCase();

  // Tier 1: Optional configured LibreTranslate instance (self-hosted or API)
  if (config.LIBRETRANSLATE_URL) {
    try {
      const endpoint = `${config.LIBRETRANSLATE_URL.replace(/\/+$/, '')}/translate`;
      const out = [];
      for (const text of texts) {
        const body = {
          q: text,
          source: 'en',
          target: cleanTarget.split('-')[0],
          format: 'text'
        };
        if (config.LIBRETRANSLATE_API_KEY) {
          body.api_key = config.LIBRETRANSLATE_API_KEY;
        }
        const res = await axios.post(endpoint, body, { timeout: 6000 });
        if (typeof res.data?.translatedText === 'string') {
          out.push(res.data.translatedText);
        } else {
          throw new Error('Invalid LibreTranslate response');
        }
      }
      return out;
    } catch (_) {
      // Fall through to Tier 2
    }
  }

  // Tier 2: Public Google Translate single endpoint with delimiter batching
  try {
    const SEPARATOR = '\n§§§\n';
    const joined = texts.join(SEPARATOR);
    const res = await axios.get('https://translate.googleapis.com/translate_a/single', {
      params: {
        client: 'gtx',
        sl: 'en',
        tl: targetLang,
        dt: 't',
        q: joined
      },
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      timeout: 7000
    });

    if (Array.isArray(res.data?.[0])) {
      const fullTranslated = res.data[0].map((seg) => seg[0] || '').join('');
      const parts = fullTranslated.split(/\n?\s*§§§\s*\n?/);
      if (parts.length === texts.length) {
        return parts.map((p) => p.trim());
      }
    }
  } catch (_) {
    // Rate-limited or offline
  }

  return null;
}

/**
 * Loads a disk-cached dynamic translation pack if present.
 * @param {string} langCode
 * @returns {object|null}
 */
function loadCachedPack(langCode) {
  const filePath = path.join(config.LOCALE_CACHE_DIR, `${sanitizeCodeFilename(langCode)}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (data && typeof data === 'object') return data;
  } catch (_) {}
  return null;
}

/**
 * Dynamically translates the base English UI pack into `targetLang` and persists it to disk.
 * Deduplicates concurrent translations for the same target language.
 *
 * @param {string} targetLang
 * @param {object} basePack
 * @returns {Promise<object|null>}
 */
async function translateAndCachePack(targetLang, basePack) {
  if (!targetLang || targetLang === 'en' || targetLang === 'auto') return null;

  const existingCache = loadCachedPack(targetLang);
  if (existingCache) return existingCache;

  if (IN_FLIGHT_TRANSLATIONS.has(targetLang)) {
    return IN_FLIGHT_TRANSLATIONS.get(targetLang);
  }

  const job = (async () => {
    try {
      const entries = Object.entries(basePack).filter(([key]) => key !== 'brand');
      const CHUNK_SIZE = 25;
      const translatedPack = { brand: basePack.brand };

      for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
        const chunk = entries.slice(i, i + CHUNK_SIZE);
        const maskedItems = chunk.map(([, val]) => protectTokens(val));
        const translatedTexts = await translateBatch(
          maskedItems.map((m) => m.masked),
          targetLang
        );

        if (!translatedTexts) {
          return null;
        }

        chunk.forEach(([key, originalVal], idx) => {
          const restored = restoreTokens(translatedTexts[idx] || originalVal, maskedItems[idx].tokens);
          translatedPack[key] = restored || originalVal;
        });
      }

      if (!fs.existsSync(config.LOCALE_CACHE_DIR)) {
        fs.mkdirSync(config.LOCALE_CACHE_DIR, { recursive: true });
      }
      const cacheFile = path.join(config.LOCALE_CACHE_DIR, `${sanitizeCodeFilename(targetLang)}.json`);
      const tmpFile = `${cacheFile}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(translatedPack, null, 2), 'utf8');
      fs.renameSync(tmpFile, cacheFile);

      return translatedPack;
    } catch (_) {
      return null;
    } finally {
      IN_FLIGHT_TRANSLATIONS.delete(targetLang);
    }
  })();

  IN_FLIGHT_TRANSLATIONS.set(targetLang, job);
  return job;
}

module.exports = {
  protectTokens,
  restoreTokens,
  loadCachedPack,
  translateAndCachePack
};
