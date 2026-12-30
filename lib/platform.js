// LG TV Controls platform: one regular (bridged) accessory per TV, holding
// one switch per app. The switches are not part of a Television accessory,
// so Apple Home keeps them (and their automations) stable.
import fs from 'node:fs';
import path from 'node:path';
import WebOsClient from './WebOsClient.js';

import { normalizeMac, sanitizeName, delay, validTvAddress } from './util.js';
import { SleepTimer, Bedtime, texts } from './Timers.js';
import {
  SoundOutputSwitches, PictureModeSwitches, MuteSwitch, ScreenOffSwitch, ChannelSwitches, ScreenSaverSensor, EXTRA_NAMES,
  AppSensors, PlaybackSensors, WatchingSensor, HdmiSwitches, KeySwitches, RemoteButtons, BacklightDimmer, EnergySwitch,
} from './Extras.js';
import { UsageReport } from './Report.js';
import { AppRules } from './AppRules.js';
import { TvAccessory, VolumeControl, NotificationButtons, DEFAULT_VOLUME_NAME, DEFAULT_NOTIFICATIONS_NAME } from './TvAccessory.js';

export { normalizeMac, sanitizeName };
export const PLUGIN_NAME = 'homebridge-lgtv-controls';
export const PLATFORM_NAME = 'LGTVControls';

const SUBTYPE_PREFIX = 'app:';

// "BACK", "1 2", "1,2,ENTER" -> ['BACK'] / ['1','2'] / ['1','2','ENTER']
export function parseKeys(text) {
  return String(text || '')
    .split(/[\s,]+/)
    .map((k) => k.trim().toUpperCase())
    .filter((k) => /^[A-Z0-9_]{1,20}$/.test(k))
    .slice(0, 20);
}
const DEFAULT_WAKE_TIMEOUT_S = 30;
const BOUNCE_BACK_MS = 1000;

class TvControls {
  constructor(platform, tvConfig, accessory) {
    this.platform = platform;
    this.storage = platform.api.user.storagePath();
    this.volumeMode = tvConfig.volume || 'none';
    this.notificationsMode = (tvConfig.notifications || []).length ? (tvConfig.notificationsMode || 'separate') : 'none';
    this.log = platform.log;
    this.hap = platform.api.hap;
    this.config = tvConfig;
    this.name = tvConfig.name; // the name in Apple Home
    // the name used only inside the plugin (settings screen, log)
    this.tag = tvConfig.label || `${tvConfig.name} ${tvConfig.ip}`;
    this.accessory = accessory;
    this.switches = new Map(); // subtype -> { service, app }
    this.state = { connected: false, on: false, appId: null };
    this.pendingAppId = null;
    this.pendingTimer = null;

    const storage = platform.api.user.storagePath();
    this.client = new WebOsClient({
      name: this.tag,
      offSettleMs: tvConfig.offSettleSeconds !== undefined ? Number(tvConfig.offSettleSeconds) * 1000 : undefined,
      lostGraceMs: tvConfig.lostGraceSeconds !== undefined ? Number(tvConfig.lostGraceSeconds) * 1000 : undefined,
      ip: tvConfig.ip,
      mac: tvConfig.mac,
      broadcastAddress: tvConfig.broadcastAddress,
      ssl: tvConfig.ssl ?? 'auto',
      port: tvConfig.port,
      keyFile: tvConfig.keyFile || findWebOsTvKeyFile(storage, tvConfig.ip, tvConfig.mac),
      ownKeyFile: path.join(storage, '.lgtvControls', `keyFile_${normalizeMac(tvConfig.mac) || tvConfig.ip}`),
      log: this.log,
    });
    this.client.features = {
      soundOutput: Boolean(tvConfig.soundOutput?.enabled),
      pictureMode: Boolean(tvConfig.pictureMode?.enabled),
      backlight: Boolean(tvConfig.backlight?.enabled),
      energySaving: Boolean(tvConfig.energySaving?.enabled),
      playback: Boolean(tvConfig.playback?.enabled),
    };
    // viewing report: always on, shown in the settings screen
    this.report = new UsageReport(this, { tickMs: tvConfig.reportTickMs });
    this.client.on('state', (state) => {
      const wasOn = this.lastOn;
      this.state = state;
      if (state.connected) {
        this.lastOn = state.on;
      }
      if (state.on && this.pendingAppId && state.appId === this.pendingAppId) {
        this._clearPending();
      }
      // the TV just turned on (it was known to be off): open the start app
      if (state.connected && state.on && wasOn === false) {
        this._openStartApp();
        this._setStartVolume();
        this.afterOnArmedUntil = Date.now() + 120000;
      }
      this._checkAfterOn(state);
      this.refresh();
    });

    if (this.accessory) {
      this.setupServices();
    }
    this.client.start();
  }

