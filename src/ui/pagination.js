const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType
} = require('discord.js');
const { t } = require('../i18n');

/**
 * Extracts the target page number from a pagination button custom_id.
 * @param {string} customId
 * @returns {number}
 */
function extractPageFromCustomId(customId) {
  if (!customId) return 1;
  const parts = customId.split('_');
  const lastPart = parts[parts.length - 1];
  const page = parseInt(lastPart, 10);
  return isNaN(page) ? 1 : page;
}

/**
 * Builds a compact, clean 5-button pagination row that fits effortlessly on mobile & desktop
 * in every language: [⏮️] [◀️] [📄 1 / 3] [▶️] [⏭️]
 *
 * @param {object} options
 * @param {number} options.currentPage
 * @param {number} options.totalPages
 * @param {string} options.prefix
 * @param {boolean} [options.disabled=false]
 * @param {string} [options.locale='en']
 * @returns {ActionRowBuilder<ButtonBuilder>}
 */
function buildPaginationButtons({
  currentPage,
  totalPages,
  prefix = 'page_',
  disabled = false,
  locale = 'en'
}) {
  const safeTotal = Math.max(1, totalPages || 1);
  const page = Math.max(1, Math.min(currentPage || 1, safeTotal));
  const isFirst = page <= 1;
  const isLast = page >= safeTotal;

  const prevTarget = Math.max(1, page - 1);
  const nextTarget = Math.min(safeTotal, page + 1);
  const indicatorLabel = t(locale, 'btnPageIndicator', { page, total: safeTotal }).slice(0, 80);

  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${prefix}first_1`)
      .setEmoji('⏮️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled || isFirst),

    new ButtonBuilder()
      .setCustomId(`${prefix}prev_${prevTarget}`)
      .setEmoji('◀️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled || isFirst),

    new ButtonBuilder()
      .setCustomId(`${prefix}indicator`)
      .setLabel(indicatorLabel)
      .setEmoji('📄')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(true),

    new ButtonBuilder()
      .setCustomId(`${prefix}next_${nextTarget}`)
      .setEmoji('▶️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled || isLast),

    new ButtonBuilder()
      .setCustomId(`${prefix}last_${safeTotal}`)
      .setEmoji('⏭️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled || isLast)
  );
}

/**
 * Calculates pagination slice indexes and bounds metadata.
 */
function getPaginationMeta(totalItems, requestedPage = 1, itemsPerPage = 10) {
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const currentPage = Math.max(1, Math.min(requestedPage, totalPages));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
  const itemsOnPage = Math.max(0, endIndex - startIndex);

  return {
    totalPages,
    currentPage,
    startIndex,
    endIndex,
    itemsOnPage,
    hasPrev: currentPage > 1,
    hasNext: currentPage < totalPages
  };
}

/**
 * Interactive message collector paginator for commands that generate dynamic pages.
 */
async function paginateEmbed({
  interaction,
  pages,
  initialPage = 1,
  timeout = 120000,
  extraRows = [],
  prefix = 'dyn_page_',
  locale = 'en'
}) {
  const isFunction = typeof pages === 'function';
  const totalPages = isFunction ? pages.totalPages || 1 : pages.length;

  let currentPage = Math.max(1, Math.min(initialPage, totalPages));
  const getEmbed = (p) => (isFunction ? pages(p) : pages[p - 1]);

  const navRow = buildPaginationButtons({
    currentPage,
    totalPages,
    prefix,
    disabled: totalPages <= 1,
    locale
  });

  const components = totalPages > 1 ? [navRow, ...extraRows] : [...extraRows];

  let message;
  const payload = { embeds: [getEmbed(currentPage)], components };

  if (interaction.deferred || interaction.replied) {
    message = await interaction.editReply(payload);
  } else {
    message = await interaction.reply({ ...payload, fetchReply: true });
  }

  if (totalPages <= 1) return message;

  const collector = message.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: timeout,
    filter: (i) => i.user.id === interaction.user.id
  });

  collector.on('collect', async (i) => {
    if (!i.customId.startsWith(prefix)) return;

    if (i.customId.includes('indicator')) {
      return i.deferUpdate();
    }

    const nextPage = extractPageFromCustomId(i.customId);
    currentPage = Math.max(1, Math.min(nextPage, totalPages));

    const updatedRow = buildPaginationButtons({
      currentPage,
      totalPages,
      prefix,
      locale
    });

    await i.update({
      embeds: [getEmbed(currentPage)],
      components: [updatedRow, ...extraRows]
    }).catch(() => {});
  });

  collector.on('end', async () => {
    const disabledRow = buildPaginationButtons({
      currentPage,
      totalPages,
      prefix,
      disabled: true,
      locale
    });
    await message.edit({
      components: [disabledRow, ...extraRows]
    }).catch(() => {});
  });

  return message;
}

module.exports = {
  extractPageFromCustomId,
  buildPaginationButtons,
  getPaginationMeta,
  paginateEmbed
};
