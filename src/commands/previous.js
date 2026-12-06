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
    .setName('previous')
    .setDescription('Play the previous track from history')
    .setDescriptionLocalizations(getCommandDescLocalizations('previous'))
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
    if (musicManager.queue.history.length === 0) {
      return interaction.reply({
        embeds: [createWarningEmbed({ title: t('warnTitle'), description: t('errNoPrev'), locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    const prevTrack = musicManager.queue.history[0];
    const success = musicManager.previous();

    if (success) {
      const embed = createSuccessEmbed({
        title: `⏮️ ${t('prevTitle')}`,
        description: t('prevDesc', {
          title: prevTrack.title.slice(0, 55),
          url: prevTrack.webpageUrl || prevTrack.url,
          duration: formatDuration(prevTrack.duration, t('live')),
          artist: prevTrack.artist || t('unknownArtist')
        }),
        user: interaction.user,
        locale: t.locale
      });
      return interaction.reply({
        embeds: [embed],
        flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
      });
    }

    return interaction.reply({
      embeds: [createErrorEmbed({ title: t('errTitle'), description: t('errNoPrev'), locale: t.locale })],
      flags: MessageFlags.Ephemeral
    });
  }
};
