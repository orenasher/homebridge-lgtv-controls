// Optional extras, each in its own group in Apple Home and off by default:
// sound output, mute, picture mode, screen off, channels, screen saver sensor.
import { sanitizeName } from './util.js';
import { setConfiguredName } from './TvAccessory.js';

const RESET_MS = 1000;

export const SOUND_OUTPUTS = {
  tv_speaker: { en: 'TV speakers', he: 'רמקולי הטלוויזיה' },
  external_arc: { en: 'HDMI ARC', he: 'HDMI ARC' },
  external_optical: { en: 'Optical', he: 'אופטי' },
  bt_soundbar: { en: 'Bluetooth', he: 'בלוטוס' },
  headphone: { en: 'Headphones', he: 'אוזניות' },
  lineout: { en: 'Line out', he: 'יציאת קו' },
  tv_external_speaker: { en: 'TV + external speaker', he: 'טלוויזיה ורמקול חיצוני' },
};
export const DEFAULT_SOUND_OUTPUTS = ['tv_speaker', 'external_arc', 'external_optical', 'bt_soundbar'];

export const PICTURE_MODES = {
  standard: { en: 'Standard', he: 'רגיל' },
  vivid: { en: 'Vivid', he: 'חי' },
  eco: { en: 'Eco', he: 'חסכוני' },
  cinema: { en: 'Cinema', he: 'קולנוע' },
  sports: { en: 'Sports', he: 'ספורט' },
  game: { en: 'Game', he: 'משחק' },
  filmMaker: { en: 'Filmmaker', he: 'במאי' },
  expert1: { en: 'Expert (bright)', he: 'מומחה (בהיר)' },
  expert2: { en: 'Expert (dark)', he: 'מומחה (כהה)' },
};
export const DEFAULT_PICTURE_MODES = ['standard', 'vivid', 'cinema', 'sports', 'game'];

export const EXTRA_NAMES = {
  soundOutput: { en: 'Sound output', he: 'יציאת קול' },
  mute: { en: 'Mute', he: 'השתקה' },
  pictureMode: { en: 'Picture mode', he: 'מצב תמונה' },
  screenOff: { en: 'Screen off', he: 'מסך כבוי' },
  channels: { en: 'Channels', he: 'ערוצים' },
  screenSaver: { en: 'Screen saver', he: 'שומר מסך' },
};

const lang2 = (lang) => (lang === 'en' ? 'en' : 'he');

// a list item is "id" or { id, name }
function items(list, defaults, table, lang) {
  const out = [];
  const seen = new Set();
  for (const raw of (Array.isArray(list) && list.length ? list : defaults)) {
    const id = String(typeof raw === 'object' && raw ? raw.id : raw || '').trim();
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    const name = (typeof raw === 'object' && raw?.name) || table[id]?.[lang2(lang)] || id;
    out.push({ id, name: String(name) });
  }
  return out;
}

function prefixName(prefix, name) {
  const p = String(prefix || '').trim();
  return p && !name.toLowerCase().startsWith(p.toLowerCase()) ? `${p} ${name}` : name;
}

function removeOthers(accessory, prefix, wanted) {
  for (const s of [...accessory.services]) {
    if (String(s.subtype || '').startsWith(prefix) && !wanted.has(s.subtype)) {
      accessory.removeService(s);
    }
  }
}

