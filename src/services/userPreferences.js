const fs = require('fs');
const path = require('path');
const config = require('../config');

const VALID_LOFI_STYLES = new Set(['chill', 'sleep', 'synthwave', 'coffee']);
const VALID_RADIO_GENRES = new Set([
  'lofi', 'synthwave', 'gaming', 'pop', 'rock', 'jazz',
  'classical', 'deep_house', 'hiphop', 'anime', 'ambient', 'phonk'
]);

const DEFAULT_PREFERENCES = Object.freeze({
  language: 'auto',
  lastDiscordLocale: null,
  defaultVolume: null,
  defaultLoop: 0,
  favoriteLofi: 'chill',
  favoriteRadio: 'lofi',
  privateReplies: false,
  updatedAt: null
});

/**
 * Sanitizes and normalizes a raw user preference object into the canonical schema.
 * @param {object} [raw]
 * @returns {object}
 */
function normalizePreferences(raw = {}) {
  const prefs = { ...DEFAULT_PREFERENCES };

  if (typeof raw.language === 'string' && raw.language.trim()) {
    prefs.language = raw.language.trim();
  }

  if (typeof raw.lastDiscordLocale === 'string' && raw.lastDiscordLocale.trim()) {
    prefs.lastDiscordLocale = raw.lastDiscordLocale.trim();
  }

  if (raw.defaultVolume !== null && raw.defaultVolume !== undefined) {
    const vol = Number(raw.defaultVolume);
    if (Number.isFinite(vol) && vol >= 1 && vol <= 200) {
      prefs.defaultVolume = Math.round(vol);
    }
  }

  if (raw.defaultLoop !== undefined && raw.defaultLoop !== null) {
    const loop = Number(raw.defaultLoop);
    if (loop === 0 || loop === 1 || loop === 2) {
      prefs.defaultLoop = loop;
    }
  }

  if (typeof raw.favoriteLofi === 'string' && VALID_LOFI_STYLES.has(raw.favoriteLofi)) {
    prefs.favoriteLofi = raw.favoriteLofi;
  }

  if (typeof raw.favoriteRadio === 'string' && VALID_RADIO_GENRES.has(raw.favoriteRadio)) {
    prefs.favoriteRadio = raw.favoriteRadio;
  }

  if (typeof raw.privateReplies === 'boolean') {
    prefs.privateReplies = raw.privateReplies;
  }

  if (typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)) {
    prefs.updatedAt = raw.updatedAt;
  }

  return prefs;
}

class UserPreferencesStore {
  /**
   * @param {string} [filePath]
   */
  constructor(filePath = config.USER_PREFS_FILE) {
    this.filePath = filePath;
    this.backupPath = `${filePath}.bak`;
    this.tmpPath = `${filePath}.tmp`;
    this.users = new Map();
    this._dirty = false;
    this._writeQueue = Promise.resolve();
    this._debounceTimer = null;

    this.load();
  }

