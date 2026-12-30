// Connection to one LG webOS TV: pairing, requests, subscriptions,
// power and foreground-app state, Wake-on-LAN and automatic reconnects.
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import dgram from 'node:dgram';
import WebSocketClient from './WebSocketClient.js';
import pairing from './pairing.js';

const URI_FOREGROUND_APP = 'ssap://com.webos.applicationManager/getForegroundAppInfo';
const URI_POWER_STATE = 'ssap://com.webos.service.tvpower/power/getPowerState';
const URI_LAUNCH = 'ssap://com.webos.applicationManager/launch';
const URI_TURN_OFF = 'ssap://system/turnOff';
const URI_AUDIO_STATUS = 'ssap://audio/getStatus';
const URI_SET_VOLUME = 'ssap://audio/setVolume';
const URI_SET_MUTE = 'ssap://audio/setMute';
const URI_VOLUME_UP = 'ssap://audio/volumeUp';
const URI_VOLUME_DOWN = 'ssap://audio/volumeDown';
const LOST_GRACE_MS = 15000; // a lost connection is shown as "off" only after this long
const OFF_SETTLE_MS = 8000; // after the TV turns off, a quick "on" is ignored for this long
const URI_TOAST = 'ssap://system.notifications/createToast';
const URI_ALERT = 'ssap://system.notifications/createAlert';
const URI_CLOSE_ALERT = 'ssap://system.notifications/closeAlert';
const URI_LAUNCH_POINTS = 'ssap://com.webos.applicationManager/listLaunchPoints';
const URI_EXTERNAL_INPUTS = 'ssap://tv/getExternalInputList';
const URI_POINTER_SOCKET = 'ssap://com.webos.service.networkinput/getPointerInputSocket';
const URI_MEDIA_PLAY = 'ssap://media.controls/play';
const URI_MEDIA_PAUSE = 'ssap://media.controls/pause';
const URI_GET_SOUND_OUTPUT = 'ssap://com.webos.service.apiadapter/audio/getSoundOutput';
const URI_CHANGE_SOUND_OUTPUT = 'ssap://com.webos.service.apiadapter/audio/changeSoundOutput';
const URI_SYSTEM_SETTINGS = 'ssap://settings/getSystemSettings';
const URI_OPEN_CHANNEL = 'ssap://tv/openChannel';
const URI_MEDIA_INFO = 'ssap://com.webos.media/getForegroundAppInfo';
const MAX_IMAGE_BYTES = 512 * 1024;
const URI_SCREEN_OFF = 'ssap://com.webos.service.tvpower/power/turnOffScreen';
const URI_SCREEN_ON = 'ssap://com.webos.service.tvpower/power/turnOnScreen';
const LUNA_SET_SETTINGS = 'luna://com.webos.settingsservice/setSystemSettings';
const LUNA_SCREEN = 'luna://com.webos.service.tvpower/power/';

const PORT_PLAIN = 3000;
const PORT_SSL = 3001;
const MIN_RETRY_MS = 5000;
const MAX_RETRY_MS = 30000;
const PAIRING_TIMEOUT_MS = 120000;
const REQUEST_TIMEOUT_MS = 10000;

