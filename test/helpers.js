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
    this.subs.set(socket, {});
    const state = { buf: Buffer.alloc(0), socket };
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
    if (type === 'subscribe' && uri.endsWith('getForegroundAppInfo')) {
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
    if (type === 'request' && uri.endsWith('applicationManager/launch')) {
      this.launches.push(payload.id);
      this._send(socket, { type: 'response', id, payload: { returnValue: true, id: payload.id } });
      setTimeout(() => this.setApp(payload.id), 50);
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

function charType(name, UUID) {
  const C = class extends FakeCharacteristic { constructor() { super(name, UUID); } };
  C.UUID = UUID;
  return C;
}

class FakeService {
  constructor(displayName, subtype) {
    this.displayName = displayName;
    this.subtype = subtype;
    this.UUID = this.constructor.UUID;
    this.characteristics = new Map();
  }
  getCharacteristic(C) {
    if (!this.characteristics.has(C.UUID)) this.characteristics.set(C.UUID, new C());
    return this.characteristics.get(C.UUID);
  }
  setCharacteristic(C, v) { this.getCharacteristic(C).value = v; return this; }
  testCharacteristic(C) { return this.characteristics.has(C.UUID); }
  addOptionalCharacteristic() {}
}

function serviceType(UUID) {
  const S = class extends FakeService {};
  S.UUID = UUID;
  return S;
}

const Service = { Switch: serviceType('49'), AccessoryInformation: serviceType('3E') };
const Characteristic = {
  On: charType('On', '25'),
  Name: charType('Name', '23'),
  ConfiguredName: charType('ConfiguredName', 'E3'),
  Manufacturer: charType('Manufacturer', '20'),
  Model: charType('Model', '21'),
  SerialNumber: charType('SerialNumber', '30'),
  FirmwareRevision: charType('FirmwareRevision', '52'),
};

class FakeAccessory {
  constructor(displayName, UUID) {
    this.displayName = displayName;
    this.UUID = UUID;
    this.context = {};
    this.services = [new Service.AccessoryInformation(displayName)];
  }
  getService(S) { return this.services.find((s) => s.UUID === S.UUID); }
  getServiceById(S, subtype) { return this.services.find((s) => s.UUID === S.UUID && s.subtype === subtype); }
  addService(S, ...args) { const s = new S(...args); this.services.push(s); return s; }
  removeService(s) { this.services = this.services.filter((x) => x !== s); }
}

export function fakeApi(storage) {
  const handlers = {};
  const api = {
    hap: {
      Service,
      Characteristic,
      Categories: { SWITCH: 8 },
      uuid: { generate: (s) => crypto.createHash('md5').update(s).digest('hex') },
    },
    platformAccessory: FakeAccessory,
    user: { storagePath: () => storage },
    registered: [],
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
