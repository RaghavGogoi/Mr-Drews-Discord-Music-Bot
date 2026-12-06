const { PermissionsBitField } = require('discord.js');
const { getUserTranslator } = require('../i18n');

/**
 * Discovers and validates the voice channel context for a user.
 * Supports commands executed in both Guilds and Direct Messages (DM)!
 * Localizes any error messages into the user's preferred language.
 *
 * @param {import('discord.js').Client} client
 * @param {import('discord.js').CommandInteraction|import('discord.js').MessageComponentInteraction} interaction
 * @returns {Promise<{ guild: import('discord.js').Guild|null, channel: import('discord.js').VoiceBasedChannel|null, member: import('discord.js').GuildMember|null, isDM: boolean, error: string|null }>}
 */
async function getVoiceContext(client, interaction) {
  const userId = interaction.user.id;
  const t = getUserTranslator(userId, interaction.locale);

  // Case A: Command used directly inside a Guild
  if (interaction.guildId) {
    const guild = interaction.guild;
    let member = interaction.member;

    if (!member || !member.voice) {
      member = await guild.members.fetch(userId).catch(() => null);
    }

    if (!member || !member.voice?.channel) {
      return {
        guild,
        channel: null,
        member,
        isDM: false,
        error: t('errNotInVoice')
      };
    }

    const channel = member.voice.channel;
    const botMember = guild.members.me || (await guild.members.fetchMe().catch(() => null));
    const perms = channel.permissionsFor(botMember);

    if (!perms?.has(PermissionsBitField.Flags.ViewChannel)) {
      return { guild, channel: null, member, isDM: false, error: t('errNoViewPerm', { channel: channel.name }) };
    }
    if (!perms?.has(PermissionsBitField.Flags.Connect)) {
      return { guild, channel: null, member, isDM: false, error: t('errNoConnectPerm', { channel: channel.name }) };
    }
    if (!perms?.has(PermissionsBitField.Flags.Speak)) {
      return { guild, channel: null, member, isDM: false, error: t('errNoSpeakPerm', { channel: channel.name }) };
    }
    if (channel.userLimit && channel.members.size >= channel.userLimit && !perms.has(PermissionsBitField.Flags.MoveMembers)) {
      if (!channel.members.has(botMember.id)) {
        return { guild, channel: null, member, isDM: false, error: t('errChannelFull', { channel: channel.name }) };
      }
    }

    return { guild, channel, member, isDM: false, error: null };
  }

  // Case B: Command executed in Direct Message (DM)
  const guilds = Array.from(client.guilds.cache.values());
  let targetMatch = null;

  for (const g of guilds) {
    let m = g.members.cache.get(userId);
    if (!m) {
      m = await g.members.fetch(userId).catch(() => null);
    }

    if (m?.voice?.channel) {
      targetMatch = { guild: g, channel: m.voice.channel, member: m };
      break;
    }
  }

  if (!targetMatch) {
    return {
      guild: null,
      channel: null,
      member: null,
      isDM: true,
      error: t('errDmNoVoice')
    };
  }

  const { guild, channel, member } = targetMatch;
  const botMember = guild.members.me || (await guild.members.fetchMe().catch(() => null));
  const perms = channel.permissionsFor(botMember);

  if (!perms?.has(PermissionsBitField.Flags.Connect)) {
    return {
      guild,
      channel: null,
      member,
      isDM: true,
      error: t('errDmNoConnect', { guild: guild.name, channel: channel.name })
    };
  }
  if (!perms?.has(PermissionsBitField.Flags.Speak)) {
    return {
      guild,
      channel: null,
      member,
      isDM: true,
      error: t('errDmNoSpeak', { guild: guild.name, channel: channel.name })
    };
  }

  return { guild, channel, member, isDM: true, error: null };
}

module.exports = { getVoiceContext };
