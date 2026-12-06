const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { extractTracks } = require('../services/audioExtractor');
const { isAudioAttachment, processAudioAttachment } = require('../services/fileHandler');
const { createAddedToQueueEmbed, createPlaylistAddedEmbed, createErrorEmbed } = require('../ui/embeds');
const { getMusicSuggestions } = require('../services/autocompleteService');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations, buildDiscordLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play any song name, web link (YouTube, Spotify, SoundCloud, etc.), or upload an audio file')
    .setDescriptionLocalizations(getCommandDescLocalizations('play'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addStringOption((opt) =>
      opt
        .setName('query')
        .setDescription('Song title, YouTube / Spotify / SoundCloud link, or direct audio URL')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Título, enlace de YouTube / Spotify / SoundCloud o URL directa',
          fr: 'Titre, lien YouTube / Spotify / SoundCloud ou URL audio directe',
          de: 'Songtitel, YouTube-/Spotify-/SoundCloud-Link oder Audio-URL',
          hi: 'गाने का नाम, YouTube/Spotify/SoundCloud लिंक या सीधा ऑडियो URL',
          ja: '曲名、YouTube / Spotify / SoundCloud のURL、または音声直リンク',
          ko: '곡 제목, YouTube / Spotify / SoundCloud 링크 또는 오디오 URL',
          'zh-CN': '歌曲名称、YouTube / Spotify / SoundCloud 链接或音频直链',
          ru: 'Название трека, ссылка YouTube / Spotify / SoundCloud или аудио URL'
        }))
        .setRequired(false)
        .setAutocomplete(true)
    )
    .addAttachmentOption((opt) =>
      opt
        .setName('file')
        .setDescription('Upload your own custom music file (MP3, WAV, FLAC, OGG, M4A, etc.)')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Sube tu propio archivo de audio (MP3, WAV, FLAC, OGG, M4A, etc.)',
          fr: 'Envoyer votre propre fichier audio (MP3, WAV, FLAC, OGG, M4A...)',
          de: 'Eigene Audiodatei hochladen (MP3, WAV, FLAC, OGG, M4A usw.)',
          hi: 'अपनी ऑडियो फ़ाइल अपलोड करें (MP3, WAV, FLAC, OGG, M4A आदि)',
          ja: '音声ファイルをアップロード（MP3, WAV, FLAC, OGG, M4A等）',
          ko: '오디오 파일 업로드 (MP3, WAV, FLAC, OGG, M4A 등)',
          'zh-CN': '上传自定义音频文件（MP3, WAV, FLAC, OGG, M4A 等）',
          ru: 'Загрузить свой аудиофайл (MP3, WAV, FLAC, OGG, M4A и др.)'
        }))
        .setRequired(false)
    ),

  async autocomplete(interaction) {
    const focusedOption = interaction.options.getFocused(true);
    if (focusedOption.name === 'query') {
      const suggestions = await getMusicSuggestions(focusedOption.value);
      await interaction.respond(suggestions).catch(() => {});
    }
  },

  async execute(interaction, client) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const prefs = userPreferences.get(interaction.user.id);
    const query = interaction.options.getString('query');
    const file = interaction.options.getAttachment('file');

    if (!query && !file) {
      const errEmbed = createErrorEmbed({
        title: t('errTitle'),
        description: t('errMissingInput'),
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

    const currentTrackRemaining = musicManager.queue.current
      ? Math.max(0, (musicManager.queue.current.duration || 0) - musicManager.getElapsedSeconds())
      : 0;

    if (file) {
      if (!isAudioAttachment(file)) {
        const errEmbed = createErrorEmbed({
          title: t('errTitle'),
          description: t('errUnsupportedFormat'),
          locale: t.locale
        });
        return interaction.editReply({ embeds: [errEmbed] });
      }

      try {
        const track = await processAudioAttachment(file, interaction.user);
        const position = musicManager.queue.queue.length + 1;
        musicManager.queue.add(track);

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
        return;
      } catch (err) {
        const errEmbed = createErrorEmbed({
          title: t('errTitle'),
          description: t('errLoadFailed', { error: err.message.slice(0, 150) }),
          locale: t.locale
        });
        return interaction.editReply({ embeds: [errEmbed] });
      }
    }

    try {
      const { tracks, isPlaylist, playlistTitle } = await extractTracks(query, interaction.user);

      if (!tracks || tracks.length === 0) {
        const errEmbed = createErrorEmbed({
          title: t('errTitle'),
          description: t('errNoResults', { query: query.slice(0, 80) }),
          locale: t.locale
        });
        return interaction.editReply({ embeds: [errEmbed] });
      }

      if (isPlaylist) {
        const firstTrack = tracks[0];
        const lastTrack = tracks[tracks.length - 1];
        const addedCount = musicManager.queue.addTracks(tracks);

        const embed = createPlaylistAddedEmbed(
          playlistTitle || 'Playlist',
          addedCount,
          musicManager.queue,
          interaction.user,
          firstTrack,
          lastTrack,
          t.locale
        );
        await interaction.editReply({ embeds: [embed] });
      } else {
        const track = tracks[0];
        const position = musicManager.queue.queue.length + 1;
        musicManager.queue.add(track);

        const embed = createAddedToQueueEmbed(
          track,
          position,
          musicManager.queue,
          currentTrackRemaining,
          t.locale
        );
        await interaction.editReply({ embeds: [embed] });
      }

      if (!musicManager.isPlaying) {
        musicManager.playNext();
      }
    } catch (err) {
      console.error('[Play Command Error]:', err);
      const errEmbed = createErrorEmbed({
        title: t('errTitle'),
        description: t('errLoadFailed', { error: err.message.slice(0, 150) }),
        locale: t.locale
      });
      return interaction.editReply({ embeds: [errEmbed] });
    }
  }
};
