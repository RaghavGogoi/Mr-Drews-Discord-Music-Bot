const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} = require('discord.js');
const { LOOP_MODES, getLoopLabel } = require('../managers/queueManager');
const { buildPaginationButtons } = require('./pagination');
const { getTranslator, POPULAR_LANGUAGES, formatLanguageLabel } = require('../i18n');

const clampLabel = (str, max = 80) => String(str || '').slice(0, max);

/**
 * Builds the Interactive Music Controller Button Rows (localized & compact).
 *
 * @param {object} playerState - { isPaused, volume, hasPrevious }
 * @param {number} loopMode - LOOP_MODES enum value
 * @param {string} [locale='en']
 * @returns {Array<ActionRowBuilder<ButtonBuilder>>}
 */
function createMusicControllerRows(playerState, loopMode, locale = 'en') {
  const t = getTranslator(locale);
  const isPaused = playerState.isPaused;
  const loopEmoji =
    loopMode === LOOP_MODES.TRACK ? '🔂' :
    loopMode === LOOP_MODES.QUEUE ? '🔁' : '⏹️';
  const loopModeText = getLoopLabel(loopMode, locale);

  // Row 1: Playback controls
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ctrl_prev')
      .setLabel(clampLabel(t('btnPrev')))
      .setEmoji('⏮️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(!playerState.hasPrevious),

    new ButtonBuilder()
      .setCustomId('ctrl_play_pause')
      .setLabel(clampLabel(isPaused ? t('btnResume') : t('btnPause')))
      .setEmoji(isPaused ? '▶️' : '⏸️')
      .setStyle(isPaused ? ButtonStyle.Success : ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId('ctrl_skip')
      .setLabel(clampLabel(t('btnSkip')))
      .setEmoji('⏭️')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId('ctrl_stop')
      .setLabel(clampLabel(t('btnStop')))
      .setEmoji('⏹️')
      .setStyle(ButtonStyle.Danger),

    new ButtonBuilder()
      .setCustomId('ctrl_loop')
      .setLabel(clampLabel(t('btnLoop', { mode: loopModeText })))
      .setEmoji(loopEmoji)
      .setStyle(loopMode !== LOOP_MODES.OFF ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  // Row 2: Queue & utility controls
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ctrl_shuffle')
      .setLabel(clampLabel(t('btnShuffle')))
      .setEmoji('🔀')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId('ctrl_queue')
      .setLabel(clampLabel(t('btnQueue')))
      .setEmoji('📜')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId('ctrl_history')
      .setLabel(clampLabel(t('btnHistory')))
      .setEmoji('🕒')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId('ctrl_volume')
      .setLabel(clampLabel(t('btnVol', { vol: playerState.volume })))
      .setEmoji('🔊')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId('ctrl_refresh')
      .setLabel(clampLabel(t('btnRefresh')))
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Secondary)
  );

  return [row1, row2];
}

/**
 * Builds pagination and management rows for the Queue view.
 */
function createQueuePaginationRow(currentPage, totalPages, queueLength = 0, locale = 'en') {
  const t = getTranslator(locale);
  const navRow = buildPaginationButtons({
    currentPage,
    totalPages,
    prefix: 'queue_page_',
    disabled: totalPages <= 1,
    locale
  });

  const actionRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('queue_clear')
      .setLabel(clampLabel(t('btnClear')))
      .setEmoji('🗑️')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(queueLength === 0),

    new ButtonBuilder()
      .setCustomId('queue_shuffle')
      .setLabel(clampLabel(t('btnShuffle')))
      .setEmoji('🔀')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(queueLength <= 1),

    new ButtonBuilder()
      .setCustomId(`queue_refresh_${currentPage}`)
      .setLabel(clampLabel(t('btnRefresh')))
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Secondary)
  );

  return [navRow, actionRow];
}

/**
 * Builds pagination row for the History view.
 */
function createHistoryPaginationRow(currentPage, totalPages, locale = 'en') {
  const t = getTranslator(locale);
  const navRow = buildPaginationButtons({
    currentPage,
    totalPages,
    prefix: 'hist_page_',
    disabled: totalPages <= 1,
    locale
  });

  const actionRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`hist_refresh_${currentPage}`)
      .setLabel(clampLabel(t('btnRefresh')))
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Secondary)
  );

  return [navRow, actionRow];
}

