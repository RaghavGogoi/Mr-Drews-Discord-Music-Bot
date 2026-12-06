const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { createNowPlayingEmbed, createWarningEmbed, createErrorEmbed } = require('../ui/embeds');
const { createMusicControllerRows } = require('../ui/components');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations } = require('../i18n/commandLocalizations');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('nowplaying')
    .setDescription('Show currently playing track with interactive music controller')
    .setDescriptionLocalizations(getCommandDescLocalizations('nowplaying'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2]),

  async execute(interaction, client) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const voiceContext = await getVoiceContext(client, interaction);

    if (voiceContext.error) {
      const errEmbed = createErrorEmbed({
        title: t('errVoiceReqTitle'),
        description: voiceContext.error,
        locale: t.locale
      });
      return interaction.reply({ embeds: [errEmbed], flags: MessageFlags.Ephemeral });
    }

    const { guild, channel } = voiceContext;
    const musicManager = getOrCreateMusicManager(client, guild.id);

    if (!musicManager.isPlaying || !musicManager.queue.current) {
      const warnEmbed = createWarningEmbed({
        title: t('errNothingPlayingTitle'),
        description: t('errNothingPlaying'),
        locale: t.locale
      });
      return interaction.reply({ embeds: [warnEmbed], flags: MessageFlags.Ephemeral });
    }

    musicManager.locale = t.locale;
    const track = musicManager.queue.current;
    const playerState = {
      isPaused: musicManager.isPaused,
      volume: musicManager.volume,
      elapsedSeconds: musicManager.getElapsedSeconds(),
      hasPrevious: musicManager.queue.history.length > 0
    };

    const embed = createNowPlayingEmbed(
      track,
      playerState,
      musicManager.queue,
      guild.name,
      channel?.name || 'Voice',
      t.locale
    );

    const components = createMusicControllerRows(playerState, musicManager.queue.loopMode, t.locale);
    const reply = await interaction.reply({ embeds: [embed], components, fetchReply: true });
    musicManager.controllerMessage = reply;
  }
};
