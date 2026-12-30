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
  appSensors: { en: 'App sensors', he: 'חיישני אפליקציות' },
  playback: { en: 'Play and pause', he: 'הפעלה והשהיה' },
  playing: { en: 'Playing', he: 'מתנגן' },
  paused: { en: 'Paused', he: 'בהשהיה' },
  watching: { en: 'Watching', he: 'צופים בטלוויזיה' },
  hdmi: { en: 'HDMI inputs', he: 'כניסות HDMI' },
  keySwitches: { en: 'Button sequences', he: 'רצפי כפתורים' },
  remoteButtons: { en: 'Remote buttons', he: 'כפתורי שלט' },
  backlight: { en: 'Screen backlight', he: 'תאורת מסך' },
  energySaving: { en: 'Energy saving', he: 'חיסכון באנרגיה' },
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
            .then(() => {
              device.log.info(`[${device.tag}] ${item.name}`);
              this.pending = null; // from here on, show what the TV reports
              this.refresh();
            })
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
        client.setMute(on).catch((err) => {
          device.log.warn(`[${device.tag}] Could not ${on ? 'mute' : 'unmute'}: ${err.message}`);
          refresh(); // show the real state again
        });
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
      if (!await client.waitUntilOn(30000)) {
        throw new Error('the TV did not turn on in time');
      }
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

// ---------- sensors ----------

function sensor(device, accessory, subtype, name, value, events) {
  const { Service: S, Characteristic: C } = device.hap;
  let svc = accessory.getServiceById(S.OccupancySensor, subtype);
  if (!svc) {
    svc = accessory.addService(S.OccupancySensor, name, subtype);
  }
  setConfiguredName(svc, C, name);
  const get = () => (value() ? C.OccupancyDetected.OCCUPANCY_DETECTED : C.OccupancyDetected.OCCUPANCY_NOT_DETECTED);
  svc.getCharacteristic(C.OccupancyDetected).onGet(get);
  const refresh = () => svc.getCharacteristic(C.OccupancyDetected).updateValue(get());
  for (const e of events) {
    device.client.on(e, refresh);
  }
  return svc;
}

// one sensor per chosen app: "detected" while that app is on the screen
export class AppSensors {
  constructor(device, accessory) {
    const cfg = device.config.appSensors || {};
    const wanted = new Set();
    for (const a of cfg.apps || []) {
      const appId = String(a?.appId || '').trim();
      if (!appId || wanted.has(`appSensor:${appId}`)) {
        continue;
      }
      wanted.add(`appSensor:${appId}`);
      const name = sanitizeName(prefixName(cfg.prefix, String(a.name || appId)), appId);
      sensor(device, accessory, `appSensor:${appId}`, name, () => device.client.shownOn && device.client.appId === appId, ['state']);
    }
    const { Service: S } = device.hap;
    for (const s of [...accessory.services]) {
      if (s.UUID === S.OccupancySensor.UUID && String(s.subtype).startsWith('appSensor:') && !wanted.has(s.subtype)) {
        accessory.removeService(s);
      }
    }
  }
}

// "playing" and "paused" sensors (webOS that reports it)
export class PlaybackSensors {
  constructor(device, accessory, lang) {
    const cfg = device.config.playback || {};
    const L = lang2(lang);
    const c = device.client;
    sensor(device, accessory, 'playing', sanitizeName(cfg.playingName || EXTRA_NAMES.playing[L], 'Playing'),
      () => c.shownOn && c.playState === 'playing', ['playback', 'state']);
    sensor(device, accessory, 'paused', sanitizeName(cfg.pausedName || EXTRA_NAMES.paused[L], 'Paused'),
      () => c.shownOn && c.playState === 'paused', ['playback', 'state']);
  }
}

// "someone is watching": on, with the picture on the screen (no screen saver, screen not off)
export class WatchingSensor {
  constructor(device, accessory, lang) {
    const c = device.client;
    const name = sanitizeName(device.config.watching?.name || EXTRA_NAMES.watching[lang2(lang)], 'Watching');
    sensor(device, accessory, 'watching', name, () => c.shownOn && !c.screenSaver && !c.screenOff, ['state', 'screen']);
  }
}

// ---------- switches ----------

async function wakeFirst(device, seconds) {
  const c = device.client;
  if (!c.isOn) {
    c.wake();
    if (!await c.waitUntilOn(30000)) {
      throw new Error('the TV did not turn on in time');
    }
    await new Promise((r) => setTimeout(r, Math.max(0, Number(seconds ?? 6)) * 1000));
  }
}

function pushButton(device, accessory, subtype, name, run) {
  const { Service: S, Characteristic: C } = device.hap;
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
        run().catch((err) => device.log.warn(`[${device.tag}] ${name}: ${err.message}`));
      }
    });
  return sw;
}

