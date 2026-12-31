import { lessonSummaries } from "../content/manifest.ts";
import { part2Summaries } from "../content/part2/manifest.ts";
import { part3Summaries } from "../content/part3/manifest.ts";
import { PART4_GLOSSARY_DATE, PART4_REVISION, part4LegacySummaries } from "../content/part4/revision.ts";
import { part5Summaries } from "../content/part5/manifest.ts";
import { part6Summaries } from "../content/part6/manifest.ts";
import { part7Summaries } from "../content/part7/manifest.ts";
import { part8Summaries } from "../content/part8/manifest.ts";
import { part9Summaries } from "../content/part9/manifest.ts";
import { part10Summaries } from "../content/part10/manifest.ts";
import { part11Summaries } from "../content/part11/manifest.ts";
import { GRAMMAR_ENABLED } from "./features.ts";
import { readingDate as localDate } from "./reading-review.ts";
import { LISTENING_PROGRESS_KEY, PART2_LISTENING_PROGRESS_KEY, normalizeListeningProgress, type ListeningProgress } from "./listening-progress.ts";
import { LISTENING_REVIEW_PROGRESS_KEY, normalizeListeningReviews, type ListeningReviewMap } from "./listening-review.ts";
import { LISTENING_TIME_KEY, normalizeListeningTime, mergeListeningTime, type ListeningTime } from "./listening-time.ts";
import { mergePart2Results, normalizePart2Results, part2ScoresFromResults, type Part2Results } from "./part2-results.ts";
import { PART4_REVISIONS_KEY, mergePart4Revisions, normalizePart4Revisions, type Part4Revisions } from "./part4-revision.ts";

export { LISTENING_PROGRESS_KEY, PART2_LISTENING_PROGRESS_KEY } from "./listening-progress.ts";
export { LISTENING_REVIEW_PROGRESS_KEY } from "./listening-review.ts";
export { LISTENING_TIME_KEY } from "./listening-time.ts";
export { PART4_REVISIONS_KEY } from "./part4-revision.ts";
export type { ListeningProgress } from "./listening-progress.ts";

export type SavedSession = {
  view: "learn" | "practice" | "grammar";
  lessonId: number;
  /** Which part the learner is in; the grammar block is the last one. */
  partIndex: number;
  /** Which rule of the grammar block is on screen, while reading them. */
  ruleIndex?: number;
  deckIndex: number;
  round: number;
  cardIndex: number;
  questionIndex: number;
  /** Freeze an unfinished paper's size when vocabulary is added to a lesson. */
  questionCount?: number;
  /** Appended decks must not move the halves of an unfinished lesson. */
  deckCount?: number;
  /** The displayed answer has already contributed to the saved score. */
  answered?: { option: string; correct: boolean };
  score: number;
  /** Counted apart from the lesson score, like the stored result. */
  grammarScore?: number;
  mistakes: string[];
  updatedAt?: number;
};

/**
 * Where a learner stopped inside a lesson of the reading courses. Both of them
 * run a lesson the same way — words → questions → text — so the position is one
 * index into whichever of the three is on screen.
 */
export type ReadingCourseSession = {
  lessonId: number;
  view: "learn" | "practice" | "reading";
  index: number;
  glossaryDate?: string;
  /** Freeze a third-course attempt using stable raw vocabulary positions. */
  wordIndexes?: number[];
  /** The current answer is already included in its phase's score. */
  answered?: { option: string; correct: boolean };
  score: number;
  mistakes: string[];
  updatedAt?: number;
};

/** The second course has its own sequence; completed scores remain contextual scores. */
export type Part2Session = Omit<ReadingCourseSession, "view"> & {
  contentRevision?: string;
  /** Keep the prior unfinished paper when its content is replaced. */
  archivedSession?: Part2Session;
  view: "learn" | "vocabulary" | "reading" | "listening" | "practice";
  /** Missing on sessions saved before the vocabulary-first sequence. */
  flowVersion?: 2 | 3;
  /** Position in the interleaved five-word / block-translation sequence. */
  wordPlanIndex?: number;
  /** Whole-lesson passes already completed before the block sequence was introduced. */
  wordPlanCredit?: { firstPass: number; secondPass: number; vocabulary: number };
  round?: 1 | 2;
  /** Translation practice is scored separately from the original context paper. */
  vocabularyScore?: number;
  /** Context questions already answered in a session from the old sequence. */
  contextIndex?: number;
};
export type Part3Session = ReadingCourseSession;
export type Part4Session = ReadingCourseSession;
export type Part5Session = ReadingCourseSession;
export type Part6Session = ReadingCourseSession;
export type Part7Session = ReadingCourseSession;
export type Part8Session = ReadingCourseSession;
export type Part9Session = ReadingCourseSession;
export type Part10Session = ReadingCourseSession;
export type Part11Session = ReadingCourseSession;

