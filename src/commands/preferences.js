const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const config = require('../config');
const { LOOP_MODES } = require('../managers/queueManager');
const {
  getUserTranslator,
  resolveLanguageInput,
  ensureLanguagePack,
  getLanguageAutocompleteChoices
} = require('../i18n');
const {
  getCommandDescLocalizations,
  buildDiscordLocalizations,
  buildChoiceLocalizationsFromPack
} = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');
const { createPreferencesEmbed, createErrorEmbed } = require('../ui/embeds');
const { createPreferencesComponents } = require('../ui/components');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('preferences')
    .setDescription('View and customize your saved personal preferences across restarts')
    .setDescriptionLocalizations(getCommandDescLocalizations('preferences'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addStringOption((opt) =>
      opt
        .setName('language')
        .setDescription('Personal language (any world language or "auto")')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Idioma personal (cualquier idioma o "auto")',
          fr: 'Langue personnelle (toute langue ou "auto")',
          de: 'Persönliche Sprache (jede Sprache oder "auto")',
          hi: 'व्यक्तिगत भाषा (कोई भी भाषा या "auto")',
          ja: '個人用言語（任意の言語または "auto"）',
          ko: '개인 언어 (모든 언어 또는 "auto")',
          'zh-CN': '个人语言（任意语言或 "auto"）',
          ru: 'Личный язык (любой язык или "auto")'
        }))
        .setRequired(false)
        .setAutocomplete(true)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('default_volume')
        .setDescription('Your personal default playback volume (1 - 200%)')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Tu volumen predeterminado (1 - 200%)',
          fr: 'Votre volume par défaut (1 - 200%)',
          de: 'Deine Standard-Lautstärke (1 - 200%)',
          hi: 'आपका डिफ़ॉल्ट वॉल्यूम (1 - 200%)',
          ja: 'デフォルト音量 (1 - 200%)',
          ko: '개인 기본 볼륨 (1 - 200%)',
          'zh-CN': '你的默认播放音量 (1 - 200%)',
          ru: 'Ваша громкость по умолчанию (1 - 200%)'
        }))
        .setMinValue(1)
        .setMaxValue(200)
        .setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('default_loop')
        .setDescription('Your personal default loop mode')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Tu modo de bucle predeterminado',
          fr: 'Votre mode de boucle par défaut',
          de: 'Dein Standard-Wiederholungsmodus',
          hi: 'आपका डिफ़ॉल्ट लूप मोड',
          ja: 'デフォルトのループモード',
          ko: '개인 기본 반복 모드',
          'zh-CN': '你的默认循环模式',
          ru: 'Ваш режим повтора по умолчанию'
        }))
        .setRequired(false)
        .addChoices(
          {
            name: 'Off',
            name_localizations: buildChoiceLocalizationsFromPack('loopOff'),
            value: LOOP_MODES.OFF
          },
          {
            name: 'Track',
            name_localizations: buildChoiceLocalizationsFromPack('loopTrack'),
            value: LOOP_MODES.TRACK
          },
          {
            name: 'Queue',
            name_localizations: buildChoiceLocalizationsFromPack('loopQueue'),
            value: LOOP_MODES.QUEUE
          }
        )
    )
    .addStringOption((opt) =>
      opt
        .setName('favorite_lofi')
        .setDescription('Your favorite /lofi station style')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Tu estilo /lofi favorito',
          fr: 'Votre style /lofi favori',
          de: 'Dein bevorzugter /lofi-Stil',
          hi: 'आपकी पसंदीदा /lofi शैली',
          ja: 'お気に入りの /lofi スタイル',
          ko: '선호하는 /lofi 스타일',
          'zh-CN': '你喜欢的 /lofi 风格',
          ru: 'Ваш любимый стиль /lofi'
        }))
        .setRequired(false)
        .addChoices(
          { name: 'Chill / Study', name_localizations: buildChoiceLocalizationsFromPack('lofiStyle_chill'), value: 'chill' },
          { name: 'Sleep / Deep Chill', name_localizations: buildChoiceLocalizationsFromPack('lofiStyle_sleep'), value: 'sleep' },
          { name: 'Synthwave', name_localizations: buildChoiceLocalizationsFromPack('lofiStyle_synthwave'), value: 'synthwave' },
          { name: 'Coffee Shop', name_localizations: buildChoiceLocalizationsFromPack('lofiStyle_coffee'), value: 'coffee' }
        )
    )
    .addStringOption((opt) =>
      opt
        .setName('favorite_radio')
        .setDescription('Your favorite 24/7 radio genre')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Tu género de radio 24/7 favorito',
          fr: 'Votre genre radio 24/7 favori',
          de: 'Dein bevorzugtes 24/7-Radiogenre',
          hi: 'आपका पसंदीदा 24/7 रेडियो जॉनर',
          ja: 'お気に入りの 24/7 ラジオジャンル',
          ko: '선호하는 24/7 라디오 장르',
          'zh-CN': '你喜欢的 24/7 电台流派',
          ru: 'Ваш любимый жанр радио 24/7'
        }))
        .setRequired(false)
        .addChoices(
          { name: '☕ Lofi Hip Hop', value: 'lofi' },
          { name: '🌆 Synthwave', value: 'synthwave' },
          { name: '🎮 Gaming EDM', value: 'gaming' },
          { name: '🌟 Top Pop Hits', value: 'pop' },
          { name: '🎸 Rock & Metal', value: 'rock' },
          { name: '🎷 Smooth Jazz', value: 'jazz' },
          { name: '🎻 Classical Focus', value: 'classical' },
          { name: '🪩 Deep House', value: 'deep_house' },
          { name: '🎤 Hip Hop & Rap', value: 'hiphop' },
          { name: '🌸 Anime & J-Pop', value: 'anime' },
          { name: '🌌 Ambient Sleep', value: 'ambient' },
          { name: '🏎️ Drift Phonk', value: 'phonk' }
        )
    )
    .addBooleanOption((opt) =>
      opt
        .setName('private_replies')
        .setDescription('Hide command confirmations so only you see them')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Ocultar confirmaciones para que solo tú las veas',
          fr: 'Masquer les confirmations pour qu’elles soient privées',
          de: 'Bestätigungen nur für dich sichtbar machen',
          hi: 'कमांड उत्तर केवल आपको दिखें (निजी मोड)',
          ja: 'コマンドの返信を自分にだけ表示する',
          ko: '명령어 응답을 나에게만 표시하기',
          'zh-CN': '隐藏命令确认回复，仅自己可见',
          ru: 'Скрывать ответы команд от других пользователей'
        }))
        .setRequired(false)
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused(true);
    if (focused.name === 'language') {
      const t = getUserTranslator(interaction.user.id, interaction.locale);
      const choices = getLanguageAutocompleteChoices(focused.value, t('langAutoName'));
      await interaction.respond(choices).catch(() => {});
    }
  },

  async execute(interaction) {
    const userId = interaction.user.id;
    const t = getUserTranslator(userId, interaction.locale);

    const langArg = interaction.options.getString('language');
    const volArg = interaction.options.getInteger('default_volume');
    const loopArg = interaction.options.getInteger('default_loop');
    const lofiArg = interaction.options.getString('favorite_lofi');
    const radioArg = interaction.options.getString('favorite_radio');
    const privateArg = interaction.options.getBoolean('private_replies');

    const patch = {};
    if (langArg !== null) {
      const resolved = resolveLanguageInput(langArg);
      if (!resolved) {
        const errEmbed = createErrorEmbed({
          title: t('errTitle'),
          description: t('langUnknown', { input: langArg.slice(0, 40) }),
          locale: t.locale
        });
        return interaction.reply({ embeds: [errEmbed], flags: MessageFlags.Ephemeral });
      }
      patch.language = resolved.code;
    }

    if (volArg !== null) patch.defaultVolume = volArg;
    if (loopArg !== null) patch.defaultLoop = loopArg;
    if (lofiArg !== null) patch.favoriteLofi = lofiArg;
    if (radioArg !== null) patch.favoriteRadio = radioArg;
    if (privateArg !== null) patch.privateReplies = privateArg;

    const currentPrefs = userPreferences.get(userId);
    const effectivePrivate = privateArg !== null ? privateArg : currentPrefs.privateReplies;
    const replyFlags = effectivePrivate ? MessageFlags.Ephemeral : undefined;

    if (Object.keys(patch).length > 0) {
      if (patch.language && patch.language !== 'auto') {
        await interaction.deferReply({ flags: replyFlags });
        await ensureLanguagePack(patch.language);
        await userPreferences.updateAndSave(userId, patch);
      } else {
        await userPreferences.updateAndSave(userId, patch);
      }
    }

    const updatedPrefs = userPreferences.get(userId);
    const newT = getUserTranslator(userId, interaction.locale);
    const embed = createPreferencesEmbed({
      prefs: updatedPrefs,
      user: interaction.user,
      effectiveLanguage: newT.locale,
      defaultVolumeConfig: config.DEFAULT_VOLUME,
      locale: newT.locale
    });
    const components = createPreferencesComponents(updatedPrefs, userId, newT.locale);

    if (interaction.deferred) {
      return interaction.editReply({ embeds: [embed], components });
    }
    return interaction.reply({ embeds: [embed], components, flags: replyFlags });
  }
};