export const DEFAULT_HDMI = [1, 2, 3, 4].map((n) => ({ id: `com.webos.app.hdmi${n}`, name: `HDMI ${n}` }));

// one switch per HDMI input; the switch of the input on the screen is on
export class HdmiSwitches {
  constructor(device, accessory) {
    const { Service: S, Characteristic: C } = device.hap;
    const cfg = device.config.hdmi || {};
    const c = device.client;
    this.switches = [];
    const wanted = new Set();
    const list = Array.isArray(cfg.inputs) && cfg.inputs.length ? cfg.inputs : DEFAULT_HDMI;
    for (const raw of list) {
      const id = String(typeof raw === 'object' ? raw.id : raw || '').trim();
      if (!id || wanted.has(`hdmi:${id}`)) {
        continue;
      }
      wanted.add(`hdmi:${id}`);
      const fallback = DEFAULT_HDMI.find((h) => h.id === id)?.name || id;
      const name = sanitizeName(prefixName(cfg.prefix, String((typeof raw === 'object' && raw.name) || fallback)), fallback);
      let sw = accessory.getServiceById(S.Switch, `hdmi:${id}`);
      if (!sw) {
        sw = accessory.addService(S.Switch, name, `hdmi:${id}`);
      }
      setConfiguredName(sw, C, name);
      const value = () => c.shownOn && c.appId === id;
      sw.getCharacteristic(C.On)
        .onGet(value)
        .onSet((on) => {
          if (!on) {
            setTimeout(() => sw.getCharacteristic(C.On).updateValue(value()), RESET_MS);
            return;
          }
          wakeFirst(device, cfg.wakeDelay ?? 4)
            .then(() => c.launch(id))
            .then(() => device.log.info(`[${device.tag}] ${name}`))
            .catch((err) => {
              device.log.warn(`[${device.tag}] ${name}: ${err.message}`);
              sw.getCharacteristic(C.On).updateValue(value());
            });
        });
      this.switches.push([sw, value]);
    }
    removeOthers(accessory, 'hdmi:', wanted);
    c.on('state', () => this.switches.forEach(([sw, v]) => sw.getCharacteristic(C.On).updateValue(v())));
  }
}

// a switch per remote-button sequence, for example "BACK WAIT1 5 0"
export class KeySwitches {
  constructor(device, accessory, parseKeys) {
    const cfg = device.config.keySwitches || {};
    const wanted = new Set();
    (cfg.list || []).forEach((k, i) => {
      const keys = parseKeys(k?.keys);
      if (!keys.length) {
        return;
      }
      const subtype = `keys:${i}`;
      wanted.add(subtype);
      const name = sanitizeName(prefixName(cfg.prefix, String(k.name || keys.join(' '))), `Keys ${i + 1}`);
      pushButton(device, accessory, subtype, name, async () => {
        await wakeFirst(device, cfg.wakeDelay ?? 6);
        await pressKeys(device.client, keys);
        device.log.info(`[${device.tag}] ${name}: pressed ${keys.join(', ')}`);
      });
    });
    removeOthers(accessory, 'keys:', wanted);
  }
}

export async function pressKeys(client, keys) {
  for (const key of keys) {
    const wait = /^WAIT(\d*)$/.exec(key);
    if (wait) {
      await new Promise((r) => setTimeout(r, Math.min(30, Number(wait[1] || 1)) * 1000));
      continue;
    }
    if (!client.isOn) {
      throw new Error('the TV turned off');
    }
    await client.sendButton(key);
    await new Promise((r) => setTimeout(r, 400));
  }
}

export const REMOTE_BUTTONS = {
  HOME: { en: 'Home', he: 'בית' },
  BACK: { en: 'Back', he: 'חזרה' },
  ENTER: { en: 'OK', he: 'אישור' },
  PLAY: { en: 'Play', he: 'הפעלה' },
  PAUSE: { en: 'Pause', he: 'השהיה' },
  UP: { en: 'Up', he: 'למעלה' },
  DOWN: { en: 'Down', he: 'למטה' },
  LEFT: { en: 'Left', he: 'שמאלה' },
  RIGHT: { en: 'Right', he: 'ימינה' },
  CHANNELUP: { en: 'Channel up', he: 'ערוץ הבא' },
  CHANNELDOWN: { en: 'Channel down', he: 'ערוץ קודם' },
  INFO: { en: 'Info', he: 'מידע' },
  EXIT: { en: 'Exit', he: 'יציאה' },
  MENU: { en: 'Settings', he: 'הגדרות' },
  GUIDE: { en: 'Guide', he: 'מדריך שידורים' },
};
export const DEFAULT_REMOTE_BUTTONS = ['HOME', 'BACK', 'ENTER', 'PLAY', 'PAUSE'];