export type CardProgress = {
  box: number;
  nextReview: string;
  lastReviewed: string;
  correct: number;
  wrong: number;
  studiedOn?: string;
  holidayReviewedOn?: string;
};

/**
 * A reading text the learner has been through. Kept apart from the word cards:
 * its vocabulary is not part of the course, so it never enters the boxes.
 */
export type ReadingProgress = {
  box: number;
  nextReview: string;
  lastRead: string;
  reads: number;
};

/**
 * What an exam leaves behind: the best paper the learner has written and how
 * many they have written. A weak attempt never lowers a stored result, and no
 * attempt closes anything — the exam checks the course, it does not gate it.
 */
export type ExamResult = {
  best: number;
  attempts: number;
  /** ISO date of the first paper that cleared the mark. */
  passedAt?: string;
};

/** A paper in progress: a hundred answers are too many to lose to a closed tab. */
export type ExamSession = {
  examId: string;
  /** The order the questions are asked in, drawn once when the paper starts. */
  order: number[];
  index: number;
  score: number;
  mistakes: string[];
  updatedAt?: number;
};

export type LearningStats = {
  activeDates: string[];
  totalSeconds: number;
  masteredPhrases: string[];
};

export type Progress = {
  scores: Record<number, number>;
  /** How many questions the stored score was earned out of, where it is known.
   *  A lesson can grow after it was passed, and printing an old result over the
   *  new total would show the learner a loss they never suffered. Absent for
   *  results recorded before the total was kept. */
  scoreTotals: Record<number, number>;
  /** Kept apart from the lesson score so adding a grammar block to a finished
   *  lesson neither rewrites its result nor makes it look like a loss. */
  grammarScores: Record<number, number>;
  sessions: Record<number, SavedSession>;
  cards: Record<string, CardProgress>;
  /** Keyed by the lesson the text is offered from. */
  readings: Record<number, ReadingProgress>;
  /** Completion of the independently offered text and recording. */
  listening: Record<number, ListeningProgress>;
  part2Listening: Record<number, ListeningProgress>;
  /** Independent audio review histories, keyed by course and lesson. */
  listeningReviews: ListeningReviewMap;
  /** Actual playback time across all courses, including every repeat. */
  listeningTime: ListeningTime;
  exams: Record<string, ExamResult>;
  examSession: ExamSession | null;
  /** The second course keeps its own results; the review cards are shared. */
  part2Scores: Record<number, number>;
  /** Best context papers kept with their own edition and denominator. */
  part2Results: Part2Results;
  part2Sessions: Record<number, Part2Session>;
  /** The third course likewise: its own results, the same boxes. */
  part3Scores: Record<number, number>;
  part3Sessions: Record<number, Part3Session>;
  /** The original 145-lesson fourth course; kept as transportable history. */
  part4Scores: Record<number, number>;
  part4Sessions: Record<number, Part4Session>;
  /** Revised fourth-course lesson numbers are isolated by edition. */
  part4Revisions: Part4Revisions;
  /** And the fifth. */
  part5Scores: Record<number, number>;
  part5Sessions: Record<number, Part5Session>;
  /** And the sixth. */
  part6Scores: Record<number, number>;
  part6Sessions: Record<number, Part6Session>;
  /** And the seventh. */
  part7Scores: Record<number, number>;
  part7Sessions: Record<number, Part7Session>;
  part8Scores: Record<number, number>;
  part8Sessions: Record<number, Part8Session>;
  part9Scores: Record<number, number>;
  part9Sessions: Record<number, Part9Session>;
  part10Scores: Record<number, number>;
  part10Sessions: Record<number, Part10Session>;
  part11Scores: Record<number, number>;
  part11Sessions: Record<number, Part11Session>;
  stats: LearningStats;
};

