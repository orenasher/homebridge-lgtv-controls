// Test helpers: a simulated LG webOS TV and a minimal fake Homebridge API.
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function frame(text) {
  const payload = Buffer.from(text, 'utf8');
  let header;
  if (payload.length < 126) {
    header = Buffer.from([0x81, payload.length]);
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  return Buffer.concat([header, payload]);
}

function parseFrames(state, chunk, onText) {
  state.buf = Buffer.concat([state.buf, chunk]);
  for (;;) {
    if (state.buf.length < 2) return;
    const opcode = state.buf[0] & 0x0f;
    let len = state.buf[1] & 0x7f;
    let off = 2;
    if (len === 126) { len = state.buf.readUInt16BE(2); off = 4; }
    else if (len === 127) { len = Number(state.buf.readBigUInt64BE(2)); off = 10; }
    if (state.buf.length < off + 4 + len) return;
    const mask = state.buf.subarray(off, off + 4);
    const data = Buffer.from(state.buf.subarray(off + 4, off + 4 + len).map((b, i) => b ^ mask[i % 4]));
    state.buf = state.buf.subarray(off + 4 + len);
    if (opcode === 1) onText(data.toString('utf8'));
    if (opcode === 8) state.socket.end();
    if (opcode === 9 && !state.noPong?.()) state.socket.write(Buffer.concat([Buffer.from([0x8a, data.length]), data]));
  }
}

export class FakeTv {
  constructor({ knownKey = 'KEY-OLD', bigLaunchList = false, ssl = false } = {}) {
    this.knownKey = knownKey;
    this.newKey = 'KEY-NEW';
    this.appId = 'com.webos.app.livetv';
    this.power = 'Active';
    this.sockets = new Set();
    this.subs = new Map(); // socket -> { fg, power }
    this.launches = [];
    this.buttons = [];
    this.volume = 10;
    this.mute = false;
    this.toasts = [];
    this.alerts = [];
    this.closedAlerts = [];
    this.alertPayloads = [];
    this.soundOutput = 'tv_speaker';
    this.pictureMode = 'standard';
    this.picture = { backlight: 80, energySaving: 'off' };
    this.playState = 'playing';
    this.toastPayloads = [];
    this.channels = [];
    this.screenCalls = [];
    this.launchPoints = [{ appId: 'netflix', name: 'Netflix' }, { appId: 'youtube.leanback.v4', name: 'YouTube' }];
    this.externalInputs = [{ appId: 'com.webos.app.hdmi1', name: 'HDMI 1' }];
    this.registrations = [];
    this.bigLaunchList = bigLaunchList;
    this.ssl = ssl;
    this.server = null;
    this.port = 0;
  }

  async start(port = 0) {
    if (this.ssl) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tvcert-'));
      execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${dir}/k.pem`, '-out', `${dir}/c.pem`, '-days', '1', '-subj', '/CN=lgtv'], { stdio: 'ignore' });
      this.server = https.createServer({ key: fs.readFileSync(`${dir}/k.pem`), cert: fs.readFileSync(`${dir}/c.pem`) });
    } else {
      this.server = http.createServer();
    }
    this.server.on('upgrade', (req, socket) => this._upgrade(req, socket));
    await new Promise((r) => this.server.listen(port, '127.0.0.1', r));
    this.port = this.server.address().port;
    return this.port;
  }

  async stop() {
    for (const s of this.sockets) s.destroy();
    this.sockets.clear();
    await new Promise((r) => this.server.close(r));
  }

  _upgrade(req, socket) {
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    this.sockets.add(socket);
    if (req.url.startsWith('/pointer')) {
      // remote-control socket: "type:button\nname:BACK\n\n"
      const pstate = { buf: Buffer.alloc(0), socket };
      socket.on('data', (c) => parseFrames(pstate, c, (t) => {
        const m = /name:([^\n]+)/.exec(t);
        if (m) this.buttons.push(m[1]);
      }));
      socket.on('close', () => this.sockets.delete(socket));
      socket.on('error', () => {});
      return;
    }
    this.subs.set(socket, {});
    const state = { buf: Buffer.alloc(0), socket, noPong: () => this.noPong };
    socket.on('data', (c) => parseFrames(state, c, (t) => this._message(socket, JSON.parse(t))));
    socket.on('close', () => { this.sockets.delete(socket); this.subs.delete(socket); });
    socket.on('error', () => {});
  }

  _send(socket, obj) {
    if (!socket.destroyed) socket.write(frame(JSON.stringify(obj)));
  }

  _message(socket, msg) {
    const { id, type, uri, payload } = msg;
    if (type === 'register') {
      const key = payload['client-key'];
      this.registrations.push(key);
      if (key === this.knownKey) {
        this._send(socket, { type: 'registered', id, payload: { 'client-key': key } });
      } else {
        this._send(socket, { type: 'response', id, payload: { pairingType: 'PROMPT', returnValue: true } });
        setTimeout(() => {
          this.knownKey = this.newKey;
          this._send(socket, { type: 'registered', id, payload: { 'client-key': this.newKey } });
        }, 100);
      }
      return;
    }
    const subs = this.subs.get(socket);
    if (type === 'subscribe' && uri === 'ssap://com.webos.applicationManager/getForegroundAppInfo') {
      subs.fg = id;
      const extra = this.bigLaunchList ? { padding: 'x'.repeat(70000) } : {};
      this._send(socket, { type: 'response', id, payload: { returnValue: true, subscribed: true, appId: this.appId, ...extra } });
      return;
    }
    if (type === 'subscribe' && uri.endsWith('getPowerState')) {
      subs.power = id;
      this._send(socket, { type: 'response', id, payload: { returnValue: true, subscribed: true, state: this.power } });
      return;
    }
    if (type === 'request' && uri.endsWith('getPointerInputSocket')) {
      this._send(socket, { type: 'response', id, payload: { returnValue: true, socketPath: `ws://127.0.0.1:${this.port}/pointer` } });
      return;
    }
    if (type === 'request' && uri.endsWith('applicationManager/launch')) {
      this.launches.push(payload.id);
      this._send(socket, { type: 'response', id, payload: { returnValue: true, id: payload.id } });
      setTimeout(() => this.setApp(payload.id), 50);
      return;
    }
    if (type === 'subscribe' && uri === 'ssap://audio/getStatus') {
      subs.audio = id;
      this._send(socket, { type: 'response', id, payload: { returnValue: true, subscribed: true, volume: this.volume, mute: this.mute } });
      return;
    }
    if (type === 'request' && uri === 'ssap://audio/setVolume') {
      this._send(socket, { type: 'response', id, payload: { returnValue: true } });
      this.setAudio(payload.volume, this.mute);
      return;
    }
    if (type === 'request' && uri === 'ssap://audio/setMute') {
      this._send(socket, { type: 'response', id, payload: { returnValue: true } });
      this.setAudio(this.volume, payload.mute);
      return;
    }
    if (type === 'request' && uri === 'ssap://system.notifications/createAlert') {
      if (this.noAlerts) {
        this._send(socket, { type: 'error', id, error: '401 insufficient permissions', payload: { returnValue: false } });
        return;
      }
      this.alerts.push(payload.message);
      this.alertPayloads.push(payload);
      this._send(socket, { type: 'response', id, payload: { returnValue: true, alertId: `a${this.alerts.length}` } });
      return;
    }
    if (type === 'request' && uri === 'ssap://system.notifications/closeAlert') {
      this.closedAlerts.push(payload.alertId);
      // closing runs the alert's onclose luna:// call
      const alert = this.alertPayloads[Number(String(payload.alertId).slice(1)) - 1];
      if (alert?.onclose?.uri === 'luna://com.webos.settingsservice/setSystemSettings') {
        const set = alert.onclose.params.settings;
        if (set.pictureMode) this.pictureMode = set.pictureMode;
        Object.assign(this.picture, set);
        this.setPicture(this.pictureMode);
      }
      if (String(alert?.onclose?.uri || '').startsWith('luna://com.webos.service.tvpower/power/')) {
        this.screenCalls.push(`luna:${alert.onclose.uri.split('/').pop()}`);
      }
      this._send(socket, { type: 'response', id, payload: { returnValue: true } });
      return;
    }
    if (type === 'request' && uri === 'ssap://system.notifications/createToast') {
      this.toasts.push(payload.message);
      this.toastPayloads.push(payload);
      this._send(socket, { type: 'response', id, payload: { returnValue: true, toastId: '1' } });
      return;
    }
    if (type === 'request' && uri === 'ssap://com.webos.applicationManager/listLaunchPoints') {
      this._send(socket, { type: 'response', id, payload: { returnValue: true, launchPoints: this.launchPoints.map((a) => ({ id: a.appId, title: a.name })) } });
      return;
    }
    if (type === 'request' && uri === 'ssap://tv/getExternalInputList') {
      this._send(socket, { type: 'response', id, payload: { returnValue: true, devices: this.externalInputs.map((a) => ({ id: a.appId, appId: a.appId, label: a.name })) } });
      return;
    }
    if (type === 'subscribe' && uri.endsWith('audio/getSoundOutput')) {
      subs.sound = id;
      this._send(socket, { type: 'response', id, payload: { returnValue: true, subscribed: true, soundOutput: this.soundOutput } });
      return;
    }
    if (type === 'request' && uri.endsWith('audio/changeSoundOutput')) {
      this._send(socket, { type: 'response', id, payload: { returnValue: true } });
      this.soundOutput = payload.output;
      for (const [sk, st] of this.subs) {
        if (st.sound) this._send(sk, { type: 'response', id: st.sound, payload: { returnValue: true, soundOutput: payload.output } });
      }
      return;
    }
    if (type === 'subscribe' && uri === 'ssap://settings/getSystemSettings' && payload?.category === 'picture') {
      subs.picture = id;
      this._send(socket, { type: 'response', id, payload: { returnValue: true, subscribed: true, settings: this._pictureSettings() } });
      return;
    }
    if (type === 'subscribe' && uri === 'ssap://com.webos.media/getForegroundAppInfo') {
      subs.media = id;
      this._send(socket, { type: 'response', id, payload: { returnValue: true, subscribed: true, foregroundAppInfo: [{ appId: this.appId, playState: this.playState }] } });
      return;
    }
    if (type === 'request' && uri === 'ssap://tv/openChannel') {
      this.channels.push(payload.channelNumber);
      this._send(socket, { type: 'response', id, payload: { returnValue: true } });
      return;
    }
    if (type === 'request' && /power\/turn(Off|On)Screen$/.test(uri)) {
      if (this.screenNeedsLuna) {
        this._send(socket, { type: 'error', id, error: '401 insufficient permissions', payload: { returnValue: false } });
        return;
      }
      this.screenCalls.push(uri.split('/').pop());
      this._send(socket, { type: 'response', id, payload: { returnValue: true } });
      this.setPower(uri.endsWith('turnOffScreen') ? 'Screen Off' : 'Active');
      return;
    }
    if (type === 'request' && uri === 'ssap://system/turnOff') {
      this._send(socket, { type: 'response', id, payload: { returnValue: true } });
      this.setPower('Suspend');
      return;
    }
    this._send(socket, { type: 'error', id, error: '404 no such service or method', payload: {} });
  }

  setApp(appId) {
    this.appId = appId;
    for (const [socket, s] of this.subs) {
      if (s.fg) this._send(socket, { type: 'response', id: s.fg, payload: { returnValue: true, appId } });
    }
  }

  setAudio(volume, mute) {
    this.volume = volume;
    this.mute = mute;
    for (const [socket, s] of this.subs) {
      if (s.audio) this._send(socket, { type: 'response', id: s.audio, payload: { returnValue: true, volume, mute } });
    }
  }

  _pictureSettings() {
    return { pictureMode: this.pictureMode, backlight: String(this.picture.backlight), energySaving: this.picture.energySaving };
  }

  setPicture(mode) {
    this.pictureMode = mode;
    for (const [socket, s] of this.subs) {
      if (s.picture) this._send(socket, { type: 'response', id: s.picture, payload: { returnValue: true, settings: this._pictureSettings() } });
    }
  }

  setPlayState(state) {
    this.playState = state;
    for (const [socket, s] of this.subs) {
      if (s.media) this._send(socket, { type: 'response', id: s.media, payload: { returnValue: true, foregroundAppInfo: [{ appId: this.appId, playState: state }] } });
    }
  }

  sendPower(payload) {
    for (const [socket, s] of this.subs) {
      if (s.power) this._send(socket, { type: 'response', id: s.power, payload: { returnValue: true, ...payload } });
    }
  }

  setPower(state) {
    this.power = state;
    for (const [socket, s] of this.subs) {
      if (s.power) this._send(socket, { type: 'response', id: s.power, payload: { returnValue: true, state } });
    }
  }
}

