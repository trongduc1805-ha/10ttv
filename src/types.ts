export interface SourceReference {
  cell_type: string;
  cell_index: number;
  topic: string;
}

export interface RawNeuQuestionMetadata {
  neur_key?: string;
  task?: string;
  pid?: string;
  quote?: string;
  section?: string;
  subsection?: string;
  generator?: string;
  [key: string]: unknown;
}

export interface RawNeuQuestionContent {
  image: string | null;
  code: string | null;
  question: string;
  options: string[];
}

export interface RawNeuQuestion {
  _id: string;
  set_id?: string | null;
  set_title?: string;
  book_id?: string[];
  subject_id?: string;
  chapter_id: string;
  level?: string;
  bloom_level?: string | null;
  difficulty?: number;
  question_type?: string;
  content: RawNeuQuestionContent;
  correct_index: number;
  explanation?: string;
  approved?: boolean;
  approved_by?: string | null;
  approved_at?: string | null;
  source?: string;
  is_visible_for_practice?: boolean;
  status?: string;
  lang?: string;
  deleted_at?: string | null;
  created_via_api_client?: string | null;
  external_id?: string | null;
  tags?: string[];
  gen_tag?: string;
  metadata?: RawNeuQuestionMetadata;
  created_at?: string;
  updated_at?: string;
}

export interface Question {
  id: number;
  uid: string;
  chapterId?: number;
  difficulty?: string;
  bloom_level?: string;
  question_type?: string;
  knowledge_area?: string;
  subsection?: string;
  quote?: string;
  image?: string | null;
  content: string;
  options: Record<string, string>;
  correct_answer: string;
  explanation?: string;
  source_reference?: SourceReference;
}

export interface ChapterSectionGroup {
  title: string;
  subsections: string[];
}

export interface Chapter {
  chapter: number;
  chapter_title?: string;
  timeLimit?: number; // Time limit in seconds
  knowledge_map?: {
    topics: string[];
    groups?: ChapterSectionGroup[];
  };
  questions: Question[];
}

export type SrsLevel = 1 | 2 | 3 | 4;

export interface QuestionSrsRecord {
  uid: string;
  level: SrsLevel;
  lastCorrect: boolean;
  wrongCount: number;
  consecutiveCorrect: number;
  intervalMinutes: number;
  nextReviewAt: number;
  lastReviewedAt: number;
}

export type SrsPresetId = 'express' | 'urgent' | 'balanced' | 'custom';

export interface SrsScheduleConfig {
  preset: SrsPresetId;
  level1Minutes: number;
  level2Minutes: number;
  level3Minutes: number;
  level4StartMinutes: number;
  level4MaxMinutes: number;
}

export type QuestionFilterGroup =
  | 'all'
  | 'unlearned'
  | 'unmastered'
  | 'mastered'
  | 'due'
  | 'wrong'
  | 'level_1'
  | 'level_2'
  | 'level_3'
  | 'level_4';

export type UnlearnedLimitOption = 0 | 5 | 10 | 15 | 20 | 'all';

export type StudyMode = 'quiz' | 'flashcard' | 'exam';

export interface StudySessionConfig {
  mode: StudyMode;
  title: string;
  chapterNumber?: number;
  filterKey: QuestionFilterGroup | 'priority' | 'custom_exam';
  questions: Question[];
  timeLimit?: number;
  resumedAnswers?: Record<string, string>;
  resumedCompletedCount?: number;
  resumedInitialTotal?: number;
}

export interface SavedStudySession {
  mode: 'quiz' | 'flashcard';
  title: string;
  chapterNumber?: number;
  filterKey: QuestionFilterGroup | 'priority';
  queueUids: string[];
  initialTotal: number;
  completedCount: number;
  answersMap: Record<string, string>;
  updatedAt: number;
}

export interface AudioPreferences {
  autoReadQuestion: boolean;
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  volume: number;
}
