import {
  AudioPreferences,
  Chapter,
  Question,
  QuestionFilterGroup,
  QuestionSrsRecord,
  SavedStudySession,
  SrsLevel,
  SrsPresetId,
  SrsScheduleConfig,
  UnlearnedLimitOption,
} from '../types';

const SRS_RECORDS_KEY = 'ttv_srs_records_v1';
const SRS_SCHEDULE_KEY = 'ttv_srs_schedule_v1';
const SAVED_SESSION_KEY = 'ttv_saved_study_session_v1';
const AUDIO_PREFS_KEY = 'ttv_audio_prefs_v1';

export const SRS_PRESETS: Record<Exclude<SrsPresetId, 'custom'>, SrsScheduleConfig> = {
  express: {
    preset: 'express',
    level1Minutes: 1,
    level2Minutes: 3,
    level3Minutes: 10,
    level4StartMinutes: 20,
    level4MaxMinutes: 60,
  },
  urgent: {
    preset: 'urgent',
    level1Minutes: 3,
    level2Minutes: 10,
    level3Minutes: 30,
    level4StartMinutes: 60,
    level4MaxMinutes: 180,
  },
  balanced: {
    preset: 'balanced',
    level1Minutes: 5,
    level2Minutes: 15,
    level3Minutes: 60,
    level4StartMinutes: 120,
    level4MaxMinutes: 360,
  },
};

export const DEFAULT_SCHEDULE: SrsScheduleConfig = { ...SRS_PRESETS.urgent };

export const DEFAULT_AUDIO_PREFS: AudioPreferences = {
  autoReadQuestion: true,
  sfxEnabled: true,
  bgmEnabled: true,
  volume: 0.3,
};

export interface SrsStats {
  total: number;
  unlearned: number;
  unmastered: number;
  mastered: number;
  due: number;
  wrong: number;
  level1: number;
  level2: number;
  level3: number;
  level4: number;
  priorityCount: number;
}

export function normalizeQuestionUid(uid: string): string {
  const legacyMatch = /^\d+_([a-f0-9]{16,})_\d+$/i.exec(uid);
  return legacyMatch ? legacyMatch[1] : uid;
}

export function loadSrsRecords(): Record<string, QuestionSrsRecord> {
  try {
    const raw = localStorage.getItem(SRS_RECORDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    const migrated: Record<string, QuestionSrsRecord> = {};
    let changed = false;

    for (const [key, val] of Object.entries(parsed as Record<string, QuestionSrsRecord>)) {
      if (!val || typeof val !== 'object') continue;
      const stableUid = normalizeQuestionUid(key);
      if (stableUid !== key || val.uid !== stableUid) {
        changed = true;
      }

      const existing = migrated[stableUid];
      if (!existing || (val.lastReviewedAt || 0) >= (existing.lastReviewedAt || 0)) {
        migrated[stableUid] = {
          ...val,
          uid: stableUid,
        };
      }
    }

    if (changed) {
      saveSrsRecords(migrated);
    }
    return migrated;
  } catch {
    return {};
  }
}

export function saveSrsRecords(records: Record<string, QuestionSrsRecord>): void {
  try {
    localStorage.setItem(SRS_RECORDS_KEY, JSON.stringify(records));
  } catch (e) {
    console.error('Failed to save SRS records:', e);
  }
}

export function loadScheduleConfig(): SrsScheduleConfig {
  try {
    const raw = localStorage.getItem(SRS_SCHEDULE_KEY);
    if (!raw) return { ...DEFAULT_SCHEDULE };
    const parsed = JSON.parse(raw);
    return {
      preset: parsed.preset || 'urgent',
      level1Minutes: Math.max(1, Number(parsed.level1Minutes) || DEFAULT_SCHEDULE.level1Minutes),
      level2Minutes: Math.max(1, Number(parsed.level2Minutes) || DEFAULT_SCHEDULE.level2Minutes),
      level3Minutes: Math.max(1, Number(parsed.level3Minutes) || DEFAULT_SCHEDULE.level3Minutes),
      level4StartMinutes: Math.max(1, Number(parsed.level4StartMinutes) || DEFAULT_SCHEDULE.level4StartMinutes),
      level4MaxMinutes: Math.max(
        Number(parsed.level4StartMinutes) || DEFAULT_SCHEDULE.level4StartMinutes,
        Number(parsed.level4MaxMinutes) || DEFAULT_SCHEDULE.level4MaxMinutes
      ),
    };
  } catch {
    return { ...DEFAULT_SCHEDULE };
  }
}

export function saveScheduleConfig(config: SrsScheduleConfig): void {
  try {
    localStorage.setItem(SRS_SCHEDULE_KEY, JSON.stringify(config));
  } catch (e) {
    console.error('Failed to save schedule config:', e);
  }
}

export function loadAudioPrefs(): AudioPreferences {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_PREFS };
    const parsed = JSON.parse(raw);
    return {
      autoReadQuestion:
        typeof parsed.autoReadQuestion === 'boolean'
          ? parsed.autoReadQuestion
          : DEFAULT_AUDIO_PREFS.autoReadQuestion,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : DEFAULT_AUDIO_PREFS.sfxEnabled,
      bgmEnabled:
        typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : DEFAULT_AUDIO_PREFS.bgmEnabled,
      volume:
        typeof parsed.volume === 'number' && parsed.volume >= 0 && parsed.volume <= 1
          ? parsed.volume
          : DEFAULT_AUDIO_PREFS.volume,
    };
  } catch {
    return { ...DEFAULT_AUDIO_PREFS };
  }
}

