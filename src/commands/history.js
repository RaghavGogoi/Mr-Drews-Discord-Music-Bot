const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { createHistoryEmbed, createErrorEmbed } = require('../ui/embeds');
const { createHistoryPaginationRow } = require('../ui/components');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations, buildDiscordLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('history')
    .setDescription('Show recently played tracks in this session with interactive pagination')
    .setDescriptionLocalizations(getCommandDescLocalizations('history'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addIntegerOption((opt) =>
      opt
        .setName('page')
        .setDescription('Page number of history to view')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Número de página del historial',
          fr: 'Numéro de page de l’historique',
          de: 'Seitenzahl des Verlaufs',
          hi: 'इतिहास का पृष्ठ नंबर',
          ja: '表示する履歴のページ番号',
          ko: '기록 페이지 번호',
          'zh-CN': '要查看的历史记录页码',
          ru: 'Номер страницы истории'
        }))
        .setMinValue(1)
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const prefs = userPreferences.get(interaction.user.id);
    const page = interaction.options.getInteger('page') || 1;
    const voiceContext = await getVoiceContext(client, interaction);

    if (voiceContext.error) {
      return interaction.reply({
        embeds: [createErrorEmbed({ title: t('errVoiceReqTitle'), description: voiceContext.error, locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    const musicManager = getOrCreateMusicManager(client, voiceContext.guild.id);
    const totalPages = Math.max(1, Math.ceil(musicManager.queue.history.length / 10));
    const embed = createHistoryEmbed(musicManager.queue, page, t.locale);
    const flags = prefs.privateReplies ? MessageFlags.Ephemeral : undefined;

    if (musicManager.queue.history.length > 0) {
      const rows = createHistoryPaginationRow(page, totalPages, t.locale);
      return interaction.reply({ embeds: [embed], components: rows, flags });
    }

    return interaction.reply({ embeds: [embed], flags });
  }
};
