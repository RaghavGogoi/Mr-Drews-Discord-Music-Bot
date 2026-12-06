/**
 * Master registry of world languages, Discord locale mappings, fuzzy lookup,
 * and Intl.DisplayNames fallback for universal all-language support.
 */

const DISCORD_LOCALES = [
  'id', 'en-US', 'en-GB', 'bg', 'zh-CN', 'zh-TW', 'hr', 'cs', 'da', 'nl',
  'fi', 'fr', 'de', 'el', 'hi', 'hu', 'it', 'ja', 'ko', 'lt', 'no', 'pl',
  'pt-BR', 'ro', 'ru', 'es-ES', 'es-419', 'sv-SE', 'th', 'tr', 'uk', 'vi'
];

// Comprehensive world language catalog (140+ languages)
const ALL_LANGUAGES = [
  // Major Global & All 32 Discord Locales
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇺🇸', popular: true, aliases: ['en-us', 'en-gb', 'eng', 'english'] },
  { code: 'es', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸', popular: true, aliases: ['es-es', 'es-419', 'spa', 'espanol', 'castellano'] },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳', popular: true, aliases: ['hin', 'hindi'] },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦', popular: true, rtl: true, aliases: ['ara', 'arabic'] },
  { code: 'fr', name: 'French', nativeName: 'Français', flag: '🇫🇷', popular: true, aliases: ['fra', 'fre', 'francais', 'french'] },
  { code: 'de', name: 'German', nativeName: 'Deutsch', flag: '🇩🇪', popular: true, aliases: ['deu', 'ger', 'deutsch', 'german'] },
  { code: 'pt-BR', name: 'Portuguese (Brazil)', nativeName: 'Português (Brasil)', flag: '🇧🇷', popular: true, aliases: ['pt', 'pt-pt', 'por', 'portuguese', 'portugues'] },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺', popular: true, aliases: ['rus', 'russian'] },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵', popular: true, aliases: ['jp', 'jpn', 'japanese', 'nihongo'] },
  { code: 'ko', name: 'Korean', nativeName: '한국어', flag: '🇰🇷', popular: true, aliases: ['kr', 'kor', 'korean'] },
  { code: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '简体中文', flag: '🇨🇳', popular: true, aliases: ['zh', 'zh-hans', 'cn', 'chinese', 'mandarin'] },
  { code: 'zh-TW', name: 'Chinese (Traditional)', nativeName: '繁體中文', flag: '🇹🇼', popular: true, aliases: ['zh-hant', 'zh-hk', 'tw', 'traditional chinese'] },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', flag: '🇧🇩', popular: true, aliases: ['ben', 'bangla', 'bengali'] },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', flag: '🇵🇰', popular: true, rtl: true, aliases: ['urd', 'urdu'] },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', flag: '🇮🇩', popular: true, aliases: ['in', 'ind', 'indonesian'] },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', flag: '🇹🇷', popular: true, aliases: ['tur', 'turkce', 'turkish'] },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', flag: '🇮🇹', popular: true, aliases: ['ita', 'italiano', 'italian'] },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', flag: '🇻🇳', popular: true, aliases: ['vie', 'tieng viet', 'vietnamese'] },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', flag: '🇹🇭', popular: true, aliases: ['tha', 'thai'] },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', flag: '🇵🇱', popular: true, aliases: ['pol', 'polski', 'polish'] },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', flag: '🇳🇱', popular: true, aliases: ['nld', 'dut', 'nederlands', 'dutch'] },
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська', flag: '🇺🇦', popular: true, aliases: ['ukr', 'ukrainian'] },
  { code: 'tl', name: 'Filipino / Tagalog', nativeName: 'Filipino', flag: '🇵🇭', popular: true, aliases: ['fil', 'tagalog', 'filipino'] },

  // Remaining Discord Official Locales & Widely Spoken Languages
  { code: 'fa', name: 'Persian', nativeName: 'فارسی', flag: '🇮🇷', rtl: true, aliases: ['farsi', 'fas', 'per', 'persian'] },
  { code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', flag: '🇲🇾', aliases: ['msa', 'may', 'malay', 'melayu'] },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳', aliases: ['tam', 'tamil'] },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳', aliases: ['tel', 'telugu'] },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', flag: '🇮🇳', aliases: ['mar', 'marathi'] },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', flag: '🇮🇳', aliases: ['guj', 'gujarati'] },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', flag: '🇮🇳', aliases: ['pan', 'punjabi'] },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', flag: '🇮🇳', aliases: ['kan', 'kannada'] },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', flag: '🇮🇳', aliases: ['mal', 'malayalam'] },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', flag: '🇳🇵', aliases: ['nep', 'nepali'] },
  { code: 'si', name: 'Sinhala', nativeName: 'සිංහල', flag: '🇱🇰', aliases: ['sin', 'sinhala', 'sinhalese'] },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', flag: '🇰🇪', aliases: ['swa', 'kiswahili', 'swahili'] },
  { code: 'he', name: 'Hebrew', nativeName: 'עברית', flag: '🇮🇱', rtl: true, aliases: ['iw', 'heb', 'hebrew'] },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά', flag: '🇬🇷', aliases: ['ell', 'gre', 'greek'] },
  { code: 'cs', name: 'Czech', nativeName: 'Čeština', flag: '🇨🇿', aliases: ['ces', 'cze', 'czech'] },
  { code: 'da', name: 'Danish', nativeName: 'Dansk', flag: '🇩🇰', aliases: ['dan', 'dansk', 'danish'] },
  { code: 'sv-SE', name: 'Swedish', nativeName: 'Svenska', flag: '🇸🇪', aliases: ['sv', 'swe', 'svenska', 'swedish'] },
  { code: 'no', name: 'Norwegian', nativeName: 'Norsk', flag: '🇳🇴', aliases: ['nb', 'nn', 'nor', 'norsk', 'norwegian'] },
  { code: 'fi', name: 'Finnish', nativeName: 'Suomi', flag: '🇫🇮', aliases: ['fin', 'suomi', 'finnish'] },
  { code: 'ro', name: 'Romanian', nativeName: 'Română', flag: '🇷🇴', aliases: ['ron', 'rum', 'romanian'] },
  { code: 'hu', name: 'Hungarian', nativeName: 'Magyar', flag: '🇭🇺', aliases: ['hun', 'magyar', 'hungarian'] },
  { code: 'bg', name: 'Bulgarian', nativeName: 'Български', flag: '🇧🇬', aliases: ['bul', 'bulgarian'] },
  { code: 'hr', name: 'Croatian', nativeName: 'Hrvatski', flag: '🇭🇷', aliases: ['hrv', 'croatian'] },
  { code: 'lt', name: 'Lithuanian', nativeName: 'Lietuvių', flag: '🇱🇹', aliases: ['lit', 'lithuanian'] },

  // Additional European, Asian, African & Global Languages
  { code: 'sr', name: 'Serbian', nativeName: 'Српски', flag: '🇷🇸', aliases: ['srp', 'serbian'] },
  { code: 'sk', name: 'Slovak', nativeName: 'Slovenčina', flag: '🇸🇰', aliases: ['slk', 'slo', 'slovak'] },
  { code: 'sl', name: 'Slovenian', nativeName: 'Slovenščina', flag: '🇸🇮', aliases: ['slv', 'slovenian'] },
  { code: 'et', name: 'Estonian', nativeName: 'Eesti', flag: '🇪🇪', aliases: ['est', 'estonian'] },
  { code: 'lv', name: 'Latvian', nativeName: 'Latviešu', flag: '🇱🇻', aliases: ['lav', 'latvian'] },
  { code: 'ca', name: 'Catalan', nativeName: 'Català', flag: '🌐', aliases: ['cat', 'catalan'] },
  { code: 'af', name: 'Afrikaans', nativeName: 'Afrikaans', flag: '🇿🇦', aliases: ['afr', 'afrikaans'] },
  { code: 'sq', name: 'Albanian', nativeName: 'Shqip', flag: '🇦🇱', aliases: ['sqi', 'alb', 'albanian'] },
  { code: 'am', name: 'Amharic', nativeName: 'አማርኛ', flag: '🇪🇹', aliases: ['amh', 'amharic'] },
  { code: 'hy', name: 'Armenian', nativeName: 'Հայերեն', flag: '🇦🇲', aliases: ['hye', 'arm', 'armenian'] },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', flag: '🇮🇳', aliases: ['asm', 'assamese'] },
  { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycan', flag: '🇦🇿', aliases: ['aze', 'azerbaijani'] },
  { code: 'eu', name: 'Basque', nativeName: 'Euskara', flag: '🌐', aliases: ['eus', 'baq', 'basque'] },
  { code: 'be', name: 'Belarusian', nativeName: 'Беларуская', flag: '🇧🇾', aliases: ['bel', 'belarusian'] },
  { code: 'bs', name: 'Bosnian', nativeName: 'Bosanski', flag: '🇧🇦', aliases: ['bos', 'bosnian'] },
  { code: 'my', name: 'Burmese', nativeName: 'မြန်မာ', flag: '🇲🇲', aliases: ['mya', 'bur', 'burmese', 'myanmar'] },
  { code: 'ceb', name: 'Cebuano', nativeName: 'Cebuano', flag: '🇵🇭', aliases: ['cebuano'] },
  { code: 'ny', name: 'Chichewa', nativeName: 'Chichewa', flag: '🇲🇼', aliases: ['nya', 'chichewa'] },
  { code: 'co', name: 'Corsican', nativeName: 'Corsu', flag: '🌐', aliases: ['cos', 'corsican'] },
  { code: 'eo', name: 'Esperanto', nativeName: 'Esperanto', flag: '🌐', aliases: ['epo', 'esperanto'] },
  { code: 'fy', name: 'Frisian', nativeName: 'Frysk', flag: '🌐', aliases: ['fry', 'frisian'] },
  { code: 'gl', name: 'Galician', nativeName: 'Galego', flag: '🌐', aliases: ['glg', 'galician'] },
  { code: 'ka', name: 'Georgian', nativeName: 'ქართული', flag: '🇬🇪', aliases: ['kat', 'geo', 'georgian'] },
  { code: 'ht', name: 'Haitian Creole', nativeName: 'Kreyòl Ayisyen', flag: '🇭🇹', aliases: ['hat', 'haitian'] },
  { code: 'ha', name: 'Hausa', nativeName: 'Hausa', flag: '🇳🇬', aliases: ['hau', 'hausa'] },
  { code: 'haw', name: 'Hawaiian', nativeName: 'ʻŌlelo Hawaiʻi', flag: '🇺🇸', aliases: ['hawaiian'] },
  { code: 'is', name: 'Icelandic', nativeName: 'Íslenska', flag: '🇮🇸', aliases: ['isl', 'ice', 'icelandic'] },
  { code: 'ig', name: 'Igbo', nativeName: 'Igbo', flag: '🇳🇬', aliases: ['ibo', 'igbo'] },
  { code: 'ga', name: 'Irish', nativeName: 'Gaeilge', flag: '🇮🇪', aliases: ['gle', 'irish'] },
  { code: 'jw', name: 'Javanese', nativeName: 'Basa Jawa', flag: '🇮🇩', aliases: ['jv', 'jav', 'javanese'] },
  { code: 'kk', name: 'Kazakh', nativeName: 'Қазақша', flag: '🇰🇿', aliases: ['kaz', 'kazakh'] },
  { code: 'km', name: 'Khmer', nativeName: 'ខ្មែរ', flag: '🇰🇭', aliases: ['khm', 'khmer', 'cambodian'] },
  { code: 'rw', name: 'Kinyarwanda', nativeName: 'Ikinyarwanda', flag: '🇷🇼', aliases: ['kin', 'kinyarwanda'] },
  { code: 'ku', name: 'Kurdish', nativeName: 'Kurdî', flag: '🌐', aliases: ['kur', 'kurdish'] },
  { code: 'ky', name: 'Kyrgyz', nativeName: 'Кыргызча', flag: '🇰🇬', aliases: ['kir', 'kyrgyz'] },
  { code: 'lo', name: 'Lao', nativeName: 'ລາວ', flag: '🇱🇦', aliases: ['lao'] },
  { code: 'la', name: 'Latin', nativeName: 'Latina', flag: '🌐', aliases: ['lat', 'latin'] },
  { code: 'lb', name: 'Luxembourgish', nativeName: 'Lëtzebuergesch', flag: '🇱🇺', aliases: ['ltz', 'luxembourgish'] },
  { code: 'mk', name: 'Macedonian', nativeName: 'Македонски', flag: '🇲🇰', aliases: ['mkd', 'mac', 'macedonian'] },
  { code: 'mg', name: 'Malagasy', nativeName: 'Malagasy', flag: '🇲🇬', aliases: ['mlg', 'malagasy'] },
  { code: 'mt', name: 'Maltese', nativeName: 'Malti', flag: '🇲🇹', aliases: ['mlt', 'maltese'] },
  { code: 'mi', name: 'Maori', nativeName: 'Te Reo Māori', flag: '🇳🇿', aliases: ['mri', 'mao', 'maori'] },
  { code: 'mn', name: 'Mongolian', nativeName: 'Монгол', flag: '🇲🇳', aliases: ['mon', 'mongolian'] },
  { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', flag: '🇮🇳', aliases: ['ori', 'odia', 'oriya'] },
  { code: 'ps', name: 'Pashto', nativeName: 'پښتو', flag: '🇦🇫', rtl: true, aliases: ['pus', 'pashto'] },
  { code: 'sm', name: 'Samoan', nativeName: 'Gagana Samoa', flag: '🇼🇸', aliases: ['smo', 'samoan'] },
  { code: 'gd', name: 'Scots Gaelic', nativeName: 'Gàidhlig', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', aliases: ['gla', 'gaelic', 'scots gaelic'] },
  { code: 'st', name: 'Sesotho', nativeName: 'Sesotho', flag: '🇱🇸', aliases: ['sot', 'sesotho'] },
  { code: 'sn', name: 'Shona', nativeName: 'chiShona', flag: '🇿🇼', aliases: ['sna', 'shona'] },
  { code: 'sd', name: 'Sindhi', nativeName: 'سنڌي', flag: '🇵🇰', rtl: true, aliases: ['snd', 'sindhi'] },
  { code: 'so', name: 'Somali', nativeName: 'Soomaali', flag: '🇸🇴', aliases: ['som', 'somali'] },
  { code: 'su', name: 'Sundanese', nativeName: 'Basa Sunda', flag: '🇮🇩', aliases: ['sun', 'sundanese'] },
  { code: 'tg', name: 'Tajik', nativeName: 'Тоҷикӣ', flag: '🇹🇯', aliases: ['tgk', 'tajik'] },
  { code: 'tt', name: 'Tatar', nativeName: 'Татарча', flag: '🌐', aliases: ['tat', 'tatar'] },
  { code: 'tk', name: 'Turkmen', nativeName: 'Türkmençe', flag: '🇹🇲', aliases: ['tuk', 'turkmen'] },
  { code: 'ug', name: 'Uyghur', nativeName: 'ئۇيغۇرچە', flag: '🌐', rtl: true, aliases: ['uig', 'uyghur'] },
  { code: 'uz', name: 'Uzbek', nativeName: 'Oʻzbekcha', flag: '🇺🇿', aliases: ['uzb', 'uzbek'] },
  { code: 'cy', name: 'Welsh', nativeName: 'Cymraeg', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', aliases: ['cym', 'wel', 'welsh'] },
  { code: 'xh', name: 'Xhosa', nativeName: 'isiXhosa', flag: '🇿🇦', aliases: ['xho', 'xhosa'] },
  { code: 'yi', name: 'Yiddish', nativeName: 'ייִדיש', flag: '🌐', rtl: true, aliases: ['yid', 'yiddish'] },
  { code: 'yo', name: 'Yoruba', nativeName: 'Yorùbá', flag: '🇳🇬', aliases: ['yor', 'yoruba'] },
  { code: 'zu', name: 'Zulu', nativeName: 'isiZulu', flag: '🇿🇦', aliases: ['zul', 'zulu'] },
  { code: 'ak', name: 'Akan / Twi', nativeName: 'Akan', flag: '🇬🇭', aliases: ['aka', 'tw', 'twi', 'akan'] },
  { code: 'ay', name: 'Aymara', nativeName: 'Aymar aru', flag: '🇧🇴', aliases: ['aym', 'aymara'] },
  { code: 'bm', name: 'Bambara', nativeName: 'Bamanankan', flag: '🇲🇱', aliases: ['bam', 'bambara'] },
  { code: 'bho', name: 'Bhojpuri', nativeName: 'भोजपुरी', flag: '🇮🇳', aliases: ['bhojpuri'] },
  { code: 'dv', name: 'Dhivehi', nativeName: 'ދިވެހި', flag: '🇲🇻', rtl: true, aliases: ['div', 'dhivehi'] },
  { code: 'doi', name: 'Dogri', nativeName: 'डोगरी', flag: '🇮🇳', aliases: ['dogri'] },
  { code: 'ee', name: 'Ewe', nativeName: 'Eʋegbe', flag: '🇬🇭', aliases: ['ewe'] },
  { code: 'gn', name: 'Guarani', nativeName: 'Avañeʼẽ', flag: '🇵🇾', aliases: ['grn', 'guarani'] },
  { code: 'ilo', name: 'Ilocano', nativeName: 'Ilokano', flag: '🇵🇭', aliases: ['ilocano'] },
  { code: 'kri', name: 'Krio', nativeName: 'Krio', flag: '🇸🇱', aliases: ['krio'] },
  { code: 'ckb', name: 'Kurdish (Sorani)', nativeName: 'کوردی', flag: '🌐', rtl: true, aliases: ['sorani'] },
  { code: 'ln', name: 'Lingala', nativeName: 'Lingála', flag: '🇨🇩', aliases: ['lin', 'lingala'] },
  { code: 'lg', name: 'Luganda', nativeName: 'Luganda', flag: '🇺🇬', aliases: ['lug', 'luganda'] },
  { code: 'mai', name: 'Maithili', nativeName: 'मैथिली', flag: '🇮🇳', aliases: ['maithili'] },
  { code: 'mni-Mtei', name: 'Manipuri (Meitei)', nativeName: 'ꯃꯩꯇꯩꯂꯣꯟ', flag: '🇮🇳', aliases: ['manipuri', 'meitei'] },
  { code: 'lus', name: 'Mizo', nativeName: 'Mizo ṭawng', flag: '🇮🇳', aliases: ['mizo'] },
  { code: 'nso', name: 'Sepedi', nativeName: 'Sepedi', flag: '🇿🇦', aliases: ['sepedi'] },
  { code: 'om', name: 'Oromo', nativeName: 'Afaan Oromoo', flag: '🇪🇹', aliases: ['orm', 'oromo'] },
  { code: 'qu', name: 'Quechua', nativeName: 'Runasimi', flag: '🇵🇪', aliases: ['que', 'quechua'] },
  { code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्', flag: '🇮🇳', aliases: ['san', 'sanskrit'] },
  { code: 'ti', name: 'Tigrinya', nativeName: 'ትግርኛ', flag: '🇪🇷', aliases: ['tir', 'tigrinya'] },
  { code: 'ts', name: 'Tsonga', nativeName: 'Xitsonga', flag: '🇿🇦', aliases: ['tso', 'tsonga'] },
  { code: 'lg', name: 'Ganda', nativeName: 'Luganda', flag: '🇺🇬', aliases: [] }
];

// Deduplicate catalog by canonical code
const LANGUAGE_MAP = new Map();
for (const lang of ALL_LANGUAGES) {
  const key = lang.code.toLowerCase();
  if (!LANGUAGE_MAP.has(key)) {
    LANGUAGE_MAP.set(key, lang);
  }
}

const POPULAR_LANGUAGES = ALL_LANGUAGES.filter((l) => l.popular);

// Mapping from regional tags / Discord locales to canonical pack code
const PACK_CODE_ALIASES = {
  'en-us': 'en',
  'en-gb': 'en',
  'en-au': 'en',
  'en-ca': 'en',
  'es-es': 'es',
  'es-419': 'es',
  'es-mx': 'es',
  'es-ar': 'es',
  'pt': 'pt-BR',
  'pt-pt': 'pt-BR',
  'pt-br': 'pt-BR',
  'zh': 'zh-CN',
  'zh-hans': 'zh-CN',
  'zh-sg': 'zh-CN',
  'zh-cn': 'zh-CN',
  'zh-hant': 'zh-TW',
  'zh-hk': 'zh-TW',
  'zh-mo': 'zh-TW',
  'zh-tw': 'zh-TW',
  'nb': 'no',
  'nb-no': 'no',
  'nn': 'no',
  'nn-no': 'no',
  'sv': 'sv-SE',
  'sv-se': 'sv-SE',
  'fil': 'tl',
  'iw': 'he',
  'in': 'id',
  'jv': 'jw'
};

/**
 * Normalizes a language tag into its canonical locale pack code.
 * @param {string} [code]
 * @returns {string}
 */
function normalizePackCode(code) {
  if (!code || typeof code !== 'string') return 'en';
  const cleaned = code.trim().replace(/_/g, '-');
  const lower = cleaned.toLowerCase();

  if (PACK_CODE_ALIASES[lower]) return PACK_CODE_ALIASES[lower];

  const exact = LANGUAGE_MAP.get(lower);
  if (exact) return exact.code;

  // Try base language subtag (e.g. 'fr-CA' -> 'fr')
  if (lower.includes('-')) {
    const base = lower.split('-')[0];
    if (PACK_CODE_ALIASES[base]) return PACK_CODE_ALIASES[base];
    const baseEntry = LANGUAGE_MAP.get(base);
    if (baseEntry) return baseEntry.code;
    return base;
  }

  return cleaned;
}

/**
 * Resolves any user-supplied language input (code, English name, native name, alias, or 'auto')
 * into a structured language descriptor, or null if unrecognized.
 *
 * @param {string} rawInput
 * @returns {{ code: string, name: string, nativeName: string, flag: string, isAuto?: boolean }|null}
 */
function resolveLanguageInput(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  if (['auto', 'default', 'discord', 'reset', 'automatic'].includes(lower)) {
    return {
      code: 'auto',
      name: 'Auto (Follow Discord)',
      nativeName: 'Auto',
      flag: '🌐',
      isAuto: true
    };
  }

  // 1. Direct code or alias match in catalog
  if (LANGUAGE_MAP.has(lower)) {
    return LANGUAGE_MAP.get(lower);
  }
  if (PACK_CODE_ALIASES[lower]) {
    const mapped = PACK_CODE_ALIASES[lower].toLowerCase();
    if (LANGUAGE_MAP.has(mapped)) return LANGUAGE_MAP.get(mapped);
  }

  // 2. Exact match on name, nativeName, or alias
  for (const lang of LANGUAGE_MAP.values()) {
    if (
      lang.name.toLowerCase() === lower ||
      lang.nativeName.toLowerCase() === lower ||
      lang.aliases.some((a) => a.toLowerCase() === lower)
    ) {
      return lang;
    }
  }

  // 3. Prefix / substring match across catalog
  for (const lang of LANGUAGE_MAP.values()) {
    if (
      lang.name.toLowerCase().startsWith(lower) ||
      lang.nativeName.toLowerCase().startsWith(lower) ||
      lang.aliases.some((a) => a.toLowerCase().startsWith(lower))
    ) {
      return lang;
    }
  }

  for (const lang of LANGUAGE_MAP.values()) {
    if (
      lang.name.toLowerCase().includes(lower) ||
      lang.nativeName.toLowerCase().includes(lower)
    ) {
      return lang;
    }
  }

  // 4. Universal BCP-47 / ISO-639 validation via Node Intl APIs (supports any unlisted world language code)
  try {
    const normalizedTag = trimmed.replace(/_/g, '-');
    const canonical = Intl.getCanonicalLocales(normalizedTag)[0];
    if (canonical && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(canonical)) {
      const enNames = new Intl.DisplayNames(['en'], { type: 'language' });
      const resolvedName = enNames.of(canonical);
      if (resolvedName && resolvedName.toLowerCase() !== canonical.toLowerCase()) {
        let nativeName = resolvedName;
        try {
          const nativeNames = new Intl.DisplayNames([canonical], { type: 'language' });
          nativeName = nativeNames.of(canonical) || resolvedName;
        } catch (_) {}
        return {
          code: canonical,
          name: resolvedName,
          nativeName,
          flag: '🌐'
        };
      }
    }
  } catch (_) {}

  return null;
}

/**
 * Gets human-readable language label for UI display.
 * @param {string} code
 * @returns {{ code: string, name: string, nativeName: string, flag: string }}
 */
function getLanguageInfo(code) {
  if (!code || code === 'auto') {
    return { code: 'auto', name: 'Auto (Follow Discord)', nativeName: 'Auto', flag: '🌐' };
  }
  const resolved = resolveLanguageInput(code);
  if (resolved) return resolved;

  const packCode = normalizePackCode(code);
  const fromPack = LANGUAGE_MAP.get(packCode.toLowerCase());
  if (fromPack) return fromPack;

  return { code, name: code, nativeName: code, flag: '🌐' };
}

/**
 * Formats a clean label for autocomplete / dropdowns.
 * @param {object} lang
 * @returns {string}
 */
function formatLanguageLabel(lang) {
  const sameName = lang.name.toLowerCase() === lang.nativeName.toLowerCase();
  const base = sameName
    ? `${lang.flag || '🌐'} ${lang.name} (${lang.code})`
    : `${lang.flag || '🌐'} ${lang.name} — ${lang.nativeName} (${lang.code})`;
  return base.slice(0, 100);
}

/**
 * Generates up to 25 autocomplete choices for `/language`.
 * @param {string} [rawQuery='']
 * @param {string} [autoLabel='Auto (Follow Discord)']
 * @returns {Array<{ name: string, value: string }>}
 */
function getLanguageAutocompleteChoices(rawQuery = '', autoLabel = 'Auto (Follow Discord)') {
  const query = String(rawQuery || '').trim().toLowerCase();
  const autoChoice = {
    name: `🌐 ${autoLabel}`.slice(0, 100),
    value: 'auto'
  };

  if (!query) {
    return [
      autoChoice,
      ...POPULAR_LANGUAGES.slice(0, 24).map((l) => ({
        name: formatLanguageLabel(l),
        value: l.code
      }))
    ];
  }

  const results = [];
  if (
    'auto'.includes(query) ||
    'default'.includes(query) ||
    'discord'.includes(query) ||
    autoLabel.toLowerCase().includes(query)
  ) {
    results.push(autoChoice);
  }

  const starts = [];
  const contains = [];

  for (const lang of LANGUAGE_MAP.values()) {
    const code = lang.code.toLowerCase();
    const name = lang.name.toLowerCase();
    const native = lang.nativeName.toLowerCase();
    const aliases = lang.aliases.map((a) => a.toLowerCase());

    if (
      code === query ||
      name.startsWith(query) ||
      native.startsWith(query) ||
      code.startsWith(query) ||
      aliases.some((a) => a.startsWith(query))
    ) {
      starts.push(lang);
    } else if (
      name.includes(query) ||
      native.includes(query) ||
      code.includes(query) ||
      aliases.some((a) => a.includes(query))
    ) {
      contains.push(lang);
    }
  }

  for (const lang of [...starts, ...contains]) {
    if (results.length >= 25) break;
    if (!results.some((r) => r.value === lang.code)) {
      results.push({
        name: formatLanguageLabel(lang),
        value: lang.code
      });
    }
  }

  // If user typed a valid custom BCP-47 tag not in catalog, still surface it
  if (results.length === 0) {
    const custom = resolveLanguageInput(rawQuery);
    if (custom) {
      results.push({
        name: formatLanguageLabel(custom),
        value: custom.code
      });
    }
  }

  return results.slice(0, 25);
}

module.exports = {
  DISCORD_LOCALES,
  ALL_LANGUAGES: Array.from(LANGUAGE_MAP.values()),
  POPULAR_LANGUAGES,
  normalizePackCode,
  resolveLanguageInput,
  getLanguageInfo,
  formatLanguageLabel,
  getLanguageAutocompleteChoices
};
