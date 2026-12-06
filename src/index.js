const {
  Client,
  GatewayIntentBits,
  Partials,
  Collection,
  Events,
  ActivityType,
  MessageFlags
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const { deployCommands } = require('./deploy-commands');
const { getVoiceContext } = require('./services/voiceService');
const { getOrCreateMusicManager } = require('./managers/musicManager');
const { getLoopLabel, getLoopDescription } = require('./managers/queueManager');
const { extractPageFromCustomId } = require('./ui/pagination');
const {
  createQueuePaginationRow,
  createHistoryPaginationRow,
  createHelpPaginationComponents,
  createVolumeModal,
  createLanguageModal,
  createLanguagePickerComponents,
  createPreferencesComponents
} = require('./ui/components');
const {
  createQueueEmbed,
  createHistoryEmbed,
  createHelpEmbed,
  createLanguageEmbed,
  createPreferencesEmbed,
  createSuccessEmbed,
  createErrorEmbed,
  createWarningEmbed,
  createVolumeBar,
  HELP_PAGES_COUNT
} = require('./ui/embeds');
const { formatDuration } = require('./services/audioExtractor');
const { cleanupTempFile, cleanOrphanedTempFiles } = require('./services/fileHandler');
const { userPreferences } = require('./services/userPreferences');
const {
  getUserTranslator,
  resolveLanguageInput,
  ensureLanguagePack,
  getLanguageInfo
} = require('./i18n');

// Initialize Discord Client with Voice, Guild, and DM capabilities
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Channel, Partials.Message, Partials.User]
});

client.musicManagers = new Map();
client.commands = new Collection();

// Load Slash Commands
const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter((file) => file.endsWith('.js'));

for (const file of commandFiles) {
  const filePath = path.join(commandsPath, file);
  const command = require(filePath);
  if ('data' in command && 'execute' in command) {
    client.commands.set(command.data.name, command);
  }
}

/**
 * Resolves active MusicManager from either Guild or DM interaction context.
 */
async function resolveMusicManager(interaction) {
  if (interaction.guildId) {
    return client.musicManagers.get(interaction.guildId) || null;
  }
  const voiceContext = await getVoiceContext(client, interaction);
  if (voiceContext.guild) {
    return client.musicManagers.get(voiceContext.guild.id) || null;
  }
  return null;
}

/**
 * Checks if a user owns an interactive preferences/language component (`prefix_<userId>`).
 */
function ensurePanelOwner(interaction, ownerId, t) {
  if (!ownerId || ownerId === interaction.user.id) return true;
  interaction.reply({
    embeds: [createWarningEmbed({ title: t('warnTitle'), description: t('prefsNotOwner'), locale: t.locale })],
    flags: MessageFlags.Ephemeral
  }).catch(() => {});
  return false;
}

/**
 * Builds the refreshed Preferences panel payload for a user.
 */
function buildPreferencesPayload(user, discordLocale) {
  const prefs = userPreferences.get(user.id);
  const t = getUserTranslator(user.id, discordLocale);
  const embed = createPreferencesEmbed({
    prefs,
    user,
    effectiveLanguage: t.locale,
    defaultVolumeConfig: config.DEFAULT_VOLUME,
    locale: t.locale
  });
  const components = createPreferencesComponents(prefs, user.id, t.locale);
  return { embeds: [embed], components, t };
}

/**
 * Builds the refreshed Language Picker payload for a user.
 */
function buildLanguagePickerPayload(user, discordLocale) {
  const prefs = userPreferences.get(user.id);
  const t = getUserTranslator(user.id, discordLocale);
  const embed = createLanguageEmbed({
    currentCode: prefs.language,
    effectiveCode: t.locale,
    locale: t.locale
  });
  const components = createLanguagePickerComponents(prefs.language, user.id, t.locale);
  return { embeds: [embed], components, t };
}

