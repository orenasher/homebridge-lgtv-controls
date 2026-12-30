// The TV itself (power, inputs, remote, speaker), plus "volume" and
// "notifications", which can live inside the TV accessory or as their own
// regular accessories.
//
// Moving from homebridge-webos-tv without breaking automations:
// Apple Home recognises an accessory by its identity and the ids of the
// services inside it. The TV accessory here is built with exactly the same
// identity (UUID from MAC + IP), the same service types and the same
// subtypes as homebridge-webos-tv (tvService, tvSpeakerService, input_N,
// volumeService, notificationButtonServiceN), and it reuses that plugin's
// saved input numbers. Homebridge then hands it the same pairing and the
// same ids, so Home sees the very same TV.
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeName, normalizeMac, MAX_SERVICES } from './util.js';

const NOT_EXISTING_INPUT = 999999;
const DEFAULT_INPUTS_LIMIT = 45;
const MAX_INPUTS = 95; // HomeKit: max 100 services per accessory
const BUTTON_RESET_MS = 300;
export const DEFAULT_VOLUME_NAME = 'עוצמת הקול';
export const DEFAULT_NOTIFICATIONS_NAME = 'הודעות';

// ---------- saved inputs (numbers, names, visibility) ----------

export class InputStore {
  constructor({ storage, tv, log }) {
    this.log = log;
    this.name = tv.label || tv.name;
    const macPlain = String(tv.mac || '').split(':').join('');
    this.file = path.join(storage, '.lgtvControls', `inputs_${normalizeMac(tv.mac) || tv.ip}.json`);
    this.data = { identifiers: {}, config: {}, available: [] };

    if (this._load()) {
      return;
    }
    // first run: take over what homebridge-webos-tv saved for this TV
    const legacyDir = tv.legacyPrefsDir || path.join(storage, '.webosTv');
    const read = (prefix) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(legacyDir, `${prefix}_${macPlain}`), 'utf8'));
      } catch (e) {
        return undefined;
      }
    };
    const ids = read('inputIdentifiers');
    const conf = read('inputsConfg');
    const avail = read('inputsAvailable');
    if (ids && typeof ids === 'object' && !Array.isArray(ids)) {
      this.data.identifiers = ids;
    }
    if (conf && typeof conf === 'object' && !Array.isArray(conf)) {
      this.data.config = conf;
    }
    if (Array.isArray(avail)) {
      this.data.available = avail.filter((a) => a && a.appId).map((a) => ({ appId: a.appId, name: a.name }));
    }
    // input names from the old plugin's settings (e.g. "PS5 קונסולת משחקים")
    for (const input of tv.legacyInputs || []) {
      if (input?.appId && input.name) {
        this.data.config[input.appId] = { ...(this.data.config[input.appId] || {}), name: input.name };
        if (this.data.config[input.appId].visible === undefined) {
          this.data.config[input.appId].visible = true;
        }
        if (!this.data.available.some((a) => a.appId === input.appId)) {
          this.data.available.push({ appId: input.appId, name: input.name });
        }
      }
    }
    const imported = Object.keys(this.data.identifiers).length;
    if (imported || this.data.available.length) {
      this.log.info(`[${this.name}] Imported ${this.data.available.length} inputs (${imported} saved numbers) from homebridge-webos-tv`);
    }
    this.save();
  }

  _load() {
    try {
      const d = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = { identifiers: d.identifiers || {}, config: d.config || {}, available: d.available || [] };
      return true;
    } catch (e) {
      return false;
    }
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
    } catch (err) {
      this.log.warn(`[${this.name}] Could not save the inputs: ${err.message}`);
    }
  }
}

// ---------- the TV accessory ----------