export const CARD_PROGRESS_KEY = "shifahiya-card-progress-v1";
export const READING_PROGRESS_KEY = "shifahiya-reading-v1";
export const EXAM_RESULTS_KEY = "shifahiya-exams-v1";
export const EXAM_SESSION_KEY = "shifahiya-exam-session";
export const LEARNING_STATS_KEY = "shifahiya-learning-stats-v1";
export const ACTIVE_SESSION_KEY = "shifahiya-active-session";
export const lessonScoreKey = (id: number | string) => `shifahiya-lesson-${id}`;
export const lessonScoreTotalKey = (id: number | string) => `shifahiya-lesson-total-${id}`;
export const grammarScoreKey = (id: number | string) => `shifahiya-grammar-${id}`;
export const lessonSessionKey = (id: number | string) => `shifahiya-session-${id}`;
export const part2ScoreKey = (id: number | string) => `shifahiya-p2-lesson-${id}`;
export const PART2_RESULTS_KEY = "shifahiya-p2-results-v1";
export const part2SessionKey = (id: number | string) => `shifahiya-p2-session-${id}`;
export const part3ScoreKey = (id: number | string) => `shifahiya-p3-lesson-${id}`;
export const part3SessionKey = (id: number | string) => `shifahiya-p3-session-${id}`;
export const part4ScoreKey = (id: number | string) => `shifahiya-p4-lesson-${id}`;
export const part4SessionKey = (id: number | string) => `shifahiya-p4-session-${id}`;
export const part5ScoreKey = (id: number | string) => `shifahiya-p5-lesson-${id}`;
export const part5SessionKey = (id: number | string) => `shifahiya-p5-session-${id}`;
export const part6ScoreKey = (id: number | string) => `shifahiya-p6-lesson-${id}`;
export const part6SessionKey = (id: number | string) => `shifahiya-p6-session-${id}`;
export const part7ScoreKey = (id: number | string) => `shifahiya-p7-lesson-${id}`;
export const part7SessionKey = (id: number | string) => `shifahiya-p7-session-${id}`;
export const part8ScoreKey = (id: number | string) => `shifahiya-p8-lesson-${id}`;
export const part8SessionKey = (id: number | string) => `shifahiya-p8-session-${id}`;
export const part9ScoreKey = (id: number | string) => `shifahiya-p9-lesson-${id}`;
export const part9SessionKey = (id: number | string) => `shifahiya-p9-session-${id}`;
export const part10ScoreKey = (id: number | string) => `shifahiya-p10-lesson-${id}`;
export const part11ScoreKey = (id: number | string) => `shifahiya-p11-lesson-${id}`;
export const part10SessionKey = (id: number | string) => `shifahiya-p10-session-${id}`;
export const part11SessionKey = (id: number | string) => `shifahiya-p11-session-${id}`;

export const EMPTY_STATS: LearningStats = { activeDates: [], totalSeconds: 0, masteredPhrases: [] };
const EMPTY: Progress = {
  scores: {},
  scoreTotals: {},
  grammarScores: {},
  sessions: {},
  cards: {},
  readings: {},
  listening: {},
  part2Listening: {},
  listeningReviews: {},
  listeningTime: {},
  exams: {},
  examSession: null,
  part2Scores: {},
  part2Results: {},
  part2Sessions: {},
  part3Scores: {},
  part3Sessions: {},
  part4Scores: {},
  part4Sessions: {},
  part4Revisions: {},
  part5Scores: {},
  part5Sessions: {},
  part6Scores: {},
  part6Sessions: {},
  part7Scores: {},
  part7Sessions: {},
  part8Scores: {},
  part8Sessions: {},
  part9Scores: {},
  part9Sessions: {},
  part10Scores: {},
  part10Sessions: {},
  part11Scores: {},
  part11Sessions: {},
  stats: EMPTY_STATS,
};

// The learner's progress lives in localStorage, which React reads through
// useSyncExternalStore rather than by copying into state on mount: the server
// renders the empty snapshot, hydration matches it, and the stored values
// arrive in the same pass React does for any external store.
type ProgressListener = (source: "local" | "course-tab") => void;
const listeners = new Set<ProgressListener>();
let snapshot: Progress | null = null;

function read<T>(key: string, fallback: T): T {
  const raw = window.localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    window.localStorage.removeItem(key);
    return fallback;
  }
}