  /**
   * Loads persisted preferences synchronously from disk (with .bak fallback).
   */
  load() {
    this.users.clear();
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const candidates = [this.filePath, this.backupPath];
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      try {
        const rawText = fs.readFileSync(candidate, 'utf8');
        if (!rawText.trim()) continue;
        const parsed = JSON.parse(rawText);
        const usersObj = parsed?.users && typeof parsed.users === 'object' ? parsed.users : parsed;

        if (usersObj && typeof usersObj === 'object') {
          for (const [userId, prefs] of Object.entries(usersObj)) {
            if (typeof userId === 'string' && prefs && typeof prefs === 'object') {
              this.users.set(userId, normalizePreferences(prefs));
            }
          }
          if (candidate === this.backupPath) {
            console.warn('[UserPreferences] Recovered preferences from backup file.');
          }
          return;
        }
      } catch (err) {
        console.warn(`[UserPreferences] Failed reading ${path.basename(candidate)}:`, err.message);
      }
    }
  }

  /**
   * Serializes the in-memory store into JSON string.
   * @returns {string}
   */
  _serialize() {
    const users = {};
    for (const [userId, prefs] of this.users.entries()) {
      users[userId] = prefs;
    }
    return JSON.stringify(
      {
        version: 1,
        savedAt: new Date().toISOString(),
        users
      },
      null,
      2
    );
  }

  /**
   * Performs an atomic synchronous write to disk (safe for shutdown & reload).
   */
  flushSync() {
    if (this._debounceTimer) {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = null;
    }

    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const payload = this._serialize();
    fs.writeFileSync(this.tmpPath, payload, 'utf8');

    if (fs.existsSync(this.filePath)) {
      try {
        fs.copyFileSync(this.filePath, this.backupPath);
      } catch (_) {}
    }

    fs.renameSync(this.tmpPath, this.filePath);
    this._dirty = false;
  }

  /**
   * Enqueues an atomic asynchronous write to disk.
   * @returns {Promise<void>}
   */
  flush() {
    if (this._debounceTimer) {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = null;
    }

    const runWrite = async () => {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        await fs.promises.mkdir(dir, { recursive: true });
      }

      const payload = this._serialize();
      await fs.promises.writeFile(this.tmpPath, payload, 'utf8');

      if (fs.existsSync(this.filePath)) {
        await fs.promises.copyFile(this.filePath, this.backupPath).catch(() => {});
      }

      await fs.promises.rename(this.tmpPath, this.filePath);
      this._dirty = false;
    };

    this._writeQueue = this._writeQueue.then(runWrite, runWrite);
    return this._writeQueue;
  }

  /**
   * Schedules a non-blocking debounced disk flush.
   */
  _scheduleFlush() {
    this._dirty = true;
    if (this._debounceTimer) return;
    this._debounceTimer = setTimeout(() => {
      this._debounceTimer = null;
      this.flush().catch((err) => {
        console.error('[UserPreferences] Background save failed:', err.message);
      });
    }, 250);
  }

  /**
   * Returns a shallow copy of the user's preferences (or defaults if none saved).
   * @param {string} userId
   * @returns {object}
   */
  get(userId) {
    if (!userId) return { ...DEFAULT_PREFERENCES };
    const existing = this.users.get(userId);
    return existing ? { ...existing } : { ...DEFAULT_PREFERENCES };
  }

  /**
   * Returns true if the user has customized any saved preferences.
   * @param {string} userId
   * @returns {boolean}
   */
  has(userId) {
    return Boolean(userId && this.users.has(userId));
  }

  /**
   * Updates user preferences in memory and schedules persistence.
   * @param {string} userId
   * @param {object} patch
   * @returns {object} Updated preferences
   */
  update(userId, patch = {}) {
    if (!userId) return { ...DEFAULT_PREFERENCES };
    const current = this.get(userId);
    const merged = normalizePreferences({
      ...current,
      ...patch,
      updatedAt: Date.now()
    });
    this.users.set(userId, merged);
    this._scheduleFlush();
    return { ...merged };
  }

  /**
   * Updates user preferences and immediately persists atomically to disk.
   * @param {string} userId
   * @param {object} patch
   * @returns {Promise<object>}
   */
  async updateAndSave(userId, patch = {}) {
    const updated = this.update(userId, patch);
    await this.flush();
    return updated;
  }

  /**
   * Resets a user's personal preferences back to defaults while preserving their Discord locale hint.
   * @param {string} userId
   * @returns {Promise<object>}
   */
  async reset(userId) {
    if (!userId) return { ...DEFAULT_PREFERENCES };
    const current = this.get(userId);
    const resetObj = normalizePreferences({
      ...DEFAULT_PREFERENCES,
      lastDiscordLocale: current.lastDiscordLocale,
      updatedAt: Date.now()
    });
    this.users.set(userId, resetObj);
    await this.flush();
    return { ...resetObj };
  }

  /**
   * Records a user's Discord client locale passively when in 'auto' mode so background events
   * (like track transitions) can still render in their language.
   * @param {string} userId
   * @param {string} discordLocale
   */
  touchDiscordLocale(userId, discordLocale) {
    if (!userId || !discordLocale) return;
    const current = this.users.get(userId);
    if (current?.lastDiscordLocale === discordLocale) return;

    const merged = normalizePreferences({
      ...(current || DEFAULT_PREFERENCES),
      lastDiscordLocale: discordLocale,
      updatedAt: current?.updatedAt || Date.now()
    });
    this.users.set(userId, merged);
    this._scheduleFlush();
  }

  /**
   * Resolves the effective language tag for a user.
   * Priority: Explicit saved language (if not 'auto') -> live Discord locale -> saved Discord locale -> 'en'
   *
   * @param {string} [userId]
   * @param {string} [discordLocale]
   * @returns {string}
   */
  getEffectiveLanguage(userId, discordLocale = null) {
    const prefs = userId ? this.users.get(userId) : null;
    if (prefs?.language && prefs.language !== 'auto') {
      return prefs.language;
    }
    return discordLocale || prefs?.lastDiscordLocale || 'en';
  }
}

const userPreferences = new UserPreferencesStore();

module.exports = {
  UserPreferencesStore,
  userPreferences,
  DEFAULT_PREFERENCES,
  VALID_LOFI_STYLES,
  VALID_RADIO_GENRES,
  normalizePreferences
};
