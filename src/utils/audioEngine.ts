import { AudioPreferences } from '../types';
import { DEFAULT_AUDIO_PREFS, loadAudioPrefs, saveAudioPrefs } from './srsStorage';

type NavigatorWithAudioSession = Navigator & {
  audioSession?: {
    type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
  };
};

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

export interface AudioStateSnapshot {
  isSpeaking: boolean;
  prefs: AudioPreferences;
}

class PwaAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ttsGain: GainNode | null = null;

  private bgmSource: AudioBufferSourceNode | null = null;
  private currentBgmUrl: string | null = null;
  private bgmLoading = false;

  private activeTtsSource: AudioBufferSourceNode | null = null;
  private speakSessionId = 0;
  private isSpeakingNow = false;

  private audioBufferCache = new Map<string, AudioBuffer>();
  private sfxBufferCache = new Map<string, AudioBuffer>();
  private prefs: AudioPreferences = loadAudioPrefs();
  private listeners = new Set<(state: AudioStateSnapshot) => void>();
  private lifecycleBound = false;

  constructor() {
    this.prefs = loadAudioPrefs();
    if (typeof window !== 'undefined') {
      this.bindLifecycleHandlers();
    }
  }

  private setPlaybackAudioSession() {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as NavigatorWithAudioSession;
    try {
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignore if browser restricts audioSession mutation
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    this.setPlaybackAudioSession();

    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx({ latencyHint: 'playback' });

      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ttsGain = this.ctx.createGain();

      this.bgmGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.ttsGain.connect(this.ctx.destination);

      this.applyGainLevels();

      this.ctx.onstatechange = () => {
        if (this.ctx && (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')) {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
            this.resumeContext().catch(() => {});
          }
        }
      };
    }

    return this.ctx;
  }

  public async unlockAndResume(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.setPlaybackAudioSession();
    await this.resumeContext();

    // Play 1-sample silent buffer to unlock iOS WebKit audio hardware
    try {
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Safe no-op
    }

    if (this.prefs.bgmEnabled && this.currentBgmUrl && !this.bgmSource) {
      this.startBgm(this.currentBgmUrl).catch(() => {});
    }
  }

  private async resumeContext(): Promise<void> {
    if (!this.ctx) return;
    const state = this.ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      try {
        await this.ctx.resume();
      } catch {
        // Will retry on next user interaction
      }
    }
  }

  private bindLifecycleHandlers() {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const handleFirstGesture = () => {
      this.unlockAndResume().catch(() => {});
    };

    const handleResume = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      this.setPlaybackAudioSession();
      this.resumeContext().then(() => {
        if (this.prefs.bgmEnabled && this.currentBgmUrl && !this.bgmSource) {
          this.startBgm(this.currentBgmUrl).catch(() => {});
        }
      });
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);
    window.addEventListener('focus', handleResume);
  }

  private applyGainLevels() {
    if (!this.ctx || !this.bgmGain || !this.sfxGain || !this.ttsGain) return;
    const now = this.ctx.currentTime;
    const baseVol = Math.max(0, Math.min(1, this.prefs.volume));
    const duckMultiplier = this.isSpeakingNow ? 0.22 : 1.0;
    const targetBgm = this.prefs.bgmEnabled ? baseVol * 0.45 * duckMultiplier : 0;
    const targetSfx = this.prefs.sfxEnabled ? Math.min(1, baseVol * 1.15) : 0;

    this.bgmGain.gain.setTargetAtTime(targetBgm, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(targetSfx, now, 0.03);
    this.ttsGain.gain.setTargetAtTime(1.0, now, 0.03);
  }

  private notify() {
    const snap = this.getSnapshot();
    this.listeners.forEach((cb) => cb(snap));
  }

  public getSnapshot(): AudioStateSnapshot {
    return {
      isSpeaking: this.isSpeakingNow,
      prefs: { ...this.prefs },
    };
  }

  public subscribe(listener: (state: AudioStateSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public updatePrefs(partial: Partial<AudioPreferences>): AudioPreferences {
    this.prefs = { ...this.prefs, ...partial };
    saveAudioPrefs(this.prefs);
    this.applyGainLevels();

    if (!this.prefs.bgmEnabled) {
      this.stopBgmNode();
    } else if (this.currentBgmUrl && !this.bgmSource) {
      this.startBgm(this.currentBgmUrl).catch(() => {});
    }

    if (!this.prefs.autoReadQuestion && partial.autoReadQuestion === false && this.isSpeakingNow) {
      // Keep manual reading if triggered explicitly, only prefs update
    }

    this.notify();
    return { ...this.prefs };
  }

  public resetPrefs(): AudioPreferences {
    return this.updatePrefs(DEFAULT_AUDIO_PREFS);
  }

  public async startBgm(url: string): Promise<void> {
    this.currentBgmUrl = url;
    if (!this.prefs.bgmEnabled) {
      this.stopBgmNode();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain || this.bgmLoading) return;

    this.stopBgmNode();
    this.bgmLoading = true;

    try {
      await this.resumeContext();
      let buffer = this.sfxBufferCache.get(url);
      if (!buffer) {
        const res = await fetch(url);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        buffer = await ctx.decodeAudioData(arr);
        this.sfxBufferCache.set(url, buffer);
      }

      if (!this.prefs.bgmEnabled || this.currentBgmUrl !== url) return;

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(this.bgmGain);
      src.start(0);
      this.bgmSource = src;
      this.applyGainLevels();
    } catch {
      // Ignore autoplay errors prior to user gesture; unlockAndResume will start it
    } finally {
      this.bgmLoading = false;
    }
  }

  private stopBgmNode() {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.bgmSource = null;
    }
  }

  public stopBgm() {
    this.currentBgmUrl = null;
    this.stopBgmNode();
  }

  public async playSfx(url: string): Promise<void> {
    if (!this.prefs.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    try {
      await this.resumeContext();
      let buffer = this.sfxBufferCache.get(url);
      if (!buffer) {
        const res = await fetch(url);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        if (arr.byteLength < 64) return;
        buffer = await ctx.decodeAudioData(arr);
        this.sfxBufferCache.set(url, buffer);
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.sfxGain);
      src.start(0);
    } catch {
      // Fallback to basic Audio element if WebAudio decode unavailable
      try {
        const audio = new Audio(url);
        audio.volume = Math.min(1, this.prefs.volume);
        await audio.play();
      } catch {
        // Ignore missing/empty audio assets
      }
    }
  }

  public stopSpeaking() {
    this.speakSessionId += 1;
    if (this.activeTtsSource) {
      try {
        this.activeTtsSource.onended = null;
        this.activeTtsSource.stop();
        this.activeTtsSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.activeTtsSource = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }

    if (this.isSpeakingNow) {
      this.isSpeakingNow = false;
      this.applyGainLevels();
      this.notify();
    }
  }

  private setSpeakingState(speaking: boolean) {
    if (this.isSpeakingNow !== speaking) {
      this.isSpeakingNow = speaking;
      this.applyGainLevels();
      this.notify();
    }
  }

  private async fetchAndDecodeTtsChunk(chunk: string): Promise<AudioBuffer> {
    const cached = this.audioBufferCache.get(chunk);
    if (cached) return cached;

    const ctx = this.ensureContext();
    if (!ctx) throw new Error('AudioContext unavailable');

    const res = await fetch(`/api/tts?q=${encodeURIComponent(chunk)}`);
    if (!res.ok) {
      throw new Error(`TTS endpoint failed: ${res.status}`);
    }
    const arr = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);

    if (this.audioBufferCache.size >= 250) {
      const oldest = this.audioBufferCache.keys().next().value;
      if (oldest) this.audioBufferCache.delete(oldest);
    }
    this.audioBufferCache.set(chunk, decoded);
    return decoded;
  }

  private playBufferChunk(buffer: AudioBuffer, sessionId: number): Promise<void> {
    return new Promise((resolve) => {
      if (sessionId !== this.speakSessionId || !this.ctx || !this.ttsGain) {
        resolve();
        return;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.ttsGain);
      this.activeTtsSource = src;

      src.onended = () => {
        if (this.activeTtsSource === src) {
          this.activeTtsSource = null;
        }
        resolve();
      };

      try {
        src.start(0);
      } catch {
        if (this.activeTtsSource === src) {
          this.activeTtsSource = null;
        }
        resolve();
      }
    });
  }

  private speakWithBrowserFallback(chunks: string[], sessionId: number): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }

      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }

      const voices = window.speechSynthesis.getVoices();
      const viVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('vi')) ||
        voices.find((v) => v.lang.toLowerCase().includes('vi'));

      let index = 0;

      const speakNext = () => {
        if (sessionId !== this.speakSessionId || index >= chunks.length) {
          resolve();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        utterance.lang = 'vi-VN';
        if (viVoice) utterance.voice = viVoice;
        utterance.rate = 1.0;

        utterance.onend = () => {
          index += 1;
          speakNext();
        };
        utterance.onerror = () => {
          resolve();
        };

        try {
          window.speechSynthesis.speak(utterance);
        } catch {
          resolve();
        }
      };

      speakNext();
    });
  }

  public async speakText(rawText: string): Promise<void> {
    const cleaned = cleanTextForTts(rawText);
    if (!cleaned) return;

    this.stopSpeaking();
    const sessionId = ++this.speakSessionId;
    const chunks = splitTextForTts(cleaned, 170);
    if (chunks.length === 0) return;

    this.setSpeakingState(true);

    try {
      const ctx = this.ensureContext();
      if (ctx) {
        await this.resumeContext();
      }

      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (isOffline || !ctx || !this.ttsGain) {
        await this.speakWithBrowserFallback(chunks, sessionId);
        return;
      }

      // Pre-fetch next chunk while current chunk plays for smooth sequential reading
      let nextPromise: Promise<AudioBuffer> | null = this.fetchAndDecodeTtsChunk(chunks[0]);

      for (let i = 0; i < chunks.length; i++) {
        if (sessionId !== this.speakSessionId) break;

        let buffer: AudioBuffer;
        try {
          buffer = await (nextPromise || this.fetchAndDecodeTtsChunk(chunks[i]));
        } catch {
          // Network or upstream failure: seamlessly continue remaining chunks via browser TTS
          if (sessionId === this.speakSessionId) {
            await this.speakWithBrowserFallback(chunks.slice(i), sessionId);
          }
          break;
        }

        if (sessionId !== this.speakSessionId) break;

        if (i + 1 < chunks.length) {
          nextPromise = this.fetchAndDecodeTtsChunk(chunks[i + 1]).catch(() => {
            throw new Error('Prefetch failed');
          });
        } else {
          nextPromise = null;
        }

        await this.playBufferChunk(buffer, sessionId);
      }
    } finally {
      if (sessionId === this.speakSessionId) {
        this.setSpeakingState(false);
      }
    }
  }
}

export function cleanTextForTts(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/```[\s\S]*?```/g, ' đoạn mã ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_#>-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitTextForTts(text: string, maxLen = 170): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  // Split along sentence and punctuation boundaries
  const segments = normalized
    .split(/(?<=[.!?;\n,:])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushOversized = (longSeg: string) => {
    const words = longSeg.split(' ');
    let buf = '';
    for (const w of words) {
      if (!buf) {
        buf = w;
      } else if (buf.length + 1 + w.length <= maxLen) {
        buf += ` ${w}`;
      } else {
        chunks.push(buf);
        buf = w;
      }
    }
    if (buf) chunks.push(buf);
  };

  for (const seg of segments) {
    if (seg.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushOversized(seg);
      continue;
    }

    if (!current) {
      current = seg;
    } else if (current.length + 1 + seg.length <= maxLen) {
      current += ` ${seg}`;
    } else {
      chunks.push(current);
      current = seg;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

export const audioEngine = new PwaAudioEngine();
