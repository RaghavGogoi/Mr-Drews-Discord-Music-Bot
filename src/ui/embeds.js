const { EmbedBuilder } = require('discord.js');
const config = require('../config');
const { formatDuration } = require('../services/audioExtractor');
const { getLoopLabel } = require('../managers/queueManager');
const { getTranslator, getLanguageInfo } = require('../i18n');

const BOT_ICON = 'https://cdn-icons-png.flaticon.com/512/3844/3844724.png';
const HELP_PAGES_COUNT = 4;

/**
 * Escapes square brackets in titles so `[Title](url)` markdown links never break.
 */
function safeLinkTitle(title, maxLen = 55) {
  return String(title || '')
    .slice(0, maxLen)
    .replace(/\[/g, '(')
    .replace(/\]/g, ')');
}

const RADIO_GENRE_LABELS = {
  lofi: '☕ Lofi Hip Hop',
  synthwave: '🌆 Synthwave',
  gaming: '🎮 Gaming EDM',
  pop: '🌟 Pop Hits',
  rock: '🎸 Rock & Metal',
  jazz: '🎷 Smooth Jazz',
  classical: '🎻 Classical',
  deep_house: '🪩 Deep House',
  hiphop: '🎤 Hip Hop & Rap',
  anime: '🌸 Anime & J-Pop',
  ambient: '🌌 Ambient Sleep',
  phonk: '🏎️ Drift Phonk'
};

/**
 * Creates a clean, mobile-friendly 12-segment progress bar.
 */
function createProgressBar(currentSec, totalSec, size = 12, liveLabel = 'LIVE') {
  if (!totalSec || totalSec <= 0) {
    return `\`🔴 ${liveLabel}\` 🔘${'━'.repeat(size - 1)}`;
  }

  const progress = Math.min(Math.max(currentSec / totalSec, 0), 1);
  const progressIndex = Math.round(progress * (size - 1));
  const percent = Math.round(progress * 100);

  let bar = '';
  for (let i = 0; i < size; i++) {
    bar += i === progressIndex ? '🔘' : '━';
  }

  return `\`${formatDuration(currentSec)}\` ${bar} \`${formatDuration(totalSec)}\` \`(${percent}%)\``;
}

/**
 * Creates a clean visual volume meter bar.
 */
function createVolumeBar(volume, max = 200, size = 10) {
  const fraction = Math.min(Math.max(volume / max, 0), 1);
  const filled = Math.round(fraction * size);
  return `\`[${'█'.repeat(filled)}${'░'.repeat(size - filled)}] ${volume}%\``;
}

/**
 * Clean, concise, appealing Now Playing Embed.
 */
function createNowPlayingEmbed(track, playerState, queueManager, guildName, channelName, locale = 'en') {
  const t = getTranslator(locale);
  const isPaused = playerState.isPaused;
  const elapsed = Math.round(playerState.elapsedSeconds || 0);
  const total = track.duration || 0;
  const progressBar = createProgressBar(elapsed, total, 12, t('live'));

  const volIcon =
    playerState.volume > 120 ? '📢' :
    playerState.volume > 70  ? '🔊' :
    playerState.volume > 20  ? '🔉' : '🔈';

  const artist = track.artist || t('unknownArtist');
  const source = track.source || 'Web';
  const requesterMention = track.requester ? `<@${track.requester.id}>` : t('unknownUser');
  const loopLabel = getLoopLabel(queueManager.loopMode, locale);
  const queueLen = queueManager.queue.length;
  const queueValue = queueLen > 0
    ? `\`${queueLen} • ${formatDuration(queueManager.getTotalDuration(), t('live'))}\``
    : `\`${t('empty')}\``;

  const embed = new EmbedBuilder()
    .setColor(isPaused ? config.COLORS.PAUSED : config.COLORS.PLAYING)
    .setAuthor({
      name: `${isPaused ? '⏸️' : '🎵'} ${isPaused ? t('npPaused') : t('npPlaying')}`,
      iconURL: track.requester?.displayAvatarURL?.() || BOT_ICON
    })
    .setTitle(track.title.slice(0, 200))
    .setURL(track.webpageUrl || (track.isLocalFile ? undefined : track.url))
    .setDescription(
      `👤 **${artist}** • 📡 \`${source}\` • 🎧 ${requesterMention}\n\n${progressBar}`
    )
    .addFields(
      { name: `${volIcon} ${t('npVolume')}`, value: `\`${playerState.volume}%\``, inline: true },
      { name: `🔁 ${t('npLoop')}`, value: `\`${loopLabel}\``, inline: true },
      { name: `📜 ${t('npQueue')}`, value: queueValue, inline: true }
    )
    .setFooter({
      text: `🔊 ${channelName} • ${guildName} • ${t('brand')}`,
      iconURL: BOT_ICON
    })
    .setTimestamp();

  const nextTrack = queueManager.queue[0];
  if (nextTrack) {
    const nextDur = formatDuration(nextTrack.duration, t('live'));
    embed.addFields({
      name: `⏭️ ${t('npUpNext')}`,
      value: `**[${safeLinkTitle(nextTrack.title, 55)}](${nextTrack.webpageUrl || nextTrack.url})** \`${nextDur}\``,
      inline: false
    });
  }

  if (track.thumbnail) {
    embed.setThumbnail(track.thumbnail);
  }

  return embed;
}

