const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { createSuccessEmbed, createErrorEmbed } = require('../ui/embeds');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('stop')
    .setDescription('Stop music playback and clear the queue (remains in voice channel)')
    .setDescriptionLocalizations(getCommandDescLocalizations('stop'))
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
    musicManager.stopPlayback();

    const embed = createSuccessEmbed({
      title: `⏹️ ${t('stoppedTitle')}`,
      description: t('stoppedDesc', { channel: voiceContext.channel?.name || 'Voice' }),
      user: interaction.user,
      locale: t.locale
    });

    return interaction.reply({
      embeds: [embed],
      flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
    });
  }
};
