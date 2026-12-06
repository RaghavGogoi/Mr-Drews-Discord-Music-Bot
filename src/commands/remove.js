const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getVoiceContext } = require('../services/voiceService');
const { getOrCreateMusicManager } = require('../managers/musicManager');
const { createSuccessEmbed, createErrorEmbed } = require('../ui/embeds');
const { cleanupTempFile } = require('../services/fileHandler');
const { getQueuePositionChoices } = require('../services/autocompleteService');
const { getUserTranslator } = require('../i18n');
const { getCommandDescLocalizations, buildDiscordLocalizations } = require('../i18n/commandLocalizations');
const { userPreferences } = require('../services/userPreferences');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('remove')
    .setDescription('Remove a specific track from the queue by its position number')
    .setDescriptionLocalizations(getCommandDescLocalizations('remove'))
    .setIntegrationTypes([0, 1])
    .setContexts([0, 1, 2])
    .addIntegerOption((opt) =>
      opt
        .setName('position')
        .setDescription('Queue position number to remove (see /queue)')
        .setDescriptionLocalizations(buildDiscordLocalizations({
          es: 'Número de posición en la cola a eliminar',
          fr: 'Position dans la file à retirer',
          de: 'Listenposition zum Entfernen',
          hi: 'हटाने के लिए कतार की स्थान संख्या',
          ja: '削除するキューの順番番号',
          ko: '제거할 대기열 순번',
          'zh-CN': '要移除的队列序号（见 /queue）',
          ru: 'Номер позиции в очереди для удаления'
        }))
        .setMinValue(1)
        .setRequired(true)
        .setAutocomplete(true)
    ),

  async autocomplete(interaction, client) {
    let musicManager = null;
    if (interaction.guildId) {
      musicManager = client.musicManagers.get(interaction.guildId);
    } else {
      const voiceContext = await getVoiceContext(client, interaction);
      if (voiceContext.guild) {
        musicManager = client.musicManagers.get(voiceContext.guild.id);
      }
    }

    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const focusedOption = interaction.options.getFocused(true);
    const choices = getQueuePositionChoices(musicManager, focusedOption.value, t.locale);
    await interaction.respond(choices).catch(() => {});
  },

  async execute(interaction, client) {
    const t = getUserTranslator(interaction.user.id, interaction.locale);
    const prefs = userPreferences.get(interaction.user.id);
    const pos = interaction.options.getInteger('position');
    const voiceContext = await getVoiceContext(client, interaction);

    if (voiceContext.error) {
      return interaction.reply({
        embeds: [createErrorEmbed({ title: t('errVoiceReqTitle'), description: voiceContext.error, locale: t.locale })],
        flags: MessageFlags.Ephemeral
      });
    }

    const musicManager = getOrCreateMusicManager(client, voiceContext.guild.id);
    const removed = musicManager.queue.remove(pos);

    if (removed) {
      if (removed.isLocalFile && removed.localPath) {
        const stillQueued = musicManager.queue.queue.some((x) => x.localPath === removed.localPath)
          || musicManager.queue.current?.localPath === removed.localPath;
        if (!stillQueued) {
          cleanupTempFile(removed.localPath);
          removed.localPath = null;
        }
      }
      musicManager.sendControllerMessage();

      const embed = createSuccessEmbed({
        title: `🗑️ ${t('removedTitle')}`,
        description: t('removedDesc', {
          title: removed.title.slice(0, 55),
          url: removed.webpageUrl || removed.url,
          pos,
          remaining: musicManager.queue.queue.length
        }),
        user: interaction.user,
        locale: t.locale
      });

      return interaction.reply({
        embeds: [embed],
        flags: prefs.privateReplies ? MessageFlags.Ephemeral : undefined
      });
    }

    return interaction.reply({
      embeds: [createErrorEmbed({
        title: t('errTitle'),
        description: t('errInvalidPos', { pos, count: musicManager.queue.queue.length }),
        locale: t.locale
      })],
      flags: MessageFlags.Ephemeral
    });
  }
};