export class TvAccessory {
  constructor(device) {
    this.device = device;
    this.platform = device.platform;
    this.log = device.log;
    this.hap = device.hap;
    this.client = device.client;
    this.config = device.config;
    this.name = device.name;
    this.tag = device.tag;
    const { Service, Characteristic, uuid, Categories } = this.hap;
    this.S = Service;
    this.C = Characteristic;

    this.store = new InputStore({ storage: device.storage, tv: this.config, log: this.log });
    this.inputsLimit = Math.max(1, Math.min(MAX_INPUTS, Number(this.config.inputsLimit) || DEFAULT_INPUTS_LIMIT));
    this.freeInputs = []; // dummy InputSource services not used yet
    this.inputs = new Map(); // identifier -> { appId, name, params, service }

    // same UUID as homebridge-webos-tv: mac + ip, exactly as written in the settings
    this.accessory = new this.platform.api.platformAccessory(sanitizeName(this.name, 'TV'), uuid.generate(this.config.mac + this.config.ip), Categories.TELEVISION);

    this._info();
    this._tvService();
    this._speaker();
    this._inputs();
    if (device.volumeMode === 'inside') {
      device.volume = new VolumeControl(device, this.accessory, 'volumeService');
    }
    if (device.notificationsMode === 'inside' || device.notificationsMode === 'both') {
      device.notificationsInside = new NotificationButtons(device, this.accessory, (i) => `notificationButtonService${i}`);
    }

    this.client.on('state', () => this.refresh());
    this.client.on('audio', () => this.refresh());
    this.client.on('launchPoints', (list) => this._onLaunchPoints(list));
  }

  publish() {
    this.platform.api.publishExternalAccessories(this.platform.pluginName, [this.accessory]);
  }

  _info() {
    const { C } = this;
    this.accessory.getService(this.S.AccessoryInformation)
      .setCharacteristic(C.Name, sanitizeName(this.name, 'TV'))
      .setCharacteristic(C.Manufacturer, 'LG Electronics')
      .setCharacteristic(C.Model, 'webOS TV')
      .setCharacteristic(C.SerialNumber, `LG TV Controls (${this.platform.version})`)
      .setCharacteristic(C.FirmwareRevision, this.platform.version);
  }

  _tvService() {
    const { C, S } = this;
    const tv = new S.Television(sanitizeName(this.name, 'TV'), 'tvService');
    setConfiguredName(tv, C, this.name);
    tv.setCharacteristic(C.SleepDiscoveryMode, C.SleepDiscoveryMode.ALWAYS_DISCOVERABLE);
    tv.setCharacteristic(C.ActiveIdentifier, NOT_EXISTING_INPUT);
    tv.getCharacteristic(C.Active)
      .onGet(() => (this.client.shownOn ? C.Active.ACTIVE : C.Active.INACTIVE))
      .onSet((v) => this._setPower(v === C.Active.ACTIVE));
    tv.getCharacteristic(C.ActiveIdentifier)
      .onGet(() => this._activeIdentifier())
      .onSet((id) => this._setInput(id));
    tv.getCharacteristic(C.RemoteKey).onSet((key) => this._remoteKey(key));
    tv.getCharacteristic(C.PowerModeSelection).onSet(() => this._button('MENU'));
    this.accessory.addService(tv);
    this.tvService = tv;
  }

  _speaker() {
    const { C, S } = this;
    const name = `${this.name} Volume`;
    const sp = new S.TelevisionSpeaker(sanitizeName(name, 'Volume'), 'tvSpeakerService');
    sp.setCharacteristic(C.Active, C.Active.ACTIVE)
      .setCharacteristic(C.VolumeControlType, C.VolumeControlType.ABSOLUTE);
    sp.getCharacteristic(C.VolumeSelector).onSet((v) => {
      const p = v === C.VolumeSelector.DECREMENT ? this.client.volumeDown() : this.client.volumeUp();
      p.catch((err) => this.log.debug(`[${this.tag}] Volume: ${err.message}`));
    });
    sp.getCharacteristic(C.Mute)
      .onGet(() => this.client.muted)
      .onSet((v) => this.client.setMute(v).catch((err) => this.log.debug(`[${this.tag}] Mute: ${err.message}`)));
    sp.addCharacteristic(C.Volume)
      .onGet(() => this.client.volume)
      .onSet((v) => this.client.setVolume(v).catch((err) => this.log.debug(`[${this.tag}] Volume: ${err.message}`)));
    setConfiguredName(sp, C, name);
    this.tvService.addLinkedService(sp);
    this.accessory.addService(sp);
    this.speaker = sp;
  }

  // ----- inputs -----