/**
 * Clean, concise Added to Queue Embed.
 */
function createAddedToQueueEmbed(track, position, queueManager, currentTrackRemaining = 0, locale = 'en') {
  const t = getTranslator(locale);
  const isPlayingNext = position === 1 && !queueManager.current;
  const posBadge = isPlayingNext ? `▶️ ${t('now')}` : `#${position}`;

  let waitSecs = Math.max(0, currentTrackRemaining);
  const aheadIndex = Math.max(0, position - 1);
  for (let i = 0; i < aheadIndex; i++) {
    if (queueManager.queue[i]) {
      waitSecs += (queueManager.queue[i].duration || 0);
    }
  }

  const waitTimeStr = isPlayingNext
    ? `\`${t('instant')}\``
    : waitSecs > 0 ? `\`~${formatDuration(waitSecs)}\`` : `\`${t('shortly')}\``;

  const requesterName = track.requester?.username || t('unknownUser');
  const queueSummary = t('queueSummary', {
    count: queueManager.queue.length,
    duration: formatDuration(queueManager.getTotalDuration(), t('live'))
  });

  const embed = new EmbedBuilder()
    .setColor(config.COLORS.SUCCESS)
    .setAuthor({
      name: isPlayingNext ? `▶️ ${t('playingNextHeader')}` : `✅ ${t('addedHeader')}`,
      iconURL: track.requester?.displayAvatarURL?.() || BOT_ICON
    })
    .setTitle(track.title.slice(0, 200))
    .setURL(track.webpageUrl || (track.isLocalFile ? undefined : track.url))
    .setDescription(`👤 **${track.artist || t('unknownArtist')}** • 📡 \`${track.source || 'Web'}\``)
    .addFields(
      { name: `⏱️ ${t('duration')}`, value: `\`${formatDuration(track.duration, t('live'))}\``, inline: true },
      { name: `🔢 ${t('position')}`, value: `\`${posBadge}\``, inline: true },
      { name: `⏳ ${t('estWait')}`, value: waitTimeStr, inline: true }
    )
    .setFooter({
      text: `${t('requestedBy', { user: requesterName })} • ${queueSummary}`,
      iconURL: BOT_ICON
    })
    .setTimestamp();

  if (track.thumbnail) {
    embed.setThumbnail(track.thumbnail);
  }

  return embed;
}

/**
 * Clean, concise Playlist Added Embed.
 */
function createPlaylistAddedEmbed(playlistTitle, count, queueManager, requester, firstTrack, _lastTrack, locale = 'en') {
  const t = getTranslator(locale);
  const totalSecs = queueManager.getTotalDuration();
  const firstTitle = firstTrack ? safeLinkTitle(firstTrack.title, 50) : t('none');
  const firstUrl = firstTrack ? (firstTrack.webpageUrl || firstTrack.url) : '';

  const desc = firstTrack
    ? t('playlistDesc', { count, title: firstTitle, url: firstUrl })
    : `**${count}**`;

  const embed = new EmbedBuilder()
    .setColor(config.COLORS.SUCCESS)
    .setAuthor({
      name: `🎶 ${t('playlistHeader')}`,
      iconURL: requester?.displayAvatarURL?.() || BOT_ICON
    })
    .setTitle(playlistTitle.slice(0, 200))
    .setDescription(desc)
    .addFields(
      { name: `📦 ${t('addedCount')}`, value: `\`${count}\``, inline: true },
      { name: `📜 ${t('queueTotal')}`, value: `\`${queueManager.queue.length}\``, inline: true },
      { name: `⏱️ ${t('runtime')}`, value: `\`${formatDuration(totalSecs, t('live'))}\``, inline: true }
    )
    .setFooter({
      text: `${t('requestedBy', { user: requester?.username || t('unknownUser') })} • ${t('npLoop')}: ${getLoopLabel(queueManager.loopMode, locale)}`,
      iconURL: BOT_ICON
    })
    .setTimestamp();

  if (firstTrack?.thumbnail) {
    embed.setThumbnail(firstTrack.thumbnail);
  }

  return embed;
}

