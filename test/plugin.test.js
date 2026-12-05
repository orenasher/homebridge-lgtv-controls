import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import register from '../index.js';
import { LGTVControlsPlatform, sanitizeName } from '../lib/platform.js';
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
    tvs: [{ name: 'LG TV', ip: '127.0.0.1', mac: MAC, port: tv.port, ...extra, apps }],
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