  setupServices() {
    const { Service, Characteristic } = this.hap;
    const info = this.accessory.getService(Service.AccessoryInformation);
    info
      .setCharacteristic(Characteristic.Manufacturer, 'LG Electronics')
      .setCharacteristic(Characteristic.Model, 'LG TV Controls')
      .setCharacteristic(Characteristic.SerialNumber, normalizeMac(this.config.mac) || this.config.ip)
      .setCharacteristic(Characteristic.FirmwareRevision, this.platform.version);

    const wanted = new Set();
    const seen = new Map();
    for (const app of this.config.apps || []) {
      const appId = String(app?.appId || '').trim();
      if (!appId) {
        this.log.warn(`[${this.tag}] An app without appId was skipped.`);
        continue;
      }
      const count = (seen.get(appId) || 0) + 1;
      seen.set(appId, count);
      const subtype = SUBTYPE_PREFIX + appId + (count > 1 ? `#${count}` : '');
      wanted.add(subtype);

      const prefix = String(this.config.namePrefix || '').trim();
      let rawName = String(app.name || appId).trim();
      if (prefix && !rawName.toLowerCase().startsWith(prefix.toLowerCase())) {
        rawName = `${prefix} ${rawName}`;
      }
      const name = sanitizeName(rawName, appId);
      let service = this.accessory.getServiceById(Service.Switch, subtype);
      if (!service) {
        service = this.accessory.addService(Service.Switch, name, subtype);
      }
      service.setCharacteristic(Characteristic.Name, name);
      if (!service.testCharacteristic(Characteristic.ConfiguredName)) {
        service.addOptionalCharacteristic(Characteristic.ConfiguredName);
      }
      service.setCharacteristic(Characteristic.ConfiguredName, name);

      const entry = { service, app: { ...app, appId, name } };
      service.getCharacteristic(Characteristic.On)
        .onGet(() => this.isActive(entry))
        .onSet((value) => this.onSet(entry, value));
      this.switches.set(subtype, entry);
    }

    // remove switches of apps that are no longer configured
    for (const service of [...this.accessory.services]) {
      if (service.UUID === Service.Switch.UUID && String(service.subtype || '').startsWith(SUBTYPE_PREFIX) && !wanted.has(service.subtype)) {
        this.log.info(`[${this.tag}] Removing switch "${service.displayName}" (no longer configured)`);
        this.accessory.removeService(service);
      }
    }
  }

  isActive(entry) {
    if (this.pendingAppId) {
      return this.pendingAppId === entry.app.appId;
    }
    return this.state.on && this.state.appId === entry.app.appId;
  }

  refresh() {
    const { Characteristic } = this.hap;
    this.tvAccessory?.refresh();
    for (const entry of this.switches.values()) {
      entry.service.getCharacteristic(Characteristic.On).updateValue(this.isActive(entry));
    }
  }

  _setPending(appId, ms) {
    clearTimeout(this.pendingTimer);
    this.pendingAppId = appId;
    this.pendingTimer = setTimeout(() => {
      this.pendingAppId = null;
      this.refresh();
    }, ms);
    this.refresh();
  }