export function saveAudioPrefs(prefs: AudioPreferences): void {
  try {
    localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
  } catch (e) {
    console.error('Failed to save audio prefs:', e);
  }
}

export function loadSavedSession(): SavedStudySession | null {
  try {
    const raw = localStorage.getItem(SAVED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedStudySession;
    if (!parsed || !Array.isArray(parsed.queueUids) || parsed.queueUids.length === 0) {
      return null;
    }

    let changed = false;
    const normalizedQueueUids = parsed.queueUids.map((u) => {
      const next = normalizeQuestionUid(u);
      if (next !== u) changed = true;
      return next;
    });

    const normalizedAnswers: Record<string, string> = {};
    if (parsed.answersMap && typeof parsed.answersMap === 'object') {
      for (const [k, v] of Object.entries(parsed.answersMap)) {
        const nextKey = normalizeQuestionUid(k);
        if (nextKey !== k) changed = true;
        normalizedAnswers[nextKey] = v;
      }
    }

    const result: SavedStudySession = {
      ...parsed,
      queueUids: normalizedQueueUids,
      answersMap: normalizedAnswers,
    };

    if (changed) {
      saveStudySession(result);
    }
    return result;
  } catch {
    return null;
  }
}

export function saveStudySession(session: SavedStudySession): void {
  try {
    localStorage.setItem(SAVED_SESSION_KEY, JSON.stringify(session));
  } catch (e) {
    console.error('Failed to save study session:', e);
  }
}

export function clearSavedSession(): void {
  try {
    localStorage.removeItem(SAVED_SESSION_KEY);
  } catch (e) {
    console.error('Failed to clear saved session:', e);
  }
}

export function computeNextIntervalMinutes(
  prev: QuestionSrsRecord | undefined,
  chosenLevel: SrsLevel,
  isCorrect: boolean,
  config: SrsScheduleConfig
): number {
  const effectiveLevel: SrsLevel = !isCorrect && chosenLevel > 2 ? 2 : chosenLevel;

  if (effectiveLevel === 1) {
    return config.level1Minutes;
  }

  if (effectiveLevel === 2) {
    return config.level2Minutes;
  }

  if (effectiveLevel === 3) {
    if (prev && prev.lastCorrect && prev.level >= 3 && prev.consecutiveCorrect >= 1) {
      const base = Math.max(prev.intervalMinutes || config.level3Minutes, config.level3Minutes);
      const grown = Math.max(base + 2, Math.round(base * 1.15));
      return Math.min(config.level4MaxMinutes, grown);
    }
    return config.level3Minutes;
  }

  // Level 4
  if (prev && prev.lastCorrect && prev.level === 4) {
    const base = Math.max(prev.intervalMinutes || config.level4StartMinutes, config.level4StartMinutes);
    const grown = Math.max(base + 1, Math.round(base * 1.25));
    return Math.min(config.level4MaxMinutes, grown);
  }

  return Math.min(config.level4MaxMinutes, config.level4StartMinutes);
}

export function recordSrsAnswer(
  records: Record<string, QuestionSrsRecord>,
  uid: string,
  chosenLevel: SrsLevel,
  isCorrect: boolean,
  config: SrsScheduleConfig,
  now: number = Date.now(),
  skipWrongCountIncrement: boolean = false
): Record<string, QuestionSrsRecord> {
  const prev = records[uid];
  const effectiveLevel: SrsLevel = !isCorrect && chosenLevel > 2 ? 2 : chosenLevel;
  const intervalMinutes = computeNextIntervalMinutes(prev, effectiveLevel, isCorrect, config);

  const nextConsecutive = !isCorrect
    ? 0
    : effectiveLevel === 1
      ? 0
      : (prev?.lastCorrect ? prev.consecutiveCorrect : 0) + 1;

  const nextWrongCount = isCorrect
    ? prev?.wrongCount || 0
    : skipWrongCountIncrement
      ? prev?.wrongCount || 1
      : (prev?.wrongCount || 0) + 1;

  const updatedRecord: QuestionSrsRecord = {
    uid,
    level: effectiveLevel,
    lastCorrect: isCorrect,
    wrongCount: nextWrongCount,
    consecutiveCorrect: nextConsecutive,
    intervalMinutes,
    nextReviewAt: now + intervalMinutes * 60 * 1000,
    lastReviewedAt: now,
  };

  const nextRecords = {
    ...records,
    [uid]: updatedRecord,
  };

  saveSrsRecords(nextRecords);
  return nextRecords;
}

export function markWrongAttempt(
  records: Record<string, QuestionSrsRecord>,
  uid: string,
  config: SrsScheduleConfig,
  now: number = Date.now()
): Record<string, QuestionSrsRecord> {
  const prev = records[uid];
  const updatedRecord: QuestionSrsRecord = {
    uid,
    level: prev?.level === 1 ? 1 : 2,
    lastCorrect: false,
    wrongCount: (prev?.wrongCount || 0) + 1,
    consecutiveCorrect: 0,
    intervalMinutes: prev?.level === 1 ? config.level1Minutes : config.level2Minutes,
    nextReviewAt: now + (prev?.level === 1 ? config.level1Minutes : config.level2Minutes) * 60 * 1000,
    lastReviewedAt: now,
  };

  const nextRecords = {
    ...records,
    [uid]: updatedRecord,
  };

  saveSrsRecords(nextRecords);
  return nextRecords;
}

export function computeSrsStats(
  questions: Question[],
  records: Record<string, QuestionSrsRecord>,
  now: number = Date.now()
): SrsStats {
  const stats: SrsStats = {
    total: questions.length,
    unlearned: 0,
    unmastered: 0,
    mastered: 0,
    due: 0,
    wrong: 0,
    level1: 0,
    level2: 0,
    level3: 0,
    level4: 0,
    priorityCount: 0,
  };

  const prioritySeen = new Set<string>();

  for (const q of questions) {
    const rec = records[q.uid];
    if (!rec) {
      stats.unlearned += 1;
      continue;
    }

    if (rec.level === 1) stats.level1 += 1;
    else if (rec.level === 2) stats.level2 += 1;
    else if (rec.level === 3) stats.level3 += 1;
    else if (rec.level === 4) stats.level4 += 1;

    if (rec.lastCorrect && rec.level === 4) {
      stats.mastered += 1;
    } else {
      stats.unmastered += 1;
    }

    if (rec.wrongCount > 0) {
      stats.wrong += 1;
    }

    if (rec.nextReviewAt <= now) {
      stats.due += 1;
      prioritySeen.add(q.uid);
    }

    if (rec.level === 1 || !rec.lastCorrect) {
      prioritySeen.add(q.uid);
    }
  }

  stats.priorityCount = prioritySeen.size;
  return stats;
}

export function filterQuestionsByGroup(
  questions: Question[],
  records: Record<string, QuestionSrsRecord>,
  group: QuestionFilterGroup,
  now: number = Date.now()
): Question[] {
  switch (group) {
    case 'all':
      return [...questions];
    case 'unlearned':
      return questions.filter((q) => !records[q.uid]);
    case 'unmastered':
      return questions.filter((q) => {
        const rec = records[q.uid];
        return rec && (!rec.lastCorrect || rec.level <= 3);
      });
    case 'mastered':
      return questions.filter((q) => {
        const rec = records[q.uid];
        return rec && rec.lastCorrect && rec.level === 4;
      });
    case 'due':
      return questions
        .filter((q) => {
          const rec = records[q.uid];
          return rec && rec.nextReviewAt <= now;
        })
        .sort((a, b) => (records[a.uid]?.nextReviewAt || 0) - (records[b.uid]?.nextReviewAt || 0));
    case 'wrong':
      return questions
        .filter((q) => {
          const rec = records[q.uid];
          return rec && rec.wrongCount > 0;
        })
        .sort((a, b) => {
          const recA = records[a.uid];
          const recB = records[b.uid];
          if (recB.wrongCount !== recA.wrongCount) {
            return recB.wrongCount - recA.wrongCount;
          }
          return (recB.lastReviewedAt || 0) - (recA.lastReviewedAt || 0);
        });
    case 'level_1':
      return questions.filter((q) => records[q.uid]?.level === 1);
    case 'level_2':
      return questions.filter((q) => records[q.uid]?.level === 2);
    case 'level_3':
      return questions.filter((q) => records[q.uid]?.level === 3);
    case 'level_4':
      return questions.filter((q) => records[q.uid]?.level === 4);
    default:
      return [...questions];
  }
}

export function buildPriorityQueue(
  questions: Question[],
  records: Record<string, QuestionSrsRecord>,
  unlearnedLimit: UnlearnedLimitOption,
  now: number = Date.now()
): Question[] {
  const seen = new Set<string>();
  const result: Question[] = [];

  // 1. Due questions (most overdue first)
  const due = questions
    .filter((q) => {
      const rec = records[q.uid];
      return rec && rec.nextReviewAt <= now;
    })
    .sort((a, b) => (records[a.uid]?.nextReviewAt || 0) - (records[b.uid]?.nextReviewAt || 0));

  for (const q of due) {
    if (!seen.has(q.uid)) {
      seen.add(q.uid);
      result.push(q);
    }
  }

  // 2. Level 1 or last-wrong questions (most wrong count first)
  const urgent = questions
    .filter((q) => {
      const rec = records[q.uid];
      return rec && (rec.level === 1 || !rec.lastCorrect);
    })
    .sort((a, b) => (records[b.uid]?.wrongCount || 0) - (records[a.uid]?.wrongCount || 0));

  for (const q of urgent) {
    if (!seen.has(q.uid)) {
      seen.add(q.uid);
      result.push(q);
    }
  }

  // 3. Unlearned questions up to selected limit
  if (unlearnedLimit !== 0) {
    const unlearned = questions.filter((q) => !records[q.uid]);
    const slice =
      unlearnedLimit === 'all' ? unlearned : unlearned.slice(0, unlearnedLimit);
    for (const q of slice) {
      if (!seen.has(q.uid)) {
        seen.add(q.uid);
        result.push(q);
      }
    }
  }

  return result;
}

export function hydrateQuestionsByUids(chapters: Chapter[], uids: string[]): Question[] {
  const lookup = new Map<string, Question>();
  chapters.forEach((ch) => {
    ch.questions.forEach((q) => lookup.set(q.uid, q));
  });
  return uids
    .map((uid) => lookup.get(normalizeQuestionUid(uid)))
    .filter((q): q is Question => Boolean(q));
}

export function formatMinutesLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours} giờ` : `${hours}g ${rem}p`;
}

export const FILTER_GROUP_LABELS: Record<QuestionFilterGroup, string> = {
  all: 'Toàn bộ bài',
  unlearned: 'Chưa học',
  unmastered: 'Chưa thuộc',
  mastered: 'Đã thuộc',
  due: 'Đến hạn ôn',
  wrong: 'Trả lời sai',
  level_1: 'Mức 1 · Rất khó',
  level_2: 'Mức 2 · Khó',
  level_3: 'Mức 3 · Khá nhớ',
  level_4: 'Mức 4 · Đã thuộc',
};