// ---------- fake Homebridge ----------

class FakeCharacteristic {
  constructor(name, UUID) { this.displayName = name; this.UUID = UUID; this.value = null; }
  onGet(fn) { this.getter = fn; return this; }
  onSet(fn) { this.setter = fn; return this; }
  updateValue(v) { this.value = v; return this; }
  setValue(v) { this.value = v; return this; }
}

function charType(name, UUID, consts = {}) {
  const C = class extends FakeCharacteristic { constructor() { super(name, UUID); } };
  C.UUID = UUID;
  Object.assign(C, consts);
  return C;
}

class FakeService {
  constructor(displayName, subtype) {
    this.displayName = displayName;
    this.subtype = subtype;
    this.UUID = this.constructor.UUID;
    this.characteristics = new Map();
    this.linked = [];
  }
  getCharacteristic(C) {
    if (!this.characteristics.has(C.UUID)) this.characteristics.set(C.UUID, new C());
    return this.characteristics.get(C.UUID);
  }
  setCharacteristic(C, v) { this.getCharacteristic(C).value = v; return this; }
  testCharacteristic(C) { return this.characteristics.has(C.UUID); }
  addCharacteristic(C) { return this.getCharacteristic(typeof C === 'function' ? C : C.constructor); }
  addOptionalCharacteristic() {}
  addLinkedService(s) { this.linked.push(s); }
}