// Bot Startup Event
client.once(Events.ClientReady, async (c) => {
  console.log(`[Bot Ready] Logged in as ${c.user.tag} (ID: ${c.user.id}) • Loaded ${userPreferences.users.size} user preference profile(s)`);

  c.user.setActivity({
    name: '/play • /lofi • /language',
    type: ActivityType.Listening
  });

  cleanOrphanedTempFiles();

  setInterval(() => {
    const activePaths = new Set();
    for (const manager of client.musicManagers.values()) {
      if (manager.queue?.current?.localPath) {
        activePaths.add(manager.queue.current.localPath);
      }
      for (const item of (manager.queue?.queue || [])) {
        if (item.localPath) activePaths.add(item.localPath);
      }
    }
    cleanOrphanedTempFiles(activePaths);
  }, 15 * 60 * 1000);

  try {
    await deployCommands();
  } catch (err) {
    console.error('[Startup] Failed to auto-sync slash commands:', err.message);
  }
});

// Interaction Router (Slash Commands, Autocomplete, Buttons, Menus, Modals)
client.on(Events.InteractionCreate, async (interaction) => {
  // Passively capture user's Discord client locale for 'auto' language support
  if (interaction.user?.id && interaction.locale) {
    userPreferences.touchDiscordLocale(interaction.user.id, interaction.locale);
  }

  // 1. Handle Autocomplete Suggestions
  if (interaction.isAutocomplete()) {
    const command = client.commands.get(interaction.commandName);
    if (!command || !command.autocomplete) return;

    try {
      await command.autocomplete(interaction, client);
    } catch (err) {
      console.error(`[Autocomplete Error] in /${interaction.commandName}:`, err.message);
    }
    return;
  }

  // 2. Handle Slash Commands
  if (interaction.isChatInputCommand()) {
    const command = client.commands.get(interaction.commandName);
    if (!command) {
      console.warn(`[Command] Unknown command: ${interaction.commandName}`);
      return;
    }

    try {
      await command.execute(interaction, client);
    } catch (error) {
      console.error(`[Command Error] in /${interaction.commandName}:`, error);
      const t = getUserTranslator(interaction.user.id, interaction.locale);
      const errEmbed = createErrorEmbed({
        title: t('errTitle'),
        description: t('errCommand', {
          command: interaction.commandName,
          error: (error.message || 'Unknown error').slice(0, 140)
        }),
        locale: t.locale
      });

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ embeds: [errEmbed], flags: MessageFlags.Ephemeral }).catch(() => {});
      } else {
        await interaction.reply({ embeds: [errEmbed], flags: MessageFlags.Ephemeral }).catch(() => {});
      }
    }
    return;
  }

  const t = getUserTranslator(interaction.user.id, interaction.locale);

  // 3. Handle String Select Menus
  if (interaction.isStringSelectMenu()) {
    const customId = interaction.customId;

    if (customId === 'help_category_select') {
      const page = parseInt(interaction.values[0], 10) || 1;
      const embed = createHelpEmbed(page, t.locale);
      const components = createHelpPaginationComponents(page, HELP_PAGES_COUNT, t.locale);
      return interaction.update({ embeds: [embed], components });
    }

    if (customId.startsWith('lang_select_')) {
      const ownerId = customId.slice('lang_select_'.length);
      if (!ensurePanelOwner(interaction, ownerId, t)) return;

      const selectedCode = interaction.values[0];
      await interaction.deferUpdate();
      await userPreferences.updateAndSave(interaction.user.id, { language: selectedCode });
      if (selectedCode !== 'auto') await ensureLanguagePack(selectedCode);

      const { embeds, components } = buildLanguagePickerPayload(interaction.user, interaction.locale);
      return interaction.editReply({ embeds, components });
    }

    if (customId.startsWith('prefs_lang_')) {
      const ownerId = customId.slice('prefs_lang_'.length);
      if (!ensurePanelOwner(interaction, ownerId, t)) return;

      const selectedCode = interaction.values[0];
      await interaction.deferUpdate();
      await userPreferences.updateAndSave(interaction.user.id, { language: selectedCode });
      if (selectedCode !== 'auto') await ensureLanguagePack(selectedCode);

      const { embeds, components } = buildPreferencesPayload(interaction.user, interaction.locale);
      return interaction.editReply({ embeds, components });
    }

    if (customId.startsWith('prefs_station_')) {
      const ownerId = customId.slice('prefs_station_'.length);
      if (!ensurePanelOwner(interaction, ownerId, t)) return;

      const rawVal = interaction.values[0] || '';
      const [kind, key] = rawVal.split(':');
      if (kind === 'lofi' && key) {
        await userPreferences.updateAndSave(interaction.user.id, { favoriteLofi: key });
      } else if (kind === 'radio' && key) {
        await userPreferences.updateAndSave(interaction.user.id, { favoriteRadio: key });
      }

      const { embeds, components } = buildPreferencesPayload(interaction.user, interaction.locale);
      return interaction.update({ embeds, components });
    }

    return;
  }

  // 4. Handle Button Controls
  if (interaction.isButton()) {
    const customId = interaction.customId;

    // Help Pagination Buttons
    if (customId.startsWith('help_page_')) {
      if (customId.includes('indicator')) {
        return interaction.deferUpdate();
      }
      const page = extractPageFromCustomId(customId);
      const embed = createHelpEmbed(page, t.locale);
      const components = createHelpPaginationComponents(page, HELP_PAGES_COUNT, t.locale);
      return interaction.update({ embeds: [embed], components });
    }

    // Language Picker Buttons
    if (customId.startsWith('lang_any_')) {
      const ownerId = customId.slice('lang_any_'.length);
      if (!ensurePanelOwner(interaction, ownerId, t)) return;
      return interaction.showModal(createLanguageModal(t.locale, 'modal_set_language_picker'));
    }

    if (customId.startsWith('lang_auto_')) {
      const ownerId = customId.slice('lang_auto_'.length);
      if (!ensurePanelOwner(interaction, ownerId, t)) return;
      await userPreferences.updateAndSave(interaction.user.id, { language: 'auto' });
      const { embeds, components } = buildLanguagePickerPayload(interaction.user, interaction.locale);
      return interaction.update({ embeds, components });
    }

    // Preferences Panel Buttons
    if (customId.startsWith('prefs_anylang_')) {
      const ownerId = customId.slice('prefs_anylang_'.length);
      if (!ensurePanelOwner(interaction, ownerId, t)) return;
      return interaction.showModal(createLanguageModal(t.locale, 'modal_set_language_prefs'));
    }

    if (customId.startsWith('prefs_vol_')) {
      const ownerId = customId.slice('prefs_vol_'.length);
      if (!ensurePanelOwner(interaction, ownerId, t)) return;
      const prefs = userPreferences.get(interaction.user.id);
      return interaction.showModal(
        createVolumeModal(prefs.defaultVolume || config.DEFAULT_VOLUME, t.locale, 'modal_prefs_volume')
      );
    }

    if (customId.startsWith('prefs_loop_')) {
      const ownerId = customId.slice('prefs_loop_'.length);
      if (!ensurePanelOwner(interaction, ownerId, t)) return;
      const prefs = userPreferences.get(interaction.user.id);
      const nextLoop = ((prefs.defaultLoop || 0) + 1) % 3;
      await userPreferences.updateAndSave(interaction.user.id, { defaultLoop: nextLoop });
      const { embeds, components } = buildPreferencesPayload(interaction.user, interaction.locale);
      return interaction.update({ embeds, components });
    }

    if (customId.startsWith('prefs_private_')) {
      const ownerId = customId.slice('prefs_private_'.length);
      if (!ensurePanelOwner(interaction, ownerId, t)) return;
      const prefs = userPreferences.get(interaction.user.id);
      await userPreferences.updateAndSave(interaction.user.id, { privateReplies: !prefs.privateReplies });
      const { embeds, components } = buildPreferencesPayload(interaction.user, interaction.locale);
      return interaction.update({ embeds, components });
    }

    if (customId.startsWith('prefs_reset_')) {
      const ownerId = customId.slice('prefs_reset_'.length);
      if (!ensurePanelOwner(interaction, ownerId, t)) return;
      await userPreferences.reset(interaction.user.id);
      const { embeds, components, t: resetT } = buildPreferencesPayload(interaction.user, interaction.locale);
      await interaction.update({ embeds, components });
      return interaction.followUp({
        embeds: [createSuccessEmbed({ title: resetT('prefsTitle'), description: resetT('prefsResetDone'), locale: resetT.locale })],
        flags: MessageFlags.Ephemeral
      }).catch(() => {});
    }

    // Active Music Session Controls
    const musicManager = await resolveMusicManager(interaction);
    if (!musicManager) {
      return interaction.reply({
        embeds: [createErrorEmbed({ title: t('errNoSessionTitle'), description: t('errNoSession'), locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    if (customId === 'ctrl_play_pause') {
      const isPaused = musicManager.togglePause();
      const current = musicManager.queue.current;
      const elapsed = Math.round(musicManager.getElapsedSeconds());
      const embed = createSuccessEmbed({
        title: isPaused ? `⏸️ ${t('pausedTitle')}` : `▶️ ${t('resumedTitle')}`,
        description: isPaused
          ? t('pausedDesc', {
              title: (current?.title || t('unknownUser')).slice(0, 50),
              url: current?.webpageUrl || current?.url || '',
              elapsed: formatDuration(elapsed),
              total: formatDuration(current?.duration, t('live'))
            })
          : t('resumedDesc', {
              title: (current?.title || t('unknownUser')).slice(0, 50),
              url: current?.webpageUrl || current?.url || '',
              elapsed: formatDuration(elapsed),
              total: formatDuration(current?.duration, t('live')),
              vol: musicManager.volume
            }),
        locale: t.locale
      });
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    if (customId === 'ctrl_skip') {
      const current = musicManager.queue.current;
      const next = musicManager.queue.queue[0];
      musicManager.skip();

      const embed = createSuccessEmbed({
        title: `⏭️ ${t('skippedTitle')}`,
        description: t('skippedDesc', {
          title: (current?.title || t('unknownUser')).slice(0, 50),
          url: current?.webpageUrl || current?.url || '',
          duration: formatDuration(current?.duration, t('live'))
        }),
        fields: next
          ? [{
              name: `🎵 ${t('npUpNext')}`,
              value: `**[${next.title.slice(0, 48)}](${next.webpageUrl || next.url})** \`${formatDuration(next.duration, t('live'))}\``,
              inline: false
            }]
          : [],
        locale: t.locale
      });
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    if (customId === 'ctrl_prev') {
      const prevTrack = musicManager.queue.history[0];
      const success = musicManager.previous();

      if (success && prevTrack) {
        const embed = createSuccessEmbed({
          title: `⏮️ ${t('prevTitle')}`,
          description: t('prevDesc', {
            title: prevTrack.title.slice(0, 50),
            url: prevTrack.webpageUrl || prevTrack.url,
            duration: formatDuration(prevTrack.duration, t('live')),
            artist: prevTrack.artist || t('unknownArtist')
          }),
          locale: t.locale
        });
        return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      }

      return interaction.reply({
        embeds: [createWarningEmbed({ title: t('warnTitle'), description: t('errNoPrev'), locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    if (customId === 'ctrl_stop') {
      const chName = musicManager.voiceChannel?.name || 'Voice';
      musicManager.stopPlayback();
      return interaction.reply({
        embeds: [createSuccessEmbed({
          title: `⏹️ ${t('stoppedTitle')}`,
          description: t('stoppedDesc', { channel: chName }),
          locale: t.locale
        })],
        flags: MessageFlags.Ephemeral
      });
    }

    if (customId === 'ctrl_loop') {
      const newMode = musicManager.cycleLoop();
      const modeName = getLoopLabel(newMode, t.locale);
      return interaction.reply({
        embeds: [createSuccessEmbed({
          title: `🔁 ${t('loopTitle')}`,
          description: t('loopDesc', { mode: modeName, detail: getLoopDescription(newMode, t.locale) }),
          locale: t.locale
        })],
        flags: MessageFlags.Ephemeral
      });
    }

    if (customId === 'ctrl_shuffle') {
      if (musicManager.queue.queue.length <= 1) {
        return interaction.reply({
          embeds: [createWarningEmbed({ title: t('warnTitle'), description: t('errCannotShuffle'), locale: t.locale })],
          flags: MessageFlags.Ephemeral
        });
      }
      musicManager.shuffle();
      const next = musicManager.queue.queue[0];
      return interaction.reply({
        embeds: [createSuccessEmbed({
          title: `🔀 ${t('shuffledTitle')}`,
          description: t('shuffledDesc', {
            count: musicManager.queue.queue.length,
            next: next ? `[${next.title.slice(0, 45)}](${next.webpageUrl || next.url})` : t('none')
          }),
          locale: t.locale
        })],
        flags: MessageFlags.Ephemeral
      });
    }

    if (customId === 'ctrl_volume') {
      return interaction.showModal(createVolumeModal(musicManager.volume, t.locale, 'modal_set_volume'));
    }

    if (customId === 'ctrl_refresh') {
      musicManager.locale = t.locale;
      await musicManager.sendControllerMessage(musicManager.queue.current, t.locale);
      return interaction.reply({
        embeds: [createSuccessEmbed({
          title: `🔄 ${t('refreshedTitle')}`,
          description: t('refreshedDesc'),
          locale: t.locale
        })],
        flags: MessageFlags.Ephemeral
      });
    }

    if (customId === 'ctrl_queue') {
      const embed = createQueueEmbed(musicManager.queue, 1, t.locale);
      const totalPages = Math.max(1, Math.ceil(musicManager.queue.queue.length / 10));
      const components = createQueuePaginationRow(1, totalPages, musicManager.queue.queue.length, t.locale);
      return interaction.reply({ embeds: [embed], components, flags: MessageFlags.Ephemeral });
    }

    if (customId === 'ctrl_history') {
      const embed = createHistoryEmbed(musicManager.queue, 1, t.locale);
      const totalPages = Math.max(1, Math.ceil(musicManager.queue.history.length / 10));
      const components = createHistoryPaginationRow(1, totalPages, t.locale);
      return interaction.reply({ embeds: [embed], components, flags: MessageFlags.Ephemeral });
    }

    // Queue Pagination & Controls
    if (customId.startsWith('queue_page_')) {
      if (customId.includes('indicator')) return interaction.deferUpdate();
      const page = extractPageFromCustomId(customId);
      const totalPages = Math.max(1, Math.ceil(musicManager.queue.queue.length / 10));
      const embed = createQueueEmbed(musicManager.queue, page, t.locale);
      const rows = createQueuePaginationRow(page, totalPages, musicManager.queue.queue.length, t.locale);
      return interaction.update({ embeds: [embed], components: rows });
    }

    if (customId === 'queue_clear') {
      for (const item of musicManager.queue.queue) {
        if (item.isLocalFile && item.localPath) {
          cleanupTempFile(item.localPath);
          item.localPath = null;
        }
      }
      musicManager.queue.clear();
      musicManager.sendControllerMessage();

      const embed = createQueueEmbed(musicManager.queue, 1, t.locale);
      const rows = createQueuePaginationRow(1, 1, 0, t.locale);
      return interaction.update({ embeds: [embed], components: rows });
    }

    if (customId === 'queue_shuffle') {
      if (musicManager.queue.queue.length > 1) {
        musicManager.shuffle();
        musicManager.sendControllerMessage();
      }
      const totalPages = Math.max(1, Math.ceil(musicManager.queue.queue.length / 10));
      const embed = createQueueEmbed(musicManager.queue, 1, t.locale);
      const rows = createQueuePaginationRow(1, totalPages, musicManager.queue.queue.length, t.locale);
      return interaction.update({ embeds: [embed], components: rows });
    }

    if (customId.startsWith('queue_refresh_')) {
      const page = extractPageFromCustomId(customId);
      const totalPages = Math.max(1, Math.ceil(musicManager.queue.queue.length / 10));
      const embed = createQueueEmbed(musicManager.queue, page, t.locale);
      const rows = createQueuePaginationRow(page, totalPages, musicManager.queue.queue.length, t.locale);
      return interaction.update({ embeds: [embed], components: rows });
    }

    // History Pagination & Controls
    if (customId.startsWith('hist_page_')) {
      if (customId.includes('indicator')) return interaction.deferUpdate();
      const page = extractPageFromCustomId(customId);
      const totalPages = Math.max(1, Math.ceil(musicManager.queue.history.length / 10));
      const embed = createHistoryEmbed(musicManager.queue, page, t.locale);
      const rows = createHistoryPaginationRow(page, totalPages, t.locale);
      return interaction.update({ embeds: [embed], components: rows });
    }

    if (customId.startsWith('hist_refresh_')) {
      const page = extractPageFromCustomId(customId);
      const totalPages = Math.max(1, Math.ceil(musicManager.queue.history.length / 10));
      const embed = createHistoryEmbed(musicManager.queue, page, t.locale);
      const rows = createHistoryPaginationRow(page, totalPages, t.locale);
      return interaction.update({ embeds: [embed], components: rows });
    }
  }

  // 5. Handle Modal Submissions
  if (interaction.isModalSubmit()) {
    if (interaction.customId === 'modal_set_volume') {
      const rawVal = interaction.fields.getTextInputValue('vol_input');
      const num = parseInt(rawVal, 10);

      if (isNaN(num) || num < 1 || num > 200) {
        return interaction.reply({
          embeds: [createErrorEmbed({ title: t('errTitle'), description: t('errInvalidVol'), locale: t.locale })],
          flags: MessageFlags.Ephemeral
        });
      }

      const musicManager = await resolveMusicManager(interaction);
      if (!musicManager) {
        return interaction.reply({
          embeds: [createErrorEmbed({ title: t('errNoSessionTitle'), description: t('errNoSession'), locale: t.locale })],
          flags: MessageFlags.Ephemeral
        });
      }

      musicManager.setVolume(num);
      const volBar = createVolumeBar(num);
      return interaction.reply({
        embeds: [createSuccessEmbed({
          title: `🔊 ${t('volumeTitle')}`,
          description: `${t('volumeDesc', { vol: num })}\n${volBar}`,
          locale: t.locale
        })],
        flags: MessageFlags.Ephemeral
      });
    }

    if (interaction.customId === 'modal_prefs_volume') {
      const rawVal = interaction.fields.getTextInputValue('vol_input');
      const num = parseInt(rawVal, 10);

      if (isNaN(num) || num < 1 || num > 200) {
        return interaction.reply({
          embeds: [createErrorEmbed({ title: t('errTitle'), description: t('errInvalidVol'), locale: t.locale })],
          flags: MessageFlags.Ephemeral
        });
      }

      await userPreferences.updateAndSave(interaction.user.id, { defaultVolume: num });
      const { embeds, components } = buildPreferencesPayload(interaction.user, interaction.locale);
      if (interaction.isFromMessage()) {
        return interaction.update({ embeds, components });
      }
      return interaction.reply({ embeds, components, flags: MessageFlags.Ephemeral });
    }

    if (interaction.customId.startsWith('modal_set_language')) {
      const rawInput = interaction.fields.getTextInputValue('lang_input');
      const resolved = resolveLanguageInput(rawInput);

      if (!resolved) {
        return interaction.reply({
          embeds: [createErrorEmbed({
            title: t('errTitle'),
            description: t('langUnknown', { input: rawInput.slice(0, 40) }),
            locale: t.locale
          })],
          flags: MessageFlags.Ephemeral
        });
      }

      const isFromMsg = interaction.isFromMessage();
      if (isFromMsg) {
        await interaction.deferUpdate();
      } else {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      }

      await userPreferences.updateAndSave(interaction.user.id, { language: resolved.code });
      if (resolved.code !== 'auto') {
        await ensureLanguagePack(resolved.code);
      }

      const isPrefsPanel = interaction.customId.endsWith('_prefs');
      const payload = isPrefsPanel
        ? buildPreferencesPayload(interaction.user, interaction.locale)
        : buildLanguagePickerPayload(interaction.user, interaction.locale);

      if (isFromMsg) {
        await interaction.editReply({ embeds: payload.embeds, components: payload.components });
        const newT = payload.t;
        const info = resolved.code === 'auto'
          ? newT('langAutoName')
          : `${resolved.flag || '🌐'} ${resolved.nativeName} (\`${resolved.code}\`)`;
        return interaction.followUp({
          embeds: [createSuccessEmbed({
            title: newT('langUpdatedTitle'),
            description: newT('langUpdatedDesc', { lang: info }),
            locale: newT.locale
          })],
          flags: MessageFlags.Ephemeral
        }).catch(() => {});
      }

      const newT = payload.t;
      const info = resolved.code === 'auto'
        ? `${newT('langAutoName')} (\`${getLanguageInfo(newT.locale).code}\`)`
        : `${resolved.flag || '🌐'} ${resolved.nativeName} (\`${resolved.code}\`)`;

      return interaction.editReply({
        embeds: [createSuccessEmbed({
          title: newT('langUpdatedTitle'),
          description: newT('langUpdatedDesc', { lang: info }),
          locale: newT.locale
        })]
      });
    }
  }
});

// Auto-Disconnect ONLY when all human listeners leave the voice channel
client.on(Events.VoiceStateUpdate, (oldState, newState) => {
  const guild = oldState.guild || newState.guild;
  if (!guild) return;

  const musicManager = client.musicManagers.get(guild.id);
  if (!musicManager || !musicManager.voiceChannel) return;

  const currentChannel = guild.channels.cache.get(musicManager.voiceChannel.id);
  if (!currentChannel) return;

  const humanMembers = currentChannel.members.filter((m) => !m.user.bot);
  if (humanMembers.size === 0) {
    musicManager.startEmptyVoiceTimer();
  } else {
    musicManager.cancelEmptyVoiceTimer();
  }
});

// Process-level safeguards
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Process Notice] Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err, origin) => {
  console.error('[Process Notice] Uncaught Exception:', err, 'origin:', origin);
});

// Graceful Termination (flushes all user preferences to disk before exiting)
function shutdown() {
  console.log('[Bot Shutdown] Saving preferences, cleaning up sessions, and exiting...');
  try {
    userPreferences.flushSync();
  } catch (err) {
    console.error('[Bot Shutdown] Error flushing user preferences:', err.message);
  }
  for (const manager of client.musicManagers.values()) {
    try {
      manager.disconnect();
    } catch (_) {}
  }
  client.destroy();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('beforeExit', () => {
  try {
    userPreferences.flushSync();
  } catch (_) {}
});

// Start the bot
config.validateConfig();
client.login(config.DISCORD_TOKEN).catch((err) => {
  console.error('[Bot Login Error]:', err.message);
  process.exit(1);
});