export default class WebOsClient extends EventEmitter {
  constructor({ name, ip, mac, broadcastAddress, ssl = 'auto', port, keyFile, ownKeyFile, log, offSettleMs, lostGraceMs }) {
    super();
    this.name = name;
    this.offSettleMs = Number.isFinite(offSettleMs) && offSettleMs >= 0 ? offSettleMs : OFF_SETTLE_MS;
    this.lostGraceMs = Number.isFinite(lostGraceMs) && lostGraceMs >= 0 ? lostGraceMs : LOST_GRACE_MS;
    this.graceUntil = 0;
    this.graceTimer = null;
    // optional things to follow, set by the features that are turned on
    this.features = { soundOutput: false, pictureMode: false, backlight: false, energySaving: false, playback: false };
    this.backlight = null;
    this.energySaving = null;
    this.playState = null;
    this.soundOutput = null;
    this.pictureMode = null;
    this.screenState = null;
    this.ip = ip;
    this.mac = mac;
    this.broadcastAddress = broadcastAddress || '255.255.255.255';
    this.ssl = ssl;
    this.port = port ? Number(port) : null; // advanced/testing: fixed port
    this.keyFile = keyFile; // key file to read (may belong to homebridge-webos-tv)
    this.ownKeyFile = ownKeyFile; // where this plugin saves a new key
    this.log = log;

    this.ws = null;
    this.connected = false; // registered and ready
    this.powerOn = false;
    this.powerStateSupported = false;
    this.appId = null;
    this.volume = 0;
    this.muted = false;
    this.launchPoints = []; // [{ appId, name }] apps and inputs installed on the TV
    this.pointer = null; // pointer input socket (remote control buttons)
    this.nextId = 0;
    this.pending = new Map(); // id -> { resolve, reject, timer, subscription }
    this.retryMs = MIN_RETRY_MS;
    this.retryTimer = null;
    this.stopped = false;
    this.lastGoodPort = null;
    this.pairingPromptShown = false;
  }

  start() {
    this.stopped = false;
    this._attempt();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    clearTimeout(this.graceTimer);
    this.ws?.close();
  }

  // the connection was lost while the TV was on: it is still shown as on
  // for a short time, so a short network problem does not look like off + on
  get inGrace() {
    return !this.connected && this.graceUntil > Date.now();
  }

  // on and connected: commands can be sent
  get isOn() {
    return this.connected && this.powerOn;
  }

  // what Home shows: also on while waiting after a lost connection
  get shownOn() {
    return this.powerOn && (this.connected || this.inGrace);
  }

  // ---------- connection ----------

  _ports() {
    if (this.port) {
      return [this.port];
    }
    if (this.ssl === true || this.ssl === 'true') {
      return [PORT_SSL];
    }
    if (this.ssl === false || this.ssl === 'false') {
      return [PORT_PLAIN];
    }
    const ports = [PORT_PLAIN, PORT_SSL];
    if (this.lastGoodPort === PORT_SSL) {
      ports.reverse();
    }
    return ports;
  }

  async _attempt() {
    clearTimeout(this.retryTimer);
    if (this.stopped || this.ws || this.attempting) {
      return;
    }
    this.attempting = true;
    try {
      for (const port of this._ports()) {
        if (this.stopped) {
          return;
        }
        const ok = await this._tryPort(port);
        if (ok) {
          return;
        }
      }
    } finally {
      this.attempting = false;
    }
    this._scheduleRetry();
  }

