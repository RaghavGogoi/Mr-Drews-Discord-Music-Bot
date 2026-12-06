const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { createSuccessEmbed, createWarningEmbed, createErrorEmbed, formatTrackLink, renderTrackTemplate } = require('../ui/embeds');
const { formatDuration } = require('../services/audioExtractor');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('skip')
    .setDescription('Skip the currently playing track')
    .setDescriptionLocalizations(getCommandDescLocalizations('skip'))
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

    const currentTrack = musicManager.queue.current;
    const nextTrack = musicManager.queue.queue[0];
    musicManager.skip();

    const embed = createSuccessEmbed({
      title: `⏭️ ${t('skippedTitle')}`,
      description: renderTrackTemplate(t, 'skippedDesc', currentTrack, {
        duration: formatDuration(currentTrack.duration, t('live'))
      }),
      fields: nextTrack
        ? [{
            name: `🎵 ${t('npUpNext')}`,
            value: `${formatTrackLink(nextTrack, 85, t('unknownUser'))} \`${formatDuration(nextTrack.duration, t('live'))}\``,
            inline: false
          }]
        : [],
      user: interaction.user,
      locale: t.locale
    });

    return interaction.reply({
      embeds: [embed],
      flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
    });
  }
};