function serviceType(UUID) {
  const S = class extends FakeService {};
  S.UUID = UUID;
  return S;
}

const Service = {
  Switch: serviceType('49'),
  AccessoryInformation: serviceType('3E'),
  Television: serviceType('D8'),
  TelevisionSpeaker: serviceType('113'),
  InputSource: serviceType('D9'),
  Lightbulb: serviceType('43'),
  OccupancySensor: serviceType('86'),
};
const Characteristic = {
  On: charType('On', '25'),
  Name: charType('Name', '23'),
  ConfiguredName: charType('ConfiguredName', 'E3'),
  Manufacturer: charType('Manufacturer', '20'),
  Model: charType('Model', '21'),
  SerialNumber: charType('SerialNumber', '30'),
  FirmwareRevision: charType('FirmwareRevision', '52'),
  Active: charType('Active', 'B0', { INACTIVE: 0, ACTIVE: 1 }),
  ActiveIdentifier: charType('ActiveIdentifier', 'E7'),
  SleepDiscoveryMode: charType('SleepDiscoveryMode', 'E8', { NOT_DISCOVERABLE: 0, ALWAYS_DISCOVERABLE: 1 }),
  RemoteKey: charType('RemoteKey', 'E1', { REWIND: 0, FAST_FORWARD: 1, NEXT_TRACK: 2, PREVIOUS_TRACK: 3, ARROW_UP: 4, ARROW_DOWN: 5, ARROW_LEFT: 6, ARROW_RIGHT: 7, SELECT: 8, BACK: 9, EXIT: 10, PLAY_PAUSE: 11, INFORMATION: 15 }),
  PowerModeSelection: charType('PowerModeSelection', 'DF'),
  VolumeControlType: charType('VolumeControlType', 'E9', { NONE: 0, RELATIVE: 1, RELATIVE_WITH_CURRENT: 2, ABSOLUTE: 3 }),
  VolumeSelector: charType('VolumeSelector', 'EA', { INCREMENT: 0, DECREMENT: 1 }),
  Mute: charType('Mute', '11A'),
  Volume: charType('Volume', '119'),
  Brightness: charType('Brightness', '8'),
  OccupancyDetected: charType('OccupancyDetected', '71', { OCCUPANCY_NOT_DETECTED: 0, OCCUPANCY_DETECTED: 1 }),
  Identifier: charType('Identifier', 'E6'),
  IsConfigured: charType('IsConfigured', 'D6', { NOT_CONFIGURED: 0, CONFIGURED: 1 }),
  InputSourceType: charType('InputSourceType', 'DB', { OTHER: 0, HOME_SCREEN: 1, TUNER: 2, HDMI: 3, COMPOSITE_VIDEO: 4, S_VIDEO: 5, COMPONENT_VIDEO: 6, DVI: 7, AIRPLAY: 8, USB: 9, APPLICATION: 10 }),
  TargetVisibilityState: charType('TargetVisibilityState', '134', { SHOWN: 0, HIDDEN: 1 }),
  CurrentVisibilityState: charType('CurrentVisibilityState', '135', { SHOWN: 0, HIDDEN: 1 }),
};

