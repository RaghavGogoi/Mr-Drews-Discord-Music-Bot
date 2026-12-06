const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { isAudioAttachment, processAudioAttachment } = require('../services/fileHandler');
const { createAddedToQueueEmbed, createErrorEmbed } = require('../ui/embeds');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations, buildDiscordLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playfile')
    .setDescription('Upload and play a custom audio file directly from your device')
    .setDescriptionLocalizations(getCommandDescLocalizations('playfile'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addAttachmentOption((opt) =>
      opt
        .setName('file')
        .setDescription('Upload your audio file (MP3, WAV, FLAC, OGG, M4A, etc.)')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Sube tu archivo de audio (MP3, WAV, FLAC, OGG, M4A, etc.)',
          fr: 'Envoyer votre fichier audio (MP3, WAV, FLAC, OGG, M4A...)',
          de: 'Audiodatei hochladen (MP3, WAV, FLAC, OGG, M4A usw.)',
          hi: 'अपनी ऑडियो फ़ाइल अपलोड करें (MP3, WAV, FLAC, OGG, M4A आदि)',
          ja: '音声ファイルをアップロード（MP3, WAV, FLAC, OGG, M4A等）',
          ko: '오디오 파일 업로드 (MP3, WAV, FLAC, OGG, M4A 등)',
          'zh-CN': '上传音频文件（MP3, WAV, FLAC, OGG, M4A 等）',
          ru: 'Загрузить аудиофайл (MP3, WAV, FLAC, OGG, M4A и др.)'
        }))
        .setRequired(true)
    ),

  async execute(interaction, client) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const prefs = userPreferences.get(interaction.user.id);
    const file = interaction.options.getAttachment('file');

    if (!isAudioAttachment(file)) {
      const errEmbed = createErrorEmbed({
        title: t('errTitle'),
        description: t('errUnsupportedFormat'),
        locale: t.locale
      });
      return interaction.reply({ embeds: [errEmbed], flags: MessageFlags.Ephemeral });
    }

    await interaction.deferReply({
      flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
    });

    const voiceContext = await getVoiceContext(client, interaction);
    if (voiceContext.error) {
      const errEmbed = createErrorEmbed({
        title: t('errVoiceReqTitle'),
        description: voiceContext.error,
        locale: t.locale
      });
      return interaction.editReply({ embeds: [errEmbed] });
    }

    const { guild, channel } = voiceContext;
    const musicManager = getOrCreateMusicManager(client, guild.id);
    musicManager.applyUserDefaults(interaction.user.id, interaction.locale);

    try {
      await musicManager.connect(channel, interaction.channel);
    } catch (err) {
      const errEmbed = createErrorEmbed({
        title: t('errTitle'),
        description: t('errVoiceConnect', { error: err.message.slice(0, 120) }),
        locale: t.locale
      });
      return interaction.editReply({ embeds: [errEmbed] });
    }

    try {
      const track = await processAudioAttachment(file, interaction.user);
      const position = musicManager.queue.queue.length + 1;
      musicManager.queue.add(track);

      const currentTrackRemaining = musicManager.queue.current
        ? Math.max(0, (musicManager.queue.current.duration || 0) - musicManager.getElapsedSeconds())
        : 0;

      const embed = createAddedToQueueEmbed(
        track,
        position,
        musicManager.queue,
        currentTrackRemaining,
        t.locale
      );
      await interaction.editReply({ embeds: [embed] });

      if (!musicManager.isPlaying) {
        musicManager.playNext();
      }
    } catch (err) {
      const errEmbed = createErrorEmbed({
        title: t('errTitle'),
        description: t('errLoadFailed', { error: err.message.slice(0, 150) }),
        locale: t.locale
      });
      return interaction.editReply({ embeds: [errEmbed] });
    }
  }
};