// a push button per remote button
export class RemoteButtons {
  constructor(device, accessory, lang) {
    const cfg = device.config.remoteButtons || {};
    const L = lang2(lang);
    const wanted = new Set();
    const list = Array.isArray(cfg.buttons) && cfg.buttons.length ? cfg.buttons : DEFAULT_REMOTE_BUTTONS;
    for (const raw of list) {
      const key = String(typeof raw === 'object' ? raw.id : raw || '').toUpperCase();
      if (!REMOTE_BUTTONS[key] || wanted.has(`button:${key}`)) {
        continue;
      }
      wanted.add(`button:${key}`);
      const name = sanitizeName(prefixName(cfg.prefix, String((typeof raw === 'object' && raw.name) || REMOTE_BUTTONS[key][L])), key);
      pushButton(device, accessory, `button:${key}`, name, async () => {
        if (!device.client.isOn) {
          throw new Error('the TV is off');
        }
        await device.client.sendButton(key);
      });
    }
    removeOthers(accessory, 'button:', wanted);
  }
}

// the screen backlight as a dimmer
export class BacklightDimmer {
  constructor(device, accessory, lang) {
    const { Service: S, Characteristic: C } = device.hap;
    const c = device.client;
    const name = sanitizeName(device.config.backlight?.name || EXTRA_NAMES.backlight[lang2(lang)], 'Backlight');
    let bulb = accessory.getServiceById(S.Lightbulb, 'backlight');
    if (!bulb) {
      bulb = accessory.addService(S.Lightbulb, name, 'backlight');
    }
    setConfiguredName(bulb, C, name);
    // the TV reports it only while it is on: until then, the last known level (also after a restart)
    const level = () => {
      const v = Number.isFinite(c.backlight) ? c.backlight : accessory.context?.backlight;
      return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 50;
    };
    bulb.getCharacteristic(C.On)
      .onGet(() => c.shownOn)
      .onSet((on) => {
        if (!on || !c.isOn) {
          setTimeout(() => bulb.getCharacteristic(C.On).updateValue(c.shownOn), RESET_MS);
        }
      });
    bulb.getCharacteristic(C.Brightness)
      .onGet(level)
      .onSet((v) => {
        if (!c.isOn) {
          setTimeout(() => bulb.getCharacteristic(C.Brightness).updateValue(level()), RESET_MS);
          return;
        }
        clearTimeout(this.timer);
        // wait for the slider to stop before changing the TV
        this.timer = setTimeout(() => {
          c.setBacklight(v)
            .then(() => device.log.info(`[${device.tag}] Backlight ${v}%`))
            .catch((err) => {
              device.log.warn(`[${device.tag}] Could not change the backlight: ${err.message}`);
              refresh(); // show the real level again
            });
        }, 400);
      });
    const refresh = () => {
      if (Number.isFinite(c.backlight) && accessory.context) {
        accessory.context.backlight = c.backlight;
      }
      bulb.getCharacteristic(C.On).updateValue(c.shownOn);
      bulb.getCharacteristic(C.Brightness).updateValue(level());
    };
    c.on('backlight', refresh);
    c.on('state', refresh);
  }
}

export const ENERGY_LEVELS = ['auto', 'min', 'med', 'max', 'screen_off'];

// energy saving on (chosen level) / off
export class EnergySwitch {
  constructor(device, accessory, lang) {
    const { Service: S, Characteristic: C } = device.hap;
    const c = device.client;
    const cfg = device.config.energySaving || {};
    const levelOn = ENERGY_LEVELS.includes(cfg.level) ? cfg.level : 'auto';
    const name = sanitizeName(cfg.name || EXTRA_NAMES.energySaving[lang2(lang)], 'Energy saving');
    let sw = accessory.getServiceById(S.Switch, 'energySaving');
    if (!sw) {
      sw = accessory.addService(S.Switch, name, 'energySaving');
    }
    setConfiguredName(sw, C, name);
    const value = () => c.shownOn && Boolean(c.energySaving) && c.energySaving !== 'off';
    sw.getCharacteristic(C.On)
      .onGet(value)
      .onSet((on) => {
        if (!c.isOn) {
          setTimeout(() => sw.getCharacteristic(C.On).updateValue(value()), RESET_MS);
          return;
        }
        c.setEnergySaving(on ? levelOn : 'off')
          .then(() => device.log.info(`[${device.tag}] Energy saving ${on ? levelOn : 'off'}`))
          .catch((err) => {
            device.log.warn(`[${device.tag}] Could not change energy saving: ${err.message}`);
            setTimeout(() => sw.getCharacteristic(C.On).updateValue(value()), RESET_MS);
          });
      });
    const refresh = () => sw.getCharacteristic(C.On).updateValue(value());
    c.on('energySaving', refresh);
    c.on('state', refresh);
  }
}