  _inputs() {
    const { C, S } = this;
    // keep room for the other services (HomeKit allows 100 per accessory,
    // HAP-NodeJS adds one itself, and one is kept for the volume)
    const room = MAX_SERVICES - this.accessory.services.length - 1;
    if (this.inputsLimit > room) {
      this.log.warn(`[${this.tag}] Max inputs lowered from ${this.inputsLimit} to ${room} (HomeKit allows 100 services per accessory).`);
      this.inputsLimit = Math.max(1, room);
    }
    for (let i = 0; i < this.inputsLimit; i++) {
      const input = new S.InputSource('dummy', `input_${i}`);
      input.setCharacteristic(C.Identifier, i)
        .setCharacteristic(C.IsConfigured, C.IsConfigured.NOT_CONFIGURED)
        .setCharacteristic(C.TargetVisibilityState, C.TargetVisibilityState.HIDDEN)
        .setCharacteristic(C.CurrentVisibilityState, C.CurrentVisibilityState.HIDDEN);
      setConfiguredName(input, C, 'dummy');
      this.tvService.addLinkedService(input);
      this.accessory.addService(input);
      this.freeInputs.push(input);
    }
    this._addInputs(this.store.data.available, false);
  }

  _takeFreeInput(appId) {
    const ids = this.store.data.identifiers;
    const saved = ids[appId];
    if (Number.isInteger(saved)) {
      const idx = this.freeInputs.findIndex((s) => s.getCharacteristic(this.C.Identifier).value === saved);
      if (idx >= 0) {
        return this.freeInputs.splice(idx, 1)[0];
      }
    }
    const reserved = new Set(Object.entries(ids).filter(([a]) => a !== appId).map(([, v]) => v));
    let idx = this.freeInputs.findIndex((s) => !reserved.has(s.getCharacteristic(this.C.Identifier).value));
    if (idx < 0) {
      // reuse a number reserved by an app that is not installed anymore
      const present = new Set([...this.inputs.values()].map((i) => i.appId));
      idx = this.freeInputs.findIndex((s) => {
        const id = s.getCharacteristic(this.C.Identifier).value;
        const owner = Object.keys(ids).find((a) => ids[a] === id);
        return !owner || !present.has(owner);
      });
    }
    return idx >= 0 ? this.freeInputs.splice(idx, 1)[0] : undefined;
  }

  _addInputs(list, newAreVisible) {
    const { C } = this;
    const data = this.store.data;
    let changed = false;
    for (const item of list) {
      const appId = String(item.appId || '').replace(/\s/g, '');
      if (!appId || [...this.inputs.values()].some((i) => i.appId === appId)) {
        continue;
      }
      const service = this._takeFreeInput(appId);
      if (!service) {
        this.log.warn(`[${this.tag}] Inputs limit (${this.inputsLimit}) reached, "${item.name || appId}" was not added.`);
        break;
      }
      const id = service.getCharacteristic(C.Identifier).value;
      if (data.identifiers[appId] !== id) {
        data.identifiers[appId] = id;
        changed = true;
      }
      if (!data.config[appId]) {
        data.config[appId] = { name: item.name || appId, visible: newAreVisible };
        changed = true;
      }
      const conf = data.config[appId];
      const name = sanitizeName(conf.name || item.name || appId, appId);
      const visible = conf.visible === true;
      service.setCharacteristic(C.Name, name)
        .setCharacteristic(C.IsConfigured, C.IsConfigured.CONFIGURED)
        .setCharacteristic(C.InputSourceType, C.InputSourceType.APPLICATION)
        .setCharacteristic(C.TargetVisibilityState, visible ? C.TargetVisibilityState.SHOWN : C.TargetVisibilityState.HIDDEN)
        .setCharacteristic(C.CurrentVisibilityState, visible ? C.CurrentVisibilityState.SHOWN : C.CurrentVisibilityState.HIDDEN);
      setConfiguredName(service, C, name);
      service.getCharacteristic(C.TargetVisibilityState).onSet((state) => {
        const shown = state === C.TargetVisibilityState.SHOWN;
        data.config[appId] = { ...data.config[appId], visible: shown };
        service.getCharacteristic(C.CurrentVisibilityState).updateValue(shown ? C.CurrentVisibilityState.SHOWN : C.CurrentVisibilityState.HIDDEN);
        this.store.save();
      });
      service.getCharacteristic(C.ConfiguredName).onSet((value) => {
        data.config[appId] = { ...data.config[appId], name: String(value) };
        this.store.save();
      });
      this.inputs.set(id, { appId, name, params: item.params || {}, service });
      if (!data.available.some((a) => a.appId === appId)) {
        data.available.push({ appId, name: item.name || appId });
        changed = true;
      }
    }
    if (changed) {
      this.store.save();
    }
  }

