const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { formatDuration } = require('../services/audioExtractor');
const { createSuccessEmbed, createWarningEmbed, createErrorEmbed, createProgressBar } = require('../ui/embeds');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations, buildDiscordLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('seek')
    .setDescription('Jump to a specific timestamp in the current track')
    .setDescriptionLocalizations(getCommandDescLocalizations('seek'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addIntegerOption((opt) =>
      opt
        .setName('seconds')
        .setDescription('Timestamp in seconds to jump to (e.g. 60 for 1 minute)')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Segundo al que saltar (ej. 60 para 1 minuto)',
          fr: 'Seconde à atteindre (ex. 60 pour 1 minute)',
          de: 'Sekunde, zu der gesprungen werden soll (z.B. 60)',
          hi: 'गाने में किस सेकंड पर जाएं (जैसे 1 मिनट के लिए 60)',
          ja: '移動する秒数 (例: 1分なら 60)',
          ko: '이동할 시간(초) (예: 1분은 60)',
          'zh-CN': '要跳转的秒数（如 60 代表 1 分钟）',
          ru: 'Время в секундах (напр. 60 для 1 минуты)'
        }))
        .setMinValue(0)
        .setRequired(true)
    ),

  async execute(interaction, client) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const prefs = userPreferences.get(interaction.user.id);
    const seconds = interaction.options.getInteger('seconds');
    const voiceContext = await getVoiceContext(client, interaction);

    if (voiceContext.error) {
      return interaction.reply({
        embeds: [createErrorEmbed({ title: t('errVoiceReqTitle'), description: voiceContext.error, locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    const musicManager = getOrCreateMusicManager(client, voiceContext.guild.id);
    const current = musicManager.queue.current;

    if (!musicManager.isPlaying || !current) {
      return interaction.reply({
        embeds: [createWarningEmbed({ title: t('errNothingPlayingTitle'), description: t('errNothingPlaying'), locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    if (current.duration && seconds > current.duration) {
      return interaction.reply({
        embeds: [createErrorEmbed({
          title: t('errTitle'),
          description: t('errSeekRange', {
            target: formatDuration(seconds),
            duration: formatDuration(current.duration)
          }),
          locale: t.locale
        })],
        flags: MessageFlags.Ephemeral
      });
    }

    await interaction.deferReply({
      flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
    });

    const success = await musicManager.seek(seconds);

    if (success) {
      const bar = createProgressBar(seconds, current.duration, 12, t('live'));
      const embed = createSuccessEmbed({
        title: `⏩ ${t('seekTitle')}`,
        description: `${t('seekDesc', {
          time: formatDuration(seconds),
          title: current.title.slice(0, 55),
          url: current.webpageUrl || current.url
        })}\n${bar}`,
        user: interaction.user,
        locale: t.locale
      });
      return interaction.editReply({ embeds: [embed] });
    }

    return interaction.editReply({
      embeds: [createErrorEmbed({ title: t('errTitle'), description: t('errSeekFail'), locale: t.locale })]
    });
  }
};
