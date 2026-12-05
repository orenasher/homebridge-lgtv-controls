// Sleep timer and bedtime limit. Each is its own regular accessory in the
// bridge, so it never touches the TV accessory or existing automations.
import { sanitizeName } from './util.js';
import { setConfiguredName } from './TvAccessory.js';

const TEXT = {
  he: {
    sleepName: 'טיימר שינה',
    sleepSwitch: (m) => `טיימר ${m} דקות`,
    sleepStart: (m) => `הטלוויזיה תיכבה בעוד ${m} דקות`,
    sleepLastMinute: 'הטלוויזיה תיכבה בעוד דקה',
    bedtimeName: 'הגבלת זמן',
    bedtimeMessage: 'הגיע הזמן לכבות את הטלוויזיה',
    bedtimeSoon: (m) => `הטלוויזיה תיכבה בעוד ${m} דקות`,
  },
  en: {
    sleepName: 'Sleep timer',
    sleepSwitch: (m) => `Timer ${m} minutes`,
    sleepStart: (m) => `The TV will turn off in ${m} minutes`,
    sleepLastMinute: 'The TV will turn off in one minute',
    bedtimeName: 'Bedtime',
    bedtimeMessage: 'Time to turn off the TV',
    bedtimeSoon: (m) => `The TV will turn off in ${m} minutes`,
  },
};

export function texts(lang) {
  return TEXT[lang === 'en' ? 'en' : 'he'];
}

function toast(device, msg) {
  if (device.client.isOn && msg) {
    device.client.showToast(msg).catch((err) => device.log.debug(`[${device.tag}] Message: ${err.message}`));
  }
}

// ---------- sleep timer: one switch per duration ----------

export class SleepTimer {
  constructor(device, accessory, lang) {
    this.device = device;
    this.accessory = accessory;
    this.t = texts(lang);
    const { Service: S, Characteristic: C } = device.hap;
    this.C = C;
    const minutes = [...new Set((device.config.sleepTimer?.minutes || [30, 60, 90])
      .map((m) => Math.round(Number(m)))
      .filter((m) => m > 0 && m <= 600))].sort((a, b) => a - b);
    this.switches = new Map();
    const wanted = new Set();
    for (const m of minutes) {
      const subtype = `sleep:${m}`;
      wanted.add(subtype);
      const name = sanitizeName(this.t.sleepSwitch(m), `Timer ${m}`);
      let sw = accessory.getServiceById(S.Switch, subtype);
      if (!sw) {
        sw = accessory.addService(S.Switch, name, subtype);
      }
      setConfiguredName(sw, C, name);
      sw.getCharacteristic(C.On)
        .onGet(() => this.running?.minutes === m)
        .onSet((on) => (on ? this.start(m) : this.cancel(m)));
      this.switches.set(m, sw);
    }
    for (const s of [...accessory.services]) {
      if (String(s.subtype || '').startsWith('sleep:') && !wanted.has(s.subtype)) {
        accessory.removeService(s);
      }
    }
    this.wanted = wanted;

    // a timer that was running before a restart keeps going
    const saved = accessory.context.sleep;
    if (saved && saved.endsAt > Date.now() && this.switches.has(saved.minutes)) {
      this._schedule(saved.minutes, saved.endsAt);
    } else {
      delete accessory.context.sleep;
    }
    // turned off by hand: the timer is no longer needed
    device.client.on('state', (s) => {
      if (this.running && s.connected && !s.on) {
        this._clear();
      }
    });
  }

  start(m) {
    if (!this.device.client.isOn) {
      setTimeout(() => this.switches.get(m)?.getCharacteristic(this.C.On).updateValue(false), 300);
      return;
    }
    this._schedule(m, Date.now() + m * 60000);
    this.device.log.info(`[${this.device.tag}] Sleep timer: ${m} minutes`);
    toast(this.device, this.t.sleepStart(m));
  }

  cancel(m) {
    if (this.running?.minutes === m) {
      this.device.log.info(`[${this.device.tag}] Sleep timer cancelled`);
      this._clear();
    }
  }

  _schedule(m, endsAt) {
    this._clear(false);
    this.running = { minutes: m, endsAt, timers: [] };
    this.accessory.context.sleep = { minutes: m, endsAt };
    const left = endsAt - Date.now();
    if (left > 90000) {
      this.running.timers.push(setTimeout(() => toast(this.device, this.t.sleepLastMinute), left - 60000).unref?.() ?? null);
    }
    this.running.timers.push(setTimeout(() => {
      this.device.log.info(`[${this.device.tag}] Sleep timer ended, turning off the TV`);
      this._clear();
      this.device.client.turnOff().catch((err) => this.device.log.warn(`[${this.device.tag}] Could not turn off: ${err.message}`));
    }, Math.max(0, left)));
    this._refresh();
  }

