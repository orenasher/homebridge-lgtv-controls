import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import register from '../index.js';
import { LGTVControlsPlatform, sanitizeName } from '../lib/platform.js';
import { inWindow } from '../lib/Timers.js';
import { loadImage, imageSource, imageError } from '../lib/WebOsClient.js';
import { FakeTv, fakeApi, fakeLog, waitFor, sleep } from './helpers.js';

const MAC = 'A8:23:FE:5C:D9:26';

function setup({ tv, apps, keyInWebosTv = true, extra = {} }) {
  const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-'));
  if (keyInWebosTv) {
    fs.mkdirSync(path.join(storage, '.webosTv'));
    fs.writeFileSync(path.join(storage, '.webosTv', 'keyFile_127001_A823FE5CD926'), 'KEY-OLD');
  }
  const api = fakeApi(storage);
  const log = fakeLog();
  const platform = new LGTVControlsPlatform(log, {
    platform: 'LGTVControls',
    tvs: [{ name: 'LG TV', ip: '127.0.0.1', mac: MAC, port: tv.port, offSettleSeconds: 0.5, ...extra, apps }],
  }, api);
  api.emit('didFinishLaunching');
  return { api, log, platform, storage };
}

const APPS = [
  { name: 'Netflix', appId: 'netflix' },
  { name: 'Disney+', appId: 'com.disney.disneyplus-prod' },
  { name: '12 Plus', appId: 'makotv' },
  { name: 'יוטיוב', appId: 'youtube.leanback.v4' },
];

function onChar(api, acc, appId) {
  const s = acc.getServiceById(api.hap.Service.Switch, `app:${appId}`);
  return s.getCharacteristic(api.hap.Characteristic.On);
}

test('registers the platform', () => {
  const api = fakeApi('/tmp');
  register(api);
  assert.equal(api.platform.plugin, 'homebridge-lgtv-controls');
  assert.equal(api.platform.name, 'LGTVControls');
});

test('names are made HomeKit-safe', () => {
  assert.equal(sanitizeName('Disney+'), 'Disney Plus');
  assert.equal(sanitizeName('Apple TV +'), 'Apple TV Plus');
  assert.equal(sanitizeName('מכ״ם גשם'), 'מכם גשם');
  assert.equal(sanitizeName('  !!Netflix!! '), 'Netflix');
  assert.equal(sanitizeName('', 'x'), 'x');
});