function readProgress(): Progress {
  const scores: Record<number, number> = {};
  const scoreTotals: Record<number, number> = {};
  const grammarScores: Record<number, number> = {};
  const sessions: Record<number, SavedSession> = {};

  for (const summary of lessonSummaries) {
    const score = window.localStorage.getItem(lessonScoreKey(summary.id));
    if (score !== null) scores[summary.id] = Number(score);
    const total = window.localStorage.getItem(lessonScoreTotalKey(summary.id));
    if (total !== null) scoreTotals[summary.id] = Number(total);
    const grammarScore = window.localStorage.getItem(grammarScoreKey(summary.id));
    if (grammarScore !== null) grammarScores[summary.id] = Number(grammarScore);
    const session = read<SavedSession | null>(lessonSessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) sessions[summary.id] = session;
  }

  const part2Scores: Record<number, number> = {};
  const part2Sessions: Record<number, Part2Session> = {};
  for (const summary of part2Summaries) {
    const score = window.localStorage.getItem(part2ScoreKey(summary.id));
    if (score !== null) part2Scores[summary.id] = Number(score);
    const session = read<Part2Session | null>(part2SessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) part2Sessions[summary.id] = session;
  }
  const part2Results = normalizePart2Results(part2Scores, read<Part2Results>(PART2_RESULTS_KEY, {}));

  const part3Scores: Record<number, number> = {};
  const part3Sessions: Record<number, Part3Session> = {};
  for (const summary of part3Summaries) {
    const score = window.localStorage.getItem(part3ScoreKey(summary.id));
    if (score !== null) part3Scores[summary.id] = Number(score);
    const session = read<Part3Session | null>(part3SessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) part3Sessions[summary.id] = session;
  }

  const part4Scores: Record<number, number> = {};
  const part4Sessions: Record<number, Part4Session> = {};
  for (const summary of part4LegacySummaries) {
    const score = window.localStorage.getItem(part4ScoreKey(summary.id));
    if (score !== null) part4Scores[summary.id] = Number(score);
    const session = read<Part4Session | null>(part4SessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) part4Sessions[summary.id] = session;
  }

  const part5Scores: Record<number, number> = {};
  const part5Sessions: Record<number, Part5Session> = {};
  for (const summary of part5Summaries) {
    const score = window.localStorage.getItem(part5ScoreKey(summary.id));
    if (score !== null) part5Scores[summary.id] = Number(score);
    const session = read<Part5Session | null>(part5SessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) part5Sessions[summary.id] = session;
  }

  const part6Scores: Record<number, number> = {};
  const part6Sessions: Record<number, Part6Session> = {};
  for (const summary of part6Summaries) {
    const score = window.localStorage.getItem(part6ScoreKey(summary.id));
    if (score !== null) part6Scores[summary.id] = Number(score);
    const session = read<Part6Session | null>(part6SessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) part6Sessions[summary.id] = session;
  }

  const part7Scores: Record<number, number> = {};
  const part7Sessions: Record<number, Part7Session> = {};
  for (const summary of part7Summaries) {
    const score = window.localStorage.getItem(part7ScoreKey(summary.id));
    if (score !== null) part7Scores[summary.id] = Number(score);
    const session = read<Part7Session | null>(part7SessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) part7Sessions[summary.id] = session;
  }

  const part8Scores: Record<number, number> = {};
  const part8Sessions: Record<number, Part8Session> = {};
  for (const summary of part8Summaries) {
    const score = window.localStorage.getItem(part8ScoreKey(summary.id));
    if (score !== null) part8Scores[summary.id] = Number(score);
    const session = read<Part8Session | null>(part8SessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) part8Sessions[summary.id] = session;
  }

  const part9Scores: Record<number, number> = {};
  const part9Sessions: Record<number, Part9Session> = {};
  for (const summary of part9Summaries) {
    const score = window.localStorage.getItem(part9ScoreKey(summary.id));
    if (score !== null) part9Scores[summary.id] = Number(score);
    const session = read<Part9Session | null>(part9SessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) part9Sessions[summary.id] = session;
  }

  const part10Scores: Record<number, number> = {};
  const part10Sessions: Record<number, Part10Session> = {};
  for (const summary of part10Summaries) {
    const score = window.localStorage.getItem(part10ScoreKey(summary.id));
    if (score !== null) part10Scores[summary.id] = Number(score);
    const session = read<Part10Session | null>(part10SessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) part10Sessions[summary.id] = session;
  }

  const part11Scores: Record<number, number> = {};
  const part11Sessions: Record<number, Part11Session> = {};
  for (const summary of part11Summaries) {
    const score = window.localStorage.getItem(part11ScoreKey(summary.id));
    if (score !== null) part11Scores[summary.id] = Number(score);
    const session = read<Part11Session | null>(part11SessionKey(summary.id), null);
    if (session && session.lessonId === summary.id) part11Sessions[summary.id] = session;
  }

  // An interrupted lesson is stored twice. A copy restored from sync or a
  // backup can be newer than the active copy left on this device.
  const active = read<SavedSession | null>(ACTIVE_SESSION_KEY, null);
  if (active && lessonSummaries.some((summary) => summary.id === active.lessonId)) {
    const parked = sessions[active.lessonId];
    if (!parked || (active.updatedAt ?? 0) >= (parked.updatedAt ?? 0)) {
      sessions[active.lessonId] = active;
    }
  }

  // A learner who stopped inside a grammar block finished the lesson's own
  // words and questions — the session carries that score. With the blocks
  // hidden there is nowhere left to earn it, so it counts now. Storage is not
  // rewritten: turning grammar back on restores the unfinished block as it was.
  if (!GRAMMAR_ENABLED) {
    for (const session of Object.values(sessions)) {
      if (session.view === "grammar" && scores[session.lessonId] === undefined) {
        scores[session.lessonId] = session.score;
      }
    }
  }

  return {
    scores,
    scoreTotals,
    grammarScores,
    sessions,
    cards: read<Record<string, CardProgress>>(CARD_PROGRESS_KEY, {}),
    readings: read<Record<number, ReadingProgress>>(READING_PROGRESS_KEY, {}),
    listening: normalizeListeningProgress(read<unknown>(LISTENING_PROGRESS_KEY, {})),
    part2Listening: normalizeListeningProgress(read<unknown>(PART2_LISTENING_PROGRESS_KEY, {})),
    listeningReviews: normalizeListeningReviews(read<unknown>(LISTENING_REVIEW_PROGRESS_KEY, {})),
    listeningTime: normalizeListeningTime(read<unknown>(LISTENING_TIME_KEY, {})),
    exams: read<Record<string, ExamResult>>(EXAM_RESULTS_KEY, {}),
    part2Scores: part2ScoresFromResults(part2Results),
    part2Results,
    part2Sessions,
    part3Scores,
    part3Sessions,
    part4Scores,
    part4Sessions,
    part4Revisions: normalizePart4Revisions(read<unknown>(PART4_REVISIONS_KEY, {})),
    part5Scores,
    part5Sessions,
    part6Scores,
    part6Sessions,
    part7Scores,
    part7Sessions,
    part8Scores,
    part8Sessions,
    part9Scores,
    part9Sessions,
    part10Scores,
    part10Sessions,
    part11Scores,
    part11Sessions,
    examSession: read<ExamSession | null>(EXAM_SESSION_KEY, null),
    stats: { ...EMPTY_STATS, ...read<Partial<LearningStats>>(LEARNING_STATS_KEY, {}) },
  };
}

