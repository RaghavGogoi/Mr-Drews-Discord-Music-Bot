const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { extractTracks } = require('../services/audioExtractor');
const { createStationEmbed, createErrorEmbed } = require('../ui/embeds');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations, buildDiscordLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

const GENRE_STATIONS = {
  lofi: {
    name: '24/7 Lofi Hip Hop (Relax / Study)',
    query: 'lofi hip hop radio beats to relax study to live stream',
    genre: 'Lofi / Study',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/3075/3075908.png'
  },
  synthwave: {
    name: '24/7 Synthwave & Cyberpunk Chill',
    query: 'synthwave radio chill beats live stream',
    genre: 'Synthwave',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'
  },
  gaming: {
    name: '24/7 Gaming EDM & Electro House',
    query: 'gaming edm radio live stream 24/7',
    genre: 'Gaming EDM',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/686/686589.png'
  },
  pop: {
    name: '24/7 Today’s Top Pop Hits',
    query: 'pop hits radio live 24/7 stream',
    genre: 'Top Pop Hits',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/1828/1828884.png'
  },
  rock: {
    name: '24/7 Rock & Classic Hits',
    query: 'rock radio live 24/7 stream',
    genre: 'Rock & Metal',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/3075/3075899.png'
  },
  jazz: {
    name: '24/7 Smooth Jazz & Cafe Piano',
    query: 'smooth jazz radio live stream 24/7',
    genre: 'Smooth Jazz',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/924/924514.png'
  },
  classical: {
    name: '24/7 Classical Focus & Study',
    query: 'classical music radio live stream 24/7',
    genre: 'Classical Focus',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/2907/2907253.png'
  },
  deep_house: {
    name: '24/7 Deep House & Sunset Lounge',
    query: 'deep house relax radio live stream 24/7',
    genre: 'Deep House',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/3844/3844724.png'
  },
  hiphop: {
    name: '24/7 Hip Hop & Boom Bap',
    query: 'hip hop radio live 24/7 stream',
    genre: 'Hip Hop & Rap',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/1063/1063376.png'
  },
  anime: {
    name: '24/7 Anime OST & J-Pop Chill',
    query: 'anime lofi chill radio live stream 24/7',
    genre: 'Anime & J-Pop',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/3408/3408545.png'
  },
  ambient: {
    name: '24/7 Ambient & Deep Sleep',
    query: 'ambient music sleep relaxation live stream 24/7',
    genre: 'Ambient Sleep',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/869/869869.png'
  },
  phonk: {
    name: '24/7 Drift Phonk & Bass',
    query: 'drift phonk radio live stream 24/7',
    genre: 'Drift Phonk',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/3076/3076041.png'
  }
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('24')
    .setDescription('Stream a continuous 24/7 live music station for your selected genre')
    .setDescriptionLocalizations(getCommandDescLocalizations('radio24'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addStringOption((opt) =>
      opt
        .setName('genre')
        .setDescription('Select the 24/7 station genre (defaults to your saved favorite)')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Elige género de estación 24/7 (o usa tu favorito guardado)',
          fr: 'Choisissez le genre 24/7 (ou votre favori sauvegardé)',
          de: '24/7-Radiogenre wählen (Standard: gespeicherter Favorit)',
          hi: '24/7 रेडियो शैली चुनें (या आपकी सेव की गई शैली)',
          ja: '24時間ラジオのジャンルを選択（省略時はお気に入り設定）',
          ko: '24/7 라디오 장르 선택 (생략 시 저장된 선호 장르)',
          'zh-CN': '选择 24/7 电台流派（默认使用你保存的偏好）',
          ru: 'Выберите жанр радио 24/7 (по умолчанию ваш любимый)'
        }))
        .setRequired(false)
        .addChoices(
          { name: '☕ Lofi Hip Hop (Relax / Study)', value: 'lofi' },
          { name: '🌆 Synthwave / Cyberpunk', value: 'synthwave' },
          { name: '🎮 Gaming EDM / Electro', value: 'gaming' },
          { name: '🌟 Top Pop Hits 24/7', value: 'pop' },
          { name: '🎸 Rock & Metal Hits', value: 'rock' },
          { name: '🎷 Smooth Jazz & Lounge', value: 'jazz' },
          { name: '🎻 Classical Focus & Study', value: 'classical' },
          { name: '🪩 Deep House / Sunset Chill', value: 'deep_house' },
          { name: '🎤 Hip Hop & Rap', value: 'hiphop' },
          { name: '🌸 Anime OST & J-Pop', value: 'anime' },
          { name: '🌌 Ambient & Sleep', value: 'ambient' },
          { name: '🏎️ Drift Phonk & Bass', value: 'phonk' }
        )
    ),

  async execute(interaction, client) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const prefs = userPreferences.get(interaction.user.id);
    const genreKey = interaction.options.getString('genre') || prefs.favoriteRadio || 'lofi';
    const station = GENRE_STATIONS[genreKey] || GENRE_STATIONS.lofi;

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

    musicManager.stopPlayback();
    musicManager.applyUserDefaults(interaction.user.id, interaction.locale);

    try {
      const { tracks } = await extractTracks(station.query, interaction.user);
      if (!tracks || tracks.length === 0) {
        const errEmbed = createErrorEmbed({
          title: t('errTitle'),
          description: t('errStationUnavailable', { station: station.name }),
          locale: t.locale
        });
        return interaction.editReply({ embeds: [errEmbed] });
      }

      const track = tracks[0];
      if (!track.title || track.title === 'Unknown Title') {
        track.title = station.name;
      }
      track.stationName = station.name;
      if (!track.source) {
        track.source = '24/7 Live Radio';
      }
      if (!track.thumbnail && station.thumbnail) {
        track.thumbnail = station.thumbnail;
      }

      musicManager.queue.add(track);

      const embed = createStationEmbed({
        stationName: station.name,
        genre: station.genre || genreKey,
        track,
        guildName: guild.name,
        channelName: channel.name,
        requester: interaction.user,
        isLofi: false,
        locale: t.locale
      });

      await interaction.editReply({ embeds: [embed] });
      musicManager.playNext();
    } catch (err) {
      console.error('[24 Command Error]:', err);
      const errEmbed = createErrorEmbed({
        title: t('errTitle'),
        description: t('errLoadFailed', { error: err.message.slice(0, 150) }),
        locale: t.locale
      });
      return interaction.editReply({ embeds: [errEmbed] });
    }
  }
};