  _clearPending() {
    clearTimeout(this.pendingTimer);
    this.pendingAppId = null;
  }

  onSet(entry, value) {
    // HomeKit expects a fast answer, so the work runs in the background.
    if (value) {
      this.openApp(entry.app).catch((err) => this.log.warn(`[${this.tag}] Could not open ${entry.app.name}: ${err.message}`));
    } else {
      this.onSwitchOff(entry).catch((err) => this.log.warn(`[${this.tag}] ${err.message}`));
    }
  }

  // "Start with an app": when the TV turns on, open the chosen app instead
  // of the home screen. Not when the plugin itself is opening another app
  // (an app switch or an input chosen in Home).
  _openStartApp() {
    const start = this.config.startApp;
    const appId = typeof start === 'string' ? start : start?.appId;
    if (!appId) {
      return;
    }
    const name = (typeof start === 'object' && start.name) || appId;
    clearTimeout(this.startTimer);
    this.startTimer = setTimeout(async () => {
      if (!this.client.isOn || this.pendingAppId || Date.now() - (this.lastLaunchAt || 0) < 30000) {
        return;
      }
      if (this.client.appId === appId) {
        return;
      }
      try {
        await this.client.launch(appId, {});
        this.log.info(`[${this.tag}] TV turned on, opened ${name}`);
      } catch (err) {
        this.log.warn(`[${this.tag}] Could not open ${name} at power on: ${err.message}`);
      }
    }, Number(this.config.startAppDelay ?? 3) * 1000);
    this.startTimer.unref?.();
  }

  // "Volume at power on": empty = as it was when the TV was turned off
  _setStartVolume() {
    const v = Number(this.config.startVolume);
    if (this.config.startVolume === undefined || this.config.startVolume === '' || !Number.isFinite(v)) {
      return;
    }
    clearTimeout(this.volTimer);
    this.volTimer = setTimeout(() => {
      if (!this.client.isOn) {
        return;
      }
      this.client.setVolume(v)
        .then(() => this.log.info(`[${this.tag}] TV turned on, volume set to ${Math.round(v)}`))
        .catch((err) => this.log.warn(`[${this.tag}] Could not set the volume at power on: ${err.message}`));
    }, Number(this.config.startVolumeDelay ?? 3) * 1000);
    this.volTimer.unref?.();
  }

  // "Remote buttons after turning on": a few seconds after the TV turns on
  // (and, if chosen, once a certain app is open), press remote buttons,
  // for example BACK to leave an app's main menu and go to live TV.
  _checkAfterOn(state) {
    const cfg = this.config.afterOn;
    if (!cfg || !this.afterOnArmedUntil || !state.on) {
      return;
    }
    if (Date.now() > this.afterOnArmedUntil) {
      this.afterOnArmedUntil = 0;
      return;
    }
    const keys = parseKeys(cfg.keys);
    if (!keys.length || (cfg.appId && state.appId !== cfg.appId)) {
      return;
    }
    this.afterOnArmedUntil = 0;
    const delayMs = Math.max(0, Math.min(60, Number(cfg.delay ?? 6))) * 1000;
    clearTimeout(this.afterOnTimer);
    this.afterOnTimer = setTimeout(async () => {
      if (!this.client.isOn || (cfg.appId && this.client.appId !== cfg.appId)) {
        return;
      }
      try {
        for (const key of keys) {
          // WAIT / WAIT2 = a pause (seconds) between buttons
          const wait = /^WAIT(\d*)$/.exec(key);
          if (wait) {
            await delay(Math.min(30, Number(wait[1] || 1)) * 1000);
            continue;
          }
          if (!this.client.isOn) {
            return;
          }
          await this.client.sendButton(key);
          await delay(400);
        }
        this.log.info(`[${this.tag}] After turning on: pressed ${keys.join(', ')}`);
      } catch (err) {
        this.log.warn(`[${this.tag}] Could not press ${keys.join(', ')}: ${err.message}`);
      }
    }, delayMs);
    this.afterOnTimer.unref?.();
  }