/**
 * Clean, scannable paginated Queue Embed (1 crisp line per track).
 */
function createQueueEmbed(queueManager, page = 1, locale = 'en') {
  const t = getTranslator(locale);
  const current = queueManager.current;
  const queue = queueManager.queue;
  const itemsPerPage = 10;
  const totalPages = Math.max(1, Math.ceil(queue.length / itemsPerPage));
  const currentPage = Math.max(1, Math.min(page, totalPages));
  const totalSecs = queueManager.getTotalDuration();
  const loopLabel = getLoopLabel(queueManager.loopMode, locale);

  const lines = [];
  if (current) {
    const dur = formatDuration(current.duration, t('live'));
    lines.push(`▶️ **${t('queueNow')}:** **[${safeLinkTitle(current.title, 58)}](${current.webpageUrl || current.url})** \`${dur}\``);
  } else {
    lines.push(`⏸️ *${t('queueNothingPlaying')}*`);
  }

  lines.push(`📊 **${t('tracksCount', { count: queue.length })}** • \`${formatDuration(totalSecs, t('live'))}\` • 🔁 **${loopLabel}**`);
  lines.push('───────────────');

  if (queue.length === 0) {
    lines.push(`*${t('queueEmpty')}*`);
  } else {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const pageItems = queue.slice(startIndex, startIndex + itemsPerPage);
    for (let i = 0; i < pageItems.length; i++) {
      const tr = pageItems[i];
      const pos = String(startIndex + i + 1).padStart(2, '0');
      const dur = formatDuration(tr.duration, t('live'));
      const req = tr.requester ? `<@${tr.requester.id}>` : t('unknownUser');
      lines.push(`\`${pos}.\` **[${safeLinkTitle(tr.title, 48)}](${tr.webpageUrl || tr.url})** \`${dur}\` • ${req}`);
    }
  }

  return new EmbedBuilder()
    .setColor(config.COLORS.QUEUE)
    .setAuthor({ name: `📜 ${t('queueHeader')}`, iconURL: BOT_ICON })
    .setDescription(lines.join('\n'))
    .setFooter({
      text: `${t('pageOf', { page: currentPage, total: totalPages })} • ${t('brand')}`,
      iconURL: BOT_ICON
    })
    .setTimestamp();
}

/**
 * Clean, scannable paginated History Embed.
 */
function createHistoryEmbed(queueManager, page = 1, locale = 'en') {
  const t = getTranslator(locale);
  const history = queueManager.history;
  const itemsPerPage = 10;
  const totalPages = Math.max(1, Math.ceil(history.length / itemsPerPage));
  const currentPage = Math.max(1, Math.min(page, totalPages));
  const totalSecs = history.reduce((sum, item) => sum + (item.duration || 0), 0);

  const lines = [];
  if (history.length === 0) {
    lines.push(`*${t('historyEmpty')}*`);
  } else {
    lines.push(`📊 **${t('historyPlayed', { count: history.length })}** • \`${formatDuration(totalSecs, t('live'))}\``);
    lines.push('───────────────');

    const startIndex = (currentPage - 1) * itemsPerPage;
    const pageItems = history.slice(startIndex, startIndex + itemsPerPage);
    for (let i = 0; i < pageItems.length; i++) {
      const tr = pageItems[i];
      const pos = String(startIndex + i + 1).padStart(2, '0');
      const dur = formatDuration(tr.duration, t('live'));
      const req = tr.requester ? `<@${tr.requester.id}>` : t('unknownUser');
      lines.push(`\`${pos}.\` **[${safeLinkTitle(tr.title, 48)}](${tr.webpageUrl || tr.url})** \`${dur}\` • ${req}`);
    }
  }

  return new EmbedBuilder()
    .setColor(config.COLORS.INFO)
    .setAuthor({ name: `🕒 ${t('historyHeader')}`, iconURL: BOT_ICON })
    .setDescription(lines.join('\n'))
    .setFooter({
      text: `${t('pageOf', { page: currentPage, total: totalPages })} • ${t('brand')}`,
      iconURL: BOT_ICON
    })
    .setTimestamp();
}

