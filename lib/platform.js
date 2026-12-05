// LG TV Controls platform: one regular (bridged) accessory per TV, holding
// one switch per app. The switches are not part of a Television accessory,
// so Apple Home keeps them (and their automations) stable.
import fs from 'node:fs';
import path from 'node:path';
import WebOsClient from './WebOsClient.js';

export const PLUGIN_NAME = 'homebridge-lgtv-controls';
export const PLATFORM_NAME = 'LGTVControls';

const SUBTYPE_PREFIX = 'app:';
const DEFAULT_WAKE_TIMEOUT_S = 30;
const BOUNCE_BACK_MS = 1000;

export function normalizeMac(mac) {
  return String(mac || '').replace(/[^0-9a-f]/gi, '').toUpperCase();
}

// HomeKit names must start and end with a letter or number and must not
// contain symbols such as "+". Hebrew letters are fine.
export function sanitizeName(name, fallback = 'App') {
  let n = String(name ?? '')
    .replace(/\+/g, ' Plus ')
    .replace(/[״"]/g, '')
    .replace(/[^\p{L}\p{N} '.,\-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  n = n.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '');
  return n || fallback;
}

class TvControls {
  constructor(platform, tvConfig, accessory) {
    this.platform = platform;
    this.log = platform.log;
    this.hap = platform.api.hap;
    this.config = tvConfig;
    this.name = tvConfig.name;
    this.accessory = accessory;
    this.switches = new Map(); // subtype -> { service, app }
    this.state = { connected: false, on: false, appId: null };
    this.pendingAppId = null;
    this.pendingTimer = null;

    const storage = platform.api.user.storagePath();
    this.client = new WebOsClient({
      name: this.name,
      ip: tvConfig.ip,
      mac: tvConfig.mac,
      broadcastAddress: tvConfig.broadcastAddress,
      ssl: tvConfig.ssl ?? 'auto',
      port: tvConfig.port,
      keyFile: tvConfig.keyFile || findWebOsTvKeyFile(storage, tvConfig.ip, tvConfig.mac),
      ownKeyFile: path.join(storage, '.lgtvControls', `keyFile_${normalizeMac(tvConfig.mac) || tvConfig.ip}`),
      log: this.log,
    });
    this.client.on('state', (state) => {
      this.state = state;
      if (state.on && this.pendingAppId && state.appId === this.pendingAppId) {
        this._clearPending();
      }
      this.refresh();
    });

    this.setupServices();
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
        this.log.warn(`[${this.name}] An app without appId was skipped.`);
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
        this.log.info(`[${this.name}] Removing switch "${service.displayName}" (no longer configured)`);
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
      this.openApp(entry.app).catch((err) => this.log.warn(`[${this.name}] Could not open ${entry.app.name}: ${err.message}`));
    } else {
      this.onSwitchOff(entry).catch((err) => this.log.warn(`[${this.name}] ${err.message}`));
    }
  }

  async openApp(app) {
    const wakeTimeoutMs = (Number(this.config.wakeTimeout) || DEFAULT_WAKE_TIMEOUT_S) * 1000;
    this._setPending(app.appId, wakeTimeoutMs + 15000);

    if (!this.client.isOn) {
      this.log.info(`[${this.name}] Turning on the TV to open ${app.name}`);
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
    this.log.info(`[${this.name}] Opened ${app.name}`);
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

function findWebOsTvKeyFile(storage, ip, mac) {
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

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export class LGTVControlsPlatform {
  constructor(log, config, api) {
    this.log = log;
    this.config = config || {};
    this.api = api;
    this.cached = new Map();
    this.tvs = [];
    this.version = readVersion();

    api.on('didFinishLaunching', () => this.setup());
    api.on('shutdown', () => this.tvs.forEach((tv) => tv.client.stop()));
  }

  configureAccessory(accessory) {
    this.cached.set(accessory.UUID, accessory);
  }

  setup() {
    const { uuid, Categories } = this.api.hap;
    const keep = new Set();

    for (const tv of this.config.tvs || []) {
      if (!tv || !tv.ip) {
        this.log.warn('A TV without an IP address was skipped.');
        continue;
      }
      if (!tv.name) {
        tv.name = `LG TV ${tv.ip}`;
      }
      const id = uuid.generate(`${PLUGIN_NAME}:${normalizeMac(tv.mac) || tv.ip}`);
      keep.add(id);
      let accessory = this.cached.get(id);
      const isNew = !accessory;
      if (isNew) {
        accessory = new this.api.platformAccessory(sanitizeName(tv.name, 'LG TV'), id, Categories.SWITCH);
      }
      accessory.context.ip = tv.ip;
      this.tvs.push(new TvControls(this, tv, accessory));
      if (isNew) {
        this.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, [accessory]);
        this.log.info(`Added "${tv.name}" with ${(tv.apps || []).length} app switches`);
      } else {
        this.api.updatePlatformAccessories([accessory]);
      }
    }

    const stale = [...this.cached.values()].filter((a) => !keep.has(a.UUID));
    if (stale.length) {
      this.api.unregisterPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, stale);
      stale.forEach((a) => this.log.info(`Removed "${a.displayName}" (no longer configured)`));
    }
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