// One switch per choice; only the active one is on (like radio buttons).
class ChoiceSwitches {
  constructor(device, accessory, { kind, list, prefix, current, choose, event }) {
    const { Service: S, Characteristic: C } = device.hap;
    this.device = device;
    this.C = C;
    this.current = current;
    this.switches = new Map();
    const wanted = new Set();
    for (const item of list) {
      const subtype = `${kind}:${item.id}`;
      wanted.add(subtype);
      const name = sanitizeName(prefixName(prefix, item.name), item.id);
      let sw = accessory.getServiceById(S.Switch, subtype);
      if (!sw) {
        sw = accessory.addService(S.Switch, name, subtype);
      }
      setConfiguredName(sw, C, name);
      sw.getCharacteristic(C.On)
        .onGet(() => device.client.shownOn && current() === item.id)
        .onSet((on) => {
          if (!on || !device.client.isOn) {
            // the active choice can't be turned "off"; a TV that is off can't change
            setTimeout(() => this.refresh(), RESET_MS);
            return;
          }
          choose(item.id)
            .then(() => device.log.info(`[${device.tag}] ${item.name}`))
            .catch((err) => {
              device.log.warn(`[${device.tag}] Could not change to "${item.name}": ${err.message}`);
              this.pending = null;
              this.refresh();
            });
          this.pending = item.id;
          this.refresh();
        });
      this.switches.set(item.id, sw);
    }
    removeOthers(accessory, `${kind}:`, wanted);
    device.client.on(event, () => {
      this.pending = null;
      this.refresh();
    });
    device.client.on('state', () => this.refresh());
  }

  refresh() {
    const on = this.device.client.shownOn;
    const active = this.pending || this.current();
    for (const [id, sw] of this.switches) {
      sw.getCharacteristic(this.C.On).updateValue(on && active === id);
    }
  }
}

export class SoundOutputSwitches extends ChoiceSwitches {
  constructor(device, accessory, lang) {
    const cfg = device.config.soundOutput || {};
    super(device, accessory, {
      kind: 'sound',
      list: items(cfg.outputs, DEFAULT_SOUND_OUTPUTS, SOUND_OUTPUTS, lang),
      prefix: cfg.prefix,
      current: () => device.client.soundOutput,
      choose: (id) => device.client.setSoundOutput(id),
      event: 'soundOutput',
    });
  }
}

export class PictureModeSwitches extends ChoiceSwitches {
  constructor(device, accessory, lang) {
    const cfg = device.config.pictureMode || {};
    super(device, accessory, {
      kind: 'picture',
      list: items(cfg.modes, DEFAULT_PICTURE_MODES, PICTURE_MODES, lang),
      prefix: cfg.prefix,
      current: () => device.client.pictureMode,
      choose: (id) => device.client.setPictureMode(id),
      event: 'pictureMode',
    });
  }
}

// a switch that is on while the TV is muted
export class MuteSwitch {
  constructor(device, accessory, lang) {
    const { Service: S, Characteristic: C } = device.hap;
    const client = device.client;
    const name = sanitizeName(device.config.mute?.name || EXTRA_NAMES.mute[lang2(lang)], 'Mute');
    let sw = accessory.getServiceById(S.Switch, 'mute');
    if (!sw) {
      sw = accessory.addService(S.Switch, name, 'mute');
    }
    setConfiguredName(sw, C, name);
    const value = () => client.shownOn && Boolean(client.muted);
    sw.getCharacteristic(C.On)
      .onGet(value)
      .onSet((on) => {
        if (!client.isOn) {
          setTimeout(() => sw.getCharacteristic(C.On).updateValue(false), RESET_MS);
          return;
        }
        client.setMute(on).catch((err) => device.log.debug(`[${device.tag}] Mute: ${err.message}`));
      });
    const refresh = () => sw.getCharacteristic(C.On).updateValue(value());
    client.on('audio', refresh);
    client.on('state', refresh);
    this.service = sw;
  }
}

// a switch that is on while only the screen is off (the sound keeps playing)
export class ScreenOffSwitch {
  constructor(device, accessory, lang) {
    const { Service: S, Characteristic: C } = device.hap;
    const client = device.client;
    const name = sanitizeName(device.config.screenOff?.name || EXTRA_NAMES.screenOff[lang2(lang)], 'Screen off');
    let sw = accessory.getServiceById(S.Switch, 'screenOff');
    if (!sw) {
      sw = accessory.addService(S.Switch, name, 'screenOff');
    }
    setConfiguredName(sw, C, name);
    const refresh = () => sw.getCharacteristic(C.On).updateValue(client.screenOff);
    sw.getCharacteristic(C.On)
      .onGet(() => client.screenOff)
      .onSet((off) => {
        if (!client.isOn) {
          setTimeout(refresh, RESET_MS);
          return;
        }
        client.setScreenOff(off)
          .then(() => device.log.info(`[${device.tag}] Screen ${off ? 'off' : 'on'}`))
          .catch((err) => {
            device.log.warn(`[${device.tag}] Could not turn the screen ${off ? 'off' : 'on'}: ${err.message}`);
            setTimeout(refresh, RESET_MS);
          });
      });
    client.on('screen', refresh);
    client.on('state', refresh);
    this.service = sw;
  }
}

