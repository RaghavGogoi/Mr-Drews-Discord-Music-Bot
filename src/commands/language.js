const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const {
  getUserTranslator,
  resolveLanguageInput,
  ensureLanguagePack,
  getLanguageAutocompleteChoices,
  getLanguageInfo
} = require('../i18n');
const { getCommandDescLocalizations, buildDiscordLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');
const { createLanguageEmbed, createSuccessEmbed, createErrorEmbed } = require('../ui/embeds');
const { createLanguagePickerComponents } = require('../ui/components');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('language')
    .setDescription('Set your personal language (all languages supported, saved across restarts)')
    .setDescriptionLocalizations(getCommandDescLocalizations('language'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addStringOption((opt) =>
      opt
        .setName('language')
        .setDescription('Language name, native name, ISO code (e.g. hi, es, ar, ja), or "auto"')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Idioma, nombre nativo, código ISO (ej. es, hi, ja) o "auto"',
          fr: 'Langue, nom natif, code ISO (ex. fr, hi, ja) ou "auto"',
          de: 'Sprachname, ISO-Code (z.B. de, hi, ja) oder "auto"',
          hi: 'भाषा का नाम, ISO कोड (जैसे hi, es, ja) या "auto"',
          ja: '言語名、ISOコード（例: ja, hi, es）、または "auto"',
          ko: '언어 이름, ISO 코드(예: ko, hi, es) 또는 "auto"',
          'zh-CN': '语言名称、ISO 代码（如 zh-CN、hi、ja）或 "auto"',
          'zh-TW': '語言名稱、ISO 代碼（如 zh-TW、hi、ja）或 "auto"',
          ru: 'Название языка, ISO-код (напр. ru, hi, ja) или "auto"',
          'pt-BR': 'Nome do idioma, código ISO (ex. pt-BR, hi, ja) ou "auto"',
          tr: 'Dil adı, ISO kodu (örn. tr, hi, ja) veya "auto"',
          id: 'Nama bahasa, kode ISO (mis. id, hi, ja), atau "auto"'
        }))
        .setRequired(false)
        .setAutocomplete(true)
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
    const rawInput = interaction.options.getString('language');
    const prefs = userPreferences.get(interaction.user.id);
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const replyFlags = prefs.privateReplies ? MessageFlags.Ephemeral : undefined;

    if (!rawInput) {
      const embed = createLanguageEmbed({
        currentCode: prefs.language,
        effectiveCode: t.locale,
        locale: t.locale
      });
      const components = createLanguagePickerComponents(prefs.language, interaction.user.id, t.locale);
      return interaction.reply({ embeds: [embed], components, flags: replyFlags });
    }

    const resolved = resolveLanguageInput(rawInput);
    if (!resolved) {
      const errEmbed = createErrorEmbed({
        title: t('errTitle'),
        description: t('langUnknown', { input: rawInput.slice(0, 40) }),
        locale: t.locale
      });
      return interaction.reply({ embeds: [errEmbed], flags: MessageFlags.Ephemeral });
    }

    await interaction.deferReply({ flags: replyFlags });

    await userPreferences.updateAndSave(interaction.user.id, {
      language: resolved.code,
      lastDiscordLocale: interaction.locale || prefs.lastDiscordLocale
    });

    if (resolved.code !== 'auto') {
      await ensureLanguagePack(resolved.code);
    }

    const newT = getUserTranslator(interaction.user.id, interaction.locale);
    const info = resolved.code === 'auto'
      ? `${newT('langAutoName')} (${getLanguageInfo(newT.locale).flag} \`${newT.locale}\`)`
      : `${resolved.flag || '🌐'} ${resolved.nativeName} (\`${resolved.code}\`)`;

    const embed = createSuccessEmbed({
      title: newT('langUpdatedTitle'),
      description: newT('langUpdatedDesc', { lang: info }),
      user: interaction.user,
      locale: newT.locale
    });

    return interaction.editReply({ embeds: [embed] });
  }
};