function publish(source: "local" | "course-tab" = "local") {
  snapshot = null;
  for (const listener of listeners) listener(source);
}

const courseKeys = new Set([
  ACTIVE_SESSION_KEY, CARD_PROGRESS_KEY, READING_PROGRESS_KEY, LEARNING_STATS_KEY,
  EXAM_RESULTS_KEY, EXAM_SESSION_KEY, PART2_RESULTS_KEY, PART4_REVISIONS_KEY,
]);
const lessonKey = /^shifahiya-(?:(?:p(?:[2-9]|10|11)-)?(?:lesson|session)|lesson-total|grammar)-\d+$/;

function refreshExternalProgress(event: StorageEvent) {
  if (event.storageArea && event.storageArea !== window.localStorage) return;
  const key = event.key;
  // The standalone player relies on the course to sync its changes. Other
  // course tabs already schedule their own sync, but our snapshot is stale.
  if (key === null || key === LISTENING_PROGRESS_KEY || key === PART2_LISTENING_PROGRESS_KEY
    || key === LISTENING_REVIEW_PROGRESS_KEY || key === LISTENING_TIME_KEY) publish();
  else if (courseKeys.has(key) || lessonKey.test(key)) publish("course-tab");
}

function refreshRestoredPage(event: PageTransitionEvent) {
  if (event.persisted) publish();
}

