/**
 * Zero-dependency browser WebSocket relay client with multi-transport failover:
 *  1) Primary: wss://itty.ws/c/... (pure HTTPS/WSS port 443, plain JSON text frames,
 *     no custom subprotocol header — works on strict ISPs, mobile carriers, and firewalls
 *     where non-standard ports like 8084/8884 and WebRTC UDP/STUN are blocked).
 *  2) Fallback: MQTT 3.1.1-over-WSS brokers (EMQX global, EMQX CN, HiveMQ).
 */

export const ITTY_RELAY_BASE = 'wss://itty.ws/c';

export const WSS_RELAY_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker-cn.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
] as const;

export const RELAY_TOPIC_PREFIX = 'divantable3d/v1';

export type RelayMode = 'itty' | 'mqtt';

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

function sanitizeChannel(code: string): string {
  return `divantable3d-v2-${code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')}`;
}

export interface WssRelayOptions {
  clientId: string;
  roomCode: string;
  /** Which mode to try first. Defaults to 'itty' (standard port 443). */
  preferredMode?: RelayMode;
  /** When false, fail immediately instead of switching from itty -> mqtt or mqtt brokers. */
  allowModeFallback?: boolean;
  onMessage: (topic: string, payload: string) => void;
  onOpen?: (mode: RelayMode, endpointIndex: number) => void;
  onError?: () => void;
  onClose?: () => void;
}

interface IttyEnvelope {
  dv: number;
  topic?: string;
  payload?: string;
}

export class WssRelayClient {
  private ws: WebSocket | null = null;
  private rxBuf: Uint8Array = new Uint8Array(0);
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private pktId = 1;
  private closed = false;
  private connected = false;
  private pendingSubs: string[] = [];
  private activeSubs = new Set<string>();
  private activeMode: RelayMode = 'itty';
  private activeBrokerIdx = 0;
  private readonly allowFallback: boolean;

  constructor(private readonly opts: WssRelayOptions) {
    this.allowFallback = opts.allowModeFallback !== false;
    const startMode: RelayMode = opts.preferredMode ?? 'itty';
    if (startMode === 'itty') {
      this.connectItty();
    } else {
      this.connectMqtt(0, this.allowFallback);
    }
  }

  public get mode(): RelayMode {
    return this.activeMode;
  }

  public get brokerIndex(): number {
    return this.activeBrokerIdx;
  }

  public get isOpen(): boolean {
    return this.connected && this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  private connectItty() {
    if (this.closed) return;
    this.activeMode = 'itty';
    const url = `${ITTY_RELAY_BASE}/${sanitizeChannel(this.opts.roomCode)}`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.failFromItty();
      return;
    }
    this.ws = ws;

    const connTimeout = setTimeout(() => {
      if (!this.connected && !this.closed && this.ws === ws) {
        this.ws = null;
        try {
          ws.close();
        } catch {
          // ignore
        }
        this.failFromItty();
      }
    }, 4500);

    ws.onopen = () => {
      clearTimeout(connTimeout);
      if (this.closed || this.ws !== ws) return;
      this.connected = true;
      this.startPing();
      for (const t of this.pendingSubs) {
        this.activeSubs.add(t);
      }
      this.pendingSubs = [];
      this.opts.onOpen?.('itty', 0);
    };

    ws.onmessage = (ev) => {
      if (this.closed || this.ws !== ws) return;
      try {
        const outer = JSON.parse(String(ev.data)) as { message?: IttyEnvelope };
        const inner = outer?.message;
        if (!inner || inner.dv !== 2 || typeof inner.topic !== 'string' || typeof inner.payload !== 'string') {
          return;
        }
        if (this.activeSubs.has(inner.topic)) {
          this.opts.onMessage(inner.topic, inner.payload);
        }
      } catch {
        // ignore system/non-JSON frames (join/leave notices)
      }
    };

    ws.onerror = () => {
      clearTimeout(connTimeout);
      if (!this.connected && this.ws === ws) {
        this.ws = null;
        this.failFromItty();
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
        this.failFromItty();
      } else {
        this.opts.onClose?.();
      }
    };
  }

