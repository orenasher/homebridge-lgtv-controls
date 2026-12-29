// Minimal WebSocket client (RFC 6455) with no dependencies.
// Supports ws:// and wss:// (LG TVs use a self-signed certificate on port 3001,
// so certificate checks are turned off for the TV connection only).
import { EventEmitter } from 'node:events';
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export default class WebSocketClient extends EventEmitter {
  constructor(url, { timeout = 5000, pingMs = 30000, pongTimeoutMs = 10000 } = {}) {
    super();
    // regular check that the TV is still there: a ping every pingMs, and the
    // connection is closed when nothing comes back within pongTimeoutMs
    this.pingMs = pingMs;
    this.pongTimeoutMs = pongTimeoutMs;
    this.pingTimer = null;
    this.pongTimer = null;
    try {
      this.url = new URL(url);
    } catch {
      this.url = null; // a wrong address: connect() reports it as an error
      this.badUrl = String(url);
    }
    this.timeout = timeout;
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.open = false;
    this.closed = false;
  }

  connect() {
    if (!this.url) {
      setImmediate(() => this._fail(new Error(`Invalid TV address: ${this.badUrl}`)));
      return;
    }
    const secure = this.url.protocol === 'wss:';
    const port = Number(this.url.port) || (secure ? 443 : 80);
    const host = this.url.hostname;
    const key = crypto.randomBytes(16).toString('base64');
    const expectedAccept = crypto.createHash('sha1').update(key + GUID).digest('base64');

    const socket = secure
      ? tls.connect({ host, port, rejectUnauthorized: false, servername: net.isIP(host) ? undefined : host })
      : net.connect({ host, port });
    this.socket = socket;
    socket.setNoDelay(true);

    const timer = setTimeout(() => this._fail(new Error(`Connection to ${this.url.href} timed out`)), this.timeout);

    let handshakeDone = false;
    let headerBuf = Buffer.alloc(0);

    socket.once(secure ? 'secureConnect' : 'connect', () => {
      socket.write(
        `GET ${this.url.pathname || '/'} HTTP/1.1\r\n` +
        `Host: ${host}:${port}\r\n` +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Key: ${key}\r\n` +
        'Sec-WebSocket-Version: 13\r\n\r\n'
      );
    });

    socket.on('data', (chunk) => {
      if (!handshakeDone) {
        headerBuf = Buffer.concat([headerBuf, chunk]);
        const end = headerBuf.indexOf('\r\n\r\n');
        if (end === -1) {
          return;
        }
        const header = headerBuf.subarray(0, end).toString('latin1');
        const rest = headerBuf.subarray(end + 4);
        const status = header.split('\r\n')[0];
        const accept = /sec-websocket-accept:\s*(\S+)/i.exec(header)?.[1];
        if (!/^HTTP\/1\.1 101/.test(status) || accept !== expectedAccept) {
          clearTimeout(timer);
          this._fail(new Error(`WebSocket handshake failed: ${status}`));
          return;
        }
        handshakeDone = true;
        clearTimeout(timer);
        this.open = true;
        this._startPing();
        this.emit('open');
        if (rest.length) {
          this._onData(rest);
        }
        return;
      }
      this._onData(chunk);
    });

    socket.on('error', (err) => {
      clearTimeout(timer);
      this._fail(err);
    });
    socket.on('close', () => {
      clearTimeout(timer);
      this._closed();
    });
  }

  send(text) {
    if (!this.open) {
      throw new Error('WebSocket is not open');
    }
    this._sendFrame(0x1, Buffer.from(text, 'utf8'));
  }

  close() {
    if (this.open) {
      try {
        this._sendFrame(0x8, Buffer.alloc(0));
      } catch (e) {
        // ignore
      }
    }
    this.socket?.end();
    setTimeout(() => this.socket?.destroy(), 1000).unref();
    this._closed();
  }

  _sendFrame(opcode, payload) {
    const mask = crypto.randomBytes(4);
    let header;
    if (payload.length < 126) {
      header = Buffer.alloc(2);
      header[1] = 0x80 | payload.length;
    } else if (payload.length < 65536) {
      header = Buffer.alloc(4);
      header[1] = 0x80 | 126;
      header.writeUInt16BE(payload.length, 2);
    } else {
      header = Buffer.alloc(10);
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(payload.length), 2);
    }
    header[0] = 0x80 | opcode;
    const masked = Buffer.alloc(payload.length);
    for (let i = 0; i < payload.length; i++) {
      masked[i] = payload[i] ^ mask[i % 4];
    }
    this.socket.write(Buffer.concat([header, mask, masked]));
  }

  _startPing() {
    if (!this.pingMs) {
      return;
    }
    this.pingTimer = setInterval(() => {
      if (!this.open || this.pongTimer) {
        return;
      }
      try {
        this._sendFrame(0x9, Buffer.from('lgtv'));
      } catch {
        return;
      }
      this.pongTimer = setTimeout(() => {
        this.pongTimer = null;
        this._fail(new Error('The TV stopped answering'));
      }, this.pongTimeoutMs);
      this.pongTimer.unref?.();
    }, this.pingMs);
    this.pingTimer.unref?.();
  }

  _stopPing() {
    clearInterval(this.pingTimer);
    clearTimeout(this.pongTimer);
    this.pingTimer = null;
    this.pongTimer = null;
  }

  _onData(chunk) {
    // anything from the TV (a pong or a message) shows it is still there
    clearTimeout(this.pongTimer);
    this.pongTimer = null;
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      if (this.buffer.length < 2) {
        return;
      }
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buffer.length < 4) {
          return;
        }
        len = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) {
          return;
        }
        len = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + len) {
        return;
      }
      let payload = this.buffer.subarray(offset + maskLen, offset + maskLen + len);
      if (masked) {
        const mask = this.buffer.subarray(offset, offset + 4);
        payload = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
      }
      this.buffer = this.buffer.subarray(offset + maskLen + len);
      this._onFrame(fin, opcode, Buffer.from(payload));
    }
  }

  _onFrame(fin, opcode, payload) {
    switch (opcode) {
      case 0x0: // continuation
      case 0x1: // text
      case 0x2: // binary
        this.fragments.push(payload);
        if (fin) {
          const message = Buffer.concat(this.fragments).toString('utf8');
          this.fragments = [];
          this.emit('message', message);
        }
        break;
      case 0x8: // close
        this.close();
        break;
      case 0x9: // ping
        if (this.open) {
          this._sendFrame(0xa, payload);
        }
        break;
      default: // pong and others
        break;
    }
  }

  _fail(err) {
    if (this.closed) {
      return;
    }
    this.emit('error', err);
    this.socket?.destroy();
    this._closed();
  }

  _closed() {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.open = false;
    this._stopPing();
    this.emit('close');
  }
}
