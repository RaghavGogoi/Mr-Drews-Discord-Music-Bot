const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { LOOP_MODES, getLoopLabel, getLoopDescription } = require('../managers/queueManager');
const { createSuccessEmbed, createErrorEmbed } = require('../ui/embeds');
const { getUserTranslator } = require('../i18n');
const {
  getCommandDescLocalizations,
  buildDiscordLocalizations,
  buildChoiceLocalizationsFromPack
} = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('loop')
    .setDescription('Change or toggle the playback loop mode')
    .setDescriptionLocalizations(getCommandDescLocalizations('loop'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addIntegerOption((opt) =>
      opt
        .setName('mode')
        .setDescription('Select loop mode')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Selecciona el modo de bucle',
          fr: 'Choisissez le mode de boucle',
          de: 'Wiederholungsmodus wählen',
          hi: 'लूप मोड चुनें',
          ja: 'ループモードを選択',
          ko: '반복 모드 선택',
          'zh-CN': '选择循环模式',
          ru: 'Выберите режим повтора'
        }))
        .setRequired(false)
        .addChoices(
          { name: 'Off', name_localizations: buildChoiceLocalizationsFromPack('loopOff'), value: LOOP_MODES.OFF },
          { name: 'Track', name_localizations: buildChoiceLocalizationsFromPack('loopTrack'), value: LOOP_MODES.TRACK },
          { name: 'Queue', name_localizations: buildChoiceLocalizationsFromPack('loopQueue'), value: LOOP_MODES.QUEUE }
        )
    ),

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
    const chosenMode = interaction.options.getInteger('mode');
    const newMode = chosenMode !== null
      ? musicManager.setLoop(chosenMode)
      : musicManager.cycleLoop();

    const modeName = getLoopLabel(newMode, t.locale);
    const detail = getLoopDescription(newMode, t.locale);

    const embed = createSuccessEmbed({
      title: `🔁 ${t('loopTitle')}`,
      description: t('loopDesc', { mode: modeName, detail }),
      user: interaction.user,
      locale: t.locale
    });

    return interaction.reply({
      embeds: [embed],
      flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
    });
  }
};
