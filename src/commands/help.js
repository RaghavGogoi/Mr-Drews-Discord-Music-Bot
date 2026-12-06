const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { createHelpEmbed, HELP_PAGES_COUNT } = require('../ui/embeds');
const { createHelpPaginationComponents } = require('../ui/components');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations, buildDiscordLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Interactive manual, commands list, languages, and preferences guide')
    .setDescriptionLocalizations(getCommandDescLocalizations('help'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addIntegerOption((opt) =>
      opt
        .setName('page')
        .setDescription(`Page number of the help guide (1 to ${HELP_PAGES_COUNT})`)
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: `Número de página de la guía (1 a ${HELP_PAGES_COUNT})`,
          fr: `Numéro de page du guide (1 à ${HELP_PAGES_COUNT})`,
          de: `Seitenzahl der Hilfe (1 bis ${HELP_PAGES_COUNT})`,
          hi: `सहायता गाइड का पृष्ठ नंबर (1 से ${HELP_PAGES_COUNT})`,
          ja: `ヘルプガイドのページ番号 (1〜${HELP_PAGES_COUNT})`,
          ko: `도움말 페이지 번호 (1 ~ ${HELP_PAGES_COUNT})`,
          'zh-CN': `帮助指南页码 (1 到 ${HELP_PAGES_COUNT})`,
          ru: `Номер страницы справки (от 1 до ${HELP_PAGES_COUNT})`
        }))
        .setMinValue(1)
        .setMaxValue(HELP_PAGES_COUNT)
        .setRequired(false)
    ),

  async execute(interaction) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const prefs = userPreferences.get(interaction.user.id);
    const page = interaction.options.getInteger('page') || 1;
    const embed = createHelpEmbed(page, t.locale);
    const components = createHelpPaginationComponents(page, HELP_PAGES_COUNT, t.locale);

    return interaction.reply({
      embeds: [embed],
      components,
      flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
    });
  }
};
