#!/usr/bin/env node
// Moves the TVs from homebridge-webos-tv to LG TV Controls in config.json.
// Each TV keeps its HomeKit identity, so Apple Home keeps the same TVs,
// rooms and automations.
//
//   node migrate.js [/var/lib/homebridge]        (writes config.json, keeps a backup)
//   node migrate.js [/var/lib/homebridge] --dry  (only shows the result)
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const storage = args.find((a) => !a.startsWith('--')) || '/var/lib/homebridge';
const file = path.join(storage, 'config.json');
const config = JSON.parse(fs.readFileSync(file, 'utf8'));
const mac = (m) => String(m || '').replace(/[^0-9a-f]/gi, '').toUpperCase();

const old = (config.platforms || []).find((p) => p.platform === 'webostv');
if (!old || !(old.devices || []).length) {
  console.log('Nothing to move: homebridge-webos-tv has no TVs in config.json');
  process.exit(0);
}
let ours = config.platforms.find((p) => p.platform === 'LGTVControls');
if (!ours) {
  ours = { platform: 'LGTVControls', name: 'LG TV Controls', tvs: [] };
  config.platforms.push(ours);
}
ours.tvs = ours.tvs || [];

for (const dev of old.devices) {
  if (!dev.ip || !dev.mac) {
    console.log(`Skipped "${dev.name}": no IP or MAC`);
    continue;
  }
  let tv = ours.tvs.find((t) => mac(t.mac) === mac(dev.mac));
  if (tv) {
    // the existing app switches group keeps its name
    if (!tv.appsName && tv.name !== dev.name) {
      tv.appsName = tv.name;
    }
  } else {
    tv = {};
    ours.tvs.push(tv);
  }
  const notes = (dev.notificationButtons || [])
    .map((n) => (typeof n === 'string' ? n : n?.message))
    .filter(Boolean);
  Object.assign(tv, {
    name: dev.name,
    ip: dev.ip,
    mac: dev.mac, // exactly as written: part of the HomeKit identity
    tvAccessory: true,
    inputsLimit: Number(dev.inputSourcesLimit) || 45,
    volume: ['slider', 'lightbulb', 'both', true].includes(dev.volumeControl) ? 'inside' : 'none',
  });
  if (notes.length) {
    tv.notifications = notes;
    tv.notificationsMode = 'inside';
  }
  if (dev.prefsDir) {
    tv.legacyPrefsDir = dev.prefsDir;
  }
  if (dev.keyFile && !tv.keyFile) {
    tv.keyFile = dev.keyFile;
  }
  if ((dev.inputs || []).length) {
    tv.legacyInputs = dev.inputs.filter((i) => i && i.appId).map((i) => ({ appId: i.appId, name: i.name }));
  }
  console.log(`Moved "${dev.name}" (${dev.ip})`);
}

config.platforms = config.platforms.filter((p) => p !== old);

if (dry) {
  console.log(JSON.stringify(ours, null, 2));
} else {
  const backup = `${file}.bak-webostv-${Date.now()}`;
  fs.copyFileSync(file, backup);
  fs.writeFileSync(file, JSON.stringify(config, null, 4));
  console.log(`Done. Backup: ${backup}`);
}
