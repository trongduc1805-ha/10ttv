import { SrsLevel } from '../types';

export type RemoteMode = 'idle' | 'quiz' | 'flashcard' | 'exam';
export type RemoteTransportKind = 'local-ws' | 'cloud-mqtt' | 'cloud-https' | 'connecting';

export interface RemoteSrsIntervalLabels {
  1: string;
  2: string;
  3: string;
  4: string;
}

export interface RemoteStatePayload {
  mode: RemoteMode;
  sessionTitle: string;
  questionIndex: number;
  totalQuestions: number;
  questionId?: number;
  questionUid?: string;
  subsection?: string;
  questionText: string;
  options: Record<string, string>;
  selectedOption: string | null;
  correctAnswer: string | null;
  isCorrect: boolean | null;
  explanation?: string;
  isFlipped?: boolean;
  isFinished?: boolean;
  isSpeaking?: boolean;
  srsIntervals?: RemoteSrsIntervalLabels;
  updatedAt: number;
}

export type RemoteCommand =
  | { action: 'select_option'; optionKey: string }
  | { action: 'rate_srs'; level: SrsLevel }
  | { action: 'flip_card' }
  | { action: 'next_question' }
  | { action: 'prev_question' }
  | { action: 'jump_question'; index: number }
  | { action: 'speak_question' }
  | { action: 'speak_answer' }
  | { action: 'speak_explanation' }
  | { action: 'speak_option'; optionKey: string }
  | { action: 'stop_speak' }
  | { action: 'submit_exam' }
  | { action: 'request_sync' };

export interface RemotePresence {
  roomId: string;
  hostCount: number;
  remoteCount: number;
  connected: boolean;
  transport?: RemoteTransportKind;
}

const HOST_ROOM_STORAGE_KEY = 'ttv_remote_host_room_v1';

export function getOrCreateHostRoomCode(): string {
  try {
    const existing = localStorage.getItem(HOST_ROOM_STORAGE_KEY);
    if (existing && /^[A-Z0-9]{4,8}$/.test(existing)) {
      return existing;
    }
  } catch {
    // Ignore storage failures
  }
  const next = generateRoomCode();
  try {
    localStorage.setItem(HOST_ROOM_STORAGE_KEY, next);
  } catch {
    // Ignore storage failures
  }
  return next;
}

export function regenerateHostRoomCode(): string {
  const next = generateRoomCode();
  try {
    localStorage.setItem(HOST_ROOM_STORAGE_KEY, next);
  } catch {
    // Ignore
  }
  return next;
}

export function generateRoomCode(): string {
  const digits = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += digits[Math.floor(Math.random() * digits.length)];
  }
  return code;
}

export function getRemoteCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('remote');
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return cleaned.length >= 4 && cleaned.length <= 8 ? cleaned : null;
}

export function getRemoteTransportHintFromUrl(): 'https' | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('t') === 'https' ? 'https' : null;
}

export function buildRemoteJoinUrl(roomId: string, transport?: RemoteTransportKind): string {
  if (typeof window === 'undefined') return `/?remote=${roomId}`;
  const url = new URL(window.location.href);
  const search = new URLSearchParams();
  search.set('remote', roomId);
  if (transport === 'cloud-https') {
    search.set('t', 'https');
  }
  url.search = `?${search.toString()}`;
  url.hash = '';
  return url.toString();
}

