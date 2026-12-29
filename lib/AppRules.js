// App rules for kids: a daily time limit per app, and hours when an app is
// blocked. When a rule applies, the TV goes back to the home screen and shows
// a message. One switch in Home turns all rules on and off.
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeName } from './util.js';
import { setConfiguredName } from './TvAccessory.js';
import { inWindow } from './Timers.js';

const HOME_APP = 'com.webos.app.home';
const TICK_MS = 15000;

const TEXT = {
  he: {
    name: 'הגבלת אפליקציות',
    warn: (app, m) => `נשארו ${m} דקות ל-${app} היום`,
    used: (app) => `נגמר הזמן ל-${app} להיום`,
    blocked: (app) => `${app} לא זמינה עכשיו`,
  },
  en: {
    name: 'App limits',
    warn: (app, m) => `${m} minutes left for ${app} today`,
    used: (app) => `Time is up for ${app} today`,
    blocked: (app) => `${app} is not available right now`,
  },
};

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export class AppRules {
  constructor(device, accessory, lang, { now = () => new Date(), tickMs } = {}) {
    this.device = device;
    this.client = device.client;
    this.accessory = accessory;
    this.now = now;
    this.t = TEXT[lang === 'en' ? 'en' : 'he'];
    const cfg = device.config.appRules || {};
    this.warnMin = Math.max(0, Number(cfg.warnMinutes ?? 5) || 0);
    this.rules = new Map();
    for (const r of cfg.rules || []) {
      const appId = String(r?.appId || '').trim();
      const minutes = Number(r.minutes);
      const hasLimit = Number.isFinite(minutes) && minutes > 0;
      const hasHours = Boolean(r.from && r.to);
      if (!appId || (!hasLimit && !hasHours)) {
        continue;
      }
      this.rules.set(appId, {
        appId,
        name: String(r.name || appId),
        minutes: hasLimit ? minutes : null,
        from: hasHours ? r.from : null,
        to: hasHours ? r.to : null,
        days: r.days,
      });
    }

    const { Service: S, Characteristic: C } = device.hap;
    if (accessory.context.appRulesOn === undefined) {
      accessory.context.appRulesOn = true;
    }
    const name = sanitizeName(cfg.name || this.t.name, 'App limits');
    let sw = accessory.getServiceById(S.Switch, 'appRules');
    if (!sw) {
      sw = accessory.addService(S.Switch, name, 'appRules');
    }
    setConfiguredName(sw, C, name);
    sw.getCharacteristic(C.On)
      .onGet(() => accessory.context.appRulesOn)
      .onSet((on) => {
        accessory.context.appRulesOn = Boolean(on);
        device.log.info(`[${device.tag}] App limits ${on ? 'on' : 'off'}`);
        this.check();
      });
    this.service = sw;

    const storage = device.platform.api.user.storagePath();
    this.file = path.join(storage, '.lgtvControls', `usage_${String(device.config.mac || device.config.ip).replace(/[^0-9a-z]/gi, '')}.json`);
    this.usage = this._load();
    this.lastTick = Date.now();
    this.warned = new Set();
    this.client.on('state', () => this.check());
    this.timer = setInterval(() => this.check(), Number(tickMs) > 0 ? Number(tickMs) : TICK_MS);
    this.timer.unref?.();
  }

  _load() {
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (data.day === dayKey(this.now())) {
        return data;
      }
    } catch {
      // no file yet
    }
    return { day: dayKey(this.now()), seconds: {} };
  }

  _save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.usage));
    } catch (err) {
      this.device.log.debug(`[${this.device.tag}] Could not save app usage: ${err.message}`);
    }
  }

  // seconds used today
  used(appId) {
    return this.usage.seconds[appId] || 0;
  }

  check() {
    const d = this.device;
    const date = this.now();
    const today = dayKey(date);
    if (this.usage.day !== today) {
      this.usage = { day: today, seconds: {} };
      this.warned.clear();
      this._save();
    }
    const nowMs = Date.now();
    const elapsed = Math.min(60, Math.max(0, (nowMs - this.lastTick) / 1000));
    this.lastTick = nowMs;

    const appId = this.client.isOn ? this.client.appId : null;
    const rule = appId && this.rules.get(appId);
    if (!rule) {
      this.counting = null;
      return;
    }
    // count the time only while the same app stays open
    if (this.counting === appId && elapsed > 0) {
      this.usage.seconds[appId] = this.used(appId) + elapsed;
      this._save();
    }
    this.counting = appId;
    if (!this.accessory.context.appRulesOn) {
      return;
    }
    if (rule.from && inWindow(date, rule.from, rule.to, rule.days)) {
      this._close(rule, this.t.blocked(rule.name), 'blocked hours');
      return;
    }
    if (rule.minutes) {
      const left = rule.minutes * 60 - this.used(appId);
      if (left <= 0) {
        this._close(rule, this.t.used(rule.name), 'daily limit');
        return;
      }
      const warnKey = `${today}:${appId}`;
      if (this.warnMin && left <= this.warnMin * 60 && !this.warned.has(warnKey)) {
        this.warned.add(warnKey);
        this.client.showToast(this.t.warn(rule.name, Math.max(1, Math.ceil(left / 60)))).catch(() => {});
      }
    }
  }

  _close(rule, message, why) {
    const d = this.device;
    if (this.closing && Date.now() - this.closing < 5000) {
      return;
    }
    this.closing = Date.now();
    d.log.info(`[${d.tag}] ${rule.name}: closed (${why})`);
    this.client.launch(HOME_APP)
      .catch((err) => d.log.warn(`[${d.tag}] Could not close ${rule.name}: ${err.message}`))
      .finally(() => setTimeout(() => this.client.showToast(message).catch(() => {}), 1500));
  }
}