  // the TV reported its installed apps: add the new ones automatically
  _onLaunchPoints(list) {
    const known = new Set([...this.inputs.values()].map((i) => i.appId));
    const fresh = list.filter((a) => !known.has(a.appId));
    if (fresh.length) {
      this.log.info(`[${this.tag}] New apps found on the TV: ${fresh.map((a) => a.name).join(', ')}`);
      this._addInputs(fresh, true);
    }
  }

  _activeIdentifier() {
    if (!this.client.shownOn) {
      return NOT_EXISTING_INPUT;
    }
    for (const [id, input] of this.inputs) {
      if (input.appId === this.client.appId) {
        return id;
      }
    }
    return NOT_EXISTING_INPUT;
  }

  _setInput(id) {
    const input = this.inputs.get(id);
    if (!input) {
      return;
    }
    this.device.openApp({ appId: input.appId, name: input.name, params: input.params })
      .catch((err) => this.log.warn(`[${this.tag}] Could not open ${input.name}: ${err.message}`));
  }

  _setPower(on) {
    if (on && !this.client.isOn) {
      this.log.info(`[${this.tag}] Turning on`);
      this.client.wake();
    } else if (!on && this.client.isOn) {
      this.log.info(`[${this.tag}] Turning off`);
      this.client.turnOff().catch((err) => this.log.warn(`[${this.tag}] Could not turn off: ${err.message}`));
    }
  }

  _button(name) {
    this.client.sendButton(name).catch((err) => this.log.debug(`[${this.tag}] Button ${name}: ${err.message}`));
  }

  _remoteKey(key) {
    const K = this.C.RemoteKey;
    const map = {
      [K.ARROW_UP]: 'UP',
      [K.ARROW_DOWN]: 'DOWN',
      [K.ARROW_LEFT]: 'LEFT',
      [K.ARROW_RIGHT]: 'RIGHT',
      [K.SELECT]: 'ENTER',
      [K.BACK]: 'BACK',
      [K.EXIT]: 'EXIT',
      [K.INFORMATION]: 'INFO',
      [K.REWIND]: 'REWIND',
      [K.FAST_FORWARD]: 'FASTFORWARD',
    };
    if (key === K.PLAY_PAUSE) {
      this.playing = !this.playing;
      (this.playing ? this.client.mediaPlay() : this.client.mediaPause())
        .catch((err) => this.log.debug(`[${this.tag}] Play/pause: ${err.message}`));
      return;
    }
    if (map[key]) {
      this._button(map[key]);
    }
  }

  refresh() {
    const { C } = this;
    this.tvService.getCharacteristic(C.Active).updateValue(this.client.shownOn ? C.Active.ACTIVE : C.Active.INACTIVE);
    this.tvService.getCharacteristic(C.ActiveIdentifier).updateValue(this._activeIdentifier());
    this.speaker.getCharacteristic(C.Mute).updateValue(this.client.muted);
    this.speaker.getCharacteristic(C.Volume).updateValue(this.client.volume);
  }
}

// ---------- volume (dimmer): inside the TV or its own accessory ----------

