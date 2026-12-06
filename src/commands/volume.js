const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { createSuccessEmbed, createErrorEmbed, createVolumeBar } = require('../ui/embeds');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations, buildDiscordLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('volume')
    .setDescription('Set the playback volume level (1% - 200%)')
    .setDescriptionLocalizations(getCommandDescLocalizations('volume'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addIntegerOption((opt) =>
      opt
        .setName('percent')
        .setDescription('Volume level percentage (1 - 200)')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Porcentaje de volumen (1 - 200)',
          fr: 'Pourcentage de volume (1 - 200)',
          de: 'Lautstärke in Prozent (1 - 200)',
          hi: 'वॉल्यूम प्रतिशत (1 - 200)',
          ja: '音量パーセント (1 - 200)',
          ko: '볼륨 백분율 (1 - 200)',
          'zh-CN': '音量百分比 (1 - 200)',
          ru: 'Уровень громкости (1 - 200)'
        }))
        .setMinValue(1)
        .setMaxValue(200)
        .setRequired(true)
    ),

  async execute(interaction, client) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const prefs = userPreferences.get(interaction.user.id);
    const percent = interaction.options.getInteger('percent');
    const voiceContext = await getVoiceContext(client, interaction);

    if (voiceContext.error) {
      return interaction.reply({
        embeds: [createErrorEmbed({ title: t('errVoiceReqTitle'), description: voiceContext.error, locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    const musicManager = getOrCreateMusicManager(client, voiceContext.guild.id);
    const updatedVol = musicManager.setVolume(percent);
    const volBar = createVolumeBar(updatedVol);
    const volIcon =
      updatedVol > 120 ? '📢' :
      updatedVol > 70  ? '🔊' :
      updatedVol > 20  ? '🔉' : '🔈';

    const embed = createSuccessEmbed({
      title: `${volIcon} ${t('volumeTitle')}`,
      description: `${t('volumeDesc', { vol: updatedVol })}\n${volBar}`,
      user: interaction.user,
      locale: t.locale
    });

    return interaction.reply({
      embeds: [embed],
      flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
    });
  }
};
