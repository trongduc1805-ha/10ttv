import { SrsLevel } from '../types';

export type RemoteMode = 'idle' | 'quiz' | 'flashcard' | 'exam';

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

export function buildRemoteJoinUrl(roomId: string): string {
  if (typeof window === 'undefined') return `/?remote=${roomId}`;
  const url = new URL(window.location.href);
  url.search = `?remote=${encodeURIComponent(roomId)}`;
  url.hash = '';
  return url.toString();
}

export function buildWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/remote`;
}

export class RemoteSocketClient {
  private roomId: string;
  private role: 'host' | 'remote';
  private ws: WebSocket | null = null;
  private closedManually = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectDelay = 1000;
  private lastHostState: RemoteStatePayload | null = null;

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
    this.onPresenceCb = params.onPresence;
    this.onStateSyncCb = params.onStateSync;
    this.onCommandCb = params.onCommand;
  }

  public connect() {
    this.closedManually = false;
    this.openSocket();
  }

  public updateRoom(nextRoomId: string) {
    if (this.roomId === nextRoomId) return;
    this.roomId = nextRoomId;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'join', roomId: this.roomId, role: this.role }));
      if (this.role === 'host' && this.lastHostState) {
        this.ws.send(JSON.stringify({ type: 'host:state', state: this.lastHostState }));
      }
    }
  }

  public sendHostState(state: RemoteStatePayload) {
    this.lastHostState = state;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'host:state', state }));
    }
  }

  public sendCommand(command: RemoteCommand) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'remote:command', command }));
    }
  }

  public destroy() {
    this.closedManually = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }

  private openSocket() {
    if (this.closedManually) return;
    try {
      const ws = new WebSocket(buildWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectDelay = 1000;
        ws.send(JSON.stringify({ type: 'join', roomId: this.roomId, role: this.role }));
        if (this.role === 'host' && this.lastHostState) {
          ws.send(JSON.stringify({ type: 'host:state', state: this.lastHostState }));
        } else if (this.role === 'remote') {
          ws.send(JSON.stringify({ type: 'remote:command', command: { action: 'request_sync' } }));
        }

        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'ping' }));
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
            });
          } else if (msg.type === 'state:sync') {
            this.onStateSyncCb?.(msg.state || null);
          } else if (msg.type === 'remote:command' && msg.command) {
            this.onCommandCb?.(msg.command as RemoteCommand);
          }
        } catch {
          // Ignore invalid JSON frames
        }
      };

      ws.onclose = () => {
        if (this.heartbeatTimer) {
          clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
        this.onPresenceCb?.({
          roomId: this.roomId,
          hostCount: 0,
          remoteCount: 0,
          connected: false,
        });
        if (!this.closedManually) {
          const delay = this.reconnectDelay;
          this.reconnectDelay = Math.min(this.reconnectDelay * 1.6, 8000);
          this.reconnectTimer = setTimeout(() => this.openSocket(), delay);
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
      if (!this.closedManually) {
        this.reconnectTimer = setTimeout(() => this.openSocket(), 2500);
      }
    }
  }
}
