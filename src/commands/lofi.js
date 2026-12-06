const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { extractTracks } = require('../services/audioExtractor');
const { createStationEmbed, createErrorEmbed } = require('../ui/embeds');
const { getUserTranslator } = require('../i18n');
const {
  getCommandDescLocalizations,
  buildDiscordLocalizations,
  buildChoiceLocalizationsFromPack
} = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

const LOFI_STATIONS = {
  chill: {
    name: 'Lofi Girl - Beats to Relax/Study',
    query: 'lofi girl beats to relax study to live stream',
    genre: 'Relax & Study Beats',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/3075/3075908.png'
  },
  sleep: {
    name: 'Lofi Girl - Beats to Sleep/Chill',
    query: 'lofi girl beats to sleep chill to live stream',
    genre: 'Deep Sleep & Ambient Chill',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/869/869869.png'
  },
  synthwave: {
    name: 'Lofi Synthwave - Chill Retro Beats',
    query: 'synthwave lofi radio chill beats live stream',
    genre: 'Synthwave & Retro Wave',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'
  },
  coffee: {
    name: 'Coffee Shop Lofi - Jazz & Study Vibes',
    query: 'coffee shop lofi hip hop radio live stream',
    genre: 'Coffee Shop & Jazz Hop',
    thumbnail: 'https://cdn-icons-png.flaticon.com/512/924/924514.png'
  }
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('lofi')
    .setDescription('Stream 24/7 high-fidelity Lofi beats continuously')
    .setDescriptionLocalizations(getCommandDescLocalizations('lofi'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addStringOption((opt) =>
      opt
        .setName('style')
        .setDescription('Choose your preferred lofi vibe (defaults to your saved favorite)')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Elige tu estilo lofi (por defecto usa tu favorito guardado)',
          fr: 'Choisissez votre style lofi (ou votre favori sauvegardé)',
          de: 'Lofi-Stil wählen (Standard: dein gespeicherter Favorit)',
          hi: 'अपनी पसंदीदा लोफ़ाई शैली चुनें (या सेव की गई शैली)',
          ja: 'Lofiスタイルを選択（省略時はお気に入り設定を使用）',
          ko: '원하는 로파이 스타일 선택 (생략 시 저장된 설정 사용)',
          'zh-CN': '选择喜欢的 Lofi 风格（默认使用你保存的偏好）',
          ru: 'Выберите стиль Lofi (по умолчанию ваш сохранённый)'
        }))
        .setRequired(false)
        .addChoices(
          {
            name: '☕ Chill / Study',
            name_localizations: buildChoiceLocalizationsFromPack('lofiStyle_chill', '☕ '),
            value: 'chill'
          },
          {
            name: '🌙 Sleep / Deep Chill',
            name_localizations: buildChoiceLocalizationsFromPack('lofiStyle_sleep', '🌙 '),
            value: 'sleep'
          },
          {
            name: '🌆 Synthwave',
            name_localizations: buildChoiceLocalizationsFromPack('lofiStyle_synthwave', '🌆 '),
            value: 'synthwave'
          },
          {
            name: '☕ Coffee Shop',
            name_localizations: buildChoiceLocalizationsFromPack('lofiStyle_coffee', '☕ '),
            value: 'coffee'
          }
        )
    ),

  async execute(interaction, client) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const prefs = userPreferences.get(interaction.user.id);
    const styleKey = interaction.options.getString('style') || prefs.favoriteLofi || 'chill';
    const station = LOFI_STATIONS[styleKey] || LOFI_STATIONS.chill;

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
        track.source = '24/7 Lofi';
      }
      if (!track.thumbnail && station.thumbnail) {
        track.thumbnail = station.thumbnail;
      }

      musicManager.queue.add(track);

      const embed = createStationEmbed({
        stationName: station.name,
        genre: t(`lofiStyle_${styleKey}`) || station.genre,
        track,
        guildName: guild.name,
        channelName: channel.name,
        requester: interaction.user,
        isLofi: true,
        locale: t.locale
      });

      await interaction.editReply({ embeds: [embed] });
      musicManager.playNext();
    } catch (err) {
      console.error('[Lofi Command Error]:', err);
      const errEmbed = createErrorEmbed({
        title: t('errTitle'),
        description: t('errLoadFailed', { error: err.message.slice(0, 150) }),
        locale: t.locale
      });
      return interaction.editReply({ embeds: [errEmbed] });
    }
  }
};