export const progressStore = {
  subscribe(listener: ProgressListener) {
    if (listeners.size === 0) {
      window.addEventListener("storage", refreshExternalProgress);
      window.addEventListener("pageshow", refreshRestoredPage);
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        window.removeEventListener("storage", refreshExternalProgress);
        window.removeEventListener("pageshow", refreshRestoredPage);
      }
    };
  },

  /** Must keep returning the same object until something actually changes. */
  getSnapshot(): Progress {
    snapshot ??= readProgress();
    return snapshot;
  },

  getServerSnapshot(): Progress {
    return EMPTY;
  },

  saveSession(session: SavedSession) {
    window.localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
    window.localStorage.setItem(lessonSessionKey(session.lessonId), JSON.stringify(session));
    publish();
  },

  /** Repeating a lesson can only raise its result, never take one away. */
  finishLesson(lessonId: number, score: number, outOf: number) {
    const earned = progressStore.getSnapshot().scores[lessonId] ?? 0;
    // A weaker retake never lowers the record, so the total has to follow the
    // score that actually stands.
    if (score >= earned) {
      window.localStorage.setItem(lessonScoreTotalKey(lessonId), String(outOf));
    }
    window.localStorage.setItem(lessonScoreKey(lessonId), String(Math.max(score, earned)));
    window.localStorage.removeItem(ACTIVE_SESSION_KEY);
    window.localStorage.removeItem(lessonSessionKey(lessonId));
    publish();
  },

  /** Same rule as the lesson score: a repeat can only raise it. */
  finishGrammar(lessonId: number, score: number) {
    const earned = progressStore.getSnapshot().grammarScores[lessonId] ?? 0;
    window.localStorage.setItem(grammarScoreKey(lessonId), String(Math.max(score, earned)));
    window.localStorage.removeItem(ACTIVE_SESSION_KEY);
    window.localStorage.removeItem(lessonSessionKey(lessonId));
    publish();
  },

  resetLesson(lessonId: number) {
    window.localStorage.removeItem(grammarScoreKey(lessonId));
    window.localStorage.removeItem(lessonScoreKey(lessonId));
    window.localStorage.removeItem(lessonScoreTotalKey(lessonId));
    window.localStorage.removeItem(ACTIVE_SESSION_KEY);
    window.localStorage.removeItem(lessonSessionKey(lessonId));
    publish();
  },

  updateCards(updater: (cards: Record<string, CardProgress>) => Record<string, CardProgress>) {
    const next = updater(progressStore.getSnapshot().cards);
    window.localStorage.setItem(CARD_PROGRESS_KEY, JSON.stringify(next));
    publish();
  },

  updateReadings(updater: (readings: Record<number, ReadingProgress>) => Record<number, ReadingProgress>) {
    const next = updater(progressStore.getSnapshot().readings);
    window.localStorage.setItem(READING_PROGRESS_KEY, JSON.stringify(next));
    publish();
  },

  /** Stamps the save itself, so a render never has to read the clock. */
  saveExamSession(session: Omit<ExamSession, "updatedAt">) {
    const stamped: ExamSession = { ...session, updatedAt: Date.now() };
    window.localStorage.setItem(EXAM_SESSION_KEY, JSON.stringify(stamped));
    publish();
  },

  dropExamSession() {
    window.localStorage.removeItem(EXAM_SESSION_KEY);
    publish();
  },

  savePart2Session(session: Omit<Part2Session, "updatedAt">) {
    const archivedSession = session.archivedSession ?? progressStore.getSnapshot().part2Sessions[session.lessonId]?.archivedSession;
    const stamped: Part2Session = { ...session, ...(archivedSession ? { archivedSession } : {}), updatedAt: Date.now() };
    window.localStorage.setItem(part2SessionKey(session.lessonId), JSON.stringify(stamped));
    publish();
  },

  /** A repeat only competes with papers of the same edition and size. */
  finishPart2Lesson(lessonId: number, score: number, total: number, revision = "legacy") {
    const results = mergePart2Results(progressStore.getSnapshot().part2Results, {
      [lessonId]: [{ revision, score, total }],
    });
    window.localStorage.setItem(PART2_RESULTS_KEY, JSON.stringify(results));
    window.localStorage.setItem(part2ScoreKey(lessonId), String(part2ScoresFromResults(results)[lessonId]));
    window.localStorage.removeItem(part2SessionKey(lessonId));
    publish();
  },

  savePart3Session(session: Omit<Part3Session, "updatedAt">) {
    const stamped: Part3Session = { ...session, updatedAt: Date.now() };
    window.localStorage.setItem(part3SessionKey(session.lessonId), JSON.stringify(stamped));
    publish();
  },

  /** And the same again: another pass can only raise the stored result. */
  finishPart3Lesson(lessonId: number, score: number) {
    const earned = progressStore.getSnapshot().part3Scores[lessonId] ?? 0;
    window.localStorage.setItem(part3ScoreKey(lessonId), String(Math.max(score, earned)));
    window.localStorage.removeItem(part3SessionKey(lessonId));
    publish();
  },

  savePart4Session(session: Omit<Part4Session, "updatedAt">) {
    const stamped: Part4Session = { ...session, glossaryDate: PART4_GLOSSARY_DATE, updatedAt: Date.now() };
    const revisions = normalizePart4Revisions(read<unknown>(PART4_REVISIONS_KEY, {}));
    const current = revisions[PART4_REVISION] ?? { scores: {}, sessions: {}, totals: {} };
    revisions[PART4_REVISION] = { ...current, sessions: { ...current.sessions, [session.lessonId]: stamped } };
    window.localStorage.setItem(PART4_REVISIONS_KEY, JSON.stringify(revisions));
    publish();
  },

  /** A revised lesson never writes into the old edition's numeric keys. */
  finishPart4Lesson(lessonId: number, score: number, questionCount?: number) {
    const revisions = mergePart4Revisions(read<unknown>(PART4_REVISIONS_KEY, {}), {
      [PART4_REVISION]: { scores: { [lessonId]: score }, sessions: {},
        totals: questionCount === undefined ? {} : { [lessonId]: questionCount } },
    });
    delete revisions[PART4_REVISION].sessions[lessonId];
    window.localStorage.setItem(PART4_REVISIONS_KEY, JSON.stringify(revisions));
    publish();
  },

  savePart5Session(session: Omit<Part5Session, "updatedAt">) {
    const stamped: Part5Session = { ...session, updatedAt: Date.now() };
    window.localStorage.setItem(part5SessionKey(session.lessonId), JSON.stringify(stamped));
    publish();
  },

  /** And for the fifth. */
  finishPart5Lesson(lessonId: number, score: number) {
    const earned = progressStore.getSnapshot().part5Scores[lessonId] ?? 0;
    window.localStorage.setItem(part5ScoreKey(lessonId), String(Math.max(score, earned)));
    window.localStorage.removeItem(part5SessionKey(lessonId));
    publish();
  },

  savePart6Session(session: Omit<Part6Session, "updatedAt">) {
    const stamped: Part6Session = { ...session, updatedAt: Date.now() };
    window.localStorage.setItem(part6SessionKey(session.lessonId), JSON.stringify(stamped));
    publish();
  },

  /** And for the sixth. */
  finishPart6Lesson(lessonId: number, score: number) {
    const earned = progressStore.getSnapshot().part6Scores[lessonId] ?? 0;
    window.localStorage.setItem(part6ScoreKey(lessonId), String(Math.max(score, earned)));
    window.localStorage.removeItem(part6SessionKey(lessonId));
    publish();
  },

  savePart7Session(session: Omit<Part7Session, "updatedAt">) {
    const stamped: Part7Session = { ...session, updatedAt: Date.now() };
    window.localStorage.setItem(part7SessionKey(session.lessonId), JSON.stringify(stamped));
    publish();
  },

  /** And for the seventh. */
  finishPart7Lesson(lessonId: number, score: number) {
    const earned = progressStore.getSnapshot().part7Scores[lessonId] ?? 0;
    window.localStorage.setItem(part7ScoreKey(lessonId), String(Math.max(score, earned)));
    window.localStorage.removeItem(part7SessionKey(lessonId));
    publish();
  },

  savePart8Session(session: Omit<Part8Session, "updatedAt">) {
    const stamped: Part8Session = { ...session, updatedAt: Date.now() };
    window.localStorage.setItem(part8SessionKey(session.lessonId), JSON.stringify(stamped));
    publish();
  },

  /** And for the eighth. */
  finishPart8Lesson(lessonId: number, score: number) {
    const earned = progressStore.getSnapshot().part8Scores[lessonId] ?? 0;
    window.localStorage.setItem(part8ScoreKey(lessonId), String(Math.max(score, earned)));
    window.localStorage.removeItem(part8SessionKey(lessonId));
    publish();
  },

  savePart9Session(session: Omit<Part9Session, "updatedAt">) {
    const stamped: Part9Session = { ...session, updatedAt: Date.now() };
    window.localStorage.setItem(part9SessionKey(session.lessonId), JSON.stringify(stamped));
    publish();
  },

  /** And for the ninth. */
  finishPart9Lesson(lessonId: number, score: number) {
    const earned = progressStore.getSnapshot().part9Scores[lessonId] ?? 0;
    window.localStorage.setItem(part9ScoreKey(lessonId), String(Math.max(score, earned)));
    window.localStorage.removeItem(part9SessionKey(lessonId));
    publish();
  },

  savePart10Session(session: Omit<Part10Session, "updatedAt">) {
    const stamped: Part10Session = { ...session, updatedAt: Date.now() };
    window.localStorage.setItem(part10SessionKey(session.lessonId), JSON.stringify(stamped));
    publish();
  },

  /** And for the tenth. */
  finishPart10Lesson(lessonId: number, score: number) {
    const earned = progressStore.getSnapshot().part10Scores[lessonId] ?? 0;
    window.localStorage.setItem(part10ScoreKey(lessonId), String(Math.max(score, earned)));
    window.localStorage.removeItem(part10SessionKey(lessonId));
    publish();
  },

  savePart11Session(session: Omit<Part11Session, "updatedAt">) {
    const stamped: Part11Session = { ...session, updatedAt: Date.now() };
    window.localStorage.setItem(part11SessionKey(session.lessonId), JSON.stringify(stamped));
    publish();
  },

  /** And for the eleventh. */
  finishPart11Lesson(lessonId: number, score: number) {
    const earned = progressStore.getSnapshot().part11Scores[lessonId] ?? 0;
    window.localStorage.setItem(part11ScoreKey(lessonId), String(Math.max(score, earned)));
    window.localStorage.removeItem(part11SessionKey(lessonId));
    publish();
  },

  /** Like the lesson score: another attempt can only raise the stored result. */
  finishExam(examId: string, score: number, passed: boolean) {
    const stored = progressStore.getSnapshot().exams[examId];
    const result: ExamResult = {
      best: Math.max(score, stored?.best ?? 0),
      attempts: (stored?.attempts ?? 0) + 1,
      passedAt: stored?.passedAt ?? (passed ? localDate() : undefined),
    };
    const exams = { ...progressStore.getSnapshot().exams, [examId]: result };
    window.localStorage.setItem(EXAM_RESULTS_KEY, JSON.stringify(exams));
    window.localStorage.removeItem(EXAM_SESSION_KEY);
    publish();
  },

  updateStats(updater: (stats: LearningStats) => LearningStats) {
    const next = updater(progressStore.getSnapshot().stats);
    window.localStorage.setItem(LEARNING_STATS_KEY, JSON.stringify(next));
    publish();
  },

  saveListeningTime(value: ListeningTime) {
    window.localStorage.setItem(LISTENING_TIME_KEY, JSON.stringify(mergeListeningTime(read<unknown>(LISTENING_TIME_KEY, {}), value)));
    publish();
  },

  replaceAll(progress: Progress) {
    for (const [id, score] of Object.entries(progress.scores)) {
      window.localStorage.setItem(lessonScoreKey(id), String(score));
    }
    for (const [id, total] of Object.entries(progress.scoreTotals)) {
      window.localStorage.setItem(lessonScoreTotalKey(id), String(total));
    }
    for (const [id, score] of Object.entries(progress.grammarScores ?? {})) {
      window.localStorage.setItem(grammarScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.sessions)) {
      window.localStorage.setItem(lessonSessionKey(id), JSON.stringify(session));
    }
    const active = read<SavedSession | null>(ACTIVE_SESSION_KEY, null);
    if (active && progress.sessions[active.lessonId]) {
      window.localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(progress.sessions[active.lessonId]));
    }
    window.localStorage.setItem(CARD_PROGRESS_KEY, JSON.stringify(progress.cards));
    window.localStorage.setItem(READING_PROGRESS_KEY, JSON.stringify(progress.readings ?? {}));
    window.localStorage.setItem(LISTENING_PROGRESS_KEY, JSON.stringify(normalizeListeningProgress(progress.listening)));
    window.localStorage.setItem(PART2_LISTENING_PROGRESS_KEY, JSON.stringify(normalizeListeningProgress(progress.part2Listening)));
    window.localStorage.setItem(LISTENING_REVIEW_PROGRESS_KEY, JSON.stringify(normalizeListeningReviews(progress.listeningReviews)));
    // Restoring an older backup must not erase listening already recorded here.
    window.localStorage.setItem(LISTENING_TIME_KEY, JSON.stringify(mergeListeningTime(read<unknown>(LISTENING_TIME_KEY, {}), progress.listeningTime)));
    window.localStorage.setItem(EXAM_RESULTS_KEY, JSON.stringify(progress.exams ?? {}));
    // The unfinished paper travels with the rest. A hundred and fifty answers
    // are exactly what the key exists to save, and leaving it out meant the
    // merge kept choosing the fresher paper and then threw it away: the other
    // device never saw it, and its own empty push wiped it off the server.
    if (progress.examSession) {
      window.localStorage.setItem(EXAM_SESSION_KEY, JSON.stringify(progress.examSession));
    } else {
      window.localStorage.removeItem(EXAM_SESSION_KEY);
    }
    // Old backups cannot erase the edition history already held on this device.
    const part2Results = mergePart2Results(progressStore.getSnapshot().part2Results,
      normalizePart2Results(progress.part2Scores, progress.part2Results));
    window.localStorage.setItem(PART2_RESULTS_KEY, JSON.stringify(part2Results));
    for (const [id, score] of Object.entries(part2ScoresFromResults(part2Results))) {
      window.localStorage.setItem(part2ScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.part2Sessions ?? {})) {
      window.localStorage.setItem(part2SessionKey(id), JSON.stringify(session));
    }
    for (const [id, score] of Object.entries(progress.part3Scores ?? {})) {
      window.localStorage.setItem(part3ScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.part3Sessions ?? {})) {
      window.localStorage.setItem(part3SessionKey(id), JSON.stringify(session));
    }
    for (const [id, score] of Object.entries(progress.part4Scores ?? {})) {
      window.localStorage.setItem(part4ScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.part4Sessions ?? {})) {
      window.localStorage.setItem(part4SessionKey(id), JSON.stringify(session));
    }
    // A pre-revision backup cannot erase the new edition or another archive.
    window.localStorage.setItem(PART4_REVISIONS_KEY, JSON.stringify(mergePart4Revisions(
      read<unknown>(PART4_REVISIONS_KEY, {}), progress.part4Revisions,
    )));
    for (const [id, score] of Object.entries(progress.part5Scores ?? {})) {
      window.localStorage.setItem(part5ScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.part5Sessions ?? {})) {
      window.localStorage.setItem(part5SessionKey(id), JSON.stringify(session));
    }
    for (const [id, score] of Object.entries(progress.part6Scores ?? {})) {
      window.localStorage.setItem(part6ScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.part6Sessions ?? {})) {
      window.localStorage.setItem(part6SessionKey(id), JSON.stringify(session));
    }
    for (const [id, score] of Object.entries(progress.part7Scores ?? {})) {
      window.localStorage.setItem(part7ScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.part7Sessions ?? {})) {
      window.localStorage.setItem(part7SessionKey(id), JSON.stringify(session));
    }
    for (const [id, score] of Object.entries(progress.part8Scores ?? {})) {
      window.localStorage.setItem(part8ScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.part8Sessions ?? {})) {
      window.localStorage.setItem(part8SessionKey(id), JSON.stringify(session));
    }
    for (const [id, score] of Object.entries(progress.part9Scores ?? {})) {
      window.localStorage.setItem(part9ScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.part9Sessions ?? {})) {
      window.localStorage.setItem(part9SessionKey(id), JSON.stringify(session));
    }
    for (const [id, score] of Object.entries(progress.part10Scores ?? {})) {
      window.localStorage.setItem(part10ScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.part10Sessions ?? {})) {
      window.localStorage.setItem(part10SessionKey(id), JSON.stringify(session));
    }
    for (const [id, score] of Object.entries(progress.part11Scores ?? {})) {
      window.localStorage.setItem(part11ScoreKey(id), String(score));
    }
    for (const [id, session] of Object.entries(progress.part11Sessions ?? {})) {
      window.localStorage.setItem(part11SessionKey(id), JSON.stringify(session));
    }
    window.localStorage.setItem(LEARNING_STATS_KEY, JSON.stringify(progress.stats));
    publish();
  },
};
