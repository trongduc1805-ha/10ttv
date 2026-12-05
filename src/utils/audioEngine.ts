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
  autoplayBlocked: boolean;
  prefs: AudioPreferences;
}

// Minimal 44-byte silent PCM WAV to bless persistent HTMLAudioElement on iOS Safari gestures
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

class PwaAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ttsGain: GainNode | null = null;

  private bgmSource: AudioBufferSourceNode | null = null;
  private currentBgmUrl: string | null = null;
  private bgmLoading = false;

  // Persistent HTMLAudioElement for reliable iOS Safari / iOS PWA TTS playback
  private ttsAudio: HTMLAudioElement | null = null;
  private ttsAudioUnlocked = false;
  private activeTtsSource: AudioBufferSourceNode | null = null;
  private activePlaybackCleanup: (() => void) | null = null;

  private speakSessionId = 0;
  private isSpeakingNow = false;
  private autoplayBlockedNow = false;
  private pendingBlockedText: string | null = null;

  private ttsBlobUrlCache = new Map<string, string>();
  private audioBufferCache = new Map<string, AudioBuffer>();
  private sfxBufferCache = new Map<string, AudioBuffer>();
  private prefs: AudioPreferences = loadAudioPrefs();
  private listeners = new Set<(state: AudioStateSnapshot) => void>();
  private lifecycleBound = false;

  constructor() {
    this.prefs = loadAudioPrefs();
    if (typeof window !== 'undefined') {
      this.initTtsAudioElement();
      this.bindLifecycleHandlers();
    }
  }

  private initTtsAudioElement() {
    if (this.ttsAudio || typeof Audio === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    this.ttsAudio = audio;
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

  /**
   * Synchronously unlocks iOS Safari WebAudio + HTMLAudioElement inside a user gesture
   * (touchend / pointerup / click / keydown). Do NOT await anything before calling play/start!
   */
  public unlockSync(): void {
    this.setPlaybackAudioSession();
    this.initTtsAudioElement();

    const ctx = this.ensureContext();
    if (ctx) {
      if ((ctx.state as string) !== 'running') {
        ctx.resume().catch(() => {});
      }
      try {
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // Ignore
      }
    }

    if (this.ttsAudio && !this.ttsAudioUnlocked && !this.isSpeakingNow) {
      try {
        this.ttsAudio.volume = 0.001;
        this.ttsAudio.src = SILENT_WAV_DATA_URI;
        const p = this.ttsAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this.ttsAudioUnlocked = true;
            if (this.ttsAudio && !this.isSpeakingNow) {
              this.ttsAudio.pause();
              this.ttsAudio.volume = 1;
            }
          }).catch(() => {
            if (this.ttsAudio) this.ttsAudio.volume = 1;
          });
        }
      } catch {
        // Ignore
      }
    }

    // Warm up speechSynthesis voice list on iOS Safari
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // Ignore
      }
    }

    if (this.autoplayBlockedNow) {
      this.autoplayBlockedNow = false;
      this.notify();
      const pending = this.pendingBlockedText;
      if (pending && this.prefs.autoReadQuestion && !this.isSpeakingNow) {
        this.pendingBlockedText = null;
        this.speakText(pending).catch(() => {});
      }
    }

    if (this.prefs.bgmEnabled && this.currentBgmUrl && !this.bgmSource) {
      this.startBgm(this.currentBgmUrl).catch(() => {});
    }
  }

  public async unlockAndResume(): Promise<void> {
    this.unlockSync();
    await this.resumeContext();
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

    const handleActivation = () => {
      this.unlockSync();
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

    // Capture phase ensures iOS WebKit audio unlock runs synchronously BEFORE React updates/unmounts
    window.addEventListener('touchend', handleActivation, { capture: true, passive: true });
    window.addEventListener('pointerup', handleActivation, { capture: true, passive: true });
    window.addEventListener('click', handleActivation, { capture: true, passive: true });
    window.addEventListener('keydown', handleActivation, { capture: true, passive: true });
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);
    window.addEventListener('focus', handleResume);

    if ('speechSynthesis' in window && typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        try {
          window.speechSynthesis.getVoices();
        } catch {
          // Ignore
        }
      });
    }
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
      autoplayBlocked: this.autoplayBlockedNow,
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
    this.unlockSync();
    this.prefs = { ...this.prefs, ...partial };
    saveAudioPrefs(this.prefs);
    this.applyGainLevels();

    if (!this.prefs.bgmEnabled) {
      this.stopBgmNode();
    } else if (this.currentBgmUrl && !this.bgmSource) {
      this.startBgm(this.currentBgmUrl).catch(() => {});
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
      if ((ctx.state as string) !== 'running') return;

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
      // Ignore autoplay errors prior to user gesture; unlockSync will start it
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
      try {
        const audio = new Audio(url);
        audio.setAttribute('playsinline', '');
        audio.volume = Math.min(1, this.prefs.volume);
        await audio.play();
      } catch {
        // Ignore
      }
    }
  }

  public stopSpeaking() {
    this.speakSessionId += 1;

    if (this.activePlaybackCleanup) {
      try {
        this.activePlaybackCleanup();
      } catch {
        // Ignore
      }
      this.activePlaybackCleanup = null;
    }

    if (this.ttsAudio) {
      try {
        this.ttsAudio.pause();
      } catch {
        // Ignore
      }
    }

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

  private async fetchTtsBlobUrl(chunk: string): Promise<string> {
    const cachedUrl = this.ttsBlobUrlCache.get(chunk);
    if (cachedUrl) return cachedUrl;

    const res = await fetch(`/api/tts?q=${encodeURIComponent(chunk)}`);
    if (!res.ok) {
      throw new Error(`TTS endpoint failed: ${res.status}`);
    }

    const blob = await res.blob();
    if (blob.size < 64) {
      throw new Error('TTS returned empty audio payload');
    }

    const objectUrl = URL.createObjectURL(blob);
    if (this.ttsBlobUrlCache.size >= 250) {
      const oldestKey = this.ttsBlobUrlCache.keys().next().value;
      if (oldestKey) {
        const oldUrl = this.ttsBlobUrlCache.get(oldestKey);
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        this.ttsBlobUrlCache.delete(oldestKey);
      }
    }
    this.ttsBlobUrlCache.set(chunk, objectUrl);
    return objectUrl;
  }

  private async playViaAudioElement(
    blobUrl: string,
    sessionId: number
  ): Promise<'ok' | 'blocked' | 'error'> {
    this.initTtsAudioElement();
    const audio = this.ttsAudio;
    if (!audio || sessionId !== this.speakSessionId) return 'ok';

    return new Promise((resolve) => {
      let settled = false;
      const watchdog = setTimeout(() => {
        finish('ok');
      }, 30000);

      const finish = (outcome: 'ok' | 'blocked' | 'error') => {
        if (settled) return;
        settled = true;
        clearTimeout(watchdog);
        audio.onended = null;
        audio.onerror = null;
        if (this.activePlaybackCleanup === cleanup) {
          this.activePlaybackCleanup = null;
        }
        resolve(outcome);
      };

      const cleanup = () => {
        finish('ok');
      };
      this.activePlaybackCleanup = cleanup;

      audio.onended = () => finish('ok');
      audio.onerror = () => finish('error');

      try {
        audio.pause();
        audio.volume = 1;
        audio.src = blobUrl;
        audio.load();
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              this.ttsAudioUnlocked = true;
            })
            .catch((err) => {
              const name = err instanceof Error ? err.name : '';
              if (name === 'NotAllowedError') {
                finish('blocked');
              } else if (name === 'AbortError') {
                finish('ok');
              } else {
                finish('error');
              }
            });
        }
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        finish(name === 'NotAllowedError' ? 'blocked' : 'error');
      }
    });
  }

  private async playViaWebAudio(chunk: string, blobUrl: string, sessionId: number): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.ttsGain) return false;
    await this.resumeContext();
    if ((ctx.state as string) !== 'running') return false;

    let decoded = this.audioBufferCache.get(chunk);
    if (!decoded) {
      const res = await fetch(blobUrl);
      const arr = await res.arrayBuffer();
      decoded = await ctx.decodeAudioData(arr);
      if (this.audioBufferCache.size >= 150) {
        const oldest = this.audioBufferCache.keys().next().value;
        if (oldest) this.audioBufferCache.delete(oldest);
      }
      this.audioBufferCache.set(chunk, decoded);
    }

    if (sessionId !== this.speakSessionId) return true;

    return new Promise((resolve) => {
      const src = ctx.createBufferSource();
      src.buffer = decoded!;
      src.connect(this.ttsGain!);
      this.activeTtsSource = src;

      src.onended = () => {
        if (this.activeTtsSource === src) {
          this.activeTtsSource = null;
        }
        resolve(true);
      };

      try {
        src.start(0);
      } catch {
        if (this.activeTtsSource === src) {
          this.activeTtsSource = null;
        }
        resolve(false);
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

      let index = 0;

      const pickVietnameseVoice = () => {
        const voices = window.speechSynthesis.getVoices();
        return (
          voices.find((v) => v.lang.toLowerCase() === 'vi-vn' || v.lang.toLowerCase() === 'vi_vn') ||
          voices.find((v) => v.lang.toLowerCase().startsWith('vi')) ||
          voices.find((v) => v.name.toLowerCase().includes('linh')) ||
          voices.find((v) => v.name.toLowerCase().includes('vietnam'))
        );
      };

      const speakNext = () => {
        if (sessionId !== this.speakSessionId || index >= chunks.length) {
          resolve();
          return;
        }

        const chunkText = chunks[index];
        const utterance = new SpeechSynthesisUtterance(chunkText);
        utterance.lang = 'vi-VN';
        const viVoice = pickVietnameseVoice();
        if (viVoice) utterance.voice = viVoice;
        utterance.rate = 1.0;

        let done = false;
        const safetyTimer = setTimeout(() => {
          if (done) return;
          done = true;
          index += 1;
          speakNext();
        }, Math.max(4500, chunkText.length * 140));

        utterance.onend = () => {
          if (done) return;
          done = true;
          clearTimeout(safetyTimer);
          index += 1;
          speakNext();
        };
        utterance.onerror = () => {
          if (done) return;
          done = true;
          clearTimeout(safetyTimer);
          resolve();
        };

        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          window.speechSynthesis.speak(utterance);
        } catch {
          clearTimeout(safetyTimer);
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

    this.setPlaybackAudioSession();
    this.setSpeakingState(true);

    try {
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (isOffline) {
        await this.speakWithBrowserFallback(chunks, sessionId);
        return;
      }

      let nextPromise: Promise<string> | null = this.fetchTtsBlobUrl(chunks[0]);

      for (let i = 0; i < chunks.length; i++) {
        if (sessionId !== this.speakSessionId) break;

        let blobUrl: string;
        try {
          blobUrl = await (nextPromise || this.fetchTtsBlobUrl(chunks[i]));
        } catch {
          if (sessionId === this.speakSessionId) {
            await this.speakWithBrowserFallback(chunks.slice(i), sessionId);
          }
          break;
        }

        if (sessionId !== this.speakSessionId) break;

        if (i + 1 < chunks.length) {
          nextPromise = this.fetchTtsBlobUrl(chunks[i + 1]).catch(() => {
            throw new Error('Prefetch failed');
          });
        } else {
          nextPromise = null;
        }

        const audioResult = await this.playViaAudioElement(blobUrl, sessionId);
        if (sessionId !== this.speakSessionId) break;

        if (audioResult === 'ok') {
          if (this.autoplayBlockedNow) {
            this.autoplayBlockedNow = false;
            this.pendingBlockedText = null;
            this.notify();
          }
          continue;
        }

        // Try WebAudio playback if HTMLAudioElement was blocked or errored
        const webAudioPlayed = await this.playViaWebAudio(chunks[i], blobUrl, sessionId).catch(
          () => false
        );
        if (webAudioPlayed) {
          if (this.autoplayBlockedNow) {
            this.autoplayBlockedNow = false;
            this.pendingBlockedText = null;
            this.notify();
          }
          continue;
        }

        if (audioResult === 'blocked') {
          this.autoplayBlockedNow = true;
          this.pendingBlockedText = rawText;
          this.notify();
          break;
        }

        // Non-blocking error: fallback to browser speech synthesis for remaining chunks
        if (sessionId === this.speakSessionId) {
          await this.speakWithBrowserFallback(chunks.slice(i), sessionId);
        }
        break;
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
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/%/g, ' phần trăm')
    .replace(/&/g, ' và ')
    .replace(/[*_#>-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitTextForTts(text: string, maxLen = 170): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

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