  private failFromItty() {
    if (this.closed) return;
    if (this.allowFallback) {
      this.connectMqtt(0, true);
      return;
    }
    this.opts.onError?.();
  }

  private connectMqtt(idx: number, allowFailover: boolean) {
    if (this.closed) return;
    this.activeMode = 'mqtt';
    this.activeBrokerIdx = idx;
    const url = WSS_RELAY_BROKERS[idx];

    let ws: WebSocket;
    try {
      ws = new WebSocket(url, 'mqtt');
    } catch {
      this.tryNextMqttOrFail(idx, allowFailover);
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
        this.tryNextMqttOrFail(idx, allowFailover);
      }
    }, 4500);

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
      this.drainBuffer(connTimeout, idx, allowFailover);
    };

    ws.onerror = () => {
      clearTimeout(connTimeout);
      if (!this.connected && this.ws === ws) {
        this.ws = null;
        this.tryNextMqttOrFail(idx, allowFailover);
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
        this.tryNextMqttOrFail(idx, allowFailover);
      } else {
        this.opts.onClose?.();
      }
    };
  }

  private tryNextMqttOrFail(idx: number, allowFailover: boolean) {
    if (this.closed) return;
    if (allowFailover && idx + 1 < WSS_RELAY_BROKERS.length) {
      this.connectMqtt(idx + 1, true);
      return;
    }
    this.opts.onError?.();
  }

  private drainBuffer(connTimeout: ReturnType<typeof setTimeout>, brokerIdx: number, allowFailover: boolean) {
    while (this.rxBuf.length >= 2) {
      const header = this.rxBuf[0];
      let multiplier = 1;
      let remLen = 0;
      let pos = 1;
      let digit = 0;

      do {
        if (pos >= this.rxBuf.length) return;
        digit = this.rxBuf[pos++];
        remLen += (digit & 0x7f) * multiplier;
        multiplier *= 128;
      } while ((digit & 0x80) !== 0 && pos < 5);

      if (this.rxBuf.length < pos + remLen) return;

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
            this.activeSubs.add(t);
            this.sendMqttSubscribe(t);
          }
          this.pendingSubs = [];
          this.opts.onOpen?.('mqtt', brokerIdx);
        } else {
          this.ws = null;
          this.tryNextMqttOrFail(brokerIdx, allowFailover);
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
      if (!this.isOpen || !this.ws) return;
      try {
        if (this.activeMode === 'itty') {
          this.ws.send(JSON.stringify({ dv: 0 }));
        } else {
          this.ws.send(new Uint8Array([0xc0, 0x00]));
        }
      } catch {
        // ignore transient send errors
      }
    }, 25000);
  }

  private stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendMqttSubscribe(topic: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const id = (this.pktId++ & 0xffff) || 1;
    const body = [(id >> 8) & 0xff, id & 0xff, ...encodeStr(topic), 0x00];
    this.ws.send(buildPacket(0x82, body));
  }

  public subscribe(topic: string) {
    if (this.isOpen) {
      this.activeSubs.add(topic);
      if (this.activeMode === 'mqtt') {
        this.sendMqttSubscribe(topic);
      }
    } else if (!this.pendingSubs.includes(topic)) {
      this.pendingSubs.push(topic);
    }
  }

  public publish(topic: string, text: string): boolean {
    if (!this.isOpen || !this.ws) return false;
    try {
      if (this.activeMode === 'itty') {
        this.ws.send(JSON.stringify({ dv: 2, topic, payload: text } satisfies IttyEnvelope));
        return true;
      }
      const msgBytes = encoder.encode(text);
      const topicBytes = encodeStr(topic);
      const body = new Uint8Array(topicBytes.length + msgBytes.length);
      body.set(topicBytes, 0);
      body.set(msgBytes, topicBytes.length);
      this.ws.send(buildPacket(0x30, body));
      return true;
    } catch {
      return false;
    }
  }

  public close() {
    this.closed = true;
    this.connected = false;
    this.stopPing();
    if (this.ws) {
      try {
        if (this.activeMode === 'mqtt' && this.ws.readyState === WebSocket.OPEN) {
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
