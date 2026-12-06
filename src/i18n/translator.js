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

const PLACEHOLDER_REGEX = /\{[a-zA-Z0-9_]+\}/g;
const LEFTOVER_TOKEN_REGEX = /__?\s*T\s*\d+\s*__?/i;

const COMPONENT_LENGTH_LIMITS = {
  modalVolTitle: 45,
  modalVolLabel: 45,
  langModalTitle: 45,
  langModalLabel: 45,
  btnPrev: 80,
  btnPause: 80,
  btnResume: 80,
  btnSkip: 80,
  btnStop: 80,
  btnLoop: 80,
  btnShuffle: 80,
  btnQueue: 80,
  btnHistory: 80,
  btnVol: 80,
  btnRefresh: 80,
  btnFirst: 80,
  btnLast: 80,
  btnClear: 80,
  btnPageIndicator: 80,
  prefsBtnAnyLang: 80,
  prefsBtnVol: 80,
  prefsBtnLoop: 80,
  prefsBtnPrivate: 80,
  prefsBtnReset: 80,
  helpCat1: 100,
  helpCat1Desc: 100,
  helpCat2: 100,
  helpCat2Desc: 100,
  helpCat3: 100,
  helpCat3Desc: 100,
  helpCat4: 100,
  helpCat4Desc: 100
};

/**
 * Replaces Markdown links containing placeholders (`**[{title}]({url})**`), `{var}` placeholders,
 * and inline code blocks with atomic markers so translation engines never split, translate, or alter
 * music titles, artist names, URLs, or template variables.
 *
 * @param {string} text
 * @returns {{ masked: string, tokens: string[] }}
 */
function protectTokens(text) {
  const tokens = [];
  const tokenPattern = /(\*\*\[[^\]]*\{[a-zA-Z0-9_]+\}[^\]]*\]\([^)]+\)\*\*|\[[^\]]*\{[a-zA-Z0-9_]+\}[^\]]*\]\([^)]+\)|\{[a-zA-Z0-9_]+\}|`[^`]+`)/g;
  const masked = String(text || '').replace(tokenPattern, (match) => {
    const id = tokens.length;
    tokens.push(match);
    return `__T${id}__`;
  });
  return { masked, tokens };
}

/**
 * Restores masked placeholders and code tokens after translation.
 * Uses a function replacer so `$` sequences are never misinterpreted.
 *
 * @param {string} translated
 * @param {string[]} tokens
 * @returns {string}
 */
function restoreTokens(translated, tokens) {
  let result = String(translated || '');
  tokens.forEach((tok, idx) => {
    const pattern = new RegExp(`__?\\s*T\\s*${idx}\\s*__?`, 'gi');
    result = result.replace(pattern, () => tok);
  });
  return result;
}

/**
 * Verifies that a translated template preserves every placeholder, markdown track link,
 * and Discord component length constraint from the English base template.
 *
 * @param {string} original
 * @param {string} candidate
 * @param {string} [key]
 * @returns {boolean}
 */
function isSafeTranslatedTemplate(original, candidate, key = '') {
  if (typeof original !== 'string' || typeof candidate !== 'string') return false;
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  if (LEFTOVER_TOKEN_REGEX.test(trimmed)) return false;

  const expectedVars = (original.match(PLACEHOLDER_REGEX) || []).slice().sort();
  const actualVars = (trimmed.match(PLACEHOLDER_REGEX) || []).slice().sort();
  if (expectedVars.length !== actualVars.length) return false;
  for (let i = 0; i < expectedVars.length; i++) {
    if (expectedVars[i] !== actualVars[i]) return false;
  }

  // Ensure clickable track title link syntax stays intact
  if (original.includes('[{title}]({url})') && !trimmed.includes('[{title}]({url})')) {
    return false;
  }

  const maxLen = COMPONENT_LENGTH_LIMITS[key];
  if (maxLen && trimmed.length > maxLen) {
    return false;
  }

  return true;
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
          translatedPack[key] = isSafeTranslatedTemplate(originalVal, restored, key)
            ? restored
            : originalVal;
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
  isSafeTranslatedTemplate,
  loadCachedPack,
  translateAndCachePack
};
