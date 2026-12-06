const fs = require('fs');
const path = require('path');
const {
  DISCORD_LOCALES,
  ALL_LANGUAGES,
  POPULAR_LANGUAGES,
  normalizePackCode,
  resolveLanguageInput,
  getLanguageInfo,
  formatLanguageLabel,
  getLanguageAutocompleteChoices
} = require('./languages');
const {
  loadCachedPack,
  translateAndCachePack,
  isSafeTranslatedTemplate
} = require('./translator');
const { userPreferences } = require('../services/userPreferences');

const PACKS_DIR = path.join(__dirname, 'packs');
const BUILTIN_PACKS = new Map();
const DYNAMIC_PACK_CACHE = new Map();

// Load all curated built-in packs synchronously at startup
for (const file of fs.readdirSync(PACKS_DIR)) {
  if (!file.endsWith('.json')) continue;
  const code = file.slice(0, -5);
  try {
    const content = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, file), 'utf8'));
    BUILTIN_PACKS.set(code, content);
    BUILTIN_PACKS.set(code.toLowerCase(), content);
  } catch (err) {
    console.error(`[i18n] Failed loading locale pack ${file}:`, err.message);
  }
}

const BASE_PACK = BUILTIN_PACKS.get('en') || {};

/**
 * Resolves the translation pack object for a language tag.
 * Priority: exact built-in -> normalized built-in -> disk cache -> base language -> English.
 *
 * @param {string} [langCode='en']
 * @returns {{ pack: object, source: 'builtin'|'cached'|'fallback', resolvedCode: string }}
 */
function resolvePack(langCode = 'en') {
  if (!langCode || langCode === 'auto') {
    return { pack: BASE_PACK, source: 'builtin', resolvedCode: 'en' };
  }

  const raw = String(langCode).trim();
  const lower = raw.toLowerCase();

  if (BUILTIN_PACKS.has(raw)) {
    return { pack: BUILTIN_PACKS.get(raw), source: 'builtin', resolvedCode: raw };
  }
  if (BUILTIN_PACKS.has(lower)) {
    return { pack: BUILTIN_PACKS.get(lower), source: 'builtin', resolvedCode: lower };
  }

  const normalized = normalizePackCode(raw);
  if (BUILTIN_PACKS.has(normalized)) {
    return { pack: BUILTIN_PACKS.get(normalized), source: 'builtin', resolvedCode: normalized };
  }
  if (BUILTIN_PACKS.has(normalized.toLowerCase())) {
    return { pack: BUILTIN_PACKS.get(normalized.toLowerCase()), source: 'builtin', resolvedCode: normalized };
  }

  // Check in-memory dynamic cache or disk cache
  if (DYNAMIC_PACK_CACHE.has(lower)) {
    return { pack: DYNAMIC_PACK_CACHE.get(lower), source: 'cached', resolvedCode: raw };
  }

  const diskCached = loadCachedPack(raw) || loadCachedPack(normalized);
  if (diskCached) {
    DYNAMIC_PACK_CACHE.set(lower, diskCached);
    return { pack: diskCached, source: 'cached', resolvedCode: raw };
  }

  // Base subtag fallback (e.g. 'es-MX' -> 'es')
  if (lower.includes('-')) {
    const base = lower.split('-')[0];
    if (BUILTIN_PACKS.has(base)) {
      return { pack: BUILTIN_PACKS.get(base), source: 'builtin', resolvedCode: base };
    }
  }

  return { pack: BASE_PACK, source: 'fallback', resolvedCode: 'en' };
}

/**
 * Interpolates `{key}` placeholders inside a template string.
 * @param {string} template
 * @param {object} [vars={}]
 * @returns {string}
 */
function interpolate(template, vars = {}) {
  if (typeof template !== 'string') return '';
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    if (Object.prototype.hasOwnProperty.call(vars, key) && vars[key] !== undefined && vars[key] !== null) {
      return String(vars[key]);
    }
    return match;
  });
}

/**
 * Resolves a safe template string for `key` from `pack`, validating against `BASE_PACK` so
 * cached/translated templates can never drop or alter music placeholders (`{title}`, `{artist}`, `{url}`, etc.).
 *
 * @param {object} pack
 * @param {string} key
 * @returns {string}
 */
function resolveSafeTemplate(pack, key) {
  const baseVal = typeof BASE_PACK[key] === 'string' ? BASE_PACK[key] : null;
  const candidate = pack && typeof pack[key] === 'string' ? pack[key] : null;

  if (candidate && baseVal) {
    if (isSafeTranslatedTemplate(baseVal, candidate, key)) {
      return candidate;
    }
    return baseVal;
  }

  return candidate || baseVal || key;
}

/**
 * Translates a single UI key for a given language tag.
 * User-supplied or track-metadata values in `vars` (`{title}`, `{artist}`, `{url}`, etc.)
 * are substituted verbatim in a single pass and never translated.
 *
 * @param {string} langCode
 * @param {string} key
 * @param {object} [vars={}]
 * @returns {string}
 */
function t(langCode, key, vars = {}) {
  const { pack } = resolvePack(langCode);
  return interpolate(resolveSafeTemplate(pack, key), vars);
}

/**
 * Returns a bound translator function + locale info for a language code.
 * @param {string} [langCode='en']
 */
function getTranslator(langCode = 'en') {
  const { pack, source, resolvedCode } = resolvePack(langCode);
  const fn = (key, vars = {}) => interpolate(resolveSafeTemplate(pack, key), vars);
  fn.locale = langCode || 'en';
  fn.packLocale = resolvedCode;
  fn.source = source;
  return fn;
}

/**
 * Returns a bound translator for a specific Discord user (honoring their saved language or Discord locale).
 * Also passively remembers their Discord locale if they are in 'auto' mode.
 *
 * @param {string} [userId]
 * @param {string} [discordLocale]
 */
function getUserTranslator(userId, discordLocale = null) {
  if (userId && discordLocale) {
    userPreferences.touchDiscordLocale(userId, discordLocale);
  }
  const effectiveLang = userPreferences.getEffectiveLanguage(userId, discordLocale);
  return getTranslator(effectiveLang);
}

/**
 * Ensures a language pack is loaded or dynamically translated & cached if unbundled.
 * Used when a user chooses a new language in `/language` or `/preferences`.
 *
 * @param {string} langCode
 * @returns {Promise<'builtin'|'cached'|'translated'|'fallback'>}
 */
async function ensureLanguagePack(langCode) {
  if (!langCode || langCode === 'auto') return 'builtin';

  const current = resolvePack(langCode);
  if (current.source === 'builtin' || current.source === 'cached') {
    return current.source;
  }

  const translated = await translateAndCachePack(langCode, BASE_PACK);
  if (translated) {
    DYNAMIC_PACK_CACHE.set(langCode.toLowerCase(), translated);
    return 'translated';
  }

  return 'fallback';
}

/**
 * Returns list of built-in pack codes (canonical).
 * @returns {string[]}
 */
function getBuiltinPackCodes() {
  return Array.from(new Set(
    fs.readdirSync(PACKS_DIR)
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5))
  ));
}

module.exports = {
  DISCORD_LOCALES,
  ALL_LANGUAGES,
  POPULAR_LANGUAGES,
  BASE_PACK,
  t,
  resolvePack,
  getTranslator,
  getUserTranslator,
  ensureLanguagePack,
  getBuiltinPackCodes,
  normalizePackCode,
  resolveLanguageInput,
  getLanguageInfo,
  formatLanguageLabel,
  getLanguageAutocompleteChoices
};
