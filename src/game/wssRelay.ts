/**
 * Minimal, zero-dependency MQTT 3.1.1-over-WSS relay client for browsers.
 * Runs purely over TLS WebSocket (port 443), so it works on GitHub Pages,
 * mobile carriers, strict NATs, and firewalls where WebRTC UDP/STUN is blocked.
 */

export const WSS_RELAY_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
] as const;

export const RELAY_TOPIC_PREFIX = 'divantable3d/v1';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeVarLen(len: number): number[] {
  const out: number[] = [];
  let x = len;
  do {
    let byte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) byte |= 0x80;
    out.push(byte);
  } while (x > 0);
  return out;
}

function encodeStr(str: string): number[] {
  const bytes = encoder.encode(str);
  return [(bytes.length >> 8) & 0xff, bytes.length & 0xff, ...bytes];
}

function buildPacket(header: number, body: number[] | Uint8Array): Uint8Array<ArrayBuffer> {
  const lenBytes = encodeVarLen(body.length);
  const out = new Uint8Array(new ArrayBuffer(1 + lenBytes.length + body.length));
  out[0] = header;
  out.set(lenBytes, 1);
  out.set(body, 1 + lenBytes.length);
  return out;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.length === 0) return b;
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

export interface WssRelayOptions {
  clientId: string;
  brokerIndex?: number;
  onMessage: (topic: string, payload: string) => void;
  onOpen?: (brokerIndex: number) => void;
  onError?: () => void;
  onClose?: () => void;
}

export class WssRelayClient {
  private ws: WebSocket | null = null;
  private rxBuf: Uint8Array = new Uint8Array(0);
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private pktId = 1;
  private closed = false;
  private connected = false;
  private pendingSubs: string[] = [];
  private activeBrokerIdx = 0;

  constructor(private readonly opts: WssRelayOptions) {
    this.activeBrokerIdx = Math.max(0, Math.min(WSS_RELAY_BROKERS.length - 1, opts.brokerIndex ?? 0));
    this.connectToBroker(this.activeBrokerIdx, true);
  }

  public get brokerIndex(): number {
    return this.activeBrokerIdx;
  }

  public get isOpen(): boolean {
    return this.connected && this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  private connectToBroker(idx: number, allowFailover: boolean) {
    if (this.closed) return;
    this.activeBrokerIdx = idx;
    const url = WSS_RELAY_BROKERS[idx];

    let ws: WebSocket;
    try {
      ws = new WebSocket(url, 'mqtt');
    } catch {
      this.tryNextOrFail(idx, allowFailover);
      return;
    }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    this.rxBuf = new Uint8Array(0);

    const connTimeout = setTimeout(() => {
      if (!this.connected && !this.closed && this.ws === ws) {
        this.ws = null;
        try {
          ws.close();
        } catch {
          // ignore
        }
        this.tryNextOrFail(idx, allowFailover);
      }
    }, 5000);

    ws.onopen = () => {
      if (this.closed || this.ws !== ws) return;
      const body = [
        ...encodeStr('MQTT'),
        0x04, // Protocol Level: 3.1.1
        0x02, // Connect Flags: Clean Session
        0x00, 0x3c, // Keep Alive: 60s
        ...encodeStr(this.opts.clientId),
      ];
      ws.send(buildPacket(0x10, body));
    };

    ws.onmessage = (ev) => {
      if (this.closed || this.ws !== ws) return;
      const chunk = new Uint8Array(ev.data as ArrayBuffer);
      this.rxBuf = concatBytes(this.rxBuf, chunk);
      this.drainBuffer(connTimeout);
    };

    ws.onerror = () => {
      clearTimeout(connTimeout);
      if (!this.connected && this.ws === ws) {
        this.ws = null;
        this.tryNextOrFail(idx, allowFailover);
      }
    };

    ws.onclose = () => {
      clearTimeout(connTimeout);
      if (this.ws !== ws) return;
      this.ws = null;
      this.stopPing();
      const wasConnected = this.connected;
      this.connected = false;
      if (this.closed) return;
      if (!wasConnected) {
        this.tryNextOrFail(idx, allowFailover);
      } else {
        this.opts.onClose?.();
      }
    };
  }

  private tryNextOrFail(idx: number, allowFailover: boolean) {
    if (this.closed) return;
    if (allowFailover && idx + 1 < WSS_RELAY_BROKERS.length) {
      this.connectToBroker(idx + 1, false);
      return;
    }
    this.opts.onError?.();
  }

  private drainBuffer(connTimeout: ReturnType<typeof setTimeout>) {
    while (this.rxBuf.length >= 2) {
      const header = this.rxBuf[0];
      let multiplier = 1;
      let remLen = 0;
      let pos = 1;
      let digit = 0;

      do {
        if (pos >= this.rxBuf.length) return; // wait for more bytes
        digit = this.rxBuf[pos++];
        remLen += (digit & 0x7f) * multiplier;
        multiplier *= 128;
      } while ((digit & 0x80) !== 0 && pos < 5);

      if (this.rxBuf.length < pos + remLen) return; // wait for full packet

      const payload = this.rxBuf.subarray(pos, pos + remLen);
      this.rxBuf = this.rxBuf.subarray(pos + remLen);

      const type = header & 0xf0;
      if (type === 0x20) {
        // CONNACK
        clearTimeout(connTimeout);
        const returnCode = payload[1] ?? 1;
        if (returnCode === 0) {
          this.connected = true;
          this.startPing();
          for (const t of this.pendingSubs) {
            this.sendSubscribe(t);
          }
          this.pendingSubs = [];
          this.opts.onOpen?.(this.activeBrokerIdx);
        } else {
          this.opts.onError?.();
        }
      } else if (type === 0x30) {
        // PUBLISH
        if (payload.length < 2) continue;
        const topicLen = (payload[0] << 8) | payload[1];
        if (payload.length < 2 + topicLen) continue;
        const topic = decoder.decode(payload.subarray(2, 2 + topicLen));
        const qos = (header >> 1) & 0x03;
        const dataStart = 2 + topicLen + (qos > 0 ? 2 : 0);
        const text = decoder.decode(payload.subarray(dataStart));
        this.opts.onMessage(topic, text);
      }
    }
  }

  private startPing() {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.isOpen && this.ws) {
        this.ws.send(new Uint8Array([0xc0, 0x00]));
      }
    }, 25000);
  }

  private stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendSubscribe(topic: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const id = this.pktId++ & 0xffff || 1;
    const body = [(id >> 8) & 0xff, id & 0xff, ...encodeStr(topic), 0x00];
    this.ws.send(buildPacket(0x82, body));
  }

  public subscribe(topic: string) {
    if (this.isOpen) {
      this.sendSubscribe(topic);
    } else if (!this.pendingSubs.includes(topic)) {
      this.pendingSubs.push(topic);
    }
  }

  public publish(topic: string, text: string) {
    if (!this.isOpen || !this.ws) return false;
    const msgBytes = encoder.encode(text);
    const topicBytes = encodeStr(topic);
    const body = new Uint8Array(topicBytes.length + msgBytes.length);
    body.set(topicBytes, 0);
    body.set(msgBytes, topicBytes.length);
    this.ws.send(buildPacket(0x30, body));
    return true;
  }

  public close() {
    this.closed = true;
    this.connected = false;
    this.stopPing();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(new Uint8Array([0xe0, 0x00])); // DISCONNECT
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