  _clear(refresh = true) {
    for (const t of this.running?.timers || []) {
      clearTimeout(t);
    }
    this.running = null;
    delete this.accessory.context.sleep;
    if (refresh) {
      this._refresh();
    }
  }

  _refresh() {
    for (const [m, sw] of this.switches) {
      sw.getCharacteristic(this.C.On).updateValue(this.running?.minutes === m);
    }
  }

  stop() {
    for (const t of this.running?.timers || []) {
      clearTimeout(t);
    }
  }
}

// ---------- bedtime: the TV turns off during set hours ----------

export function parseTime(s) {
  const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) {
    return null;
  }
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

// Is `date` inside the window? A window may cross midnight (21:30-07:00);
// `days` are the days the window starts on (0 = Sunday).
export function inWindow(date, from, to, days) {
  const f = parseTime(from);
  const t = parseTime(to);
  if (f === null || t === null || f === t) {
    return false;
  }
  const d = Array.isArray(days) && days.length ? new Set(days.map(Number)) : new Set([0, 1, 2, 3, 4, 5, 6]);
  const now = date.getHours() * 60 + date.getMinutes();
  const today = date.getDay();
  const yesterday = (today + 6) % 7;
  if (f < t) {
    return d.has(today) && now >= f && now < t;
  }
  return (d.has(today) && now >= f) || (d.has(yesterday) && now < t);
}

// minutes until the window starts today (or null)
function minutesUntilStart(date, from, days) {
  const f = parseTime(from);
  if (f === null) {
    return null;
  }
  const d = Array.isArray(days) && days.length ? new Set(days.map(Number)) : new Set([0, 1, 2, 3, 4, 5, 6]);
  if (!d.has(date.getDay())) {
    return null;
  }
  const diff = f - (date.getHours() * 60 + date.getMinutes());
  return diff > 0 ? diff : null;
}

export class Bedtime {
  constructor(device, accessory, lang, now = () => new Date()) {
    this.device = device;
    this.accessory = accessory;
    this.t = texts(lang);
    this.now = now;
    const c = device.config.bedtime || {};
    this.from = c.from || '21:30';
    this.to = c.to || '07:00';
    this.days = c.days;
    this.message = c.message || this.t.bedtimeMessage;
    this.graceMs = Math.max(0, Number(c.graceMinutes ?? 1)) * 60000;
    this.warnMin = Math.max(0, Math.round(Number(c.warnMinutes ?? 5)));
    const { Service: S, Characteristic: C } = device.hap;
    this.C = C;
    if (accessory.context.bedtimeOn === undefined) {
      accessory.context.bedtimeOn = true;
    }
    const name = sanitizeName(c.name || this.t.bedtimeName, 'Bedtime');
    let sw = accessory.getServiceById(S.Switch, 'bedtime');
    if (!sw) {
      sw = accessory.addService(S.Switch, name, 'bedtime');
    }
    setConfiguredName(sw, C, name);
    sw.getCharacteristic(C.On)
      .onGet(() => accessory.context.bedtimeOn)
      .onSet((on) => {
        accessory.context.bedtimeOn = Boolean(on);
        this.graceUntil = null;
        device.log.info(`[${device.tag}] Bedtime limit ${on ? 'on' : 'off'}`);
        this.check();
      });
    this.service = sw;
    this.graceUntil = null;
    this.warnedFor = null;
    device.client.on('state', () => this.check());
    this.interval = setInterval(() => this.check(), 20000);
    this.interval.unref?.();
  }

  check() {
    const d = this.device;
    if (!this.accessory.context.bedtimeOn || !d.client.isOn) {
      this.graceUntil = null;
      return;
    }
    const date = this.now();
    if (inWindow(date, this.from, this.to, this.days)) {
      if (!this.graceUntil) {
        this.graceUntil = Date.now() + this.graceMs;
        d.log.info(`[${d.tag}] Bedtime: turning the TV off${this.graceMs ? ` in ${this.graceMs / 60000} min` : ''}`);
        toast(d, this.message);
      }
      if (Date.now() >= this.graceUntil) {
        this.graceUntil = null;
        d.client.turnOff().catch((err) => d.log.warn(`[${d.tag}] Could not turn off: ${err.message}`));
      } else {
        clearTimeout(this.graceTimer);
        this.graceTimer = setTimeout(() => this.check(), this.graceUntil - Date.now() + 50);
      }
      return;
    }
    this.graceUntil = null;
    const left = minutesUntilStart(date, this.from, this.days);
    const key = date.toDateString();
    if (this.warnMin && left !== null && left <= this.warnMin && this.warnedFor !== key) {
      this.warnedFor = key;
      toast(d, this.t.bedtimeSoon(left));
    }
  }

  stop() {
    clearInterval(this.interval);
    clearTimeout(this.graceTimer);
  }
}