class FakeAccessory {
  constructor(displayName, UUID, category) {
    this.displayName = displayName;
    this.UUID = UUID;
    this.category = category;
    this.context = {};
    this.services = [new Service.AccessoryInformation(displayName)];
  }
  getService(S) { return this.services.find((s) => s.UUID === S.UUID); }
  getServiceById(S, subtype) { return this.services.find((s) => s.UUID === S.UUID && s.subtype === subtype); }
  addService(S, ...args) { const s = typeof S === 'function' ? new S(...args) : S; this.services.push(s); return s; }
  removeService(s) { this.services = this.services.filter((x) => x !== s); }
}

export function fakeApi(storage) {
  const handlers = {};
  const api = {
    hap: {
      Service,
      Characteristic,
      Categories: { SWITCH: 8, LIGHTBULB: 5, TELEVISION: 31, SENSOR: 10 },
      uuid: { generate: (s) => crypto.createHash('md5').update(s).digest('hex') },
    },
    platformAccessory: FakeAccessory,
    user: { storagePath: () => storage },
    registered: [],
    external: [],
    publishExternalAccessories: (p, accs) => api.external.push(...accs),
    unregistered: [],
    registerPlatformAccessories: (p, n, accs) => api.registered.push(...accs),
    updatePlatformAccessories: () => {},
    unregisterPlatformAccessories: (p, n, accs) => api.unregistered.push(...accs),
    on: (ev, fn) => { handlers[ev] = fn; },
    emit: (ev) => handlers[ev]?.(),
    registerPlatform: (plugin, name, cls) => { api.platform = { plugin, name, cls }; },
  };
  return api;
}

export function fakeLog() {
  const lines = [];
  const make = (lvl) => (...a) => lines.push(`${lvl}: ${a.join(' ')}`);
  const log = make('info');
  Object.assign(log, { info: make('info'), warn: make('warn'), error: make('error'), debug: make('debug'), lines });
  return log;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(fn, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(25);
  }
  throw new Error(`waitFor timed out: ${fn.toString().slice(0, 120)}`);
}