  async openApp(app) {
    this.lastLaunchAt = Date.now();
    const wakeTimeoutMs = (Number(this.config.wakeTimeout) || DEFAULT_WAKE_TIMEOUT_S) * 1000;
    this._setPending(app.appId, wakeTimeoutMs + 15000);

    if (!this.client.isOn) {
      this.log.info(`[${this.tag}] Turning on the TV to open ${app.name}`);
      this.client.wake();
      const on = await this.client.waitUntilOn(wakeTimeoutMs);
      if (!on) {
        this._clearPending();
        this.refresh();
        throw new Error('the TV did not turn on in time');
      }
      // give the TV a moment to finish booting its launcher
      await delay(2500);
    }

    try {
      await this.client.launch(app.appId, app.params || {});
    } catch (err) {
      await delay(2000);
      await this.client.launch(app.appId, app.params || {});
    }
    this.log.info(`[${this.tag}] Opened ${app.name}`);
    // the foreground-app update from the TV clears the pending state;
    // if it never arrives, fall back to the real state shortly
    this._setPending(app.appId, 8000);
  }

  async onSwitchOff(entry) {
    const running = this.state.on && this.state.appId === entry.app.appId;
    if (this.pendingAppId === entry.app.appId) {
      this._clearPending();
    }
    const action = this.config.offAction || 'none';
    if (running && action === 'home') {
      await this.client.launch('com.webos.app.home');
      return;
    }
    if (running && action === 'off') {
      await this.client.turnOff();
      return;
    }
    // "none": an app cannot be "turned off", so show the real state again
    setTimeout(() => this.refresh(), BOUNCE_BACK_MS);
  }
}

export function findWebOsTvKeyFile(storage, ip, mac) {
  if (!ip || !mac) {
    return undefined;
  }
  const dir = path.join(storage, '.webosTv');
  const ipPart = String(ip).split('.').join('');
  const macPlain = String(mac).split(':').join('');
  const candidates = [macPlain, macPlain.toUpperCase(), macPlain.toLowerCase(), normalizeMac(mac)];
  for (const m of candidates) {
    const file = path.join(dir, `keyFile_${ipPart}_${m}`);
    if (fs.existsSync(file)) {
      return file;
    }
  }
  return undefined;
}


export class LGTVControlsPlatform {
  constructor(log, config, api) {
    this.log = log;
    this.config = config || {};
    this.api = api;
    this.cached = new Map();
    this.tvs = [];
    this.version = readVersion();
    this.pluginName = PLUGIN_NAME;

    api.on('didFinishLaunching', () => {
      try {
        this.setup();
      } catch (err) {
        this.log.error(`Could not set up the TVs: ${err.stack || err.message}`);
      }
    });
    api.on('shutdown', () => this.tvs.forEach((tv) => tv.client.stop()));
  }

  configureAccessory(accessory) {
    this.cached.set(accessory.UUID, accessory);
  }