/**
 * Clean 4-page localized Help Embed.
 */
function createHelpEmbed(page = 1, locale = 'en') {
  const t = getTranslator(locale);
  const currentPage = Math.max(1, Math.min(page, HELP_PAGES_COUNT));

  return new EmbedBuilder()
    .setColor(config.COLORS.INFO)
    .setAuthor({ name: `✨ ${t(`helpCat${currentPage}`)}`, iconURL: BOT_ICON })
    .setTitle(t(`helpPage${currentPage}Title`))
    .setDescription(t(`helpPage${currentPage}Desc`))
    .setFooter({
      text: `${t('pageOf', { page: currentPage, total: HELP_PAGES_COUNT })} • ${t('brand')}`,
      iconURL: BOT_ICON
    })
    .setTimestamp();
}

/**
 * Clean 24/7 Station & Lofi Announcement Embed.
 */
function createStationEmbed({
  stationName,
  genre,
  track,
  guildName,
  channelName,
  requester,
  isLofi = false,
  locale = 'en'
}) {
  const t = getTranslator(locale);
  const color = isLofi ? config.COLORS.PLAYING : 0xE74C3C;

  const embed = new EmbedBuilder()
    .setColor(color)
    .setAuthor({
      name: isLofi ? `☕ ${t('lofiHeader')}` : `🔴 ${t('radioHeader')}`,
      iconURL: requester?.displayAvatarURL?.() || BOT_ICON
    })
    .setTitle(stationName)
    .setDescription(t('stationDesc', { channel: channelName }))
    .addFields(
      { name: `🎭 ${t('vibe')}`, value: `\`${genre || '24/7'}\``, inline: true },
      { name: `🔊 ${t('channel')}`, value: `\`${channelName}\``, inline: true },
      { name: `🎧 ${t('startedBy')}`, value: requester ? `<@${requester.id}>` : t('unknownUser'), inline: true }
    )
    .setFooter({
      text: `${guildName} • ${t('continuousFooter')}`,
      iconURL: BOT_ICON
    })
    .setTimestamp();

  if (track?.thumbnail) {
    embed.setThumbnail(track.thumbnail);
  }

  return embed;
}

/**
 * Builds the Language Picker / Status Embed.
 */
function createLanguageEmbed({ currentCode = 'auto', effectiveCode = 'en', locale = 'en' }) {
  const t = getTranslator(locale);
  let currentLabel;

  if (!currentCode || currentCode === 'auto') {
    const effInfo = getLanguageInfo(effectiveCode);
    currentLabel = `${t('langAutoName')} → ${effInfo.flag} ${effInfo.nativeName} (\`${effInfo.code}\`)`;
  } else {
    const info = getLanguageInfo(currentCode);
    currentLabel = `${info.flag} ${info.nativeName} — ${info.name} (\`${info.code}\`)`;
  }

  return new EmbedBuilder()
    .setColor(config.COLORS.INFO)
    .setAuthor({ name: `🌐 ${t('langPickerTitle')}`, iconURL: BOT_ICON })
    .setDescription(t('langPickerDesc', { current: currentLabel }))
    .setFooter({ text: t('brand'), iconURL: BOT_ICON })
    .setTimestamp();
}

/**
 * Builds the Personal Preferences Dashboard Embed.
 */
