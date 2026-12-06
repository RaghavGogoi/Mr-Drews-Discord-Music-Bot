const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { createSuccessEmbed, createWarningEmbed, createErrorEmbed } = require('../ui/embeds');
const { formatDuration } = require('../services/audioExtractor');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('resume')
    .setDescription('Resume paused track playback')
    .setDescriptionLocalizations(getCommandDescLocalizations('resume'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2]),

  async execute(interaction, client) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const prefs = userPreferences.get(interaction.user.id);
    const voiceContext = await getVoiceContext(client, interaction);

    if (voiceContext.error) {
      return interaction.reply({
        embeds: [createErrorEmbed({ title: t('errVoiceReqTitle'), description: voiceContext.error, locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    const musicManager = getOrCreateMusicManager(client, voiceContext.guild.id);
    if (!musicManager.isPlaying || !musicManager.queue.current) {
      return interaction.reply({
        embeds: [createWarningEmbed({ title: t('errNothingPlayingTitle'), description: t('errNothingPlaying'), locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    if (!musicManager.isPaused) {
      return interaction.reply({
        embeds: [createWarningEmbed({ title: t('npPlaying'), description: t('errAlreadyPlaying'), locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    musicManager.togglePause();
    const track = musicManager.queue.current;
    const elapsed = Math.round(musicManager.getElapsedSeconds());

    const embed = createSuccessEmbed({
      title: `▶️ ${t('resumedTitle')}`,
      description: t('resumedDesc', {
        title: track.title.slice(0, 55),
        url: track.webpageUrl || track.url,
        elapsed: formatDuration(elapsed),
        total: formatDuration(track.duration, t('live')),
        vol: musicManager.volume
      }),
      user: interaction.user,
      locale: t.locale
    });

    return interaction.reply({
      embeds: [embed],
      flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
    });
  }
};
