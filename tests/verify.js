const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

function getAllJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...getAllJsFiles(full));
    } else if (entry.name.endsWith('.js')) {
      out.push(full);
    }
  }
  return out;
}

async function runTests() {
  let passed = 0;
  const check = (name, fn) => {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  };
  const checkAsync = async (name, fn) => {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  };

  console.log('\n=== 1. Syntax Check All Source Files ===');
  const allFiles = getAllJsFiles(SRC);
  for (const file of allFiles) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }
  passed++;
  console.log(`  [PASS] node --check passed on all ${allFiles.length} source files`);

  console.log('\n=== 2. i18n Packs, Placeholders & Discord Limits ===');
  const i18n = require('../src/i18n');
  const packsDir = path.join(SRC, 'i18n', 'packs');
  const packFiles = fs.readdirSync(packsDir).filter((f) => f.endsWith('.json'));
  const baseKeys = Object.keys(i18n.BASE_PACK);

  check(`All 32 Discord official locales map to built-in packs`, () => {
    assert.strictEqual(i18n.DISCORD_LOCALES.length, 32);
    for (const loc of i18n.DISCORD_LOCALES) {
      const resolved = i18n.resolvePack(loc);
      assert.strictEqual(resolved.source, 'builtin', `Discord locale ${loc} should resolve to a built-in pack`);
    }
  });

  check(`All ${packFiles.length} built-in packs have full key parity, placeholder parity, and valid Discord limits`, () => {
    const placeholderRegex = /\{[a-zA-Z0-9_]+\}/g;
    const modalFields = ['modalVolTitle', 'modalVolLabel', 'langModalTitle', 'langModalLabel'];
    const buttonFields = [
      'btnPrev', 'btnPause', 'btnResume', 'btnSkip', 'btnStop',
      'btnLoop', 'btnShuffle', 'btnQueue', 'btnHistory', 'btnVol',
      'btnRefresh', 'btnFirst', 'btnLast', 'btnClear', 'btnPageIndicator',
      'prefsBtnAnyLang', 'prefsBtnVol', 'prefsBtnLoop', 'prefsBtnPrivate', 'prefsBtnReset'
    ];
    const selectFields = [
      'helpCat1', 'helpCat1Desc', 'helpCat2', 'helpCat2Desc',
      'helpCat3', 'helpCat3Desc', 'helpCat4', 'helpCat4Desc'
    ];

    for (const file of packFiles) {
      const code = file.slice(0, -5);
      const pack = JSON.parse(fs.readFileSync(path.join(packsDir, file), 'utf8'));

      for (const key of baseKeys) {
        assert.strictEqual(typeof pack[key], 'string', `[${code}] Missing key "${key}"`);
        assert.ok(pack[key].trim().length > 0, `[${code}] Empty key "${key}"`);

        const expectedVars = (i18n.BASE_PACK[key].match(placeholderRegex) || []).sort();
        const actualVars = (pack[key].match(placeholderRegex) || []).sort();
        assert.deepStrictEqual(
          actualVars,
          expectedVars,
          `[${code}] Placeholder mismatch in "${key}": expected ${expectedVars.join(',')} got ${actualVars.join(',')}`
        );
      }

      for (const mf of modalFields) {
        assert.ok(pack[mf].length <= 45, `[${code}] Modal field "${mf}" exceeds 45 chars (${pack[mf].length}): "${pack[mf]}"`);
      }
      for (const bf of buttonFields) {
        assert.ok(pack[bf].length <= 80, `[${code}] Button field "${bf}" exceeds 80 chars (${pack[bf].length})`);
      }
      for (const sf of selectFields) {
        assert.ok(pack[sf].length <= 100, `[${code}] Select field "${sf}" exceeds 100 chars (${pack[sf].length})`);
      }
    }
  });

  console.log('\n=== 3. All-Language Resolution & Autocomplete ===');
  check('Resolves English names, native names, aliases, ISO codes, unlisted BCP-47 tags, and auto', () => {
    assert.strictEqual(i18n.resolveLanguageInput('auto')?.code, 'auto');
    assert.strictEqual(i18n.resolveLanguageInput('Hindi')?.code, 'hi');
    assert.strictEqual(i18n.resolveLanguageInput('हिन्दी')?.code, 'hi');
    assert.strictEqual(i18n.resolveLanguageInput('nihongo')?.code, 'ja');
    assert.strictEqual(i18n.resolveLanguageInput('mandarin')?.code, 'zh-CN');
    assert.strictEqual(i18n.resolveLanguageInput('farsi')?.code, 'fa');
    assert.strictEqual(i18n.resolveLanguageInput('tagalog')?.code, 'tl');
    assert.strictEqual(i18n.resolveLanguageInput('ar')?.code, 'ar');
    assert.strictEqual(i18n.resolveLanguageInput('sw')?.code, 'sw');
    assert.strictEqual(i18n.resolveLanguageInput('is')?.code, 'is');
    assert.strictEqual(i18n.resolveLanguageInput('zu')?.code, 'zu');
    assert.ok(i18n.resolveLanguageInput('nv')?.code === 'nv' || i18n.resolveLanguageInput('br')?.code === 'br');
    assert.strictEqual(i18n.resolveLanguageInput('notarealanguage123'), null);
  });

  check('Language autocomplete choices stay within Discord limits (<= 25 choices, <= 100 chars)', () => {
    for (const q of ['', 'a', 'hin', 'arab', 'auto', 'ja', 'sw']) {
      const choices = i18n.getLanguageAutocompleteChoices(q);
      assert.ok(choices.length >= 1 && choices.length <= 25);
      for (const c of choices) {
        assert.ok(c.name.length >= 1 && c.name.length <= 100);
        assert.ok(c.value.length >= 1 && c.value.length <= 100);
      }
    }
  });

  console.log('\n=== 4. Persistent User Preferences Across Simulated Offline/Online Restarts ===');
  const { UserPreferencesStore } = require('../src/services/userPreferences');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mrdrew-prefs-'));
  const prefsFile = path.join(tmpDir, 'user-preferences.json');

  await checkAsync('Saves preferences to disk and restores identically in a fresh store instance', async () => {
    const store1 = new UserPreferencesStore(prefsFile);
    await store1.updateAndSave('user_1', {
      language: 'hi',
      defaultVolume: 65,
      defaultLoop: 2,
      favoriteLofi: 'coffee',
      favoriteRadio: 'synthwave',
      privateReplies: true
    });
    store1.update('user_2', {
      language: 'ar',
      defaultVolume: 140,
      defaultLoop: 1
    });
    store1.flushSync();

    // Simulate bot offline -> online restart with brand new store instance
    const store2 = new UserPreferencesStore(prefsFile);
    const u1 = store2.get('user_1');
    const u2 = store2.get('user_2');
    assert.strictEqual(u1.language, 'hi');
    assert.strictEqual(u1.defaultVolume, 65);
    assert.strictEqual(u1.defaultLoop, 2);
    assert.strictEqual(u1.favoriteLofi, 'coffee');
    assert.strictEqual(u1.favoriteRadio, 'synthwave');
    assert.strictEqual(u1.privateReplies, true);

    assert.strictEqual(u2.language, 'ar');
    assert.strictEqual(u2.defaultVolume, 140);
    assert.strictEqual(u2.defaultLoop, 1);
    assert.strictEqual(store2.getEffectiveLanguage('user_1', 'en-US'), 'hi');
    assert.strictEqual(store2.getEffectiveLanguage('user_new', 'ja'), 'ja');
  });

  await checkAsync('Recovers safely from corrupted primary JSON using .bak backup', async () => {
    const storeA = new UserPreferencesStore(prefsFile);
    await storeA.updateAndSave('user_1', { defaultVolume: 85 });
    // Now .bak exists; corrupt primary file
    fs.writeFileSync(prefsFile, '{ invalid json', 'utf8');
    const storeRecovered = new UserPreferencesStore(prefsFile);
    assert.strictEqual(storeRecovered.get('user_1').language, 'hi');
  });

  await checkAsync('Reset restores defaults while preserving lastDiscordLocale', async () => {
    const storeR = new UserPreferencesStore(prefsFile);
    storeR.touchDiscordLocale('user_3', 'fr');
    await storeR.updateAndSave('user_3', { language: 'ko', defaultVolume: 50, privateReplies: true });
    await storeR.reset('user_3');
    const u3 = storeR.get('user_3');
    assert.strictEqual(u3.language, 'auto');
    assert.strictEqual(u3.defaultVolume, null);
    assert.strictEqual(u3.privateReplies, false);
    assert.strictEqual(u3.lastDiscordLocale, 'fr');
  });

  fs.rmSync(tmpDir, { recursive: true, force: true });

  console.log('\n=== 5. MusicManager User Defaults Integration ===');
  const { MusicManager } = require('../src/managers/musicManager');
  const { userPreferences } = require('../src/services/userPreferences');

  await checkAsync('MusicManager applies persisted user volume, loop, and language on idle session start', async () => {
    const testUid = '__verify_test_user__';
    const config = require('../src/config');
    const existedBefore = fs.existsSync(config.USER_PREFS_FILE);
    const bakExistedBefore = fs.existsSync(`${config.USER_PREFS_FILE}.bak`);
    const backup = userPreferences.users.has(testUid) ? userPreferences.get(testUid) : null;
    try {
      await userPreferences.updateAndSave(testUid, {
        language: 'ja',
        defaultVolume: 42,
        defaultLoop: 1
      });
      const fakeClient = { guilds: { cache: new Map() }, musicManagers: new Map() };
      const mm = new MusicManager(fakeClient, 'guild_test');
      mm.applyUserDefaults(testUid, 'en-US');

      assert.strictEqual(mm.volume, 42);
      assert.strictEqual(mm.queue.loopMode, 1);
      assert.strictEqual(mm.locale, 'ja');

      // Explicit session volume change shouldn't be overwritten while active
      mm.setVolume(125);
      assert.strictEqual(mm.sessionVolumeModified, true);
      mm.destroy();
    } finally {
      if (backup) {
        await userPreferences.updateAndSave(testUid, backup);
      } else {
        userPreferences.users.delete(testUid);
        userPreferences.flushSync();
        if (!existedBefore) {
          fs.rmSync(config.USER_PREFS_FILE, { force: true });
          if (!bakExistedBefore) fs.rmSync(`${config.USER_PREFS_FILE}.bak`, { force: true });
        }
      }
    }
  });

  console.log('\n=== 6. UI Embeds & Components Rendering Across Languages ===');
  const embeds = require('../src/ui/embeds');
  const components = require('../src/ui/components');
  const { QueueManager } = require('../src/managers/queueManager');

  check('All embeds and components render cleanly without leaks or limit overflows in 9 diverse languages', () => {
    const qm = new QueueManager();
    const fakeUser = {
      id: '123456789012345678',
      username: 'TestListener',
      displayAvatarURL: () => 'https://cdn-icons-png.flaticon.com/512/3844/3844724.png'
    };
    const track = {
      title: 'Midnight City Synthwave Mix (Extended Edition)',
      artist: 'M83',
      duration: 243,
      url: 'https://example.com/track',
      webpageUrl: 'https://example.com/track',
      source: 'YouTube',
      thumbnail: 'https://cdn-icons-png.flaticon.com/512/3844/3844724.png',
      requester: fakeUser
    };
    qm.current = track;
    qm.add({ ...track, title: 'Second Track In Queue' });
    qm.history.push({ ...track, title: 'Previous Track' });

    const testLocales = ['en', 'hi', 'ja', 'ar', 'es-ES', 'ru', 'ta', 'sw', 'xx-nonexistent'];
    for (const loc of testLocales) {
      const playerState = { isPaused: false, volume: 90, elapsedSeconds: 65, hasPrevious: true };
      const allEmbeds = [
        embeds.createNowPlayingEmbed(track, playerState, qm, 'Test Guild', 'Music VC', loc),
        embeds.createAddedToQueueEmbed(track, 2, qm, 120, loc),
        embeds.createPlaylistAddedEmbed('Chill Hits', 12, qm, fakeUser, track, track, loc),
        embeds.createQueueEmbed(qm, 1, loc),
        embeds.createHistoryEmbed(qm, 1, loc),
        embeds.createHelpEmbed(1, loc),
        embeds.createHelpEmbed(4, loc),
        embeds.createStationEmbed({
          stationName: 'Lofi Girl',
          genre: 'Chill',
          track,
          guildName: 'Test Guild',
          channelName: 'VC',
          requester: fakeUser,
          isLofi: true,
          locale: loc
        }),
        embeds.createLanguageEmbed({ currentCode: loc, effectiveCode: loc, locale: loc }),
        embeds.createPreferencesEmbed({
          prefs: {
            language: loc,
            defaultVolume: 85,
            defaultLoop: 1,
            favoriteLofi: 'coffee',
            favoriteRadio: 'synthwave',
            privateReplies: true
          },
          user: fakeUser,
          effectiveLanguage: loc,
          defaultVolumeConfig: 100,
          locale: loc
        }),
        embeds.createSuccessEmbed({ title: 'OK', description: 'Done', locale: loc }),
        embeds.createErrorEmbed({ title: 'Err', description: 'Fail', locale: loc })
      ];

      for (const eb of allEmbeds) {
        const json = eb.toJSON();
        assert.ok(!json.title || json.title.length <= 256);
        assert.ok(!json.description || json.description.length <= 4096);
        assert.ok(!json.fields || json.fields.length <= 25);
        const serialized = JSON.stringify(json);
        assert.ok(!serialized.includes('undefined'), `Embed in ${loc} contained "undefined": ${serialized}`);
        assert.ok(!/\{[a-zA-Z0-9_]+\}/.test(serialized), `Unresolved placeholder in ${loc}: ${serialized}`);
      }

      const rows = [
        ...components.createMusicControllerRows(playerState, 1, loc),
        ...components.createQueuePaginationRow(1, 3, 25, loc),
        ...components.createHistoryPaginationRow(1, 2, loc),
        ...components.createHelpPaginationComponents(1, 4, loc),
        ...components.createLanguagePickerComponents(loc, fakeUser.id, loc),
        ...components.createPreferencesComponents({
          language: loc,
          defaultVolume: 85,
          defaultLoop: 1,
          favoriteLofi: 'coffee',
          favoriteRadio: 'synthwave',
          privateReplies: true
        }, fakeUser.id, loc)
      ];

      for (const row of rows) {
        const rJson = row.toJSON();
        assert.ok(rJson.components.length >= 1 && rJson.components.length <= 5);
        for (const comp of rJson.components) {
          if (comp.label) assert.ok(comp.label.length <= 80, `[${loc}] Button label > 80: ${comp.label}`);
          if (comp.options) {
            assert.ok(comp.options.length <= 25);
            for (const o of comp.options) {
              assert.ok(o.label.length >= 1 && o.label.length <= 100);
              if (o.description) assert.ok(o.description.length <= 100);
            }
          }
        }
      }

      const modals = [
        components.createVolumeModal(100, loc),
        components.createLanguageModal(loc)
      ];
      for (const m of modals) {
        const mJson = m.toJSON();
        assert.ok(mJson.title.length >= 1 && mJson.title.length <= 45, `[${loc}] Modal title > 45: ${mJson.title}`);
        const input = mJson.components[0].components[0];
        assert.ok(input.label.length >= 1 && input.label.length <= 45, `[${loc}] Input label > 45: ${input.label}`);
      }
    }
  });

  console.log('\n=== 7. Slash Commands Serialization & Localization Limits ===');
  const commandsDir = path.join(SRC, 'commands');
  const cmdFiles = fs.readdirSync(commandsDir).filter((f) => f.endsWith('.js'));
  const validDiscordLocales = new Set(i18n.DISCORD_LOCALES);

  check(`All ${cmdFiles.length} slash commands serialize cleanly with valid Discord localizations`, () => {
    for (const file of cmdFiles) {
      const cmd = require(path.join(commandsDir, file));
      assert.ok(cmd.data && typeof cmd.execute === 'function', `${file} missing data/execute`);
      const json = cmd.data.toJSON();

      assert.ok(json.name && json.name.length <= 32);
      assert.ok(json.description && json.description.length <= 100, `${file} description > 100`);

      if (json.description_localizations) {
        for (const [loc, text] of Object.entries(json.description_localizations)) {
          assert.ok(validDiscordLocales.has(loc), `${file} has invalid Discord locale "${loc}"`);
          assert.ok(text.length >= 1 && text.length <= 100, `${file} [${loc}] desc length ${text.length} out of bounds`);
        }
      }

      for (const opt of (json.options || [])) {
        assert.ok(opt.description && opt.description.length <= 100, `${file}.${opt.name} desc > 100`);
        if (opt.description_localizations) {
          for (const [loc, text] of Object.entries(opt.description_localizations)) {
            assert.ok(validDiscordLocales.has(loc), `${file}.${opt.name} invalid locale "${loc}"`);
            assert.ok(text.length >= 1 && text.length <= 100, `${file}.${opt.name} [${loc}] desc > 100`);
          }
        }
        for (const ch of (opt.choices || [])) {
          assert.ok(ch.name && ch.name.length <= 100);
          if (ch.name_localizations) {
            for (const [loc, text] of Object.entries(ch.name_localizations)) {
              assert.ok(validDiscordLocales.has(loc), `${file}.${opt.name}.${ch.name} invalid locale "${loc}"`);
              assert.ok(text.length >= 1 && text.length <= 100);
            }
          }
        }
      }
    }
  });

  console.log('\n=== 8. Translator Isolation & Exact Music Metadata Preservation ===');
  const translator = require('../src/i18n/translator');

  check('protectTokens/restoreTokens keep track link placeholders atomic and handle $ sequences', () => {
    const sample = i18n.BASE_PACK.pausedDesc;
    const { masked, tokens } = translator.protectTokens(sample);
    assert.ok(tokens.some((tok) => tok === '**[{title}]({url})**'), 'Expected atomic track link token');
    const simulatedTranslation = masked.replace('__T0__', '__ T 0 __');
    const restored = translator.restoreTokens(simulatedTranslation, tokens);
    assert.ok(restored.includes('**[{title}]({url})**'));
    assert.ok(restored.includes('`{elapsed} / {total}`'));
    assert.strictEqual(translator.isSafeTranslatedTemplate(sample, restored, 'pausedDesc'), true);

    const dollarRestored = translator.restoreTokens('Val __T0__', ['$100 $$ $&']);
    assert.strictEqual(dollarRestored, 'Val $100 $$ $&');
  });

  check('isSafeTranslatedTemplate rejects corrupted placeholders, split track links, and leftover tokens', () => {
    const base = i18n.BASE_PACK.prevDesc;
    assert.strictEqual(translator.isSafeTranslatedTemplate(base, 'Playing [{title}]({url}) [{duration}]'), false);
    assert.strictEqual(translator.isSafeTranslatedTemplate(base, 'Playing [ {title} ] ( {url} ) [{duration}] — {artist}'), false);
    assert.strictEqual(translator.isSafeTranslatedTemplate(base, 'Playing [{title}]({url}) __T0__ [{duration}] — {artist}'), false);
    assert.strictEqual(translator.isSafeTranslatedTemplate(i18n.BASE_PACK.modalVolTitle, 'X'.repeat(50), 'modalVolTitle'), false);
  });

  check('Embeds & status messages preserve exact song titles, artists, brackets, symbols, and station details across all languages', () => {
    const trickyUser = {
      id: '987654321098765432',
      username: 'Listener$1',
      displayAvatarURL: () => 'https://cdn-icons-png.flaticon.com/512/3844/3844724.png'
    };

    const trickyTracks = [
      {
        title: 'YOASOBI - 夜に駆ける [Official Music Video] (4K) $100 {Remix}',
        artist: 'YOASOBI / Ayase [Official]',
        duration: 259,
        url: 'https://example.com/watch?v=test_(1)',
        webpageUrl: 'https://example.com/watch?v=test_(1)',
        source: 'Youtube',
        stationName: 'Lofi Girl - Beats to Relax/Study',
        bitrate: '320 kbps',
        requester: trickyUser
      },
      {
        title: 'Pause {npPlaying} $$ $& — तुम ही हो',
        artist: 'Arijit Singh',
        duration: 262,
        url: null,
        webpageUrl: null,
        source: 'Custom Upload',
        requester: trickyUser
      }
    ];

    const qm2 = new QueueManager();
    qm2.current = trickyTracks[0];
    qm2.add(trickyTracks[1]);
    qm2.history.push(trickyTracks[1]);

    for (const loc of ['en', 'hi', 'ja', 'ar', 'es-ES', 'ru', 'fr', 'de', 'ta']) {
      const t = i18n.getTranslator(loc);
      const np = embeds.createNowPlayingEmbed(
        trickyTracks[0],
        { isPaused: false, volume: 100, elapsedSeconds: 30, hasPrevious: true },
        qm2,
        'Guild',
        'Voice',
        loc
      ).toJSON();

      assert.strictEqual(np.title, trickyTracks[0].title);
      assert.strictEqual(np.url, trickyTracks[0].webpageUrl);
      assert.ok(np.description.includes(trickyTracks[0].artist));
      assert.ok(np.description.includes(trickyTracks[0].source));
      assert.ok(np.description.includes(trickyTracks[0].stationName));
      assert.ok(np.description.includes(trickyTracks[0].bitrate));
      assert.ok(np.description.includes('00:30') && np.description.includes('04:19'));

      const added = embeds.createAddedToQueueEmbed(trickyTracks[0], 1, qm2, 0, loc).toJSON();
      assert.strictEqual(added.title, trickyTracks[0].title);
      assert.ok(added.description.includes(trickyTracks[0].artist));
      assert.ok(added.description.includes('320 kbps'));

      const station = embeds.createStationEmbed({
        stationName: '24/7 Synthwave & Cyberpunk Chill',
        genre: 'Synthwave',
        track: trickyTracks[0],
        guildName: 'Guild',
        channelName: 'Voice',
        requester: trickyUser,
        isLofi: false,
        locale: loc
      }).toJSON();
      assert.ok(station.description.includes('YOASOBI - 夜に駆ける \\[Official Music Video\\] (4K) $100 {Remix}'));
      assert.ok(station.description.includes('https://example.com/watch?v=test_%281%29'));
      assert.ok(station.description.includes(trickyTracks[0].artist));

      const pausedWithUrl = embeds.renderTrackTemplate(t, 'pausedDesc', trickyTracks[0], {
        elapsed: '00:30',
        total: '04:19'
      });
      assert.ok(pausedWithUrl.includes('\\[Official Music Video\\]'));
      assert.ok(pausedWithUrl.includes('https://example.com/watch?v=test_%281%29'));

      const pausedNoUrl = embeds.renderTrackTemplate(t, 'pausedDesc', trickyTracks[1], {
        elapsed: '00:10',
        total: '04:22'
      });
      assert.ok(pausedNoUrl.includes(trickyTracks[1].title));
      assert.ok(!pausedNoUrl.includes('undefined') && !pausedNoUrl.includes(']()'));
    }
  });

  console.log(`\n✅ ALL ${passed} VERIFICATION SUITES PASSED!\n`);
}

runTests().catch((err) => {
  console.error('\n❌ VERIFICATION FAILED:', err);
  process.exit(1);
});