  _scheduleRetry() {
    if (this.stopped) {
      return;
    }
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this._attempt(), this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, MAX_RETRY_MS);
  }

  // Resolves true once the TV is connected and registered, false otherwise.
  _tryPort(port) {
    return new Promise((resolve) => {
      const secure = port === PORT_SSL || (this.port && (this.ssl === true || this.ssl === 'true'));
      const url = `${secure ? 'wss' : 'ws'}://${this.ip}:${port}`;
      const ws = new WebSocketClient(url, { timeout: 4000 });
      let settled = false;
      const settle = (value) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      };

      ws.on('open', async () => {
        this.ws = ws;
        try {
          await this._register();
          this.lastGoodPort = port;
          this.retryMs = MIN_RETRY_MS;
          await this._onRegistered();
          settle(true);
        } catch (err) {
          this.log.debug(`[${this.name}] Registration failed: ${err.message}`);
          ws.close();
          settle(false);
        }
      });
      ws.on('message', (msg) => this._onMessage(msg));
      ws.on('error', (err) => this.log.debug(`[${this.name}] ${url}: ${err.message}`));
      ws.on('close', () => {
        const wasCurrent = this.ws === ws;
        if (wasCurrent) {
          this.ws = null;
          this._onDisconnected();
        }
        settle(false);
        // a connection that was up and then dropped: retry later
        // (failed attempts are retried by _attempt itself)
        if (wasCurrent && !this.stopped && !this.attempting) {
          this._scheduleRetry();
        }
      });
      ws.connect();
    });
  }

  _onDisconnected() {
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      if (!p.subscription) {
        p.reject(new Error('TV disconnected'));
      }
    }
    this.pending.clear();
    this.pointer?.close();
    this.pointer = null;
    const wasConnected = this.connected;
    // only a lost connection: offAt is not set here, so a short network
    // problem is not taken as the TV turning off and on again
    const realOff = Date.now() - (this.offAt || 0) < this.offSettleMs;
    this.connected = false;
    if (wasConnected) {
      this.log.info(`[${this.name}] Disconnected from TV`);
    }
    if (wasConnected && this.powerOn && !realOff && this.lostGraceMs > 0) {
      // wait a little before showing the TV as off: it may be back in a moment
      this.graceUntil = Date.now() + this.lostGraceMs;
      clearTimeout(this.graceTimer);
      this.graceTimer = setTimeout(() => this._endGrace(), this.lostGraceMs);
      this.graceTimer.unref?.();
      return;
    }
    if (this.inGrace) {
      return; // a reconnect attempt failed while waiting: keep waiting
    }
    this.powerOn = false;
    this.appId = null;
    this._emitState();
  }

  _endGrace() {
    this.graceUntil = 0;
    if (this.connected) {
      return;
    }
    this.log.info(`[${this.name}] TV did not come back, showing it as off`);
    this.powerOn = false;
    this.appId = null;
    this._emitState();
  }

  // ---------- pairing ----------

  _readKey() {
    for (const file of [this.keyFile, this.ownKeyFile]) {
      if (!file) {
        continue;
      }
      try {
        const key = fs.readFileSync(file, 'utf8').trim();
        if (key) {
          return key;
        }
      } catch (e) {
        // not found, try the next one
      }
    }
    return undefined;
  }

  _readOwnKey() {
    try {
      return fs.readFileSync(this.ownKeyFile, 'utf8').trim();
    } catch (e) {
      return undefined;
    }
  }

  _saveKey(key) {
    if (!this.ownKeyFile) {
      return;
    }
    try {
      fs.mkdirSync(path.dirname(this.ownKeyFile), { recursive: true });
      fs.writeFileSync(this.ownKeyFile, key);
      this.log.debug(`[${this.name}] Saved pairing key to ${this.ownKeyFile}`);
    } catch (err) {
      this.log.warn(`[${this.name}] Could not save the pairing key: ${err.message}`);
    }
  }

  _register() {
    const knownKey = this._readKey();
    const payload = JSON.parse(JSON.stringify(pairing));
    if (knownKey) {
      payload['client-key'] = knownKey;
    }
    return new Promise((resolve, reject) => {
      const id = `register_${this.nextId++}`;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Pairing was not confirmed on the TV in time'));
      }, PAIRING_TIMEOUT_MS);
      this.pending.set(id, {
        subscription: true,
        timer,
        resolve: (message) => {
          if (message.type === 'registered') {
            clearTimeout(timer);
            this.pending.delete(id);
            const key = message.payload?.['client-key'] || knownKey;
            // keep our own copy of the key, so this plugin keeps working
            // even if homebridge-webos-tv and its folder are removed
            if (key && key !== this._readOwnKey()) {
              this._saveKey(key);
            }
            resolve();
          } else if (message.type === 'response' && message.payload?.pairingType === 'PROMPT') {
            if (!this.pairingPromptShown) {
              this.pairingPromptShown = true;
              this.log.warn(`[${this.name}] Please accept the connection request on the TV screen.`);
            }
          } else if (message.type === 'error') {
            clearTimeout(timer);
            this.pending.delete(id);
            reject(new Error(message.error || 'Pairing rejected by the TV'));
          }
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, type: 'register', payload }));
    });
  }

  async _onRegistered() {
    this.connected = true;
    this.graceUntil = 0;
    clearTimeout(this.graceTimer);
    // a TV that answers is on unless the power state says otherwise
    // (but not right after it turned off: it may still answer while shutting down)
    this.powerOn = this.waking || Date.now() - (this.offAt || 0) >= this.offSettleMs;
    this.log.info(`[${this.name}] Connected to TV`);

    try {
      await this.subscribe(URI_POWER_STATE, (payload) => this._onPowerState(payload));
      this.powerStateSupported = true;
    } catch (err) {
      this.powerStateSupported = false;
      this.log.debug(`[${this.name}] Power state not supported: ${err.message}`);
    }

    try {
      await this.subscribe(URI_FOREGROUND_APP, (payload) => {
        const appId = payload?.appId || null;
        if (appId !== this.appId) {
          this.appId = appId;
          this.log.debug(`[${this.name}] Foreground app: ${appId}`);
          this._emitState();
        }
      });
    } catch (err) {
      this.log.warn(`[${this.name}] Could not follow the running app: ${err.message}`);
    }

    try {
      await this.subscribe(URI_AUDIO_STATUS, (payload) => this._onAudio(payload));
    } catch (err) {
      this.log.debug(`[${this.name}] Volume status not available: ${err.message}`);
    }

    this.refreshLaunchPoints().catch((err) => this.log.debug(`[${this.name}] Could not read the app list: ${err.message}`));
    this._emitState();
    this._followExtras();
  }

  // sound output and picture mode, only when those features are turned on
  _followExtras() {
    if (this.features.soundOutput) {
      this.subscribe(URI_GET_SOUND_OUTPUT, (p) => this._onSoundOutput(p?.soundOutput))
        .catch((err) => this.log.debug(`[${this.name}] Sound output status not available: ${err.message}`));
    }
    const keys = [];
    if (this.features.pictureMode) keys.push('pictureMode');
    if (this.features.backlight) keys.push('backlight');
    if (this.features.energySaving) keys.push('energySaving');
    if (keys.length) {
      this.subscribe(URI_SYSTEM_SETTINGS, (p) => this._onPictureSettings(p?.settings || {}), { category: 'picture', keys })
        .catch((err) => this.log.debug(`[${this.name}] Picture settings not available: ${err.message}`));
    }
    if (this.features.playback) {
      this.subscribe(URI_MEDIA_INFO, (p) => this._onPlayState(p?.foregroundAppInfo?.[0]?.playState || null))
        .catch((err) => this.log.debug(`[${this.name}] Play/pause status not available: ${err.message}`));
    }
  }

  _onPictureSettings(settings) {
    this._onPictureMode(settings.pictureMode);
    if (settings.backlight !== undefined && Number(settings.backlight) !== this.backlight) {
      this.backlight = Number(settings.backlight);
      this.emit('backlight', this.backlight);
    }
    if (settings.energySaving && settings.energySaving !== this.energySaving) {
      this.energySaving = settings.energySaving;
      this.emit('energySaving', this.energySaving);
    }
  }

  // "playing", "paused"... of the app on the screen (newer webOS)
  _onPlayState(state) {
    if (state !== this.playState) {
      this.playState = state;
      this.log.debug(`[${this.name}] Play state: ${state}`);
      this.emit('playback', state);
    }
  }

  _onSoundOutput(output) {
    if (output && output !== this.soundOutput) {
      this.soundOutput = output;
      this.log.debug(`[${this.name}] Sound output: ${output}`);
      this.emit('soundOutput', output);
    }
  }

  _onPictureMode(mode) {
    if (mode && mode !== this.pictureMode) {
      this.pictureMode = mode;
      this.log.debug(`[${this.name}] Picture mode: ${mode}`);
      this.emit('pictureMode', mode);
    }
  }

  // "Active", "Screen Off", "Screen Saver"... as the TV reports it
  _setScreenState(state) {
    if (state && state !== this.screenState) {
      this.screenState = state;
      this.emit('screen', state);
    }
  }

  get screenOff() {
    return this.shownOn && this.screenState === 'Screen Off';
  }

  get screenSaver() {
    return this.shownOn && (this.screenState === 'Screen Saver' || /screensaver/i.test(this.appId || ''));
  }

  _onAudio(payload) {
    if (!payload) {
      return;
    }
    const status = payload.volumeStatus || payload;
    const volume = Number(status.volume ?? payload.volume);
    const muted = Boolean(status.muteStatus ?? payload.mute ?? payload.muted);
    let changed = false;
    if (Number.isFinite(volume) && volume >= 0 && volume !== this.volume) {
      this.volume = volume;
      changed = true;
    }
    if (muted !== this.muted) {
      this.muted = muted;
      changed = true;
    }
    if (changed) {
      this.emit('audio', { volume: this.volume, muted: this.muted });
    }
  }

  // All apps and external inputs (HDMI, AV...) installed on the TV.
  async refreshLaunchPoints() {
    const list = [];
    const seen = new Set();
    const add = (appId, name) => {
      if (appId && !seen.has(appId)) {
        seen.add(appId);
        list.push({ appId, name: name || appId });
      }
    };
    try {
      const res = await this.request(URI_LAUNCH_POINTS);
      for (const lp of res.launchPoints || []) {
        add(lp.id, lp.title);
      }
    } catch (err) {
      this.log.debug(`[${this.name}] listLaunchPoints failed: ${err.message}`);
    }
    try {
      const res = await this.request(URI_EXTERNAL_INPUTS);
      for (const dev of res.devices || []) {
        add(dev.appId, dev.label);
      }
    } catch (err) {
      this.log.debug(`[${this.name}] getExternalInputList failed: ${err.message}`);
    }
    if (list.length) {
      this.launchPoints = list;
      this.emit('launchPoints', list);
    }
    return list;
  }

  // webOS reports a power state and, while it changes, a "processing" step
  // (for example Active + "Request Suspend" while shutting down). Only clear
  // states decide on/off; in-between steps keep the last state, so the TV
  // does not flicker on/off in Home (and trigger automations) while it
  // turns off.
  _onPowerState(payload) {
    const state = payload?.state || '';
    const processing = payload?.processing || '';
    let on = this.powerOn;
    if (/suspend|power ?off|active standby/i.test(processing)) {
      on = false;
    } else if (state === 'Suspend' || state === 'Active Standby' || state === 'Power Off') {
      on = processing ? this.powerOn && !/request|prepare/i.test(processing) : false;
    } else if (!processing && (state === 'Active' || state === 'Screen Off' || state === 'Screen Saver')) {
      on = true;
    }
    // just turned off: ignore a short "on" blip while it finishes shutting down
    this.lastPower = payload;
    if (!processing) {
      this._setScreenState(state);
    }
    const sinceOff = Date.now() - (this.offAt || 0);
    if (on && !this.powerOn && sinceOff < this.offSettleMs && !this.waking) {
      this.log.debug(`[${this.name}] Ignoring a power "on" right after turning off (${state}${processing ? ` / ${processing}` : ''})`);
      // look again once things settle: if the TV really is on, show it
      clearTimeout(this.settleTimer);
      this.settleTimer = setTimeout(() => {
        if (this.connected && this.lastPower) {
          this._onPowerState(this.lastPower);
        }
      }, this.offSettleMs - sinceOff + 100);
      this.settleTimer.unref?.();
      return;
    }
    if (on !== this.powerOn) {
      this.powerOn = on;
      if (!on) {
        this.offAt = Date.now();
      }
      this.log.info(`[${this.name}] TV turned ${on ? 'on' : 'off'}`);
      this._emitState();
    }
  }

  _emitState() {
    this.emit('state', { connected: this.connected || this.inGrace, on: this.shownOn, appId: this.shownOn ? this.appId : null, volume: this.volume, muted: this.muted });
  }

  // ---------- messages ----------

  _onMessage(raw) {
    let message;
    try {
      message = JSON.parse(raw);
    } catch (e) {
      return;
    }
    const entry = this.pending.get(message.id);
    if (!entry) {
      return;
    }
    if (entry.subscription) {
      entry.resolve(message);
      return;
    }
    clearTimeout(entry.timer);
    this.pending.delete(message.id);
    if (message.type === 'error' || message.payload?.returnValue === false) {
      entry.reject(new Error(message.error || message.payload?.errorText || 'Request failed'));
    } else {
      entry.resolve(message.payload || {});
    }
  }

  request(uri, payload = {}) {
    return new Promise((resolve, reject) => {
      if (!this.ws || !this.connected) {
        reject(new Error('TV is not connected'));
        return;
      }
      const id = `request_${this.nextId++}`;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`No answer from the TV for ${uri}`));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer, subscription: false });
      this.ws.send(JSON.stringify({ id, type: 'request', uri, payload }));
    });
  }

  // Resolves after the first answer; onUpdate is called for every update.
  subscribe(uri, onUpdate, payload = {}) {
    return new Promise((resolve, reject) => {
      if (!this.ws) {
        reject(new Error('TV is not connected'));
        return;
      }
      const id = `subscribe_${this.nextId++}`;
      let first = true;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`No answer from the TV for ${uri}`));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, {
        subscription: true,
        timer,
        resolve: (message) => {
          const failed = message.type === 'error' || message.payload?.returnValue === false;
          if (first) {
            first = false;
            clearTimeout(timer);
            if (failed) {
              this.pending.delete(id);
              reject(new Error(message.error || message.payload?.errorText || 'Subscription failed'));
              return;
            }
            resolve();
          }
          if (!failed) {
            onUpdate(message.payload);
          }
        },
        reject,
      });
      this.ws.send(JSON.stringify({ id, type: 'subscribe', uri, payload }));
    });
  }

  // ---------- actions ----------

  wake() {
    // turning on on purpose: no "just turned off" guard for a while
    this.waking = true;
    clearTimeout(this.wakingTimer);
    this.wakingTimer = setTimeout(() => {
      this.waking = false;
    }, 60000);
    this.wakingTimer.unref?.();
    const mac = (this.mac || '').replace(/[^0-9a-f]/gi, '');
    if (mac.length !== 12) {
      this.log.warn(`[${this.name}] Cannot turn on the TV: invalid MAC address "${this.mac}"`);
      return;
    }
    const macBuf = Buffer.from(mac, 'hex');
    const packet = Buffer.concat([Buffer.alloc(6, 0xff), ...Array(16).fill(macBuf)]);
    const socket = dgram.createSocket('udp4');
    socket.on('error', (err) => {
      this.log.debug(`[${this.name}] Wake-on-LAN error: ${err.message}`);
      socket.close();
    });
    socket.bind(() => {
      socket.setBroadcast(true);
      let sent = 0;
      const sendOne = () => {
        socket.send(packet, 9, this.broadcastAddress, () => {
          sent++;
          if (sent < 3) {
            setTimeout(sendOne, 300);
          } else {
            socket.close();
          }
        });
      };
      sendOne();
    });
    // try to connect right away instead of waiting for the next retry
    this.retryMs = MIN_RETRY_MS;
    setTimeout(() => this._attempt(), 1500);
  }

  waitUntilOn(timeoutMs) {
    if (this.isOn) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const onState = (state) => {
        if (state.on) {
          clearTimeout(timer);
          clearInterval(poke);
          this.off('state', onState);
          resolve(true);
        }
      };
      const timer = setTimeout(() => {
        clearInterval(poke);
        this.off('state', onState);
        resolve(false);
      }, timeoutMs);
      // keep trying to connect quickly while the TV boots
      const poke = setInterval(() => {
        if (!this.ws) {
          this._attempt();
        }
      }, 3000);
      this.on('state', onState);
    });
  }

  launch(appId, params = {}) {
    return this.request(URI_LAUNCH, { id: appId, params });
  }

  turnOff() {
    this.waking = false;
    this.offAt = Date.now(); // really turning off: ignore a short "on" while it shuts down
    return this.request(URI_TURN_OFF);
  }

  setVolume(volume) {
    return this.request(URI_SET_VOLUME, { volume: Math.max(0, Math.min(100, Math.round(volume))) });
  }

  setMute(mute) {
    return this.request(URI_SET_MUTE, { mute: Boolean(mute) });
  }

  volumeUp() {
    return this.request(URI_VOLUME_UP);
  }

  volumeDown() {
    return this.request(URI_VOLUME_DOWN);
  }

  // a toast, with a picture next to it when `image` is given (a web address or a file)
  async showToast(message, image) {
    const payload = { message: String(message) };
    if (image) {
      try {
        Object.assign(payload, await loadImage(image));
      } catch (err) {
        // never the full address or path: a camera address often holds a user name, password or key
        this.log.warn(`[${this.name}] Could not load the picture from ${imageSource(image)}: ${imageError(err)}. Showing the message without it.`);
      }
    }
    return this.request(URI_TOAST, payload);
  }

  // A message that stays on the screen longer than a toast: a webOS alert
  // with an OK button, closed by itself after `seconds`. TVs that refuse
  // alerts get the toast three times in a row instead.
  async showLongMessage(message, seconds = 20) {
    const ms = Math.max(2, Math.min(120, Number(seconds) || 20)) * 1000;
    try {
      const res = await this.request(URI_ALERT, {
        title: '',
        message: String(message),
        modal: false,
        buttons: [{ label: 'OK', focus: true, buttonType: 'ok' }],
        type: 'confirm',
      });
      if (res?.alertId) {
        const id = res.alertId;
        const t = setTimeout(() => this.request(URI_CLOSE_ALERT, { alertId: id }).catch(() => {}), ms);
        t.unref?.();
      }
      return res;
    } catch (err) {
      this.log.debug(`[${this.name}] Alert not available (${err.message}), showing the message as repeated toasts`);
      await this.showToast(message);
      for (let i = 1; i < 3; i++) {
        await new Promise((r) => setTimeout(r, 6000));
        if (!this.isOn) {
          break;
        }
        await this.showToast(message).catch(() => {});
      }
      return null;
    }
  }

  // Some settings have no ssap:// command. webOS runs a luna:// call when an
  // alert closes, so a blank alert is opened and closed right away.
  async lunaSend(uri, params = {}) {
    const res = await this.request(URI_ALERT, {
      message: ' ',
      buttons: [{ label: '', onClick: uri, params }],
      onclose: { uri, params },
      onfail: { uri, params },
    });
    if (res?.alertId) {
      await this.request(URI_CLOSE_ALERT, { alertId: res.alertId });
    }
  }

  async setSoundOutput(output) {
    await this.request(URI_CHANGE_SOUND_OUTPUT, { output });
    this._onSoundOutput(output);
  }

  async setPictureSettings(settings) {
    await this.lunaSend(LUNA_SET_SETTINGS, { category: 'picture', settings });
    this._onPictureSettings(settings);
  }

  setBacklight(value) {
    return this.setPictureSettings({ backlight: Math.max(0, Math.min(100, Math.round(Number(value) || 0))) });
  }

  setEnergySaving(level) {
    return this.setPictureSettings({ energySaving: level });
  }

  async setPictureMode(mode) {
    await this.lunaSend(LUNA_SET_SETTINGS, { category: 'picture', settings: { pictureMode: mode } });
    this._onPictureMode(mode);
  }

  // turn only the screen off (the sound keeps playing), or back on
  async setScreenOff(off) {
    const name = off ? 'turnOffScreen' : 'turnOnScreen';
    try {
      await this.request(off ? URI_SCREEN_OFF : URI_SCREEN_ON, { standbyMode: 'active' });
    } catch (err) {
      // newer webOS: only as a luna:// call
      await this.lunaSend(LUNA_SCREEN + name, { standbyMode: 'active' });
    }
    this._setScreenState(off ? 'Screen Off' : 'Active');
  }

  openChannel(number) {
    return this.request(URI_OPEN_CHANNEL, { channelNumber: String(number) });
  }

  mediaPlay() {
    return this.request(URI_MEDIA_PLAY);
  }

  mediaPause() {
    return this.request(URI_MEDIA_PAUSE);
  }

  // Remote control button (UP, DOWN, LEFT, RIGHT, ENTER, BACK, EXIT, INFO, MENU, PLAY, PAUSE...)
  async sendButton(name) {
    if (!this.pointer || !this.pointer.open) {
      const res = await this.request(URI_POINTER_SOCKET);
      if (!res.socketPath) {
        throw new Error('The TV did not give a remote control socket');
      }
      const pointer = new WebSocketClient(res.socketPath, { timeout: 4000 });
      await new Promise((resolve, reject) => {
        pointer.once('open', resolve);
        pointer.once('error', reject);
        pointer.connect();
      });
      pointer.on('close', () => {
        if (this.pointer === pointer) {
          this.pointer = null;
        }
      });
      pointer.on('error', () => {});
      this.pointer = pointer;
    }
    this.pointer.send(`type:button\nname:${name}\n\n`);
  }
}