export function buildLocalWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/remote`;
}

// ============================================================================
// Lightweight Zero-Dependency MQTT 3.1.1 over WebSocket Codec
// Enables Vercel / static hosting + Cafe Wi-Fi + 4G cross-network real-time sync
// ============================================================================

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function encodeVarInt(len: number): number[] {
  const bytes: number[] = [];
  let val = len;
  do {
    let digit = val % 128;
    val = Math.floor(val / 128);
    if (val > 0) digit |= 128;
    bytes.push(digit);
  } while (val > 0);
  return bytes;
}

function encodeUtf8String(str: string): number[] {
  const b = textEncoder.encode(str);
  return [(b.length >> 8) & 0xff, b.length & 0xff, ...b];
}

function concatBytes(...parts: Array<Uint8Array | number[]>): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function buildMqttConnect(opts: {
  clientId: string;
  keepAlive?: number;
  willTopic?: string;
  willPayload?: string;
}): Uint8Array {
  const keepAlive = opts.keepAlive ?? 20;
  const connectFlags = opts.willTopic ? 0x26 : 0x02; // CleanSession=1, WillRetain=1, WillFlag=1
  const vh = [
    0x00,
    0x04,
    0x4d,
    0x51,
    0x54,
    0x54, // "MQTT"
    0x04, // Level 4 (MQTT 3.1.1)
    connectFlags,
    (keepAlive >> 8) & 0xff,
    keepAlive & 0xff,
  ];
  const payloadParts: Array<number[]> = [encodeUtf8String(opts.clientId)];
  if (opts.willTopic) {
    payloadParts.push(encodeUtf8String(opts.willTopic));
    payloadParts.push(encodeUtf8String(opts.willPayload ?? ''));
  }
  const body = concatBytes(vh, ...payloadParts);
  return concatBytes([0x10], encodeVarInt(body.length), body);
}

function buildMqttSubscribe(packetId: number, topics: string[]): Uint8Array {
  const vh = [(packetId >> 8) & 0xff, packetId & 0xff];
  const topicParts: number[] = [];
  for (const topic of topics) {
    topicParts.push(...encodeUtf8String(topic), 0x00);
  }
  const body = concatBytes(vh, topicParts);
  return concatBytes([0x82], encodeVarInt(body.length), body);
}

function buildMqttPublish(topic: string, payloadStr: string, retain = false): Uint8Array {
  const topicBytes = encodeUtf8String(topic);
  const msgBytes = textEncoder.encode(payloadStr);
  const body = concatBytes(topicBytes, msgBytes);
  const firstByte = retain ? 0x31 : 0x30;
  return concatBytes([firstByte], encodeVarInt(body.length), body);
}

function buildMqttPingReq(): Uint8Array {
  return new Uint8Array([0xc0, 0x00]);
}

function buildMqttDisconnect(): Uint8Array {
  return new Uint8Array([0xe0, 0x00]);
}

interface ParsedMqttPacket {
  type: number;
  flags: number;
  body: Uint8Array;
}

function parseMqttBuffer(buf: Uint8Array): { packets: ParsedMqttPacket[]; rest: Uint8Array } {
  const packets: ParsedMqttPacket[] = [];
  let i = 0;
  while (i < buf.length) {
    const first = buf[i];
    let mult = 1;
    let len = 0;
    let pos = i + 1;
    let byte = 0;
    let incomplete = false;

    do {
      if (pos >= buf.length) {
        incomplete = true;
        break;
      }
      byte = buf[pos++];
      len += (byte & 0x7f) * mult;
      mult *= 128;
    } while ((byte & 0x80) !== 0);

    if (incomplete || pos + len > buf.length) break;

    packets.push({
      type: first >> 4,
      flags: first & 0x0f,
      body: buf.subarray(pos, pos + len),
    });
    i = pos + len;
  }
  return { packets, rest: buf.subarray(i) };
}

function computeShortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function getOriginNamespace(): string {
  if (typeof window === 'undefined') return 'local';
  const raw = window.location.hostname.toLowerCase().replace(/[^a-z0-9.-]/g, '');
  return raw.slice(0, 48) || 'local';
}

const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const LOCAL_WS_BROKEN_HOSTS = new Set<string>();

function isLikelyStaticPlatform(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  if (LOCAL_WS_BROKEN_HOSTS.has(host)) return true;
  return (
    host.endsWith('.vercel.app') ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.github.io')
  );
}

export class RemoteSocketClient {
  private roomId: string;
  private role: 'host' | 'remote';
  private readonly clientId: string;

  private ws: WebSocket | null = null;
  private activeTransport: RemoteTransportKind = 'connecting';
  private closedManually = false;

  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private connectTimeoutTimer: ReturnType<typeof setTimeout> | null = null;

  private reconnectDelay = 900;
  private mqttBrokerIndex = 0;
  private mqttRxBuffer: Uint8Array = new Uint8Array(0);
  private mqttReady = false;
  private mqttHostSet = new Map<string, number>();
  private mqttRemoteSet = new Map<string, number>();

  private ntfyClientMap = new Map<string, { role: 'host' | 'remote'; ts: number }>();
  private ntfyConnectedAt = 0;

  private lastHostState: RemoteStatePayload | null = null;
  private lastPublishedStateSig = '';

  private onPresenceCb?: (presence: RemotePresence) => void;
  private onStateSyncCb?: (state: RemoteStatePayload | null) => void;
  private onCommandCb?: (command: RemoteCommand) => void;

  constructor(params: {
    roomId: string;
    role: 'host' | 'remote';
    onPresence?: (presence: RemotePresence) => void;
    onStateSync?: (state: RemoteStatePayload | null) => void;
    onCommand?: (command: RemoteCommand) => void;
  }) {
    this.roomId = params.roomId;
    this.role = params.role;
    this.clientId = `ttv_${params.role}_${Math.random().toString(36).slice(2, 10)}`;
    this.onPresenceCb = params.onPresence;
    this.onStateSyncCb = params.onStateSync;
    this.onCommandCb = params.onCommand;
  }

  private getMqttBaseTopic(): string {
    return `ttv-srs/v1/${getOriginNamespace()}/${this.roomId}`;
  }

  private getNtfyTopic(): string {
    const nsHash = computeShortHash(getOriginNamespace());
    return `ttv_srs_v1_${nsHash}_${this.roomId}`;
  }

  public connect() {
    this.closedManually = false;
    this.startConnectionChain();
  }

  public updateRoom(nextRoomId: string) {
    if (this.roomId === nextRoomId) return;
    this.clearTimers();
    this.closeActiveSocket(true);
    this.roomId = nextRoomId;
    this.lastPublishedStateSig = '';
    this.mqttHostSet.clear();
    this.mqttRemoteSet.clear();
    this.ntfyClientMap.clear();
    if (!this.closedManually) {
      this.startConnectionChain();
    }
  }

  public sendHostState(state: RemoteStatePayload) {
    this.lastHostState = state;
    const sig = JSON.stringify({ ...state, updatedAt: 0 });

    if (this.activeTransport === 'local-ws' && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'host:state', state }));
      this.lastPublishedStateSig = sig;
      return;
    }

    if (this.activeTransport === 'cloud-mqtt' && this.mqttReady && this.ws?.readyState === WebSocket.OPEN) {
      if (sig === this.lastPublishedStateSig) return;
      this.lastPublishedStateSig = sig;
      const topic = `${this.getMqttBaseTopic()}/state`;
      this.ws.send(buildMqttPublish(topic, JSON.stringify(state), true));
      return;
    }

    if (this.activeTransport === 'cloud-https' && this.ws?.readyState === WebSocket.OPEN) {
      if (sig === this.lastPublishedStateSig) return;
      this.lastPublishedStateSig = sig;
      this.postNtfy({
        kind: 'state',
        sender: this.clientId,
        ts: Date.now(),
        state,
      });
    }
  }

  public sendCommand(command: RemoteCommand) {
    if (this.activeTransport === 'local-ws' && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'remote:command', command }));
      return;
    }

    if (this.activeTransport === 'cloud-mqtt' && this.mqttReady && this.ws?.readyState === WebSocket.OPEN) {
      const topic = `${this.getMqttBaseTopic()}/cmd`;
      this.ws.send(
        buildMqttPublish(
          topic,
          JSON.stringify({ sender: this.clientId, ts: Date.now(), command }),
          false
        )
      );
      return;
    }

    if (this.activeTransport === 'cloud-https' && this.ws?.readyState === WebSocket.OPEN) {
      this.postNtfy({
        kind: 'command',
        sender: this.clientId,
        ts: Date.now(),
        command,
      });
    }
  }

  public destroy() {
    this.closedManually = true;
    this.clearTimers();
    this.closeActiveSocket(true);
  }

  private clearTimers() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.connectTimeoutTimer) {
      clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
  }

  private closeActiveSocket(graceful: boolean) {
    const ws = this.ws;
    this.ws = null;
    if (!ws) return;

    if (graceful && ws.readyState === WebSocket.OPEN) {
      try {
        if (this.activeTransport === 'cloud-mqtt' && this.mqttReady) {
          const pTopic = `${this.getMqttBaseTopic()}/p/${this.role}/${this.clientId}`;
          ws.send(buildMqttPublish(pTopic, '', true));
          ws.send(buildMqttDisconnect());
        } else if (this.activeTransport === 'cloud-https') {
          this.postNtfy({
            kind: 'leave',
            role: this.role,
            sender: this.clientId,
            ts: Date.now(),
          });
        }
      } catch {
        // Ignore cleanup send failure
      }
    }

    this.mqttReady = false;
    try {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      ws.close();
    } catch {
      // Ignore
    }
  }

  private startConnectionChain() {
    if (this.closedManually) return;

    const hint = getRemoteTransportHintFromUrl();
    if (hint === 'https') {
      this.connectNtfy();
      return;
    }

    if (!isLikelyStaticPlatform()) {
      this.connectLocalWs();
    } else {
      this.mqttBrokerIndex = 0;
      this.connectMqttBroker();
    }
  }

  private emitDisconnectedPresence() {
    this.onPresenceCb?.({
      roomId: this.roomId,
      hostCount: 0,
      remoteCount: 0,
      connected: false,
      transport: this.activeTransport,
    });
  }

  private scheduleReconnect(fn: () => void) {
    if (this.closedManually) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(this.reconnectDelay * 1.5, 7000);
    this.reconnectTimer = setTimeout(fn, delay);
  }

  // --------------------------------------------------------------------------
  // Tier 1: Same-origin Node/Express WebSocket (/ws/remote)
  // --------------------------------------------------------------------------
  private connectLocalWs() {
    if (this.closedManually) return;
    this.clearTimers();
    this.closeActiveSocket(false);
    this.activeTransport = 'local-ws';

    let opened = false;
    try {
      const ws = new WebSocket(buildLocalWsUrl());
      this.ws = ws;

      this.connectTimeoutTimer = setTimeout(() => {
        if (!opened && this.ws === ws) {
          if (typeof window !== 'undefined') {
            LOCAL_WS_BROKEN_HOSTS.add(window.location.hostname.toLowerCase());
          }
          this.closeActiveSocket(false);
          this.mqttBrokerIndex = 0;
          this.connectMqttBroker();
        }
      }, 2200);

      ws.onopen = () => {
        opened = true;
        if (this.connectTimeoutTimer) {
          clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        this.reconnectDelay = 900;
        ws.send(JSON.stringify({ type: 'join', roomId: this.roomId, role: this.role }));
        if (this.role === 'host' && this.lastHostState) {
          ws.send(JSON.stringify({ type: 'host:state', state: this.lastHostState }));
        } else if (this.role === 'remote') {
          ws.send(JSON.stringify({ type: 'remote:command', command: { action: 'request_sync' } }));
        }

        this.heartbeatTimer = setInterval(() => {
          if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'room:presence') {
            this.onPresenceCb?.({
              roomId: msg.roomId || this.roomId,
              hostCount: Number(msg.hostCount) || 0,
              remoteCount: Number(msg.remoteCount) || 0,
              connected: true,
              transport: 'local-ws',
            });
          } else if (msg.type === 'state:sync') {
            this.onStateSyncCb?.(msg.state || null);
          } else if (msg.type === 'remote:command' && msg.command) {
            this.onCommandCb?.(msg.command as RemoteCommand);
          }
        } catch {
          // Ignore malformed JSON
        }
      };

      ws.onclose = () => {
        this.clearTimers();
        this.emitDisconnectedPresence();
        if (this.closedManually) return;

        if (!opened) {
          // Fast-fail straight to Cloud MQTT (e.g. Vercel / static hosting where /ws/remote returns 404)
          if (typeof window !== 'undefined') {
            LOCAL_WS_BROKEN_HOSTS.add(window.location.hostname.toLowerCase());
          }
          this.mqttBrokerIndex = 0;
          this.connectMqttBroker();
        } else {
          this.scheduleReconnect(() => this.startConnectionChain());
        }
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // Ignore
        }
      };
    } catch {
      if (typeof window !== 'undefined') {
        LOCAL_WS_BROKEN_HOSTS.add(window.location.hostname.toLowerCase());
      }
      this.mqttBrokerIndex = 0;
      this.connectMqttBroker();
    }
  }

  // --------------------------------------------------------------------------
  // Tier 2: Cloud MQTT over WSS (works on Vercel, Cafe Wi-Fi, 4G/5G cross-network)
  // --------------------------------------------------------------------------
  private emitMqttPresence() {
    const now = Date.now();
    // Prune stale entries older than 3 minutes if any
    for (const [id, ts] of this.mqttHostSet.entries()) {
      if (now - ts > 180000) this.mqttHostSet.delete(id);
    }
    for (const [id, ts] of this.mqttRemoteSet.entries()) {
      if (now - ts > 180000) this.mqttRemoteSet.delete(id);
    }

    const hostCount =
      this.role === 'host'
        ? Math.max(1, this.mqttHostSet.size)
        : this.mqttHostSet.size;
    const remoteCount =
      this.role === 'remote'
        ? Math.max(1, this.mqttRemoteSet.size)
        : this.mqttRemoteSet.size;

    this.onPresenceCb?.({
      roomId: this.roomId,
      hostCount,
      remoteCount,
      connected: this.mqttReady,
      transport: 'cloud-mqtt',
    });
  }

  private connectMqttBroker() {
    if (this.closedManually) return;
    if (this.mqttBrokerIndex >= MQTT_BROKERS.length) {
      // Both MQTT WSS ports (8084, 8884) failed -> strict firewall (e.g. cafe Wi-Fi port 443 only)
      this.connectNtfy();
      return;
    }

    const brokerUrl = MQTT_BROKERS[this.mqttBrokerIndex];
    this.clearTimers();
    this.closeActiveSocket(false);
    this.activeTransport = 'cloud-mqtt';
    this.mqttReady = false;
    this.mqttRxBuffer = new Uint8Array(0);
    this.mqttHostSet.clear();
    this.mqttRemoteSet.clear();

    const baseTopic = this.getMqttBaseTopic();
    const myPresenceTopic = `${baseTopic}/p/${this.role}/${this.clientId}`;

    let established = false;
    try {
      const ws = new WebSocket(brokerUrl, ['mqtt']);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      this.connectTimeoutTimer = setTimeout(() => {
        if (!established && this.ws === ws) {
          this.closeActiveSocket(false);
          this.mqttBrokerIndex += 1;
          this.connectMqttBroker();
        }
      }, 4000);

      ws.onopen = () => {
        ws.send(
          buildMqttConnect({
            clientId: this.clientId,
            keepAlive: 20,
            willTopic: myPresenceTopic,
            willPayload: '',
          })
        );
      };

      ws.onmessage = (event) => {
        if (!(event.data instanceof ArrayBuffer)) return;
        const incoming = new Uint8Array(event.data);
        this.mqttRxBuffer = concatBytes(this.mqttRxBuffer, incoming);
        const { packets, rest } = parseMqttBuffer(this.mqttRxBuffer);
        this.mqttRxBuffer = rest;

        for (const pkt of packets) {
          // CONNACK
          if (pkt.type === 2) {
            if (pkt.body[1] !== 0) {
              ws.close();
              return;
            }
            established = true;
            this.mqttReady = true;
            this.reconnectDelay = 900;
            if (this.connectTimeoutTimer) {
              clearTimeout(this.connectTimeoutTimer);
              this.connectTimeoutTimer = null;
            }

            if (this.role === 'host') this.mqttHostSet.set(this.clientId, Date.now());
            else this.mqttRemoteSet.set(this.clientId, Date.now());

            // Subscribe to room wildcard + announce retained presence
            ws.send(buildMqttSubscribe(1, [`${baseTopic}/#`]));
            ws.send(buildMqttPublish(myPresenceTopic, String(Date.now()), true));

            if (this.role === 'host' && this.lastHostState) {
              this.lastPublishedStateSig = JSON.stringify({ ...this.lastHostState, updatedAt: 0 });
              ws.send(
                buildMqttPublish(`${baseTopic}/state`, JSON.stringify(this.lastHostState), true)
              );
            }

            this.emitMqttPresence();

            if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = setInterval(() => {
              if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
                ws.send(buildMqttPingReq());
                ws.send(buildMqttPublish(myPresenceTopic, String(Date.now()), true));
              }
            }, 15000);
          }

          // PUBLISH
          if (pkt.type === 3) {
            const qos = (pkt.flags >> 1) & 0x03;
            const topicLen = (pkt.body[0] << 8) | pkt.body[1];
            const topic = textDecoder.decode(pkt.body.subarray(2, 2 + topicLen));
            const payloadOffset = 2 + topicLen + (qos > 0 ? 2 : 0);
            const payload = textDecoder.decode(pkt.body.subarray(payloadOffset));
            this.handleMqttMessage(baseTopic, topic, payload);
          }
        }
      };

      ws.onclose = () => {
        this.clearTimers();
        this.mqttReady = false;
        this.emitDisconnectedPresence();
        if (this.closedManually) return;

        if (!established) {
          this.mqttBrokerIndex += 1;
          this.connectMqttBroker();
        } else {
          this.scheduleReconnect(() => {
            this.mqttBrokerIndex = 0;
            this.connectMqttBroker();
          });
        }
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // Ignore
        }
      };
    } catch {
      this.mqttBrokerIndex += 1;
      this.connectMqttBroker();
    }
  }

  private handleMqttMessage(baseTopic: string, topic: string, payload: string) {
    if (topic.startsWith(`${baseTopic}/p/host/`)) {
      const id = topic.slice(`${baseTopic}/p/host/`.length);
      if (payload.trim()) {
        this.mqttHostSet.set(id, Date.now());
      } else {
        this.mqttHostSet.delete(id);
      }
      this.emitMqttPresence();
      return;
    }

    if (topic.startsWith(`${baseTopic}/p/remote/`)) {
      const id = topic.slice(`${baseTopic}/p/remote/`.length);
      if (payload.trim()) {
        this.mqttRemoteSet.set(id, Date.now());
      } else {
        this.mqttRemoteSet.delete(id);
      }
      this.emitMqttPresence();
      return;
    }

    if (topic === `${baseTopic}/state` && this.role === 'remote') {
      if (!payload.trim()) return;
      try {
        const parsed = JSON.parse(payload) as RemoteStatePayload;
        this.onStateSyncCb?.(parsed);
      } catch {
        // Ignore invalid state JSON
      }
      return;
    }

    if (topic === `${baseTopic}/cmd` && this.role === 'host') {
      if (!payload.trim()) return;
      try {
        const parsed = JSON.parse(payload) as {
          sender?: string;
          command?: RemoteCommand;
        };
        if (parsed.sender === this.clientId || !parsed.command) return;
        if (parsed.command.action === 'request_sync') {
          if (this.lastHostState && this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(
              buildMqttPublish(`${baseTopic}/state`, JSON.stringify(this.lastHostState), true)
            );
          }
          return;
        }
        this.onCommandCb?.(parsed.command);
      } catch {
        // Ignore invalid command JSON
      }
    }
  }

  // --------------------------------------------------------------------------
  // Tier 3: Standard Port-443 HTTPS/WSS Fallback (for strict cafe firewalls)
  // --------------------------------------------------------------------------
  private postNtfy(payload: Record<string, unknown>) {
    const topic = this.getNtfyTopic();
    fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }).catch(() => {
      // Ignore transient HTTP errors
    });
  }

  private emitNtfyPresence(connected: boolean) {
    const now = Date.now();
    let hostCount = this.role === 'host' && connected ? 1 : 0;
    let remoteCount = this.role === 'remote' && connected ? 1 : 0;

    for (const [id, info] of this.ntfyClientMap.entries()) {
      if (now - info.ts > 150000) {
        this.ntfyClientMap.delete(id);
        continue;
      }
      if (id === this.clientId) continue;
      if (info.role === 'host') hostCount += 1;
      else remoteCount += 1;
    }

    this.onPresenceCb?.({
      roomId: this.roomId,
      hostCount,
      remoteCount,
      connected,
      transport: 'cloud-https',
    });
  }

  private connectNtfy() {
    if (this.closedManually) return;
    this.clearTimers();
    this.closeActiveSocket(false);
    this.activeTransport = 'cloud-https';
    this.ntfyClientMap.clear();
    this.ntfyConnectedAt = Date.now();

    const topic = this.getNtfyTopic();
    let opened = false;

    try {
      const ws = new WebSocket(`wss://ntfy.sh/${encodeURIComponent(topic)}/ws?since=3m`);
      this.ws = ws;

      this.connectTimeoutTimer = setTimeout(() => {
        if (!opened && this.ws === ws) {
          this.closeActiveSocket(false);
          this.scheduleReconnect(() => {
            this.mqttBrokerIndex = 0;
            this.connectMqttBroker();
          });
        }
      }, 6000);

      ws.onopen = () => {
        opened = true;
        this.reconnectDelay = 1200;
        if (this.connectTimeoutTimer) {
          clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        this.emitNtfyPresence(true);

        this.postNtfy({
          kind: 'join',
          role: this.role,
          sender: this.clientId,
          ts: Date.now(),
        });

        if (this.role === 'host' && this.lastHostState) {
          this.lastPublishedStateSig = JSON.stringify({ ...this.lastHostState, updatedAt: 0 });
          this.postNtfy({
            kind: 'state',
            sender: this.clientId,
            ts: Date.now(),
            state: this.lastHostState,
          });
        } else if (this.role === 'remote') {
          this.postNtfy({
            kind: 'command',
            sender: this.clientId,
            ts: Date.now(),
            command: { action: 'request_sync' },
          });
        }
      };

      ws.onmessage = (event) => {
        try {
          const envelope = JSON.parse(String(event.data)) as {
            event?: string;
            message?: string;
          };
          if (envelope.event !== 'message' || !envelope.message) return;

          const msg = JSON.parse(envelope.message) as {
            kind?: string;
            role?: 'host' | 'remote';
            sender?: string;
            ts?: number;
            state?: RemoteStatePayload;
            command?: RemoteCommand;
          };
          if (!msg || msg.sender === this.clientId) return;

          if (msg.kind === 'join' && msg.sender && msg.role) {
            this.ntfyClientMap.set(msg.sender, {
              role: msg.role,
              ts: msg.ts || Date.now(),
            });
            this.emitNtfyPresence(true);
            if (this.role === 'host' && msg.role === 'remote' && this.lastHostState && (msg.ts || 0) >= this.ntfyConnectedAt - 3000) {
              this.postNtfy({
                kind: 'state',
                sender: this.clientId,
                ts: Date.now(),
                state: this.lastHostState,
              });
            }
          } else if (msg.kind === 'leave' && msg.sender) {
            this.ntfyClientMap.delete(msg.sender);
            this.emitNtfyPresence(true);
          } else if (msg.kind === 'state' && this.role === 'remote' && msg.state) {
            this.ntfyClientMap.set(msg.sender || 'host', {
              role: 'host',
              ts: msg.ts || Date.now(),
            });
            this.emitNtfyPresence(true);
            this.onStateSyncCb?.(msg.state);
          } else if (msg.kind === 'command' && this.role === 'host' && msg.command) {
            // Skip stale historical commands from before this host joined
            if ((msg.ts || 0) < this.ntfyConnectedAt - 2500) return;
            this.ntfyClientMap.set(msg.sender || 'remote', {
              role: 'remote',
              ts: msg.ts || Date.now(),
            });
            this.emitNtfyPresence(true);
            if (msg.command.action === 'request_sync') {
              if (this.lastHostState) {
                this.postNtfy({
                  kind: 'state',
                  sender: this.clientId,
                  ts: Date.now(),
                  state: this.lastHostState,
                });
              }
              return;
            }
            this.onCommandCb?.(msg.command);
          }
        } catch {
          // Ignore malformed ntfy frames
        }
      };

      ws.onclose = () => {
        this.clearTimers();
        this.emitDisconnectedPresence();
        if (!this.closedManually) {
          this.scheduleReconnect(() => {
            this.mqttBrokerIndex = 0;
            this.connectMqttBroker();
          });
        }
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // Ignore
        }
      };
    } catch {
      this.scheduleReconnect(() => {
        this.mqttBrokerIndex = 0;
        this.connectMqttBroker();
      });
    }
  }
}
