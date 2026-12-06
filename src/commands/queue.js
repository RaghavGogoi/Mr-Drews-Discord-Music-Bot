const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { createQueueEmbed, createErrorEmbed } = require('../ui/embeds');
const { createQueuePaginationRow } = require('../ui/components');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations, buildDiscordLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('queue')
    .setDescription('Display the current music queue with interactive pagination')
    .setDescriptionLocalizations(getCommandDescLocalizations('queue'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addIntegerOption((opt) =>
      opt
        .setName('page')
        .setDescription('Page number of the queue to view')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Número de página de la cola',
          fr: 'Numéro de page de la file',
          de: 'Seitenzahl der Warteschlange',
          hi: 'कतार का पृष्ठ नंबर',
          ja: '表示するキューのページ番号',
          ko: '대기열 페이지 번호',
          'zh-CN': '要查看的队列页码',
          ru: 'Номер страницы очереди'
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
    const totalPages = Math.max(1, Math.ceil(musicManager.queue.queue.length / 10));
    const embed = createQueueEmbed(musicManager.queue, page, t.locale);
    const rows = createQueuePaginationRow(page, totalPages, musicManager.queue.queue.length, t.locale);

    return interaction.reply({
      embeds: [embed],
      components: rows,
      flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
    });
  }
};