/**
 * Builds category dropdown and pagination buttons for the 4-page Help guide.
 */
function createHelpPaginationComponents(currentPage = 1, totalPages = 4, locale = 'en') {
  const t = getTranslator(locale);
  const categories = [
    { label: t('helpCat1'), value: '1', emoji: '✨', desc: t('helpCat1Desc') },
    { label: t('helpCat2'), value: '2', emoji: '▶️', desc: t('helpCat2Desc') },
    { label: t('helpCat3'), value: '3', emoji: '📻', desc: t('helpCat3Desc') },
    { label: t('helpCat4'), value: '4', emoji: '🌐', desc: t('helpCat4Desc') }
  ];

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('help_category_select')
    .setPlaceholder(clampLabel(t('helpSelectPlaceholder'), 150))
    .addOptions(
      categories.map((c) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(clampLabel(c.label, 100))
          .setValue(c.value)
          .setDescription(clampLabel(c.desc, 100))
          .setEmoji(c.emoji)
          .setDefault(parseInt(c.value, 10) === currentPage)
      )
    );

  const selectRow = new ActionRowBuilder().addComponents(selectMenu);
  const navRow = buildPaginationButtons({
    currentPage,
    totalPages,
    prefix: 'help_page_',
    locale
  });

  return [selectRow, navRow];
}

/**
 * Builds the Volume Setting Modal (for controller or preferences).
 * @param {number} currentVolume
 * @param {string} [locale='en']
 * @param {string} [customId='modal_set_volume']
 * @returns {ModalBuilder}
 */
function createVolumeModal(currentVolume, locale = 'en', customId = 'modal_set_volume') {
  const t = getTranslator(locale);
  const modal = new ModalBuilder()
    .setCustomId(customId)
    .setTitle(clampLabel(t('modalVolTitle'), 45));

  const volumeInput = new TextInputBuilder()
    .setCustomId('vol_input')
    .setLabel(clampLabel(t('modalVolLabel'), 45))
    .setStyle(TextInputStyle.Short)
    .setValue(String(currentVolume || 100))
    .setPlaceholder('100')
    .setMinLength(1)
    .setMaxLength(3)
    .setRequired(true);

  modal.addComponents(new ActionRowBuilder().addComponents(volumeInput));
  return modal;
}

/**
 * Builds the "Any Language" Modal so users can type any language name or ISO code.
 * @param {string} [locale='en']
 * @param {string} [customId='modal_set_language']
 * @returns {ModalBuilder}
 */
function createLanguageModal(locale = 'en', customId = 'modal_set_language') {
  const t = getTranslator(locale);
  const modal = new ModalBuilder()
    .setCustomId(customId)
    .setTitle(clampLabel(t('langModalTitle'), 45));

  const langInput = new TextInputBuilder()
    .setCustomId('lang_input')
    .setLabel(clampLabel(t('langModalLabel'), 45))
    .setStyle(TextInputStyle.Short)
    .setPlaceholder(clampLabel(t('langModalPlaceholder'), 100))
    .setMinLength(2)
    .setMaxLength(50)
    .setRequired(true);

  modal.addComponents(new ActionRowBuilder().addComponents(langInput));
  return modal;
}

/**
 * Helper to build the quick language select menu options (Auto + 24 popular world languages).
 */
function buildQuickLanguageSelectMenu(customId, currentLang, locale = 'en') {
  const t = getTranslator(locale);
  const options = [
    new StringSelectMenuOptionBuilder()
      .setLabel(clampLabel(t('langAutoName'), 100))
      .setValue('auto')
      .setEmoji('🌐')
      .setDefault(!currentLang || currentLang === 'auto')
  ];

  for (const lang of POPULAR_LANGUAGES.slice(0, 24)) {
    const label = formatLanguageLabel(lang).replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u200D\uFE0F]+\s*/u, '');
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel(clampLabel(label || lang.name, 100))
        .setValue(lang.code)
        .setEmoji(lang.flag || '🌐')
        .setDefault(currentLang === lang.code)
    );
  }

  return new StringSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(clampLabel(t('prefsSelectLangPlaceholder'), 150))
    .addOptions(options);
}

/**
 * Builds components for the `/language` interactive picker.
 */