function createPreferencesEmbed({ prefs, user, effectiveLanguage, defaultVolumeConfig = 100, locale = 'en' }) {
  const t = getTranslator(locale);

  let langDisplay;
  if (!prefs.language || prefs.language === 'auto') {
    const eff = getLanguageInfo(effectiveLanguage);
    langDisplay = `${t('langAutoName')} (${eff.flag} \`${eff.code}\`)`;
  } else {
    const info = getLanguageInfo(prefs.language);
    langDisplay = `${info.flag} ${info.nativeName} (\`${info.code}\`)`;
  }

  const volDisplay = prefs.defaultVolume
    ? `\`${prefs.defaultVolume}%\``
    : `\`${t('prefsServerDefault', { vol: defaultVolumeConfig })}\``;

  const loopDisplay = `\`${getLoopLabel(prefs.defaultLoop, locale)}\``;
  const lofiDisplay = `\`${t(`lofiStyle_${prefs.favoriteLofi || 'chill'}`)}\``;
  const radioDisplay = `\`${RADIO_GENRE_LABELS[prefs.favoriteRadio || 'lofi'] || prefs.favoriteRadio}\``;
  const privateDisplay = `\`${prefs.privateReplies ? t('on') : t('off')}\``;

  return new EmbedBuilder()
    .setColor(config.COLORS.PLAYING)
    .setAuthor({
      name: `${user.username} • ${t('prefsTitle')}`,
      iconURL: user.displayAvatarURL?.() || BOT_ICON
    })
    .setDescription(t('prefsDesc'))
    .addFields(
      { name: `🌐 ${t('prefsFieldLang')}`, value: langDisplay, inline: true },
      { name: `🔊 ${t('prefsFieldVol')}`, value: volDisplay, inline: true },
      { name: `🔁 ${t('prefsFieldLoop')}`, value: loopDisplay, inline: true },
      { name: `☕ ${t('prefsFieldLofi')}`, value: lofiDisplay, inline: true },
      { name: `📻 ${t('prefsFieldRadio')}`, value: radioDisplay, inline: true },
      { name: `🔒 ${t('prefsFieldPrivate')}`, value: privateDisplay, inline: true }
    )
    .setFooter({ text: t('brand'), iconURL: BOT_ICON })
    .setTimestamp();
}

/**
 * Clean Success Embed.
 */
function createSuccessEmbed({
  title,
  description,
  fields = [],
  footer,
  thumbnail,
  user,
  locale = 'en'
}) {
  const t = getTranslator(locale);
  const embed = new EmbedBuilder()
    .setColor(config.COLORS.SUCCESS)
    .setTitle(title.startsWith('✅') ? title : `✅ ${title}`)
    .setDescription(description)
    .setFooter({ text: footer || t('brand'), iconURL: BOT_ICON });

  if (user) {
    embed.setAuthor({
      name: user.username,
      iconURL: user.displayAvatarURL?.() || BOT_ICON
    });
  }

  if (thumbnail) embed.setThumbnail(thumbnail);
  if (fields.length > 0) embed.addFields(fields);

  return embed;
}

/**
 * Clean Error Embed.
 */
function createErrorEmbed({
  title,
  description,
  fields = [],
  footer,
  locale = 'en'
}) {
  const t = getTranslator(locale);
  const safeTitle = title || t('errTitle');
  const embed = new EmbedBuilder()
    .setColor(config.COLORS.ERROR)
    .setTitle(safeTitle.startsWith('❌') ? safeTitle : `❌ ${safeTitle}`)
    .setDescription(description || t('errTitle'))
    .setFooter({ text: footer || t('brand'), iconURL: BOT_ICON });

  if (fields.length > 0) embed.addFields(fields);
  return embed;
}

/**
 * Clean Warning Embed.
 */
function createWarningEmbed({
  title,
  description,
  fields = [],
  footer,
  locale = 'en'
}) {
  const t = getTranslator(locale);
  const safeTitle = title || t('warnTitle');
  const embed = new EmbedBuilder()
    .setColor(config.COLORS.PAUSED)
    .setTitle(safeTitle.startsWith('⚠️') ? safeTitle : `⚠️ ${safeTitle}`)
    .setDescription(description)
    .setFooter({ text: footer || t('brand'), iconURL: BOT_ICON });

  if (fields.length > 0) embed.addFields(fields);
  return embed;
}

/**
 * Clean Info Embed.
 */
function createInfoEmbed({
  title,
  description,
  fields = [],
  footer,
  locale = 'en'
}) {
  const t = getTranslator(locale);
  const safeTitle = title || t('warnTitle');
  const embed = new EmbedBuilder()
    .setColor(config.COLORS.INFO)
    .setTitle(safeTitle.startsWith('ℹ️') ? safeTitle : `ℹ️ ${safeTitle}`)
    .setDescription(description)
    .setFooter({ text: footer || t('brand'), iconURL: BOT_ICON });

  if (fields.length > 0) embed.addFields(fields);
  return embed;
}

module.exports = {
  createProgressBar,
  createVolumeBar,
  createNowPlayingEmbed,
  createAddedToQueueEmbed,
  createPlaylistAddedEmbed,
  createQueueEmbed,
  createHistoryEmbed,
  createHelpEmbed,
  createStationEmbed,
  createLanguageEmbed,
  createPreferencesEmbed,
  createSuccessEmbed,
  createErrorEmbed,
  createWarningEmbed,
  createInfoEmbed,
  HELP_PAGES_COUNT,
  RADIO_GENRE_LABELS
};