export class VolumeControl {
  constructor(device, accessory, subtype) {
    this.device = device;
    this.client = device.client;
    this.log = device.log;
    const { Service: S, Characteristic: C } = device.hap;
    this.C = C;
    const name = device.config.volumeName || DEFAULT_VOLUME_NAME;
    let bulb = accessory.getServiceById(S.Lightbulb, subtype);
    if (!bulb) {
      bulb = new S.Lightbulb(sanitizeName(name, 'Volume'), subtype);
      accessory.addService(bulb);
    }
    setConfiguredName(bulb, C, name);
    bulb.getCharacteristic(C.On)
      .onGet(() => this.client.shownOn && !this.client.muted)
      .onSet((on) => {
        if (!this.client.isOn) {
          setTimeout(() => bulb.getCharacteristic(C.On).updateValue(false), BUTTON_RESET_MS);
          return;
        }
        this.client.setMute(!on).catch((err) => {
          this.log.warn(`[${device.tag}] Could not ${on ? 'unmute' : 'mute'}: ${err.message}`);
          this.refresh(); // show the real state again
        });
      });
    if (!bulb.testCharacteristic(C.Brightness)) {
      bulb.addCharacteristic(C.Brightness);
    }
    bulb.getCharacteristic(C.Brightness)
      .onGet(() => this.client.volume)
      .onSet((v) => {
        if (this.client.isOn) {
          this.client.setVolume(v).catch((err) => {
            this.log.warn(`[${device.tag}] Could not change the volume: ${err.message}`);
            this.refresh(); // show the real volume again
          });
        }
      });
    this.service = bulb;
    this.client.on('audio', () => this.refresh());
    this.client.on('state', () => this.refresh());
  }

  refresh() {
    this.service.getCharacteristic(this.C.On).updateValue(this.client.shownOn && !this.client.muted);
    this.service.getCharacteristic(this.C.Brightness).updateValue(this.client.volume);
  }
}

// ---------- notification switches: inside the TV or their own group ----------

export class NotificationButtons {
  constructor(device, accessory, subtypeFor) {
    const { Service: S, Characteristic: C } = device.hap;
    this.services = [];
    const wanted = new Set();
    (device.config.notifications || []).forEach((n, i) => {
      // a message is text, or { message, name, long }:
      // name = the switch name in Home, long = stays on the screen longer
      const message = typeof n === 'string' ? n : n?.message;
      if (!message) {
        return;
      }
      const long = typeof n === 'object' && n.long === true;
      // image = a picture next to the message (web address or file)
      const image = typeof n === 'object' && n.image ? String(n.image).trim() : '';
      const switchText = (typeof n === 'object' && n.name) || message;
      const subtype = subtypeFor(i, message);
      wanted.add(subtype);
      // optional word before every message switch name (like the app switches)
      const prefix = String(device.config.notificationsPrefix || '').trim();
      const label = prefix && !switchText.toLowerCase().startsWith(prefix.toLowerCase()) ? `${prefix} ${switchText}` : switchText;
      const name = sanitizeName(label, 'Message');
      let sw = accessory.getServiceById(S.Switch, subtype);
      if (!sw && accessory.services.length >= MAX_SERVICES) {
        if (!this.fullWarned) {
          this.fullWarned = true;
          device.log.warn(`[${device.tag}] HomeKit allows 100 services per accessory: some messages were not added. Show messages as a separate group, or lower "Max inputs".`);
        }
        return;
      }
      if (!sw) {
        sw = new S.Switch(name, subtype);
        accessory.addService(sw);
      }
      setConfiguredName(sw, C, name);
      sw.getCharacteristic(C.On)
        .onGet(() => false)
        .onSet((on) => {
          if (!on) {
            return;
          }
          setTimeout(() => sw.getCharacteristic(C.On).updateValue(false), BUTTON_RESET_MS);
          if (!device.client.isOn) {
            device.log.debug(`[${device.tag}] TV is off, message not shown: ${message}`);
            return;
          }
          const show = long && !image
            ? device.client.showLongMessage(message, Number(device.config.longMessageSeconds) || 20)
            : device.client.showToast(message, image);
          show.catch((err) => device.log.warn(`[${device.tag}] Could not show the message: ${err.message}`));
        });
      this.services.push(sw);
    });
    this.wanted = wanted;
  }
}

export function setConfiguredName(service, C, name) {
  if (!service.testCharacteristic(C.ConfiguredName)) {
    service.addOptionalCharacteristic(C.ConfiguredName);
  }
  service.setCharacteristic(C.ConfiguredName, sanitizeName(name, 'Unnamed'));
}