function createLanguagePickerComponents(currentLang = 'auto', userId, locale = 'en') {
  const t = getTranslator(locale);
  const selectRow = new ActionRowBuilder().addComponents(
    buildQuickLanguageSelectMenu(`lang_select_${userId}`, currentLang, locale)
  );

  const btnRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`lang_any_${userId}`)
      .setLabel(clampLabel(t('prefsBtnAnyLang')))
      .setEmoji('🔍')
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId(`lang_auto_${userId}`)
      .setLabel(clampLabel(t('langAutoName')))
      .setEmoji('🌐')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(!currentLang || currentLang === 'auto')
  );

  return [selectRow, btnRow];
}

/**
 * Builds interactive dashboard components for `/preferences`.
 */
function createPreferencesComponents(prefs, userId, locale = 'en') {
  const t = getTranslator(locale);

  const langRow = new ActionRowBuilder().addComponents(
    buildQuickLanguageSelectMenu(`prefs_lang_${userId}`, prefs.language, locale)
  );

  const stationOptions = [
    { label: `Lofi: ${t('lofiStyle_chill')}`, value: 'lofi:chill', emoji: '☕' },
    { label: `Lofi: ${t('lofiStyle_sleep')}`, value: 'lofi:sleep', emoji: '🌙' },
    { label: `Lofi: ${t('lofiStyle_synthwave')}`, value: 'lofi:synthwave', emoji: '🌆' },
    { label: `Lofi: ${t('lofiStyle_coffee')}`, value: 'lofi:coffee', emoji: '🎷' },
    { label: '24/7: Lofi Hip Hop', value: 'radio:lofi', emoji: '🎧' },
    { label: '24/7: Synthwave', value: 'radio:synthwave', emoji: '🌆' },
    { label: '24/7: Gaming EDM', value: 'radio:gaming', emoji: '🎮' },
    { label: '24/7: Pop Hits', value: 'radio:pop', emoji: '🌟' },
    { label: '24/7: Rock & Metal', value: 'radio:rock', emoji: '🎸' },
    { label: '24/7: Smooth Jazz', value: 'radio:jazz', emoji: '🎷' },
    { label: '24/7: Classical Focus', value: 'radio:classical', emoji: '🎻' },
    { label: '24/7: Deep House', value: 'radio:deep_house', emoji: '🪩' },
    { label: '24/7: Hip Hop & Rap', value: 'radio:hiphop', emoji: '🎤' },
    { label: '24/7: Anime & J-Pop', value: 'radio:anime', emoji: '🌸' },
    { label: '24/7: Ambient Sleep', value: 'radio:ambient', emoji: '🌌' },
    { label: '24/7: Drift Phonk', value: 'radio:phonk', emoji: '🏎️' }
  ];

  const stationRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`prefs_station_${userId}`)
      .setPlaceholder(clampLabel(t('prefsSelectStationPlaceholder'), 150))
      .addOptions(
        stationOptions.map((o) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(clampLabel(o.label, 100))
            .setValue(o.value)
            .setEmoji(o.emoji)
        )
      )
  );

  const btnRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`prefs_anylang_${userId}`)
      .setLabel(clampLabel(t('prefsBtnAnyLang')))
      .setEmoji('🌐')
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId(`prefs_vol_${userId}`)
      .setLabel(clampLabel(t('prefsBtnVol')))
      .setEmoji('🔊')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId(`prefs_loop_${userId}`)
      .setLabel(clampLabel(t('prefsBtnLoop')))
      .setEmoji('🔁')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId(`prefs_private_${userId}`)
      .setLabel(clampLabel(t('prefsBtnPrivate')))
      .setEmoji(prefs.privateReplies ? '🔒' : '🔓')
      .setStyle(prefs.privateReplies ? ButtonStyle.Success : ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId(`prefs_reset_${userId}`)
      .setLabel(clampLabel(t('prefsBtnReset')))
      .setEmoji('♻️')
      .setStyle(ButtonStyle.Danger)
  );

  return [langRow, stationRow, btnRow];
}

module.exports = {
  createMusicControllerRows,
  createQueuePaginationRow,
  createHistoryPaginationRow,
  createHelpPaginationComponents,
  createVolumeModal,
  createLanguageModal,
  createLanguagePickerComponents,
  createPreferencesComponents
};
