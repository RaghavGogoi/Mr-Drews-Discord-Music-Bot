const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { cleanupTempFile } = require('../services/fileHandler');
const { createSuccessEmbed, createWarningEmbed, createErrorEmbed } = require('../ui/embeds');
const { formatDuration } = require('../services/audioExtractor');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Clear all upcoming tracks from the queue')
    .setDescriptionLocalizations(getCommandDescLocalizations('clear'))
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
    const count = musicManager.queue.queue.length;

    if (count === 0) {
      return interaction.reply({
        embeds: [createWarningEmbed({ title: t('warnTitle'), description: t('errQueueAlreadyEmpty'), locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    const totalClearedDuration = musicManager.queue.getTotalDuration();
    for (const item of musicManager.queue.queue) {
      if (item.isLocalFile && item.localPath) {
        cleanupTempFile(item.localPath);
        item.localPath = null;
      }
    }

    musicManager.queue.clear();
    musicManager.sendControllerMessage();

    const embed = createSuccessEmbed({
      title: `🧹 ${t('clearedTitle')}`,
      description: t('clearedDesc', {
        count,
        duration: formatDuration(totalClearedDuration, t('live'))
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