// where a picture comes from, safe for the log: only the host name, or only the file name
export function imageSource(src) {
  const text = String(src).trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(text) || /[?@]/.test(text)) {
    try {
      return new URL(text).hostname || 'the given address';
    } catch {
      return 'the given address';
    }
  }
  return `the file "${text.split(/[\\/]/).pop()}"`;
}

// why it failed, safe for the log: fetch and the file system put the full address or path in their messages
export function imageError(err) {
  if (err?.safe) {
    return err.message;
  }
  if (err?.name === 'AbortError') {
    return 'no answer in time';
  }
  const code = err?.cause?.code || err?.code;
  return typeof code === 'string' && /^[A-Z0-9_]+$/.test(code) ? code : 'the address is not valid or cannot be reached';
}

const safeError = (message) => Object.assign(new Error(message), { safe: true });

// a picture for a toast: http(s) address or a file on the Homebridge computer
export async function loadImage(src) {
  const text = String(src).trim();
  let data;
  let type = '';
  if (/^https?:\/\//i.test(text)) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(text, { signal: ctrl.signal });
      if (!res.ok) {
        throw safeError(`HTTP ${res.status}`);
      }
      type = res.headers.get('content-type') || '';
      data = Buffer.from(await res.arrayBuffer());
    } finally {
      clearTimeout(timer);
    }
  } else {
    data = await fs.promises.readFile(text);
  }
  if (data.length > MAX_IMAGE_BYTES) {
    throw safeError(`the picture is too big (${Math.round(data.length / 1024)} KB, up to ${MAX_IMAGE_BYTES / 1024} KB)`);
  }
  const png = data[0] === 0x89 && data[1] === 0x50;
  const jpg = data[0] === 0xff && data[1] === 0xd8;
  if (!png && !jpg) {
    throw safeError(`not a PNG or JPG picture${type ? ` (${type.split(';')[0].slice(0, 40)})` : ''}`);
  }
  return { iconData: data.toString('base64'), iconExtension: png ? 'png' : 'jpg' };
}
