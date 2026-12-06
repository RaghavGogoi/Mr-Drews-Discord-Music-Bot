const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { createSuccessEmbed, createWarningEmbed, createErrorEmbed } = require('../ui/embeds');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shuffle')
    .setDescription('Randomize the order of upcoming songs in the queue')
    .setDescriptionLocalizations(getCommandDescLocalizations('shuffle'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2]),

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
    const count = musicManager.queue.queue.length;

    if (count <= 1) {
      return interaction.reply({
        embeds: [createWarningEmbed({ title: t('warnTitle'), description: t('errCannotShuffle'), locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    musicManager.shuffle();
    const nextTrack = musicManager.queue.queue[0];

    const embed = createSuccessEmbed({
      title: `🔀 ${t('shuffledTitle')}`,
      description: t('shuffledDesc', {
        count,
        next: nextTrack ? `[${nextTrack.title.slice(0, 45)}](${nextTrack.webpageUrl || nextTrack.url})` : t('none')
      }),
      user: interaction.user,
      locale: t.locale
    });

    return interaction.reply({
      embeds: [embed],
      flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
    });
  }
};
