import React, { useRef, useState } from 'react';
import { audioEngine } from './audioEngine';

interface UseLongPressSpeakOptions {
  text: string;
  delayMs?: number;
  disabled?: boolean;
}

export function useLongPressSpeak({ text, delayMs = 400, disabled = false }: UseLongPressSpeakOptions) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);
  const [isHolding, setIsHolding] = useState(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsHolding(false);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled || !text) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    triggeredRef.current = false;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    setIsHolding(true);

    clearTimer();
    setIsHolding(true);
    timerRef.current = setTimeout(() => {
      triggeredRef.current = true;
      setIsHolding(false);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(15);
        } catch {
          // Ignore
        }
      }
      audioEngine.unlockAndResume().catch(() => {});
      audioEngine.speakText(text).catch(() => {});
    }, delayMs);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!startPosRef.current || !timerRef.current) return;
    const dx = Math.abs(e.clientX - startPosRef.current.x);
    const dy = Math.abs(e.clientY - startPosRef.current.y);
    if (dx > 10 || dy > 10) {
      clearTimer();
    }
  };

  const onPointerUp = () => {
    clearTimer();
  };

  const onPointerCancel = () => {
    clearTimer();
  };

  const onClickCapture = (e: React.MouseEvent) => {
    if (triggeredRef.current) {
      e.preventDefault();
      e.stopPropagation();
      triggeredRef.current = false;
    }
  };

  const onContextMenu = (e: React.MouseEvent) => {
    if (triggeredRef.current || isHolding) {
      e.preventDefault();
    }
  };

  return {
    isHolding,
    bind: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onPointerLeave: clearTimer,
      onClickCapture,
      onContextMenu,
    },
  };
}
