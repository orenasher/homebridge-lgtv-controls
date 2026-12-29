// Settings screen helper for the Homebridge UI (runs only while the plugin
// settings are open). It finds LG TVs on the network and lists the apps
// each TV has. Speaks the small Homebridge UI protocol directly, so the
// plugin needs no extra packages.
import fs from 'node:fs';
import path from 'node:path';
import dgram from 'node:dgram';
import http from 'node:http';
import WebOsClient from '../lib/WebOsClient.js';
import { findWebOsTvKeyFile } from '../lib/platform.js';
import { normalizeMac } from '../lib/util.js';

const storage = process.env.HOMEBRIDGE_STORAGE_PATH || '/var/lib/homebridge';
const handlers = new Map();
const quiet = { info() {}, warn() {}, error() {}, debug() {} };

// The Homebridge UI closes this helper when the settings screen closes.
// A message sent just then must not crash it.
process.on('error', () => {});
function send(msg) {
  if (process.send && process.connected) {
    try {
      process.send(msg, (err) => {
        if (err) {
          process.exit(0);
        }
      });
    } catch (e) {
      process.exit(0);
    }
  }
}

handlers.set('/discover', () => discover());
handlers.set('/apps', (body) => appsFor(body || {}));
handlers.set('/report', () => readReports());

// the viewing reports the plugin keeps (one file per TV)
function readReports() {
  const dir = path.join(storage, '.lgtvControls');
  const out = [];
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => /^report_.+\.json$/.test(f));
  } catch (e) { /* no reports yet */ }
  for (const f of files) {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      out.push({ id: f.slice(7, -5), label: d.label || '', days: d.days || {}, names: d.names || {} });
    } catch (e) { /* skip a broken file */ }
  }
  return { reports: out };
}

process.on('message', async (req) => {
  if (!req || typeof req !== 'object' || req.action !== 'request') {
    return;
  }
  const respond = (success, data) => send({ action: 'response', payload: { requestId: req.requestId, success, data } });
  const fn = handlers.get(req.path);
  if (!fn) {
    respond(false, { message: 'Not Found' });
    return;
  }
  try {
    respond(true, await fn(req.body));
  } catch (err) {
    respond(false, { message: err?.message || String(err) });
  }
});
process.on('disconnect', () => process.exit(0));
send({ action: 'ready', payload: { server: true } });

// ---------- find TVs (SSDP) ----------

function discover(timeoutMs = 4000) {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const search = (st) => Buffer.from(
      `M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${st}\r\n\r\n`,
    );
    sock.on('message', (buf, rinfo) => {
      const text = buf.toString();
      if (!/lge|webos|LG Electronics/i.test(text)) {
        return;
      }
      const location = (text.match(/^LOCATION:\s*(.+)$/im) || [])[1]?.trim();
      if (!found.has(rinfo.address)) {
        found.set(rinfo.address, { ip: rinfo.address, location });
      }
    });
    sock.on('error', () => {});
    sock.bind(() => {
      try {
        sock.setBroadcast(true);
      } catch (e) { /* ignore */ }
      for (const st of ['urn:lge-com:service:webos-second-screen:1', 'urn:schemas-upnp-org:device:MediaRenderer:1', 'ssdp:all']) {
        sock.send(search(st), 1900, '239.255.255.250', () => {});
      }
    });
    setTimeout(async () => {
      try {
        sock.close();
      } catch (e) { /* ignore */ }
      const arp = readArp();
      const list = [];
      for (const tv of found.values()) {
        const name = tv.location ? await friendlyName(tv.location) : undefined;
        list.push({ ip: tv.ip, name: (name || 'LG TV').replace(/^\[LG\]\s*/, ''), mac: readArp()[tv.ip] || arp[tv.ip] || '' });
      }
      resolve(list);
    }, timeoutMs);
  });
}

function friendlyName(url) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 2000 }, (res) => {
      let body = '';
      res.on('data', (d) => {
        body += d;
        if (body.length > 65536) {
          res.destroy();
        }
      });
      res.on('end', () => resolve((body.match(/<friendlyName>([^<]+)<\/friendlyName>/i) || [])[1]));
    });
    req.on('error', () => resolve(undefined));
    req.on('timeout', () => {
      req.destroy();
      resolve(undefined);
    });
  });
}

function readArp() {
  const map = {};
  try {
    for (const line of fs.readFileSync('/proc/net/arp', 'utf8').split('\n').slice(1)) {
      const [ip, , , mac] = line.trim().split(/\s+/);
      if (ip && mac && mac !== '00:00:00:00:00:00') {
        map[ip] = mac.toUpperCase();
      }
    }
  } catch (e) { /* not Linux */ }
  return map;
}

// ---------- apps on a TV ----------

async function appsFor({ ip, mac, keyFile }) {
  const id = normalizeMac(mac) || ip;
  let apps = [];
  try {
    const d = JSON.parse(fs.readFileSync(path.join(storage, '.lgtvControls', `inputs_${id}.json`), 'utf8'));
    const names = d.config || {};
    apps = (d.available || []).map((a) => ({ appId: a.appId, name: names[a.appId]?.name || a.name || a.appId }));
  } catch (e) { /* not learned yet */ }
  if (apps.length || !ip) {
    return { apps, live: false };
  }
  // not learned yet: ask the TV, only if it is already paired (no prompt on screen)
  const own = path.join(storage, '.lgtvControls', `keyFile_${id}`);
  const key = keyFile || findWebOsTvKeyFile(storage, ip, mac);
  if (!(key && fs.existsSync(key)) && !fs.existsSync(own)) {
    return { apps, live: false, reason: 'not-paired' };
  }
  const client = new WebOsClient({ name: ip, ip, mac, keyFile: key, ownKeyFile: own, log: quiet });
  try {
    client.start();
    const ok = await new Promise((resolve) => {
      const t = setTimeout(() => resolve(false), 8000);
      client.on('state', (s) => {
        if (s.connected) {
          clearTimeout(t);
          resolve(true);
        }
      });
    });
    if (!ok) {
      return { apps, live: false, reason: 'off' };
    }
    apps = await client.refreshLaunchPoints();
    return { apps, live: true };
  } finally {
    client.stop();
  }
}