// one push button per channel: digits on the remote (any app), or the TV tuner
export class ChannelSwitches {
  constructor(device, accessory) {
    const { Service: S, Characteristic: C } = device.hap;
    const cfg = device.config.channels || {};
    this.switches = new Map();
    const wanted = new Set();
    const seen = new Set();
    for (const ch of cfg.list || []) {
      const number = String(ch?.number ?? '').trim();
      if (!/^\d{1,5}(-\d{1,3})?$/.test(number) || seen.has(number)) {
        continue;
      }
      seen.add(number);
      const subtype = `channel:${number}`;
      wanted.add(subtype);
      const name = sanitizeName(prefixName(cfg.prefix, String(ch.name || number)), `Channel ${number}`);
      let sw = accessory.getServiceById(S.Switch, subtype);
      if (!sw) {
        sw = accessory.addService(S.Switch, name, subtype);
      }
      setConfiguredName(sw, C, name);
      sw.getCharacteristic(C.On)
        .onGet(() => false)
        .onSet((on) => {
          setTimeout(() => sw.getCharacteristic(C.On).updateValue(false), RESET_MS);
          if (on) {
            this.go(device, number, name).catch((err) => device.log.warn(`[${device.tag}] Channel ${number}: ${err.message}`));
          }
        });
      this.switches.set(number, sw);
    }
    removeOthers(accessory, 'channel:', wanted);
  }

  async go(device, number, name) {
    const client = device.client;
    const cfg = device.config.channels || {};
    if (!client.isOn) {
      client.wake();
      await client.waitUntilOn(30000);
      await new Promise((r) => setTimeout(r, Math.max(0, Number(cfg.wakeDelay ?? 6)) * 1000));
    }
    if (cfg.method === 'tuner') {
      await client.openChannel(number);
    } else {
      for (const digit of number.replace('-', '')) {
        await client.sendButton(digit);
        await new Promise((r) => setTimeout(r, 300));
      }
      if (cfg.enter !== false) {
        await client.sendButton('ENTER');
      }
    }
    device.log.info(`[${device.tag}] ${name} (${number})`);
  }
}

// a sensor that shows when the screen saver is on
export class ScreenSaverSensor {
  constructor(device, accessory, lang) {
    const { Service: S, Characteristic: C } = device.hap;
    const client = device.client;
    const name = sanitizeName(device.config.screenSaver?.name || EXTRA_NAMES.screenSaver[lang2(lang)], 'Screen saver');
    let sensor = accessory.getServiceById(S.OccupancySensor, 'screenSaver');
    if (!sensor) {
      sensor = accessory.addService(S.OccupancySensor, name, 'screenSaver');
    }
    setConfiguredName(sensor, C, name);
    const value = () => (client.screenSaver
      ? C.OccupancyDetected.OCCUPANCY_DETECTED
      : C.OccupancyDetected.OCCUPANCY_NOT_DETECTED);
    sensor.getCharacteristic(C.OccupancyDetected).onGet(value);
    let last = C.OccupancyDetected.OCCUPANCY_NOT_DETECTED;
    const refresh = () => {
      const v = value();
      if (v !== last) {
        last = v;
        device.log.info(`[${device.tag}] Screen saver ${client.screenSaver ? 'on' : 'off'}`);
      }
      sensor.getCharacteristic(C.OccupancyDetected).updateValue(v);
    };
    client.on('screen', refresh);
    client.on('state', refresh);
    this.service = sensor;
  }
}
