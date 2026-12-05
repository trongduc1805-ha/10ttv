import { Chapter, Question, RawNeuQuestion } from '../types';
import chuong1 from '../data/chuong_1.json';
import chuong2 from '../data/chuong_2.json';
import chuong3 from '../data/chuong_3.json';
import chuong4 from '../data/chuong_4.json';
import chuong5 from '../data/chuong_5.json';
import chuong6 from '../data/chuong_6.json';
import chuong7 from '../data/chuong_7.json';
import chuong8 from '../data/chuong_8.json';
import chuong9 from '../data/chuong_9.json';
import { CHAPTER_CATALOG } from '../data/chapterCatalog';

const LEVEL_LABELS: Record<string, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
};

const CHAPTER_FILES: Array<{ chapterNumber: number; data: RawNeuQuestion[] }> = [
  { chapterNumber: 1, data: chuong1 as RawNeuQuestion[] },
  { chapterNumber: 2, data: chuong2 as RawNeuQuestion[] },
  { chapterNumber: 3, data: chuong3 as RawNeuQuestion[] },
  { chapterNumber: 4, data: chuong4 as RawNeuQuestion[] },
  { chapterNumber: 5, data: chuong5 as RawNeuQuestion[] },
  { chapterNumber: 6, data: chuong6 as RawNeuQuestion[] },
  { chapterNumber: 7, data: chuong7 as RawNeuQuestion[] },
  { chapterNumber: 8, data: chuong8 as RawNeuQuestion[] },
  { chapterNumber: 9, data: chuong9 as RawNeuQuestion[] },
];

function mapRawQuestion(raw: RawNeuQuestion, chapterNumber: number, index: number): Question {
  const rawOptions = Array.isArray(raw.content?.options) ? raw.content.options : [];
  const options: Record<string, string> = {};

  rawOptions.forEach((optText, optIdx) => {
    const key = String.fromCharCode(65 + optIdx);
    options[key] = optText;
  });

  const correctIdx =
    typeof raw.correct_index === 'number' &&
    raw.correct_index >= 0 &&
    raw.correct_index < rawOptions.length
      ? raw.correct_index
      : 0;
  const correctAnswer = String.fromCharCode(65 + correctIdx);

  let questionText = raw.content?.question || '';
  if (raw.content?.code && raw.content.code.trim().length > 0) {
    questionText = `${questionText}\n\`\`\`\n${raw.content.code.trimEnd()}\n\`\`\``;
  }

  const normalizedLevel = raw.level ? LEVEL_LABELS[raw.level.toLowerCase()] || raw.level : undefined;
  const normalizedSection = raw.metadata?.section
    ? raw.metadata.section.replace(/\s+/g, ' ').trim()
    : undefined;
  const normalizedSubsection = raw.metadata?.subsection
    ? raw.metadata.subsection.replace(/\s+/g, ' ').trim()
    : undefined;

  return {
    id: index + 1,
    uid: raw._id || `${chapterNumber}_${index + 1}`,
    chapterId: chapterNumber,
    difficulty: normalizedLevel,
    bloom_level: raw.bloom_level || undefined,
    question_type: raw.question_type || undefined,
    knowledge_area: normalizedSection,
    subsection: normalizedSubsection,
    quote: raw.metadata?.quote?.trim() || undefined,
    image: raw.content?.image || null,
    content: questionText,
    options,
    correct_answer: correctAnswer,
    explanation: raw.explanation || undefined,
  };
}

export function loadChapters(): Chapter[] {
  return CHAPTER_FILES.map(({ chapterNumber, data }) => {
    const validRawQuestions = Array.isArray(data)
      ? data.filter(
          (item) =>
            item &&
            item.deleted_at == null &&
            item.is_visible_for_practice !== false &&
            item.content &&
            typeof item.content.question === 'string' &&
            Array.isArray(item.content.options) &&
            item.content.options.length > 0
        )
      : [];

    const questions = validRawQuestions.map((item, idx) =>
      mapRawQuestion(item, chapterNumber, idx)
    );

    const catalog = CHAPTER_CATALOG[chapterNumber];
    return {
      chapter: chapterNumber,
      chapter_title: catalog ? `Chương ${chapterNumber}: ${catalog.title}` : `Chương ${chapterNumber}`,
      knowledge_map: catalog
        ? { topics: catalog.sections, groups: catalog.groups }
        : undefined,
      questions,
    };
  });
}
