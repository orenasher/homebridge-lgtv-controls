// Viewing report: how long the TV was on and how long each app was on the
// screen, per day. Always on, kept on the Homebridge computer only (35 days),
// and shown in the plugin settings screen.
import fs from 'node:fs';
import path from 'node:path';

const KEEP_DAYS = 35;
const TICK_MS = 30000;
const MAX_STEP_S = 120; // a longer gap (Homebridge was stopped) is not counted

export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function reportFile(storagePath, id) {
  return path.join(storagePath, '.lgtvControls', `report_${String(id).replace(/[^0-9a-z.]/gi, '')}.json`);
}

export class UsageReport {
  constructor(device, { now = () => new Date(), tickMs = TICK_MS } = {}) {
    this.device = device;
    this.client = device.client;
    this.now = now;
    const id = device.config.mac || device.config.ip;
    this.file = reportFile(device.platform.api.user.storagePath(), id);
    this.data = this._load();
    this.data.label = device.tag;
    this.last = null; // { at, on, appId }
    this.dirty = false;
    this.client.on('state', () => this.tick());
    this.client.on('launchPoints', (list) => {
      for (const a of list || []) {
        if (a.appId && a.name) this.data.names[a.appId] = a.name;
      }
      this.dirty = true;
    });
    this.timer = setInterval(() => this.tick(true), Number(tickMs) > 0 ? Number(tickMs) : TICK_MS);
    this.timer.unref?.();
  }

  _load() {
    try {
      const d = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (d && typeof d.days === 'object') {
        d.names = d.names || {};
        return d;
      }
    } catch {
      // no report yet
    }
    return { days: {}, names: {} };
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      fs.renameSync(tmp, this.file);
      this.dirty = false;
    } catch (err) {
      this.device.log.debug(`[${this.device.tag}] Could not save the viewing report: ${err.message}`);
    }
  }

  // add the time since the last check to what was on the screen then
  tick(timer = false) {
    const nowMs = Date.now();
    const prev = this.last;
    const on = Boolean(this.client.shownOn);
    this.last = { at: nowMs, on, appId: on ? this.client.appId : null };
    if (prev && prev.on) {
      const step = Math.min(MAX_STEP_S, Math.max(0, (nowMs - prev.at) / 1000));
      if (step > 0) {
        const day = this._day(dayKey(this.now()));
        day.on += step;
        if (prev.appId) {
          day.apps[prev.appId] = (day.apps[prev.appId] || 0) + step;
          if (!this.data.names[prev.appId]) {
            const lp = (this.client.launchPoints || []).find((a) => a.appId === prev.appId);
            if (lp?.name) this.data.names[prev.appId] = lp.name;
          }
        }
        this.dirty = true;
      }
    }
    if (this.dirty && (timer || prev?.on !== on)) {
      this._trim();
      this.save();
    }
  }

  _day(key) {
    if (!this.data.days[key]) {
      this.data.days[key] = { on: 0, apps: {} };
    }
    return this.data.days[key];
  }

  _trim() {
    const keys = Object.keys(this.data.days).sort();
    while (keys.length > KEEP_DAYS) {
      delete this.data.days[keys.shift()];
    }
  }
}