test('reuses the homebridge-webos-tv key, shows the running app and opens apps', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: APPS });
  try {
    assert.equal(api.registered.length, 1);
    const acc = api.registered[0];
    const switches = acc.services.filter((s) => s.UUID === api.hap.Service.Switch.UUID);
    assert.equal(switches.length, 4);
    assert.equal(acc.getServiceById(api.hap.Service.Switch, 'app:com.disney.disneyplus-prod').getCharacteristic(api.hap.Characteristic.ConfiguredName).value, 'Disney Plus');

    await waitFor(() => platform.tvs[0].client.connected);
    assert.deepEqual(tv.registrations, ['KEY-OLD'], 'used the existing key, no new pairing');

    tv.setApp('netflix');
    await waitFor(() => onChar(api, acc, 'netflix').value === true);
    assert.equal(onChar(api, acc, 'makotv').value, false);

    // turn on the YouTube switch from Home
    onChar(api, acc, 'youtube.leanback.v4').setter(true);
    await waitFor(() => tv.launches.includes('youtube.leanback.v4'));
    await waitFor(() => onChar(api, acc, 'youtube.leanback.v4').value === true && onChar(api, acc, 'netflix').value === false);
    assert.equal(await onChar(api, acc, 'youtube.leanback.v4').getter(), true);

    // default offAction "none": switch bounces back on, nothing is sent
    onChar(api, acc, 'youtube.leanback.v4').setter(false);
    await sleep(1300);
    assert.equal(onChar(api, acc, 'youtube.leanback.v4').value, true);
    assert.equal(tv.launches.length, 1);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('pairs when no key exists and saves its own key', async () => {
  const tv = new FakeTv({ knownKey: 'SOMETHING' });
  await tv.start();
  const { platform, storage, log } = setup({ tv, apps: APPS, keyInWebosTv: false });
  try {
    await waitFor(() => platform.tvs[0].client.connected);
    const own = fs.readFileSync(path.join(storage, '.lgtvControls', 'keyFile_A823FE5CD926'), 'utf8');
    assert.equal(own, 'KEY-NEW');
    assert.ok(log.lines.some((l) => l.includes('accept the connection request')));
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('all switches go off when the TV turns off, and reconnects after the TV comes back', async () => {
  const tv = new FakeTv();
  const port = await tv.start();
  const { api, platform } = setup({ tv, apps: APPS });
  const acc = api.registered[0];
  try {
    await waitFor(() => platform.tvs[0].client.connected);
    tv.setApp('netflix');
    await waitFor(() => onChar(api, acc, 'netflix').value === true);

    tv.setPower('Suspend');
    await waitFor(() => onChar(api, acc, 'netflix').value === false);

    // TV fully off (socket gone) and later back on
    await tv.stop();
    await waitFor(() => platform.tvs[0].client.connected === false);
    tv.power = 'Active';
    tv.appId = 'makotv';
    await tv.start(port);
    platform.tvs[0].client.retryMs = 100;
    platform.tvs[0].client._attempt();
    await waitFor(() => onChar(api, acc, 'makotv').value === true, 8000);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('offAction "home" opens the home screen; offAction "off" turns the TV off', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: APPS, extra: { offAction: 'home' } });
  const acc = api.registered[0];
  try {
    await waitFor(() => platform.tvs[0].client.connected);
    tv.setApp('netflix');
    await waitFor(() => onChar(api, acc, 'netflix').value === true);
    onChar(api, acc, 'netflix').setter(false);
    await waitFor(() => tv.launches.includes('com.webos.app.home') && tv.appId === 'com.webos.app.home');

    platform.tvs[0].config.offAction = 'off';
    tv.setApp('makotv');
    await waitFor(() => onChar(api, acc, 'makotv').value === true);
    onChar(api, acc, 'makotv').setter(false);
    await waitFor(() => tv.power === 'Suspend');
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('keeps existing switches across restarts and removes switches of deleted apps', async () => {
  const tv = new FakeTv();
  await tv.start();
  const first = setup({ tv, apps: APPS });
  const acc = first.api.registered[0];
  const netflixService = acc.getServiceById(first.api.hap.Service.Switch, 'app:netflix');
  first.platform.tvs.forEach((t) => t.client.stop());

  // "restart": cached accessory handed back, one app removed and the order changed
  const api2 = fakeApi(first.storage);
  const p2 = new LGTVControlsPlatform(fakeLog(), {
    tvs: [{ name: 'LG TV', ip: '127.0.0.1', mac: MAC, port: tv.port, apps: [APPS[3], APPS[0], APPS[1]] }],
  }, api2);
  p2.configureAccessory(acc);
  api2.emit('didFinishLaunching');
  try {
    assert.equal(api2.registered.length, 0, 'no new accessory');
    assert.equal(acc.getServiceById(api2.hap.Service.Switch, 'app:netflix'), netflixService, 'same switch object, same id');
    assert.equal(acc.getServiceById(api2.hap.Service.Switch, 'app:makotv'), undefined, 'removed');
    assert.equal(acc.services.filter((s) => s.UUID === api2.hap.Service.Switch.UUID).length, 3);
  } finally {
    p2.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('handles large messages and secure (wss) TVs', async () => {
  const tv = new FakeTv({ bigLaunchList: true, ssl: true });
  await tv.start();
  const { api, platform } = setup({ tv, apps: APPS, extra: { ssl: true } });
  const acc = api.registered[0];
  try {
    await waitFor(() => platform.tvs[0].client.connected);
    tv.setApp('netflix');
    await waitFor(() => onChar(api, acc, 'netflix').value === true);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('turns the TV on with Wake-on-LAN, then opens the app', async () => {
  const tv = new FakeTv();
  const port = await tv.start();
  const { api, platform } = setup({ tv, apps: APPS, extra: { broadcastAddress: '127.0.0.1', wakeTimeout: 10 } });
  const acc = api.registered[0];
  try {
    await waitFor(() => platform.tvs[0].client.connected);
    await tv.stop();
    await waitFor(() => platform.tvs[0].client.connected === false);

    // the TV "boots" a second after the switch is pressed
    onChar(api, acc, 'netflix').setter(true);
    assert.equal(await onChar(api, acc, 'netflix').getter(), true, 'shows on right away');
    setTimeout(() => tv.start(port), 1000);
    await waitFor(() => tv.launches.includes('netflix'), 15000);
    await waitFor(() => onChar(api, acc, 'netflix').value === true);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop().catch(() => {});
  }
});

test('keeps its own copy of the homebridge-webos-tv key', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { platform, storage } = setup({ tv, apps: APPS });
  try {
    await waitFor(() => platform.tvs[0].client.connected);
    const own = path.join(storage, '.lgtvControls', 'keyFile_A823FE5CD926');
    await waitFor(() => fs.existsSync(own));
    assert.equal(fs.readFileSync(own, 'utf8'), 'KEY-OLD');
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }

  // homebridge-webos-tv removed: still connects without asking to pair
  const tv2 = new FakeTv();
  await tv2.start();
  const storage2 = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-'));
  fs.mkdirSync(path.join(storage2, '.lgtvControls'));
  fs.writeFileSync(path.join(storage2, '.lgtvControls', 'keyFile_A823FE5CD926'), 'KEY-OLD');
  const api2 = fakeApi(storage2);
  const p2 = new LGTVControlsPlatform(fakeLog(), { tvs: [{ name: 'LG', ip: '127.0.0.1', mac: MAC, port: tv2.port, apps: APPS }] }, api2);
  api2.emit('didFinishLaunching');
  try {
    await waitFor(() => p2.tvs[0].client.connected);
    assert.deepEqual(tv2.registrations, ['KEY-OLD']);
  } finally {
    p2.tvs.forEach((t) => t.client.stop());
    await tv2.stop();
  }
});

test('namePrefix is added once to every switch name', async () => {
  const tv = new FakeTv();
  await tv.start();
  const apps = [{ name: 'Netflix', appId: 'netflix' }, { name: 'LGTV YouTube', appId: 'youtube.leanback.v4' }, { name: 'רשת 13', appId: 'reshet13' }];
  const { api, platform } = setup({ tv, apps, extra: { namePrefix: 'LGTV' } });
  try {
    const acc = api.registered[0];
    const names = acc.services.filter((s) => s.UUID === api.hap.Service.Switch.UUID)
      .map((s) => s.getCharacteristic(api.hap.Characteristic.ConfiguredName).value);
    assert.deepEqual(names, ['LGTV Netflix', 'LGTV YouTube', 'LGTV רשת 13']);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

// ---------- 2.0: TV accessory, volume, notifications ----------

function svc(acc, S, subtype) {
  return acc.services.find((s) => s.UUID === S.UUID && s.subtype === subtype);
}

test('TV accessory keeps the homebridge-webos-tv identity and saved inputs', async () => {
  const tv = new FakeTv();
  await tv.start();
  const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-'));
  const legacy = path.join(storage, 'webosTv_living');
  fs.mkdirSync(legacy);
  fs.writeFileSync(path.join(legacy, 'inputIdentifiers_A823FE5CD926'), JSON.stringify({ 'com.webos.app.hdmi1': 0, netflix: 3 }));
  fs.writeFileSync(path.join(legacy, 'inputsConfg_A823FE5CD926'), JSON.stringify({ 'com.webos.app.hdmi1': { visible: true, name: 'HDMI 1' }, netflix: { visible: false, name: 'Netflix' } }));
  fs.writeFileSync(path.join(legacy, 'inputsAvailable_A823FE5CD926'), JSON.stringify([{ appId: 'com.webos.app.hdmi1', name: 'HDMI 1' }, { appId: 'netflix', name: 'Netflix' }]));
  fs.mkdirSync(path.join(storage, '.webosTv'));
  fs.writeFileSync(path.join(storage, '.webosTv', 'keyFile_127001_A823FE5CD926'), 'KEY-OLD');
  const api = fakeApi(storage);
  const log = fakeLog();
  const platform = new LGTVControlsPlatform(log, {
    platform: 'LGTVControls',
    tvs: [{
      name: 'LG TV', ip: '127.0.0.1', mac: MAC, port: tv.port, tvAccessory: true, inputsLimit: 20,
      legacyPrefsDir: legacy, legacyInputs: [{ appId: 'com.webos.app.hdmi1', name: 'PS5 קונסולת משחקים' }],
      volume: 'inside', notificationsMode: 'inside', notifications: ['דלת הכניסה נפתחה', 'לילה טוב ילדים'],
    }],
  }, api);
  api.emit('didFinishLaunching');
  const { Service: S, Characteristic: C } = api.hap;
  try {
    assert.equal(api.external.length, 1);
    const acc = api.external[0];
    assert.equal(acc.UUID, api.hap.uuid.generate(MAC + '127.0.0.1'), 'same UUID as homebridge-webos-tv');
    assert.equal(acc.category, 31);
    assert.ok(svc(acc, S.Television, 'tvService'));
    assert.ok(svc(acc, S.TelevisionSpeaker, 'tvSpeakerService'));
    assert.ok(svc(acc, S.Lightbulb, 'volumeService'));
    assert.ok(svc(acc, S.Switch, 'notificationButtonService0'));
    assert.ok(svc(acc, S.Switch, 'notificationButtonService1'));
    const inputs = acc.services.filter((s) => s.UUID === S.InputSource.UUID);
    assert.equal(inputs.length, 20);
    assert.deepEqual(inputs.map((s) => s.subtype), Array.from({ length: 20 }, (_, i) => `input_${i}`));
    // saved numbers kept, name from the old settings
    const hdmi = svc(acc, S.InputSource, 'input_0');
    assert.equal(hdmi.getCharacteristic(C.ConfiguredName).value, 'PS5 קונסולת משחקים');
    assert.equal(hdmi.getCharacteristic(C.CurrentVisibilityState).value, C.CurrentVisibilityState.SHOWN);
    const nf = svc(acc, S.InputSource, 'input_3');
    assert.equal(nf.getCharacteristic(C.ConfiguredName).value, 'Netflix');
    assert.equal(nf.getCharacteristic(C.CurrentVisibilityState).value, C.CurrentVisibilityState.HIDDEN);
    assert.equal(api.registered.length, 0, 'nothing extra when everything is inside');

    const dev = platform.tvs[0];
    await waitFor(() => dev.client.connected);
    // new app on the TV is learned automatically (YouTube was not saved)
    await waitFor(() => [...dev.tvAccessory.inputs.values()].some((i) => i.appId === 'youtube.leanback.v4'));
    const yt = [...dev.tvAccessory.inputs.entries()].find(([, i]) => i.appId === 'youtube.leanback.v4');
    assert.ok(![0, 3].includes(yt[0]), 'did not take a saved number');
    const saved = JSON.parse(fs.readFileSync(path.join(storage, '.lgtvControls', 'inputs_A823FE5CD926.json'), 'utf8'));
    assert.equal(saved.identifiers['youtube.leanback.v4'], yt[0]);

    // active input follows the TV
    const tvs = svc(acc, S.Television, 'tvService');
    tv.setApp('netflix');
    await waitFor(() => tvs.getCharacteristic(C.ActiveIdentifier).value === 3);
    // choosing an input opens the app
    tvs.getCharacteristic(C.ActiveIdentifier).setter(0);
    await waitFor(() => tv.launches.includes('com.webos.app.hdmi1'));

    // volume dimmer
    const bulb = svc(acc, S.Lightbulb, 'volumeService');
    await waitFor(() => bulb.getCharacteristic(C.Brightness).value === 10);
    bulb.getCharacteristic(C.Brightness).setter(25);
    await waitFor(() => tv.volume === 25);
    bulb.getCharacteristic(C.On).setter(false);
    await waitFor(() => tv.mute === true);
    await waitFor(() => bulb.getCharacteristic(C.On).value === false);

    // notification
    svc(acc, S.Switch, 'notificationButtonService1').getCharacteristic(C.On).setter(true);
    await waitFor(() => tv.toasts.includes('לילה טוב ילדים'));

    // power off from the TV tile
    tvs.getCharacteristic(C.Active).setter(0);
    await waitFor(() => tv.power === 'Suspend');
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('volume and notifications as their own accessories, apps group unchanged', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({
    tv,
    apps: APPS,
    extra: { tvAccessory: true, volume: 'separate', notifications: ['שקט'], notificationsName: 'הודעות סלון' },
  });
  const { Service: S, Characteristic: C } = api.hap;
  try {
    assert.equal(api.external.length, 1);
    const tvAcc = api.external[0];
    assert.ok(!svc(tvAcc, S.Lightbulb, 'volumeService'));
    assert.equal(api.registered.length, 3);
    const appsAcc = api.registered.find((a) => a.UUID === api.hap.uuid.generate('homebridge-lgtv-controls:A823FE5CD926'));
    assert.ok(appsAcc, 'apps group keeps its 1.x identity');
    const vol = api.registered.find((a) => a.displayName === 'עוצמת הקול');
    const notes = api.registered.find((a) => a.displayName === 'הודעות סלון');
    assert.ok(vol && notes);
    await waitFor(() => platform.tvs[0].client.connected);
    svc(vol, S.Lightbulb, 'volume').getCharacteristic(C.Brightness).setter(40);
    await waitFor(() => tv.volume === 40);
    svc(notes, S.Switch, 'notify:0').getCharacteristic(C.On).setter(true);
    await waitFor(() => tv.toasts.includes('שקט'));
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('messages in both places while moving', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { tvAccessory: true, notifications: ['שקט'], notificationsMode: 'both' } });
  const { Service: S, Characteristic: C } = api.hap;
  try {
    assert.ok(svc(api.external[0], S.Switch, 'notificationButtonService0'), 'still inside the TV');
    const group = api.registered.find((a) => a.displayName === 'הודעות');
    assert.ok(group && svc(group, S.Switch, 'notify:0'), 'and in its own group');
    await waitFor(() => platform.tvs[0].client.connected);
    svc(group, S.Switch, 'notify:0').getCharacteristic(C.On).setter(true);
    await waitFor(() => tv.toasts.includes('שקט'));
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('bedtime window, including across midnight and chosen days', () => {
  const at = (day, h, m) => new Date(2026, 11, 6 + day, h, m); // 6 Dec 2026 is a Sunday
  assert.equal(inWindow(at(0, 22, 0), '21:30', '07:00'), true);
  assert.equal(inWindow(at(1, 6, 59), '21:30', '07:00'), true);
  assert.equal(inWindow(at(1, 7, 0), '21:30', '07:00'), false);
  assert.equal(inWindow(at(0, 21, 29), '21:30', '07:00'), false);
  assert.equal(inWindow(at(0, 14, 0), '13:00', '16:00'), true);
  // only Sunday nights (day 0): Monday 06:00 counts, Monday 22:00 does not
  assert.equal(inWindow(at(1, 6, 0), '21:30', '07:00', [0]), true);
  assert.equal(inWindow(at(1, 22, 0), '21:30', '07:00', [0]), false);
});

test('sleep timer and bedtime turn the TV off, as their own accessories', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({
    tv,
    apps: [],
    extra: { label: 'חדר הורים', sleepTimer: { enabled: true, minutes: [30, 60] }, bedtime: { enabled: true, from: '21:30', to: '07:00', graceMinutes: 0, message: 'לילה טוב' } },
  });
  const { Service: S, Characteristic: C } = api.hap;
  const dev = platform.tvs[0];
  dev.bedtime.now = () => new Date(2026, 11, 6, 12, 0); // outside the window, whatever the real time is
  try {
    assert.equal(dev.tag, 'חדר הורים');
    assert.equal(dev.name, 'LG TV', 'Apple Home name unchanged');
    const sleepAcc = api.registered.find((a) => a.displayName === 'טיימר שינה');
    const bedAcc = api.registered.find((a) => a.displayName === 'הגבלת זמן');
    assert.ok(sleepAcc && bedAcc);
    await waitFor(() => dev.client.connected && dev.client.isOn);

    // bedtime off for the test start
    svc(bedAcc, S.Switch, 'bedtime').getCharacteristic(C.On).setter(false);

    const sw30 = svc(sleepAcc, S.Switch, 'sleep:30');
    sw30.getCharacteristic(C.On).setter(true);
    await waitFor(() => tv.toasts.some((m) => m.includes('30')));
    assert.equal(sleepAcc.context.sleep.minutes, 30);
    dev.sleep._schedule(30, Date.now() + 150);
    await waitFor(() => tv.power === 'Suspend');
    await waitFor(() => sw30.getCharacteristic(C.On).value === false);
    assert.equal(sleepAcc.context.sleep, undefined);

    // bedtime: TV on during the window -> message, then off
    tv.setPower('Active');
    await waitFor(() => dev.client.isOn);
    dev.bedtime.now = () => new Date(2026, 11, 6, 22, 0);
    svc(bedAcc, S.Switch, 'bedtime').getCharacteristic(C.On).setter(true);
    await waitFor(() => tv.toasts.includes('לילה טוב'));
    await waitFor(() => tv.power === 'Suspend');
  } finally {
    dev.bedtime?.stop();
    dev.sleep?.stop();
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('optional word before message switch names', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { notifications: ['שקט', 'LGTV כבר יש'], notificationsPrefix: 'LGTV' } });
  const { Service: S, Characteristic: C } = api.hap;
  try {
    const group = api.registered.find((a) => a.displayName === 'הודעות');
    assert.equal(svc(group, S.Switch, 'notify:0').getCharacteristic(C.ConfiguredName).value, 'LGTV שקט');
    assert.equal(svc(group, S.Switch, 'notify:1').getCharacteristic(C.ConfiguredName).value, 'LGTV כבר יש', 'not added twice');
    await waitFor(() => platform.tvs[0].client.connected);
    svc(group, S.Switch, 'notify:0').getCharacteristic(C.On).setter(true);
    await waitFor(() => tv.toasts.includes('שקט')); // the TV shows the message without the word
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('long security message: own switch name, stays on screen, then closes', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({
    tv,
    apps: [],
    extra: {
      notificationsPrefix: 'LG',
      longMessageSeconds: 2,
      notifications: ['שקט', { message: '🚨 אזהרת אבטחה: מישהו סורק את הרשת', name: 'אבטחה מישהו סורק את הרשת', long: true }],
    },
  });
  const { Service: S, Characteristic: C } = api.hap;
  const dev = platform.tvs[0];
  try {
    const group = api.registered.find((a) => a.displayName === 'הודעות');
    assert.equal(svc(group, S.Switch, 'notify:0').getCharacteristic(C.ConfiguredName).value, 'LG שקט', 'existing switch unchanged');
    assert.equal(svc(group, S.Switch, 'notify:1').getCharacteristic(C.ConfiguredName).value, 'LG אבטחה מישהו סורק את הרשת');
    await waitFor(() => dev.client.connected && dev.client.isOn);
    svc(group, S.Switch, 'notify:1').getCharacteristic(C.On).setter(true);
    await waitFor(() => tv.alerts.includes('🚨 אזהרת אבטחה: מישהו סורק את הרשת'));
    assert.equal(tv.toasts.length, 0, 'shown as an alert, not a toast');
    await waitFor(() => tv.closedAlerts.length === 1, 4000);

    // a TV that refuses alerts still shows the message
    tv.noAlerts = true;
    svc(group, S.Switch, 'notify:1').getCharacteristic(C.On).setter(true);
    await waitFor(() => tv.toasts.includes('🚨 אזהרת אבטחה: מישהו סורק את הרשת'));
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('start app: the TV opens the chosen app when it turns on', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { platform } = setup({ tv, apps: [], extra: { startApp: { appId: 'netflix', name: 'Netflix' }, startAppDelay: 0.2 } });
  const dev = platform.tvs[0];
  try {
    await waitFor(() => dev.client.connected && dev.client.isOn);
    await new Promise((r) => setTimeout(r, 500));
    assert.ok(!tv.launches.includes('netflix'), 'not when the plugin starts with the TV already on');
    tv.setPower('Suspend');
    await waitFor(() => !dev.client.isOn);
    tv.setPower('Active');
    await waitFor(() => tv.launches.includes('netflix'));
  } finally {
    clearTimeout(dev.startTimer);
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('turning off does not flicker back on (no automation loops)', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { platform } = setup({ tv, apps: [], extra: { offSettleSeconds: 8 } });
  const dev = platform.tvs[0];
  const seen = [];
  dev.client.on('state', (s) => seen.push(s.on));
  try {
    await waitFor(() => dev.client.connected && dev.client.isOn);
    seen.length = 0;
    tv.sendPower({ state: 'Active', processing: 'Request Suspend' });
    await waitFor(() => !dev.client.isOn);
    // in-between steps and a short "Active" blip while shutting down
    tv.sendPower({ state: 'Active', processing: 'Prepare Suspend' });
    tv.sendPower({ state: 'Active', processing: 'Screen Off' });
    tv.sendPower({ state: 'Active' });
    tv.sendPower({ state: 'Suspend' });
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(dev.client.isOn, false);
    assert.ok(!seen.includes(true), `never reported on again: ${JSON.stringify(seen)}`);
    // turning it on on purpose is shown right away
    dev.client.wake();
    tv.sendPower({ state: 'Active' });
    await waitFor(() => dev.client.isOn);
  } finally {
    clearTimeout(dev.client.settleTimer);
    clearTimeout(dev.client.wakingTimer);
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('remote buttons after turning on, once the chosen app is open', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { platform } = setup({ tv, apps: [], extra: { afterOn: { appId: 'il.co.yes.stingtv', keys: 'back', delay: 0.3 } } });
  const dev = platform.tvs[0];
  try {
    await waitFor(() => dev.client.connected && dev.client.isOn);
    tv.setPower('Suspend');
    await waitFor(() => !dev.client.isOn);
    tv.setPower('Active');
    await waitFor(() => dev.client.isOn);
    await new Promise((r) => setTimeout(r, 600));
    assert.deepEqual(tv.buttons, [], 'not before the app is open');
    tv.setApp('il.co.yes.stingtv');
    await waitFor(() => tv.buttons.includes('BACK'));
    // only once per power-on
    tv.setApp('netflix');
    tv.setApp('il.co.yes.stingtv');
    await new Promise((r) => setTimeout(r, 700));
    assert.equal(tv.buttons.length, 1);
  } finally {
    clearTimeout(dev.afterOnTimer);
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('button templates with a pause, and volume at power on', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { platform } = setup({ tv, apps: [], extra: { afterOn: { keys: 'BACK WAIT1 1 3', delay: 0.2 }, startVolume: 12, startVolumeDelay: 0.2 } });
  const dev = platform.tvs[0];
  try {
    await waitFor(() => dev.client.connected && dev.client.isOn);
    tv.setPower('Suspend');
    await waitFor(() => !dev.client.isOn);
    tv.setPower('Active');
    await waitFor(() => tv.volume === 12);
    await waitFor(() => tv.buttons.length === 1);
    assert.deepEqual(tv.buttons, ['BACK'], 'waits before the channel number');
    await waitFor(() => tv.buttons.length === 3, 4000);
    assert.deepEqual(tv.buttons, ['BACK', '1', '3']);
  } finally {
    clearTimeout(dev.afterOnTimer);
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('a wrong TV address does not stop Homebridge', async () => {
  const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-'));
  const api = fakeApi(storage);
  const log = fakeLog();
  const platform = new LGTVControlsPlatform(log, {
    platform: 'LGTVControls',
    tvs: [{ name: 'Bad', ip: '10.0.0.1 /x', mac: MAC }, { name: 'Bad2', ip: 'http://[zz', mac: MAC }],
  }, api);
  api.emit('didFinishLaunching');
  await sleep(100);
  assert.equal(platform.tvs.length, 0);
  assert.ok(log.lines.some((l) => l.startsWith('error:') && l.includes('not valid')));
  // the WebSocket client itself also reports a bad URL as an error, not a throw
  const { default: WebSocketClient } = await import('../lib/WebSocketClient.js');
  const ws = new WebSocketClient('ws://bad host:3000');
  const err = await new Promise((resolve) => { ws.on('error', resolve); ws.connect(); });
  assert.match(err.message, /Invalid TV address/);
});

test('max inputs stays inside the HomeKit limit of 100 services', async () => {
  const tv = new FakeTv();
  await tv.start();
  const notifications = Array.from({ length: 30 }, (_, i) => `הודעה ${i + 1}`);
  const { api, log, platform } = setup({ tv, apps: APPS, extra: { tvAccessory: true, inputsLimit: 100, volume: 'inside', notificationsMode: 'inside', notifications } });
  try {
    const acc = api.external[0];
    assert.ok(acc.services.length <= 100, `services: ${acc.services.length}`);
    assert.ok(log.lines.some((l) => l.includes('100 services')));
  } finally {
    platform.tvs.forEach((d) => d.client.stop());
    await tv.stop();
  }
});

test('a TV skipped for a wrong or empty address keeps its accessories in Home', async () => {
  const tv = new FakeTv();
  await tv.start();
  const first = setup({ tv, apps: APPS, extra: { sleepTimer: { enabled: true } } });
  const accs = [...first.api.registered];
  first.platform.tvs.forEach((t) => t.client.stop());
  try {
    for (const ip of ['127.0.0.1 x', '']) {
      const api2 = fakeApi(first.storage);
      const log2 = fakeLog();
      const p2 = new LGTVControlsPlatform(log2, {
        tvs: [{ name: 'LG TV', ip, mac: MAC, port: tv.port, apps: APPS, sleepTimer: { enabled: true } }],
      }, api2);
      accs.forEach((a) => p2.configureAccessory(a));
      api2.emit('didFinishLaunching');
      assert.equal(api2.unregistered.length, 0, `nothing removed (ip "${ip}")`);
      assert.ok(log2.lines.some((l) => l.includes('were kept')));
    }
  } finally {
    await tv.stop();
  }
});

test('kept accessories of a skipped TV show No Response', async () => {
  const tv = new FakeTv();
  await tv.start();
  const first = setup({ tv, apps: APPS });
  const acc = first.api.registered[0];
  first.platform.tvs.forEach((t) => t.client.stop());
  try {
    const api2 = fakeApi(first.storage);
    const p2 = new LGTVControlsPlatform(fakeLog(), { tvs: [{ name: 'LG TV', ip: 'bad ip', mac: MAC, apps: APPS }] }, api2);
    p2.configureAccessory(acc);
    api2.emit('didFinishLaunching');
    const on = onChar(api2, acc, 'netflix');
    assert.throws(() => on.getter(), /No Response/);
    assert.throws(() => on.setter(true), /No Response/);
  } finally {
    await tv.stop();
  }
});

test('a corrected MAC address keeps the app switches and other accessories', async () => {
  const tv = new FakeTv();
  await tv.start();
  const first = setup({ tv, apps: APPS, extra: { sleepTimer: { enabled: true } } });
  const accs = [...first.api.registered];
  first.platform.tvs.forEach((t) => t.client.stop());
  const api2 = fakeApi(first.storage);
  const p2 = new LGTVControlsPlatform(fakeLog(), {
    tvs: [{ name: 'LG TV', ip: '127.0.0.1', mac: 'A8:23:FE:5C:D9:27', port: tv.port, apps: APPS, sleepTimer: { enabled: true } }],
  }, api2);
  accs.forEach((a) => p2.configureAccessory(a));
  api2.emit('didFinishLaunching');
  try {
    assert.equal(api2.unregistered.length, 0, 'nothing removed');
    assert.equal(api2.registered.length, 0, 'nothing new');
  } finally {
    p2.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('the connection closes when the TV stops answering pings', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { default: WebSocketClient } = await import('../lib/WebSocketClient.js');
  const ws = new WebSocketClient(`ws://127.0.0.1:${tv.port}`, { pingMs: 150, pongTimeoutMs: 150 });
  try {
    await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); ws.connect(); });
    await sleep(500);
    assert.equal(ws.open, true, 'still open while the TV answers');
    tv.noPong = true;
    const err = await new Promise((resolve) => ws.once('error', resolve));
    assert.match(err.message, /stopped answering/);
    assert.equal(ws.open, false);
  } finally {
    ws.close();
    await tv.stop();
  }
});

test('a short network problem is not taken as turning off and on', async () => {
  const tv = new FakeTv();
  const port = await tv.start();
  const { platform } = setup({ tv, apps: [], extra: { startApp: { appId: 'netflix', name: 'Netflix' }, startAppDelay: 0.1, startVolume: 30, startVolumeDelay: 0.1, sleepTimer: { enabled: true } } });
  const dev = platform.tvs[0];
  try {
    await waitFor(() => dev.client.connected && dev.client.isOn);
    dev.sleep.start(30);
    assert.ok(dev.sleep.running, 'sleep timer running');
    tv.volume = 55;
    // the connection drops while the TV stays on, then comes back
    await tv.stop();
    await waitFor(() => dev.client.connected === false);
    await tv.start(port);
    dev.client.retryMs = 100;
    dev.client._attempt();
    await waitFor(() => dev.client.connected && dev.client.isOn, 8000);
    await sleep(600);
    assert.ok(!tv.launches.includes('netflix'), 'start app not opened');
    assert.equal(tv.volume, 55, "start volume not set");
    assert.ok(dev.sleep.running, 'sleep timer still running');
  } finally {
    dev.sleep?._clear();
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('a lost connection is shown as off only after a short wait', async () => {
  const tv = new FakeTv();
  const port = await tv.start();
  const { platform } = setup({ tv, apps: [], extra: { lostGraceSeconds: 0.8 } });
  const dev = platform.tvs[0];
  const states = [];
  try {
    await waitFor(() => dev.client.connected && dev.client.isOn);
    dev.client.on('state', (s) => states.push(s.on));
    // short problem: back within the wait, never shown as off
    await tv.stop();
    await waitFor(() => dev.client.connected === false);
    assert.equal(dev.client.shownOn, true, 'still shown on while waiting');
    await tv.start(port);
    dev.client.retryMs = 100;
    dev.client._attempt();
    await waitFor(() => dev.client.connected, 8000);
    assert.ok(!states.includes(false), 'never reported off');
    // longer problem: shown as off once the wait is over
    await tv.stop();
    await waitFor(() => dev.client.connected === false);
    await waitFor(() => dev.client.shownOn === false, 3000);
    assert.equal(states.at(-1), false);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

// ---------- extras (all off by default) ----------

function extraAcc(api, role) {
  return api.registered.find((a) => a.context.lgtv?.role === role);
}
function sw(api, acc, subtype) {
  return acc.getServiceById(api.hap.Service.Switch, subtype).getCharacteristic(api.hap.Characteristic.On);
}

test('extras are off by default', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: APPS });
  try {
    for (const role of ['soundOutput', 'mute', 'pictureMode', 'screenOff', 'channels', 'screenSaver']) {
      assert.equal(extraAcc(api, role), undefined, role);
    }
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('sound output switches follow and change the output', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { soundOutput: { enabled: true } } });
  const dev = platform.tvs[0];
  try {
    const acc = extraAcc(api, 'soundOutput');
    assert.equal(acc.displayName, 'יציאת קול');
    assert.ok(acc.getServiceById(api.hap.Service.Switch, 'sound:external_arc'));
    await waitFor(() => dev.client.soundOutput === 'tv_speaker');
    assert.equal(await sw(api, acc, 'sound:tv_speaker').getter(), true);
    await sw(api, acc, 'sound:external_arc').setter(true);
    await waitFor(() => tv.soundOutput === 'external_arc');
    await waitFor(() => sw(api, acc, 'sound:external_arc').value === true && sw(api, acc, 'sound:tv_speaker').value === false);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('mute switch', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { mute: { enabled: true, name: 'שקט' } } });
  const dev = platform.tvs[0];
  try {
    const acc = extraAcc(api, 'mute');
    await waitFor(() => dev.client.isOn);
    await sw(api, acc, 'mute').setter(true);
    await waitFor(() => tv.mute === true);
    await waitFor(() => sw(api, acc, 'mute').value === true);
    assert.equal(acc.getServiceById(api.hap.Service.Switch, 'mute').displayName, 'שקט');
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('picture mode switches use the settings call', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { pictureMode: { enabled: true, modes: ['standard', 'cinema', { id: 'game', name: 'PS5' }] } } });
  const dev = platform.tvs[0];
  try {
    const acc = extraAcc(api, 'pictureMode');
    assert.equal(acc.getServiceById(api.hap.Service.Switch, 'picture:game').displayName, 'PS5');
    await waitFor(() => dev.client.pictureMode === 'standard');
    await sw(api, acc, 'picture:cinema').setter(true);
    await waitFor(() => tv.pictureMode === 'cinema');
    await waitFor(() => sw(api, acc, 'picture:cinema').value === true && sw(api, acc, 'picture:standard').value === false);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('screen off switch, with the newer webOS way as a fallback', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { screenOff: { enabled: true } } });
  const dev = platform.tvs[0];
  try {
    const acc = extraAcc(api, 'screenOff');
    await waitFor(() => dev.client.isOn);
    await sw(api, acc, 'screenOff').setter(true);
    await waitFor(() => sw(api, acc, 'screenOff').value === true);
    assert.deepEqual(tv.screenCalls, ['turnOffScreen']);
    assert.equal(dev.client.isOn, true, 'the TV is still on');
    tv.screenNeedsLuna = true;
    await sw(api, acc, 'screenOff').setter(false);
    await waitFor(() => tv.screenCalls.includes('luna:turnOnScreen'));
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('channel switches send digits, or use the tuner', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { channels: { enabled: true, list: [{ name: 'ערוץ 12', number: '12' }, { name: 'bad', number: 'x' }] } } });
  const dev = platform.tvs[0];
  try {
    const acc = extraAcc(api, 'channels');
    assert.equal(acc.services.filter((s) => String(s.subtype).startsWith('channel:')).length, 1);
    await waitFor(() => dev.client.isOn);
    await sw(api, acc, 'channel:12').setter(true);
    await waitFor(() => tv.buttons.join(',') === '1,2,ENTER');
    dev.config.channels.method = 'tuner';
    await sw(api, acc, 'channel:12').setter(true);
    await waitFor(() => tv.channels.includes('12'));
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('screen saver sensor', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { screenSaver: { enabled: true } } });
  const dev = platform.tvs[0];
  try {
    const acc = extraAcc(api, 'screenSaver');
    const c = acc.getServiceById(api.hap.Service.OccupancySensor, 'screenSaver').getCharacteristic(api.hap.Characteristic.OccupancyDetected);
    await waitFor(() => dev.client.isOn);
    assert.equal(c.getter(), 0);
    tv.setPower('Screen Saver');
    await waitFor(() => c.value === 1);
    assert.equal(dev.client.isOn, true);
    tv.setPower('Active');
    await waitFor(() => c.value === 0);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

// ---------- app limits ----------

test('app daily time limit: warning, then back to the home screen', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { appRules: { enabled: true, tickMs: 100, warnMinutes: 0.01, rules: [{ appId: 'youtube.leanback.v4', name: 'YouTube', minutes: 0.02 }] } } });
  const dev = platform.tvs[0];
  try {
    const acc = api.registered.find((a) => a.context.lgtv?.role === 'appRules');
    assert.ok(acc.getServiceById(api.hap.Service.Switch, 'appRules'));
    await waitFor(() => dev.client.isOn);
    tv.setApp('youtube.leanback.v4');
    await waitFor(() => tv.launches.includes('com.webos.app.home'), 5000);
    await waitFor(() => tv.toasts.some((m) => m.includes('נגמר הזמן ל-YouTube')), 4000);
    assert.ok(tv.toasts.some((m) => m.includes('נשארו')), 'warned first');
    // opened again the same day: closed again
    const before = tv.launches.filter((x) => x === 'com.webos.app.home').length;
    await sleep(5200);
    tv.setApp('youtube.leanback.v4');
    await waitFor(() => tv.launches.filter((x) => x === 'com.webos.app.home').length > before, 4000);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('app blocked hours, and the switch turns the rules off', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { appRules: { enabled: true, tickMs: 100, rules: [{ appId: 'netflix', name: 'Netflix', from: '00:00', to: '23:59' }] } } });
  const dev = platform.tvs[0];
  try {
    const acc = api.registered.find((a) => a.context.lgtv?.role === 'appRules');
    const on = acc.getServiceById(api.hap.Service.Switch, 'appRules').getCharacteristic(api.hap.Characteristic.On);
    await waitFor(() => dev.client.isOn);
    await on.setter(false);
    tv.setApp('netflix');
    await sleep(600);
    assert.ok(!tv.launches.includes('com.webos.app.home'), 'not closed while the rules are off');
    await on.setter(true);
    await waitFor(() => tv.launches.includes('com.webos.app.home'), 3000);
    await waitFor(() => tv.toasts.some((m) => m.includes('Netflix לא זמינה עכשיו')), 4000);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

// ---------- sensors, HDMI, buttons, backlight, energy, pictures, report ----------

test('app sensors, playing/paused and watching sensors', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: {
    appSensors: { enabled: true, apps: [{ appId: 'netflix', name: 'Netflix' }] },
    playback: { enabled: true }, watching: { enabled: true },
  } });
  const dev = platform.tvs[0];
  const occ = (role, sub) => extraAcc(api, role).getServiceById(api.hap.Service.OccupancySensor, sub).getCharacteristic(api.hap.Characteristic.OccupancyDetected);
  try {
    await waitFor(() => dev.client.isOn);
    tv.setApp('netflix');
    await waitFor(() => occ('appSensors', 'appSensor:netflix').value === 1);
    await waitFor(() => occ('playback', 'playing').value === 1);
    tv.setPlayState('paused');
    await waitFor(() => occ('playback', 'paused').value === 1 && occ('playback', 'playing').value === 0);
    assert.equal(occ('watching', 'watching').getter(), 1);
    tv.setPower('Screen Saver');
    await waitFor(() => occ('watching', 'watching').value === 0);
    tv.setPower('Active');
    tv.setApp('youtube.leanback.v4');
    await waitFor(() => occ('appSensors', 'appSensor:netflix').value === 0);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('HDMI switches, button sequences and remote buttons', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: {
    hdmi: { enabled: true, inputs: [{ id: 'com.webos.app.hdmi1', name: 'PS5' }, 'com.webos.app.hdmi2'] },
    keySwitches: { enabled: true, list: [{ name: 'ספורט 1', keys: 'BACK 5 0' }, { name: 'bad', keys: '' }] },
    remoteButtons: { enabled: true, buttons: ['HOME', 'CHANNELUP', 'NOPE'] },
  } });
  const dev = platform.tvs[0];
  try {
    const hdmi = extraAcc(api, 'hdmi');
    assert.equal(hdmi.getServiceById(api.hap.Service.Switch, 'hdmi:com.webos.app.hdmi1').displayName, 'PS5');
    assert.equal(hdmi.getServiceById(api.hap.Service.Switch, 'hdmi:com.webos.app.hdmi2').displayName, 'HDMI 2');
    await waitFor(() => dev.client.isOn);
    await sw(api, hdmi, 'hdmi:com.webos.app.hdmi1').setter(true);
    await waitFor(() => tv.launches.includes('com.webos.app.hdmi1'));
    await waitFor(() => sw(api, hdmi, 'hdmi:com.webos.app.hdmi1').value === true);
    const keys = extraAcc(api, 'keySwitches');
    assert.equal(keys.services.filter((s) => String(s.subtype).startsWith('keys:')).length, 1);
    await sw(api, keys, 'keys:0').setter(true);
    await waitFor(() => tv.buttons.join(',') === 'BACK,5,0', 5000);
    const remote = extraAcc(api, 'remoteButtons');
    assert.equal(remote.services.filter((s) => String(s.subtype).startsWith('button:')).length, 2);
    await sw(api, remote, 'button:CHANNELUP').setter(true);
    await waitFor(() => tv.buttons.at(-1) === 'CHANNELUP');
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('backlight dimmer and energy saving switch', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { api, platform } = setup({ tv, apps: [], extra: { backlight: { enabled: true }, energySaving: { enabled: true, level: 'max' } } });
  const dev = platform.tvs[0];
  try {
    await waitFor(() => dev.client.backlight === 80);
    const bulb = extraAcc(api, 'backlight').getServiceById(api.hap.Service.Lightbulb, 'backlight');
    assert.equal(bulb.getCharacteristic(api.hap.Characteristic.Brightness).getter(), 80);
    await bulb.getCharacteristic(api.hap.Characteristic.Brightness).setter(30);
    await waitFor(() => tv.picture.backlight === 30, 3000);
    const energy = extraAcc(api, 'energySaving');
    assert.equal(await sw(api, energy, 'energySaving').getter(), false);
    await sw(api, energy, 'energySaving').setter(true);
    await waitFor(() => tv.picture.energySaving === 'max');
    await waitFor(() => sw(api, energy, 'energySaving').value === true);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('a message with a picture', async () => {
  const tv = new FakeTv();
  await tv.start();
  const img = path.join(os.tmpdir(), `lgtv-${process.pid}.png`);
  fs.writeFileSync(img, Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a6a50000000049454e44ae426082', 'hex'));
  const { api, platform } = setup({ tv, apps: [], extra: { notificationsMode: 'separate', notifications: [{ message: 'מישהו בדלת', image: img }, { message: 'bad', image: '/nope.png' }] } });
  const dev = platform.tvs[0];
  try {
    const acc = api.registered.find((a) => a.context.lgtv?.role === 'notifications');
    await waitFor(() => dev.client.isOn);
    await sw(api, acc, 'notify:0').setter(true);
    await waitFor(() => tv.toastPayloads.some((p) => p.message === 'מישהו בדלת' && p.iconExtension === 'png' && p.iconData));
    await sw(api, acc, 'notify:1').setter(true);
    await waitFor(() => tv.toastPayloads.some((p) => p.message === 'bad' && !p.iconData));
  } finally {
    fs.rmSync(img, { force: true });
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('viewing report counts TV time and app time per day', async () => {
  const tv = new FakeTv();
  await tv.start();
  const { platform, storage } = setup({ tv, apps: [], extra: { reportTickMs: 100 } });
  const dev = platform.tvs[0];
  try {
    await waitFor(() => dev.client.isOn);
    tv.setApp('netflix');
    await sleep(1200);
    dev.report.tick(true);
    const file = path.join(storage, '.lgtvControls', fs.readdirSync(path.join(storage, '.lgtvControls')).find((f) => f.startsWith('report_')));
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const day = Object.values(data.days)[0];
    assert.ok(day.on >= 1, `on ${day.on}`);
    assert.ok(day.apps.netflix >= 0.8, `netflix ${day.apps.netflix}`);
  } finally {
    platform.tvs.forEach((t) => t.client.stop());
    await tv.stop();
  }
});

test('a picture that fails to load never shows a password, key or path in the log', async () => {
  const cases = [
    ['http://admin:s3cret@192.168.1.20/snap.jpg', '192.168.1.20'],
    ['http://127.0.0.1:9/snap.jpg?user=admin&password=s3cret', '127.0.0.1'],
    ['http://admin:s3cret@/snap.jpg', 'the given address'],
    ['http://admin:s3cret@192.168.1.20:99999/snap.jpg', 'the given address'],
    ['admin:s3cret@192.168.1.20/snap.jpg', 'the given address'],
    ['rtsp://admin:s3cret@192.168.1.20/live', '192.168.1.20'],
    ['192.168.1.20/snap.jpg?password=s3cret', 'the given address'],
    ['/home/s3cret/admin/nope.png', 'the file "nope.png"'],
  ];
  for (const [src, where] of cases) {
    assert.equal(imageSource(src), where, src);
    const err = await loadImage(src).then(() => null, (e) => e);
    assert.ok(err, src);
    assert.doesNotMatch(imageError(err), /s3cret|admin/, src);
    assert.ok(imageError(err).length > 3, src);
  }
});