  setup() {
    const { uuid, Categories } = this.api.hap;
    const keep = new Set();
    const register = [];
    let skipped = 0;

    const bridged = (id, name, category, tv, role) => {
      let acc = this.cached.get(id);
      if (!acc) {
        // the MAC address was corrected: keep using the accessory this TV had
        // (same IP, same kind), so its rooms and automations stay in Home
        acc = [...this.cached.values()].find((a) => !keep.has(a.UUID)
          && ((a.context?.lgtv?.ip === tv.ip && a.context.lgtv.role === role)
            || (role === 'apps' && !a.context?.lgtv && a.context?.ip === tv.ip)));
        if (acc) {
          this.log.info(`[${tv.label || tv.name}] Kept "${acc.displayName}" after the MAC address changed`);
        }
      }
      if (acc) {
        keep.add(acc.UUID);
      }
      if (!acc) {
        keep.add(id);
        acc = new this.api.platformAccessory(sanitizeName(name, 'LG TV'), id, category);
        register.push(acc);
      }
      acc.context.lgtv = { ip: tv.ip, role };
      return acc;
    };

    for (const tv of this.config.tvs || []) {
      if (!tv || !tv.ip) {
        this.log.warn('A TV without an IP address was skipped. Its accessories in Home are kept.');
        skipped++;
        continue;
      }
      if (!validTvAddress(tv.ip)) {
        this.log.error(`The TV address "${tv.ip}" is not valid, this TV was skipped. Check the IP address in the settings. Its accessories in Home are kept.`);
        skipped++;
        continue;
      }
      if (!tv.name) {
        tv.name = `LG TV ${tv.ip}`;
      }
      const key = `${PLUGIN_NAME}:${normalizeMac(tv.mac) || tv.ip}`;

      // the app switches group (same identity as in 1.x)
      let appsAcc;
      if ((tv.apps || []).length && tv.appsEnabled !== false) {
        appsAcc = bridged(uuid.generate(key), tv.appsName || tv.name, Categories.SWITCH, tv, 'apps');
        appsAcc.context.ip = tv.ip;
      }
      const device = new TvControls(this, tv, appsAcc);
      this.tvs.push(device);

      if (tv.tvAccessory) {
        if (!tv.mac) {
          this.log.warn(`[${tv.label || tv.name}] The TV accessory needs the MAC address.`);
        } else {
          device.tvAccessory = new TvAccessory(device);
          device.tvAccessory.publish();
          this.log.info(`[${tv.label || tv.name}] TV accessory ready (${device.tvAccessory.inputs.size} inputs)`);
        }
      }
      if (device.volumeMode === 'separate') {
        const acc = bridged(uuid.generate(`${key}:volume`), tv.volumeName || DEFAULT_VOLUME_NAME, Categories.LIGHTBULB, tv, 'volume');
        device.volume = new VolumeControl(device, acc, 'volume');
        this._info(acc, tv);
      }
      // 'both' = during a move: inside the TV and in their own group
      if (device.notificationsMode === 'separate' || device.notificationsMode === 'both') {
        const acc = bridged(uuid.generate(`${key}:notifications`), tv.notificationsName || DEFAULT_NOTIFICATIONS_NAME, Categories.SWITCH, tv, 'notifications');
        device.notifications = new NotificationButtons(device, acc, (i) => `notify:${i}`);
        this._info(acc, tv);
        for (const s of [...acc.services]) {
          if (String(s.subtype || '').startsWith('notify:') && !device.notifications.wanted.has(s.subtype)) {
            acc.removeService(s);
          }
        }
      }
      const lang = this.config.messagesLanguage || 'he';
      if (tv.sleepTimer?.enabled) {
        const acc = bridged(uuid.generate(`${key}:sleep`), tv.sleepTimer.name || texts(lang).sleepName, Categories.SWITCH, tv, 'sleep');
        device.sleep = new SleepTimer(device, acc, lang);
        this._info(acc, tv);
      }
      // optional extras, each in its own group (off unless turned on)
      const extraName = (k) => tv[k]?.groupName || EXTRA_NAMES[k][lang === 'en' ? 'en' : 'he'];
      const extras = [
        ['soundOutput', Categories.SWITCH, SoundOutputSwitches, (c) => c.enabled],
        ['mute', Categories.SWITCH, MuteSwitch, (c) => c.enabled],
        ['pictureMode', Categories.SWITCH, PictureModeSwitches, (c) => c.enabled],
        ['screenOff', Categories.SWITCH, ScreenOffSwitch, (c) => c.enabled],
        ['channels', Categories.SWITCH, ChannelSwitches, (c) => c.enabled && (c.list || []).length],
        ['screenSaver', Categories.SENSOR, ScreenSaverSensor, (c) => c.enabled],
        ['appSensors', Categories.SENSOR, AppSensors, (c) => c.enabled && (c.apps || []).length],
        ['playback', Categories.SENSOR, PlaybackSensors, (c) => c.enabled],
        ['watching', Categories.SENSOR, WatchingSensor, (c) => c.enabled],
        ['hdmi', Categories.SWITCH, HdmiSwitches, (c) => c.enabled],
        ['keySwitches', Categories.SWITCH, function Keys(d, a) { return new KeySwitches(d, a, parseKeys); }, (c) => c.enabled && (c.list || []).length],
        ['remoteButtons', Categories.SWITCH, RemoteButtons, (c) => c.enabled],
        ['backlight', Categories.LIGHTBULB, BacklightDimmer, (c) => c.enabled],
        ['energySaving', Categories.SWITCH, EnergySwitch, (c) => c.enabled],
      ];
      device.extras = {};
      for (const [k, category, Kind, on] of extras) {
        if (tv[k] && on(tv[k])) {
          const acc = bridged(uuid.generate(`${key}:${k}`), extraName(k), category, tv, k);
          device.extras[k] = new Kind(device, acc, lang);
          this._info(acc, tv);
        }
      }
      if (tv.appRules?.enabled && (tv.appRules.rules || []).length) {
        const acc = bridged(uuid.generate(`${key}:appRules`), tv.appRules.groupName || (lang === 'en' ? 'App limits' : 'הגבלת אפליקציות'), Categories.SWITCH, tv, 'appRules');
        device.appRules = new AppRules(device, acc, lang, { tickMs: tv.appRules.tickMs });
        this._info(acc, tv);
      }
      if (tv.bedtime?.enabled) {
        const acc = bridged(uuid.generate(`${key}:bedtime`), tv.bedtime.name || texts(lang).bedtimeName, Categories.SWITCH, tv, 'bedtime');
        device.bedtime = new Bedtime(device, acc, lang);
        this._info(acc, tv);
      }
    }

    if (register.length) {
      this.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, register);
      register.forEach((a) => this.log.info(`Added "${a.displayName}"`));
    }
    const existing = [...this.cached.values()].filter((a) => keep.has(a.UUID));
    if (existing.length) {
      this.api.updatePlatformAccessories(existing);
    }
    // a TV that was skipped (empty or wrong address) keeps its accessories,
    // so a typing mistake does not remove rooms and automations in Home
    const stale = [...this.cached.values()].filter((a) => !keep.has(a.UUID));
    if (stale.length && skipped) {
      this.log.warn(`${stale.length} accessories were kept because a TV was skipped. Fix the TV address and restart.`);
      // nothing controls them until the address is fixed: show "No Response"
      stale.forEach((a) => this._noResponse(a));
      this.api.updatePlatformAccessories(stale);
    } else if (stale.length) {
      this.api.unregisterPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, stale);
      stale.forEach((a) => this.log.info(`Removed "${a.displayName}" (no longer configured)`));
    }
  }

  _noResponse(acc) {
    const { Service, HapStatusError, HAPStatus } = this.api.hap;
    const fail = () => (HapStatusError
      ? new HapStatusError(HAPStatus?.SERVICE_COMMUNICATION_FAILURE ?? -70402)
      : new Error('No Response'));
    for (const service of acc.services) {
      if (service.UUID === Service.AccessoryInformation.UUID) {
        continue;
      }
      const chars = service.characteristics instanceof Map ? [...service.characteristics.values()] : (service.characteristics || []);
      for (const c of chars) {
        c.onGet(() => { throw fail(); });
        c.onSet(() => { throw fail(); });
        c.updateValue(fail());
      }
    }
  }

  _info(acc, tv) {
    const { Service, Characteristic } = this.api.hap;
    acc.getService(Service.AccessoryInformation)
      .setCharacteristic(Characteristic.Manufacturer, 'LG Electronics')
      .setCharacteristic(Characteristic.Model, 'LG TV Controls')
      .setCharacteristic(Characteristic.SerialNumber, normalizeMac(tv.mac) || tv.ip)
      .setCharacteristic(Characteristic.FirmwareRevision, this.version);
  }
}

function readVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    return pkg.version;
  } catch (e) {
    return '1.0.0';
  }
}
