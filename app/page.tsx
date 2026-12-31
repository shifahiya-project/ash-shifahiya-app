"use client";

import { part4SessionNeedsRestart } from "../content/part4/revision";
import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { lessonSummaries } from "../content/manifest";
import { hasListening, listeningHref, listeningCatalog } from "./listening-catalog";
import { ResumeAudio } from "./resume-audio";
import { ThemePicker } from "./theme-picker";
import { dueListeningReviews, listeningReviewKey, resolveListeningReview, nextListeningReviewDate,
  normalizeListeningReviews, subscribeListeningDay, listeningDaySnapshot, listeningDayServerSnapshot } from "./listening-review";
import { READING_SOURCE, readingByLesson } from "../content/reading-manifest";
import { loadLessons } from "../content/lessons";
import { loadReading } from "../content/reading";
import { examSummaries, loadExam } from "../content/exams";
import { part2Summaries } from "../content/part2/manifest";
import { loadPart2Lesson, loadPart2Lessons } from "../content/part2/lessons";
import { BLANK, part2Questions } from "../content/part2/questions";
import { part2VocabularyQuestions } from "../content/part2/vocabulary-questions";
import { upgradePart2Session } from "./part2-session";
import { nextPart2WordStep, part2WordPlan } from "./part2-word-plan";
import { part2ResultFor, part2ResultLabel } from "./part2-results";
import { part2CardId, part2LessonIdsInCards, unlockedPart2Ids } from "./part2-access";
import { part3Summaries } from "../content/part3/manifest";
import { loadPart3Lesson, loadPart3Lessons } from "../content/part3/lessons";
import { isPart3Open, part3CardId, part3LessonIdsInCards, unlockedPart3Ids } from "./part3-access";
import { activeTextWordIndexes, textCourseSessionWordIndexes } from "./part3-vocabulary";
import { part4Summaries } from "../content/part4/manifest";
import { loadPart4Lesson, loadPart4Lessons, loadPart4WordsMetBefore } from "../content/part4/lessons";
import { isPart4Open, part4CardId, part4LessonIdsInCards, unlockedPart4Ids } from "./part4-access";
import { getPart4Progress, normalizePart4Revisions } from "./part4-revision";
import { hasPriorPart5Access } from "./part4-history";
import { part5Summaries } from "../content/part5/manifest";
import { loadPart5Lesson, loadPart5Lessons, loadPart5WordsMetBefore } from "../content/part5/lessons";
import { isPart5Open, part5CardId, part5LessonIdsInCards, unlockedPart5Ids } from "./part5-access";
import { part6Summaries } from "../content/part6/manifest";
import { loadPart6Lesson, loadPart6Lessons, loadPart6WordsMetBefore } from "../content/part6/lessons";
import { isPart6Open, part6CardId, part6LessonIdsInCards, unlockedPart6Ids } from "./part6-access";
import { part7Summaries } from "../content/part7/manifest";
import { loadPart7Lesson, loadPart7Lessons, loadPart7WordsMetBefore } from "../content/part7/lessons";
import { isPart7Open, part7CardId, part7LessonIdsInCards, unlockedPart7Ids } from "./part7-access";
import { part8Summaries } from "../content/part8/manifest";
import { loadPart8Lesson, loadPart8Lessons, loadPart8WordsMetBefore } from "../content/part8/lessons";
import { isPart8Open, part8CardId, part8LessonIdsInCards, unlockedPart8Ids } from "./part8-access";
import { part9Summaries } from "../content/part9/manifest";
import { loadPart9Lesson, loadPart9Lessons, loadPart9WordsMetBefore } from "../content/part9/lessons";
import { isPart9Open, part9CardId, part9LessonIdsInCards, unlockedPart9Ids } from "./part9-access";
import { part10Summaries } from "../content/part10/manifest";
import { part11Summaries } from "../content/part11/manifest";
import { loadPart10Lesson, loadPart10Lessons, loadPart10WordsMetBefore } from "../content/part10/lessons";
import { loadPart11Lesson, loadPart11Lessons, loadPart11WordsMetBefore } from "../content/part11/lessons";
import { isPart10Open, part10CardId, part10LessonIdsInCards, unlockedPart10Ids } from "./part10-access";
import { isPart11Open, part11CardId, part11LessonIdsInCards, unlockedPart11Ids } from "./part11-access";
import { textCourseQuestions } from "../content/text-course-questions";
import { textCourseDividerKey } from "./text-course-access";
// Only the schedule and the store, never a topic's content: the memorisation
// part lives on its own route, and the course page needs one number from it.
import { dueCardCount } from "./topic-schedule";
import { topicStore } from "./topic-store";
import { plural } from "../content/questions";
import type {
  Exam,
  Lesson,
  Part2Lesson,
  ReadingSection,
  TextCourseLesson,
  TextCourseWord,
} from "../content/types";
import { cardPhaseProgress } from "./lesson-progress";
import { homeLessonWindow } from "./home-lesson-window";
import { learningPathProgress, nextLearningStep, type LearningCourse } from "./learning-path";
import { normalizeListeningProgress } from "./listening-progress";
import { listeningTimeSeconds, normalizeListeningTime } from "./listening-time";
import { nextPopulatedDeck } from "./lesson-navigation";
import {
  examPassMark,
  examReadiness,
  grammarPassMark,
  isExamPassed,
  isLessonComplete,
  unlockedLessonIds,
} from "./lesson-access";
import { lessonParts, partIndexFor } from "../content/lesson-parts";
import { questionsForSavedSession } from "../content/session-questions";
import { preAuditDeckCounts, preAuditQuestionCounts } from "../content/pre-audit-question-counts";
import {
  GRAMMAR_ENABLED,
  hasVisibleReading,
  visibleDueReadings,
  visibleExamQuestions,
  visibleExamSummary,
  visiblePartCount,
  visibleParts,
} from "./features.ts";
import {
  EMPTY_STATS,
  progressStore,
  type CardProgress,
  type Progress,
  type Part2Session,
  type ReadingCourseSession,
  type SavedSession,
} from "./progress-store";
import { dueReadingIds, nextReadingProgress, readingDate as localDate } from "./reading-review";
import { signInWithGoogle, signOut, startSync, syncStore } from "./sync";
import { dueWordCards, firstWordStudy, isHolidayWordReview } from "./word-review";

type ReviewCard = {
  id: string;
  lessonId: number;
  prompt: string;
  answer: string;
  promptLang: "ar" | "ru";
  answerLang: "ar" | "ru";
};

const REVIEW_INTERVALS = [0, 1, 3, 7, 14, 30];

/** Flush and stop the adopted recording before React removes its iframe. */
function attachLessonPlayer(host: HTMLDivElement | null) {
  if (!host) return;
  return () => { host.dispatchEvent(new Event("lesson-player-dispose")); };
}
const WORD_ACHIEVEMENTS = [100, 250, 500, 1000, 2500, 5000, 7500, 10000];
const DAY_ACHIEVEMENTS = [7, 14, 30, 50, 100, 150, 250, 365];

/** Google's mark, inline so the sign-in button pulls in no outside asset. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.2-.4-4.7H24v8.9h11.8c-.5 2.8-2 5.1-4.4 6.7v5.5h7.1c4.1-3.8 6.6-9.4 6.6-16.4z" />
      <path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.6-3.9-12.3-9.1H4.4v5.7C8 41.1 15.4 46 24 46z" />
      <path fill="#FBBC05" d="M11.7 28.2c-.4-1.3-.7-2.7-.7-4.2s.3-2.9.7-4.2v-5.7H4.4A22 22 0 0 0 2 24c0 3.6.9 6.9 2.4 9.9l7.3-5.7z" />
      <path fill="#EA4335" d="M24 10.7c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C34.9 4.1 29.9 2 24 2 15.4 2 8 6.9 4.4 14.1l7.3 5.7c1.7-5.2 6.6-9.1 12.3-9.1z" />
    </svg>
  );
}

function streaks(activeDates: string[]) {
  const dates = [...new Set(activeDates)].sort();
  let longest = 0;
  let run = 0;
  let previous = "";
  for (const date of dates) {
    const consecutive = previous &&
      (new Date(`${date}T12:00:00Z`).getTime() - new Date(`${previous}T12:00:00Z`).getTime()) / 86400000 === 1;
    run = consecutive ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }

  const today = localDate();
  const yesterday = localDate(-1);
  if (!dates.length || (dates.at(-1) !== today && dates.at(-1) !== yesterday)) {
    return { current: 0, longest };
  }
  let current = 1;
  for (let index = dates.length - 1; index > 0; index -= 1) {
    const difference =
      (new Date(`${dates[index]}T12:00:00Z`).getTime() - new Date(`${dates[index - 1]}T12:00:00Z`).getTime()) / 86400000;
    if (difference !== 1) break;
    current += 1;
  }
  return { current, longest };
}

function formatStudyTime(totalSeconds: number) {
  if (totalSeconds < 60) return "< 1 мин";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return hours ? `${hours} ч ${minutes} мин` : `${minutes} мин`;
}

function wordCardId(lessonId: number, deckIndex: number, wordIndex: number, direction: "ar-ru" | "ru-ar") {
  return `lesson-${lessonId}-deck-${deckIndex}-word-${wordIndex}-${direction}`;
}

function reviewCardsOf(lesson: Lesson): ReviewCard[] {
  return lesson.decks.flatMap((deck, deckIndex) =>
    deck.words.flatMap((word, wordIndex) => [
      {
        id: wordCardId(lesson.id, deckIndex, wordIndex, "ar-ru"),
        lessonId: lesson.id,
        prompt: word.arabic,
        answer: word.russian,
        promptLang: "ar" as const,
        answerLang: "ru" as const,
      },
      {
        id: wordCardId(lesson.id, deckIndex, wordIndex, "ru-ar"),
        lessonId: lesson.id,
        prompt: word.russian,
        answer: word.arabic,
        promptLang: "ru" as const,
        answerLang: "ar" as const,
      },
    ]),
  );
}

/**
 * The second course teaches single words with the sentence they live in, so a
 * card shows the word and keeps that sentence as its example.
 */
function part2ReviewCardsOf(lesson: Part2Lesson): ReviewCard[] {
  return lesson.words.flatMap((word, index) => [
    {
      id: part2CardId(lesson.id, word.reviewIndex ?? index, "ar-ru"),
      lessonId: lesson.id,
      prompt: word.arabic,
      answer: word.russian,
      promptLang: "ar" as const,
      answerLang: "ru" as const,
    },
    {
      id: part2CardId(lesson.id, word.reviewIndex ?? index, "ru-ar"),
      lessonId: lesson.id,
      prompt: word.russian,
      answer: word.arabic,
      promptLang: "ru" as const,
      answerLang: "ar" as const,
    },
  ]);
}

/**
 * A text course teaches a word by itself — neither book's glossary carries
 * example sentences — so its card is the word and its meaning, nothing else.
 */
function textCourseReviewCardsOf(
  lesson: TextCourseLesson,
  cardId: (lessonId: number, index: number, direction: "ar-ru" | "ru-ar") => string,
): ReviewCard[] {
  return activeTextWordIndexes(lesson).flatMap((index) => {
    const word = lesson.words[index];
    return [
      {
        id: cardId(word.reviewLessonId ?? lesson.id, word.reviewIndex ?? index, "ar-ru"),
        lessonId: lesson.id,
        prompt: word.arabic,
        answer: word.russian,
        promptLang: "ar" as const,
        answerLang: "ru" as const,
      },
      {
        id: cardId(word.reviewLessonId ?? lesson.id, word.reviewIndex ?? index, "ru-ar"),
        lessonId: lesson.id,
        prompt: word.russian,
        answer: word.arabic,
        promptLang: "ru" as const,
        answerLang: "ar" as const,
      },
    ];
  });
}

/** The courses that teach a scholarly book: its glossary, then its text. */
type TextCourseId = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

/**
 * Every course from the third on is one of them. A predicate rather than a
 * comparison, so that the tab it belongs to narrows to a course the screens
 * below actually know.
 */
const isTextCourse = (course: number): course is TextCourseId => course >= 3;

/**
 * All the text courses differ in. A lesson runs identically in every one of
 * them — the new words, one question on each, then the text read whole — so one
 * set of screens serves them all, and what is looked up here is the data, the
 * card addresses and the rows of the store.
 */
const TEXT_COURSES = {
  3: {
    label: "Часть 3",
    summaries: part3Summaries,
    loadLesson: loadPart3Lesson,
    cardId: part3CardId,
    /** Only the fourth course has lessons short enough to need them. */
    wordsMetBefore: async (): Promise<TextCourseWord[]> => [],
    saveSession: progressStore.savePart3Session,
    finishLesson: progressStore.finishPart3Lesson,
  },
  4: {
    label: "Часть 4",
    summaries: part4Summaries,
    loadLesson: loadPart4Lesson,
    cardId: part4CardId,
    wordsMetBefore: loadPart4WordsMetBefore,
    saveSession: progressStore.savePart4Session,
    finishLesson: progressStore.finishPart4Lesson,
  },
  5: {
    label: "Часть 5",
    summaries: part5Summaries,
    loadLesson: loadPart5Lesson,
    cardId: part5CardId,
    wordsMetBefore: loadPart5WordsMetBefore,
    saveSession: progressStore.savePart5Session,
    finishLesson: progressStore.finishPart5Lesson,
  },
  6: {
    label: "Часть 6",
    summaries: part6Summaries,
    loadLesson: loadPart6Lesson,
    cardId: part6CardId,
    wordsMetBefore: loadPart6WordsMetBefore,
    saveSession: progressStore.savePart6Session,
    finishLesson: progressStore.finishPart6Lesson,
  },
  7: {
    label: "Часть 7",
    summaries: part7Summaries,
    loadLesson: loadPart7Lesson,
    cardId: part7CardId,
    wordsMetBefore: loadPart7WordsMetBefore,
    saveSession: progressStore.savePart7Session,
    finishLesson: progressStore.finishPart7Lesson,
  },
  8: {
    label: "Часть 8",
    summaries: part8Summaries,
    loadLesson: loadPart8Lesson,
    cardId: part8CardId,
    wordsMetBefore: loadPart8WordsMetBefore,
    saveSession: progressStore.savePart8Session,
    finishLesson: progressStore.finishPart8Lesson,
  },
  9: {
    label: "Часть 9",
    summaries: part9Summaries,
    loadLesson: loadPart9Lesson,
    cardId: part9CardId,
    wordsMetBefore: loadPart9WordsMetBefore,
    saveSession: progressStore.savePart9Session,
    finishLesson: progressStore.finishPart9Lesson,
  },
  10: {
    label: "Часть 10",
    summaries: part10Summaries,
    loadLesson: loadPart10Lesson,
    cardId: part10CardId,
    wordsMetBefore: loadPart10WordsMetBefore,
    saveSession: progressStore.savePart10Session,
    finishLesson: progressStore.finishPart10Lesson,
  },
  11: {
    label: "Часть 11",
    summaries: part11Summaries,
    loadLesson: loadPart11Lesson,
    cardId: part11CardId,
    wordsMetBefore: loadPart11WordsMetBefore,
    saveSession: progressStore.savePart11Session,
    finishLesson: progressStore.finishPart11Lesson,
  },
} as const;

/**
 * What each text course waits for. Every one of them opens on the course before
 * it finished whole: there is no paper between them, only the reading that
 * makes the next book readable.
 */
const TEXT_COURSE_GATES: Record<TextCourseId, { title: string; explains: string }> = {
  3: {
    title: "Третья часть открывается по второй",
    explains:
      "Пройдите все уроки второй части — и книга по акыде станет доступна. " +
      "Научный текст читают после того, как рассказы читаются свободно.",
  },
  4: {
    title: "Четвёртая часть открывается по третьей",
    explains:
      "Пройдите все уроки третьей части — и книга по фикху станет доступна. " +
      "Разбор правовых вопросов читают после того, как читается научный текст.",
  },
  5: {
    title: "Пятая часть открывается по четвёртой",
    explains:
      "Пройдите все уроки четвёртой части — и грамматика станет доступна. " +
      "Сарф и нахв не учат языку заново, а называют то, что вы уже читаете.",
  },
  6: {
    title: "Шестая часть открывается по пятой",
    explains:
      "Пройдите все уроки пятой части — и балага станет доступна. " +
      "Риторику читают после грамматики: она взвешивает фразу, которую та уже сделала правильной.",
  },
  7: {
    title: "Седьмая часть открывается по шестой",
    explains:
      "Пройдите все уроки шестой части — и логика станет доступна. " +
      "Мантик взвешивает не фразу, а довод: этому учатся, когда доводы уже читаются.",
  },
  8: {
    title: "Восьмая часть открывается по седьмой",
    explains:
      "Пройдите все уроки седьмой части — и хадисоведение станет доступно. " +
      "Мусталах взвешивает не довод, а цепочку, по которой сообщение дошло.",
  },
  9: {
    title: "Девятая часть открывается по восьмой",
    explains:
      "Пройдите все уроки восьмой части — и усуль аль-фикх станет доступен. " +
      "Он спрашивает, откуда берётся решение, и опирается сразу на всё прочитанное.",
  },
  10: {
    title: "Десятая часть открывается по девятой",
    explains:
      "Пройдите все уроки девятой части — и «Сорок хадисов» станут доступны. " +
      "Это тот самый матн, о котором говорили науки предыдущих частей.",
  },
  11: {
    title: "Одиннадцатая часть открывается по десятой",
    explains:
      "Пройдите все уроки «Арбаина» — и тафсир ан-Насафи станет доступен. " +
      "Здесь читают избранные суры и аяты с комментарием; огласовки сохранены как в книге.",
  },
};

/** Lesson ids the learner has any card progress in, read off the stored keys. */
function lessonIdsInProgress(progress: Record<string, CardProgress>) {
  const ids = new Set<number>();
  for (const id of Object.keys(progress)) {
    const match = id.match(/^lesson-(\d+)-deck-/);
    if (match) ids.add(Number(match[1]));
  }
  return [...ids];
}

const MASTERED_BOX = REVIEW_INTERVALS.length - 1;

function nextCardProgress(previous: CardProgress | undefined, remembered: boolean, now = new Date()): CardProgress {
  const box = remembered ? Math.min((previous?.box ?? 0) + 1, MASTERED_BOX) : 0;
  return {
    ...previous,
    box,
    nextReview: localDate(REVIEW_INTERVALS[box], now),
    lastReviewed: localDate(0, now),
    correct: (previous?.correct ?? 0) + (remembered ? 1 : 0),
    wrong: (previous?.wrong ?? 0) + (remembered ? 0 : 1),
  };
}

/**
 * Puts a card straight into the last box. Pronouns and the like are known on
 * sight, and walking them up the boxes one review at a time is time the
 * learner would rather spend on forms they actually forget.
 */
function masteredCardProgress(previous: CardProgress | undefined): CardProgress {
  return {
    ...previous,
    box: MASTERED_BOX,
    nextReview: localDate(REVIEW_INTERVALS[MASTERED_BOX]),
    lastReviewed: localDate(),
    correct: (previous?.correct ?? 0) + 1,
    wrong: previous?.wrong ?? 0,
  };
}

function studyWord(forwardId: string, reverseId: string, remembered: boolean) {
  const now = new Date();
  const today = localDate(0, now);
  progressStore.updateCards((items) => {
    const forward = items[forwardId];
    const reverse = items[reverseId];
    const studiedOn = forward ? firstWordStudy(forward, reverse) : today;
    return {
      ...items,
      [forwardId]: {
        ...nextCardProgress(forward, remembered, now),
        ...(studiedOn ? { studiedOn } : {}),
      },
      [reverseId]: reverse ?? { box: 0, nextReview: today, lastReviewed: "", correct: 0, wrong: 0 },
    };
  });
}

/** Both halves of a word: the card asked in Arabic and the one asked in Russian. */
function bothDirections(cardId: string) {
  const word = cardId.replace(/-(ar-ru|ru-ar)$/, "");
  return [`${word}-ar-ru`, `${word}-ru-ar`];
}

function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ar-SA";
  const arabicVoice = window.speechSynthesis
    .getVoices()
    .find((voice) => voice.lang.toLowerCase().startsWith("ar"));
  if (arabicVoice) utterance.voice = arabicVoice;
  utterance.rate = 0.62;
  utterance.pitch = 0.9;
  utterance.volume = 0.88;
  window.speechSynthesis.speak(utterance);
}

/**
 * Which way a question prompt is laid out. A prompt that carries Russian text —
 * «Исправьте: …» before an Arabic sentence — must run left to right even though
 * it asks about Arabic: laid out right to left, the Russian half and its colon
 * jump to the wrong side and cut into the sentence.
 */
function promptDirection(text: string, lang: "ar" | "ru") {
  return lang === "ar" && !/[\u0400-\u04FF]/.test(text) ? "rtl" : "ltr";
}

function shuffle<T>(items: T[]) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

function HomeDisclosure({ label, detail, open, controls, onToggle, children }: {
  label: string;
  detail: string;
  open: boolean;
  controls: string;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="home-disclosure">
      <button className="home-disclosure-toggle" aria-label={`${open ? "Скрыть" : "Показать"} ${label.toLowerCase()}`} aria-expanded={open} aria-controls={controls} onClick={onToggle}>
        <span><strong>{label}</strong><small>{detail}</small></span>
        <span className="disclosure-mark" aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      <div id={controls} className="home-disclosure-content" hidden={!open}>{children}</div>
    </section>
  );
}

function HomeShortcut({ label, detail, href, badge }: {
  label: string;
  detail: string;
  href: string;
  badge?: number;
}) {
  return (
    <section className="home-disclosure">
      <a className="home-disclosure-toggle" href={href}>
        <span><strong>{label}</strong><small>{detail}</small></span>
        <span className="home-shortcut-indicator">
          {!!badge && <span className="topic-badge" aria-label={`${badge} на повторение`}>{badge}</span>}
          <span className="disclosure-mark" aria-hidden="true">→</span>
        </span>
      </a>
    </section>
  );
}

const COURSE_NAMES = {
  1: "Шифахия", 2: "Чтение", 3: "Акыда", 4: "Фикх", 5: "Грамматика",
  6: "Балага", 7: "Логика", 8: "Хадис", 9: "Усуль", 10: "Арбаин", 11: "Тафсир",
};

function isCourseLessonComplete(item: (typeof lessonSummaries)[number], progress: Progress) {
  return isLessonComplete(item, progress) &&
    (!hasListening(item.id) || progress.listening[item.id]?.completed === true);
}

function isPart2CourseLessonComplete(item: (typeof part2Summaries)[number], progress: Progress) {
  return progress.part2Scores[item.id] !== undefined &&
    (!hasListening(item.id, 2) || isLaterListeningComplete(item.id, 2, progress));
}

function isLaterListeningComplete(id: number, course: number, progress: Progress) {
  return resolveListeningReview(progress.listeningReviews[listeningReviewKey(course, id)],
    course === 2 ? progress.part2Listening[id] : undefined)?.active === true;
}

const subscribeInitialCourse = () => () => {};
const initialCourse = (): 1 | 2 | TextCourseId => {
  const id = Number(new URLSearchParams(window.location.search).get("course"));
  return Number.isInteger(id) && id >= 2 && id <= 11 ? id as 2 | TextCourseId : 1;
};
const initialServerCourse = () => 1 as const;

export default function Home() {
  const [screen, setView] = useState<
    | "home" | "learn" | "practice" | "grammar" | "reading" | "review" | "result"
    | "exam" | "exam-result"
    | "p2-learn" | "p2-vocabulary" | "p2-practice" | "p2-reading" | "p2-listening" | "p2-result"
    // The third and fourth courses run a lesson the same way, so one set of
    // screens serves both and the course itself is held beside them.
    | "text-learn" | "text-practice" | "text-reading" | "text-result"
  >("home");
  const [lessonId, setLessonId] = useState(1);
  const [partIndex, setPartIndex] = useState(0);
  const [deckIndex, setDeckIndex] = useState(0);
  const [round, setRound] = useState(1);
  const [cardIndex, setCardIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [sessionQuestionCount, setSessionQuestionCount] = useState<number | undefined>();
  const [sessionDeckCount, setSessionDeckCount] = useState<number | undefined>();
  const [ruleIndex, setRuleIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedCorrect, setSelectedCorrect] = useState<boolean | undefined>();
  const [score, setScore] = useState(0);
  const [grammarScore, setGrammarScore] = useState(0);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [reviewQueue, setReviewQueue] = useState<ReviewCard[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewDay, setReviewDay] = useState("");
  const [revealedReviewId, setRevealedReviewId] = useState<string>();
  const [backupMessage, setBackupMessage] = useState("");
  const [openLessons, setOpenLessons] = useState<Record<number, Lesson>>({});
  const [openPart2, setOpenPart2] = useState<Record<number, Part2Lesson>>({});
  const [openPart3, setOpenPart3] = useState<Record<number, TextCourseLesson>>({});
  const [openPart4, setOpenPart4] = useState<Record<number, TextCourseLesson>>({});
  const [openPart5, setOpenPart5] = useState<Record<number, TextCourseLesson>>({});
  const [openPart6, setOpenPart6] = useState<Record<number, TextCourseLesson>>({});
  const [openPart7, setOpenPart7] = useState<Record<number, TextCourseLesson>>({});
  const [openPart8, setOpenPart8] = useState<Record<number, TextCourseLesson>>({});
  const [openPart9, setOpenPart9] = useState<Record<number, TextCourseLesson>>({});
  const [openPart10, setOpenPart10] = useState<Record<number, TextCourseLesson>>({});
  const [openPart11, setOpenPart11] = useState<Record<number, TextCourseLesson>>({});
  const [reading, setReading] = useState<ReadingSection | null>(null);
  const [openLines, setOpenLines] = useState<string[]>([]);
  const linkedCourse = useSyncExternalStore(subscribeInitialCourse, initialCourse, initialServerCourse);
  const [selectedCourse, setCourse] = useState<1 | 2 | TextCourseId | undefined>();
  const course = selectedCourse ?? linkedCourse;
  const [showMainMenu, setShowMainMenu] = useState(false);
  const mainMenu = useRef<HTMLElement>(null);
  const mainMenuToggle = useRef<HTMLButtonElement>(null);
  const lessonListeningFrame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const returnFromListening = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== lessonListeningFrame.current?.contentWindow
        || event.data?.type !== "shifahiya:return-to-course") return;
      setCourse(2);
      setView("home");
      window.requestAnimationFrame(() => window.scrollTo({ top: 0 }));
    };
    window.addEventListener("message", returnFromListening);
    return () => window.removeEventListener("message", returnFromListening);
  }, []);
  const closeMainMenu = useCallback(() => {
    if (mainMenu.current?.matches(":popover-open")) {
      mainMenu.current.hidePopover();
      mainMenuToggle.current?.focus({ preventScroll: true });
    }
  }, []);
  const [showCourseParts, setShowCourseParts] = useState(false);
  const courseHeading = useRef<HTMLElement>(null);
  const [expandedCourse, setExpandedCourse] = useState<1 | 2 | TextCourseId | null>(null);
  const [showAchievements, setShowAchievements] = useState(false);
  const [showPersonalProgress, setShowPersonalProgress] = useState(false);
  const [showLessons, setShowLessons] = useState(false);
  const showAllLessons = expandedCourse === course;
  function toggleLessons() {
    setShowCourseParts(false);
    if (!showLessons) setExpandedCourse(null);
    setShowLessons((value) => !value);
  }
  function chooseCourse(id: 1 | 2 | TextCourseId) {
    setCourse(id);
    setShowLessons(true);
    setExpandedCourse(null);
    setShowCourseParts(false);
    window.requestAnimationFrame(() => {
      courseHeading.current?.focus({ preventScroll: true });
      courseHeading.current?.scrollIntoView({ block: "start" });
    });
  }
  const [p2Round, setP2Round] = useState<1 | 2>(1);
  const [p2PlanIndex, setP2PlanIndex] = useState(0);
  const [p2PlanCredit, setP2PlanCredit] = useState<Part2Session["wordPlanCredit"]>();
  const [p2VocabularyScore, setP2VocabularyScore] = useState(0);
  const [p2ContextIndex, setP2ContextIndex] = useState(0);
  const [part2, setPart2] = useState<Part2Lesson | null>(null);
  /** Which text course is on screen, and the lesson of it that is open. */
  const [textCourseId, setTextCourseId] = useState<TextCourseId>(3);
  const [textLesson, setTextLesson] = useState<TextCourseLesson | null>(null);
  const [textWordIndexes, setTextWordIndexes] = useState<number[]>([]);
  /**
   * Words already met, for a lesson too short to fill three options out of its
   * own glossary. Empty for every other lesson, which is nearly all of them.
   */
  const [textMet, setTextMet] = useState<TextCourseWord[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [stepScore, setStepScore] = useState(0);
  const [stepMistakes, setStepMistakes] = useState<string[]>([]);
  const [stepOpen, setStepOpen] = useState<string[]>([]);
  const [exam, setExam] = useState<Exam | null>(null);
  const [examOrder, setExamOrder] = useState<number[]>([]);
  const [examIndex, setExamIndex] = useState(0);
  const [examScore, setExamScore] = useState(0);
  const [examMistakes, setExamMistakes] = useState<string[]>([]);
  const importInput = useRef<HTMLInputElement>(null);

  const stored = useSyncExternalStore(
    progressStore.subscribe,
    progressStore.getSnapshot,
    progressStore.getServerSnapshot,
  );
  const savedScores = stored.scores;
  const savedScoreTotals = stored.scoreTotals;
  const savedGrammarScores = stored.grammarScores;
  const savedSessions = stored.sessions;
  const cardProgress = stored.cards;
  const learningStats = stored.stats;
  const listeningSeconds = listeningTimeSeconds(stored.listeningTime);
  // All daily queues must refresh together when a tab stays open overnight.
  const clientDay = useSyncExternalStore(subscribeListeningDay, listeningDaySnapshot, listeningDayServerSnapshot);
  const today = clientDay || localDate();
  const audioReviewQueue = dueListeningReviews(listeningCatalog, stored.listeningReviews, stored.part2Listening, today);
  const studiedAudio = listeningCatalog.filter((entry) => (entry.courseId ?? 1) >= 2).flatMap((entry) => {
    const record = resolveListeningReview(stored.listeningReviews[listeningReviewKey(entry.courseId ?? 1, entry.lessonId)],
      entry.courseId === 2 ? stored.part2Listening[entry.lessonId] : undefined);
    return record?.active ? [record] : [];
  });
  const audioReviewDates = studiedAudio.flatMap((record) => {
    const date = nextListeningReviewDate(record);
    return date ? [date] : [];
  }).sort();
  const nextAudioReview = audioReviewDates[0];
  const audioReviewHref = audioReviewQueue[0]
    ? `${listeningHref(audioReviewQueue[0].lessonId, audioReviewQueue[0].courseId)}&review=1` : undefined;

  const sync = useSyncExternalStore(syncStore.subscribe, syncStore.getSnapshot, syncStore.getServerSnapshot);

  // How many questions of the memorised topics are due today — the reminder on
  // the link below, and the only thing the course knows about that part.
  const topicCards = useSyncExternalStore(
    topicStore.subscribe,
    topicStore.getSnapshot,
    topicStore.getServerSnapshot,
  );
  const topicsDue = dueCardCount(topicCards.cards, today);

  const loadedLesson = openLessons[lessonId];
  const lesson = useMemo(() => loadedLesson
    ? questionsForSavedSession(loadedLesson, sessionQuestionCount, sessionDeckCount)
    : undefined, [loadedLesson, sessionQuestionCount, sessionDeckCount]);
  const parts = useMemo(() => (lesson ? visibleParts(lessonParts(lesson)) : []), [lesson]);
  const part = parts[partIndex] ?? parts[0];
  const deck = lesson?.decks[deckIndex];
  const words = deck?.words ?? [];
  const currentWord = words[cardIndex];
  // The grammar part drills its own authored questions, not the lesson's.
  const grammarPart = part?.kind === "grammar";
  const activeQuestions = (grammarPart ? lesson?.grammar?.questions : lesson?.questions) ?? [];
  const currentQuestion = activeQuestions[questionIndex];
  const currentRule = lesson?.grammar?.rules[ruleIndex];

  const mergeLessons = useCallback((loaded: Lesson[]) => {
    setOpenLessons((items) => ({
      ...items,
      ...Object.fromEntries(loaded.map((item) => [item.id, item])),
    }));
  }, []);

  /** Pulls lessons into memory, hands them to the render, and returns them. */
  const openLessonsById = useCallback(
    async (ids: number[]) => {
      const wanted = ids.filter(Boolean);
      if (!wanted.length) return [];
      const loaded = await loadLessons(wanted);
      mergeLessons(loaded);
      return loaded;
    },
    [mergeLessons],
  );

  // Only lessons the learner has actually touched are in memory, so the review
  // queue is built from those rather than from the whole course.
  const reviewCatalog = useMemo(
    () => [
      ...Object.values(openLessons).flatMap(reviewCardsOf),
      ...Object.values(openPart2).flatMap(part2ReviewCardsOf),
      ...Object.values(openPart3).flatMap((item) => textCourseReviewCardsOf(item, part3CardId)),
      ...Object.values(openPart4).flatMap((item) => textCourseReviewCardsOf(item, part4CardId)),
      ...Object.values(openPart5).flatMap((item) => textCourseReviewCardsOf(item, part5CardId)),
      ...Object.values(openPart6).flatMap((item) => textCourseReviewCardsOf(item, part6CardId)),
      ...Object.values(openPart7).flatMap((item) => textCourseReviewCardsOf(item, part7CardId)),
      ...Object.values(openPart8).flatMap((item) => textCourseReviewCardsOf(item, part8CardId)),
      ...Object.values(openPart9).flatMap((item) => textCourseReviewCardsOf(item, part9CardId)),
      ...Object.values(openPart10).flatMap((item) => textCourseReviewCardsOf(item, part10CardId)),
      ...Object.values(openPart11).flatMap((item) => textCourseReviewCardsOf(item, part11CardId)),
    ],
    [openLessons, openPart2, openPart3, openPart4, openPart5, openPart6, openPart7, openPart8, openPart9, openPart10, openPart11],
  );
  const holidayReview = isHolidayWordReview(clientDay);
  const dueCards = useMemo(() => dueWordCards(reviewCatalog, cardProgress, today), [reviewCatalog, cardProgress, today]);
  // Another tab can finish a holiday card while this session is open.
  const activeReviewIndex = holidayReview && screen === "review"
    ? reviewQueue.findIndex((card, index) => index >= reviewIndex && cardProgress[card.id]?.holidayReviewedOn !== today)
    : reviewIndex;
  const currentReviewCard = reviewQueue[activeReviewIndex];
  const reviewRevealed = currentReviewCard !== undefined && currentReviewCard.id === revealedReviewId;
  const holidayDayChanged = reviewDay !== today && (holidayReview || isHolidayWordReview(reviewDay));
  const view = screen === "review" && (!currentReviewCard || holidayDayChanged) ? "home" : screen;
  const savedReadings = stored.readings;
  const savedExams = stored.exams;
  const examSession = stored.examSession;
  const examQuestion = exam?.questions[examOrder[examIndex]];
  const part2Scores = stored.part2Scores;
  const part2Sessions = stored.part2Sessions;
  const finalExam = examSummaries.find((item) => item.id === "final");
  const part2Ready = finalExam
    ? isExamPassed(visibleExamSummary(finalExam), savedExams[finalExam.id]?.best)
    : false;
  const unlockedPart2 = useMemo(
    () => unlockedPart2Ids(part2Summaries, stored, part2Ready),
    [stored, part2Ready],
  );
  const p2Words = part2?.words ?? [];
  const p2Plan = useMemo(() => part2WordPlan(part2?.words.length ?? 0), [part2]);
  const p2PlanStep = view === "p2-learn" || view === "p2-vocabulary" ? p2Plan[p2PlanIndex] : undefined;
  const p2NextPlanStep = p2Plan[nextPart2WordStep(p2Plan, p2PlanIndex + 1, p2PlanCredit)];
  const p2KnownWords = p2PlanStep?.blockEnd ?? p2Words.length;
  const p2Tasks = useMemo(() => (part2 ? part2Questions(part2) : []), [part2]);
  const p2VocabularyTasks = useMemo(() => (part2 ? part2VocabularyQuestions(part2, p2KnownWords) : []), [part2, p2KnownWords]);
  const p2ActiveTasks = view === "p2-vocabulary" ? p2VocabularyTasks : p2Tasks;
  const p2Word = p2Words[stepIndex];
  const p2Task = p2ActiveTasks[stepIndex];
  const part3Scores = stored.part3Scores;
  const part3Sessions = stored.part3Sessions;
  const part4Progress = useMemo(() => getPart4Progress(stored), [stored]);
  const part4Scores = part4Progress.scores;
  const part4Sessions = part4Progress.sessions;
  const part5Scores = stored.part5Scores;
  const part5Sessions = stored.part5Sessions;
  const part6Scores = stored.part6Scores;
  const part6Sessions = stored.part6Sessions;
  const part7Scores = stored.part7Scores;
  const part7Sessions = stored.part7Sessions;
  const part8Scores = stored.part8Scores;
  const part8Sessions = stored.part8Sessions;
  const part9Scores = stored.part9Scores;
  const part9Sessions = stored.part9Sessions;
  const part10Scores = stored.part10Scores;
  const part10Sessions = stored.part10Sessions;
  const part11Scores = stored.part11Scores;
  const part11Sessions = stored.part11Sessions;
  // The third course waits for the second one whole, not for a paper: a
  // treatise is what the hundred and five lessons of stories were reading for.
  const part3Ready = isPart3Open(part2Summaries, part2Scores);
  // And the fourth waits for the third on the same terms: a book of fiqh is
  // read once a scholarly page reads at all.
  const part4Ready = isPart4Open(part3Summaries, part3Scores);
  // And the fifth waits for the fourth: grammar names what has been read, so it
  // comes after the reading rather than before it.
  const part5Ready = isPart5Open(part4Summaries, part4Scores) || hasPriorPart5Access(stored);
  // And the sixth waits for the fifth — here it is also the classical order:
  // rhetoric weighs a sentence that grammar has already made correct.
  const part6Ready = isPart6Open(part5Summaries, part5Scores);
  // And the seventh waits for the sixth: logic weighs an argument rather than
  // a sentence, and the books before it are the arguments to weigh.
  const part7Ready = isPart7Open(part6Summaries, part6Scores);
  const part8Ready = isPart8Open(part7Summaries, part7Scores);
  const part9Ready = isPart9Open(part8Summaries, part8Scores);
  const part10Ready = isPart10Open(part9Summaries, part9Scores);
  const part11Ready = isPart11Open(part10Summaries, part10Scores);
  const unlockedPart3 = useMemo(
    () => unlockedPart3Ids(part3Summaries, stored, part3Ready),
    [stored, part3Ready],
  );
  const unlockedPart4 = useMemo(
    () => unlockedPart4Ids(part4Summaries, stored, part4Ready),
    [stored, part4Ready],
  );
  const unlockedPart5 = useMemo(
    () => unlockedPart5Ids(part5Summaries, stored, part5Ready),
    [stored, part5Ready],
  );
  const unlockedPart6 = useMemo(
    () => unlockedPart6Ids(part6Summaries, stored, part6Ready),
    [stored, part6Ready],
  );
  const unlockedPart10 = useMemo(
    () => unlockedPart10Ids(part10Summaries, stored, part10Ready),
    [stored, part10Ready],
  );
  const unlockedPart11 = useMemo(
    () => unlockedPart11Ids(part11Summaries, stored, part11Ready),
    [stored, part11Ready],
  );
  const unlockedPart9 = useMemo(
    () => unlockedPart9Ids(part9Summaries, stored, part9Ready),
    [stored, part9Ready],
  );
  const unlockedPart8 = useMemo(
    () => unlockedPart8Ids(part8Summaries, stored, part8Ready),
    [stored, part8Ready],
  );
  const unlockedPart7 = useMemo(
    () => unlockedPart7Ids(part7Summaries, stored, part7Ready),
    [stored, part7Ready],
  );
  /** Where each text course keeps the learner's place, by course number. */
  const textCourseProgress = useMemo(
    () => ({
      3: { scores: part3Scores, sessions: part3Sessions, unlocked: unlockedPart3, ready: part3Ready },
      4: { scores: part4Scores, sessions: part4Sessions, unlocked: unlockedPart4, ready: part4Ready },
      5: { scores: part5Scores, sessions: part5Sessions, unlocked: unlockedPart5, ready: part5Ready },
      6: { scores: part6Scores, sessions: part6Sessions, unlocked: unlockedPart6, ready: part6Ready },
      7: { scores: part7Scores, sessions: part7Sessions, unlocked: unlockedPart7, ready: part7Ready },
      8: { scores: part8Scores, sessions: part8Sessions, unlocked: unlockedPart8, ready: part8Ready },
      9: { scores: part9Scores, sessions: part9Sessions, unlocked: unlockedPart9, ready: part9Ready },
      10: { scores: part10Scores, sessions: part10Sessions, unlocked: unlockedPart10, ready: part10Ready },
      11: { scores: part11Scores, sessions: part11Sessions, unlocked: unlockedPart11, ready: part11Ready },
    }),
    [
      part3Scores, part3Sessions, unlockedPart3, part3Ready,
      part4Scores, part4Sessions, unlockedPart4, part4Ready,
      part5Scores, part5Sessions, unlockedPart5, part5Ready,
      part6Scores, part6Sessions, unlockedPart6, part6Ready,
      part7Scores, part7Sessions, unlockedPart7, part7Ready,
      part8Scores, part8Sessions, unlockedPart8, part8Ready,
      part9Scores, part9Sessions, unlockedPart9, part9Ready,
      part10Scores, part10Sessions, unlockedPart10, part10Ready,
      part11Scores, part11Sessions, unlockedPart11, part11Ready,
    ],
  );
  /** The text course on screen: its data, and the learner's place in it. */
  const textCourse = useMemo(
    () => ({ ...TEXT_COURSES[textCourseId], id: textCourseId, ...textCourseProgress[textCourseId] }),
    [textCourseId, textCourseProgress],
  );
  const textWords = useMemo(
    () => textLesson ? textWordIndexes.map((index) => textLesson.words[index]) : [],
    [textLesson, textWordIndexes],
  );
  const textTasks = useMemo(
    () => (textLesson ? textCourseQuestions({ ...textLesson, words: textWords }, textMet) : []),
    [textLesson, textWords, textMet],
  );
  const textWord = textWords[stepIndex];
  const textTask = textTasks[stepIndex];
  const textReviewWordCount = textWords.filter((word) => !word.retired).length;
  // The texts are read on their own schedule, so today's reading is counted
  // apart from the cards and shown as its own line on the home screen.
  const dueReadings = useMemo(
    () => visibleDueReadings(dueReadingIds(savedReadings, today)),
    [savedReadings, today],
  );
  const learnedCards = useMemo(
    () => Object.values(cardProgress).filter((item) => item.box > 0).length,
    [cardProgress],
  );
  const wordProgress = useMemo(() => {
    const wordIds = [...new Set(Object.keys(cardProgress).map((id) => id.replace(/-(ar-ru|ru-ar)$/, "")))];
    const mastered = wordIds.filter((id) =>
      cardProgress[`${id}-ar-ru`]?.box === REVIEW_INTERVALS.length - 1 &&
      cardProgress[`${id}-ru-ar`]?.box === REVIEW_INTERVALS.length - 1,
    ).length;
    return { encountered: wordIds.length, mastered };
  }, [cardProgress]);
  const studyStreaks = useMemo(() => streaks(learningStats.activeDates), [learningStats.activeDates]);
  const achievements = useMemo(() => [
    ...WORD_ACHIEVEMENTS.map((target) => ({
      id: `words-${target}`,
      label: `${target} слов`,
      unlocked: wordProgress.mastered >= target,
      progress: Math.min(wordProgress.mastered / target, 1),
    })),
    ...DAY_ACHIEVEMENTS.map((target) => ({
      id: `days-${target}`,
      label: `${target} дней`,
      unlocked: learningStats.activeDates.length >= target,
      progress: Math.min(learningStats.activeDates.length / target, 1),
    })),
  ], [learningStats.activeDates.length, wordProgress.mastered]);
  const unlockedLessons = useMemo(() => unlockedLessonIds(lessonSummaries, stored), [stored]);
  // Repeats of finished lessons resume from their own card, not from the hero
  // prompt, which is there to carry the learner forward through the course.
  const latestSession = useMemo(
    () => Object.values(savedSessions)
      .filter((session) => {
        const summary = lessonSummaries.find((item) => item.id === session.lessonId);
        return summary && !isLessonComplete(summary, stored) && unlockedLessons.has(session.lessonId) &&
          (GRAMMAR_ENABLED || session.view !== "grammar");
      })
      .sort((a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId))[0],
    [savedSessions, stored, unlockedLessons],
  );
  // The course order is the manifest order, which need not be a run of 1..N.
  const nextLesson = lessonSummaries[lessonSummaries.findIndex((item) => item.id === lessonId) + 1];
  const latestSessionLoaded = latestSession ? openLessons[latestSession.lessonId] : undefined;
  const latestSessionLesson = latestSessionLoaded && latestSession
    ? questionsForSavedSession(latestSessionLoaded,
        latestSession.questionCount ?? preAuditQuestionCounts[latestSession.lessonId],
        latestSession.deckCount ?? preAuditDeckCounts[latestSession.lessonId])
    : undefined;
  const latestSessionSummary = latestSession
    ? lessonSummaries.find((item) => item.id === latestSession.lessonId)
    : undefined;
  const recommendedCoreLesson = latestSessionSummary ??
    lessonSummaries.find((item) => !isLessonComplete(item, stored) && unlockedLessons.has(item.id));
  const pendingListeningLesson = lessonSummaries.find((item) =>
    isLessonComplete(item, stored) && hasListening(item.id) &&
    stored.listening[item.id]?.completed !== true && unlockedLessons.has(item.id));
  // An unfinished recording belongs to its own lesson, even when the learner
  // has already started the words and exercises of a later lesson.
  const recommendedListeningLesson = pendingListeningLesson && (!recommendedCoreLesson ||
    lessonSummaries.indexOf(pendingListeningLesson) < lessonSummaries.indexOf(recommendedCoreLesson))
    ? pendingListeningLesson : undefined;
  const recommendedLesson = recommendedListeningLesson ?? recommendedCoreLesson;
  const latestSessionPosition = latestSession && latestSessionLesson
    ? latestSession.view === "practice"
      ? `Упражнение ${latestSession.questionIndex + 1} из ${latestSessionLesson.questions.length}`
      : `${latestSessionLesson.decks[latestSession.deckIndex]?.title ?? "Новые слова"} · круг ${latestSession.round} · карточка ${latestSession.cardIndex + 1}`
    : "";
  const latestSessionProgress = latestSession && latestSessionLesson
    ? latestSession.view === "practice"
      ? 70 + ((latestSession.questionIndex + 1) / latestSessionLesson.questions.length) * 30
      : cardPhaseProgress(
          latestSessionLesson.decks,
          latestSession.deckIndex,
          latestSession.round,
          latestSession.cardIndex,
          1,
        ) * 70
    : 0;

  // The hero and personal totals follow the whole course, regardless of which
  // part the learner last inspected in the menu or opened through a URL.
  const learningCourses = useMemo<LearningCourse[]>(() => [
    {
      id: 1, ready: true,
      lessons: lessonSummaries.map((item) => ({
        id: item.id, available: unlockedLessons.has(item.id),
        coreComplete: isLessonComplete(item, stored),
        complete: isCourseLessonComplete(item, stored),
      })),
    },
    {
      id: 2, ready: part2Ready,
      lessons: part2Summaries.map((item) => ({
        id: item.id, available: unlockedPart2.has(item.id),
        coreComplete: part2Scores[item.id] !== undefined,
        complete: isPart2CourseLessonComplete(item, stored),
      })),
    },
    ...Object.entries(TEXT_COURSES).map(([key, data]) => {
      const id = Number(key) as TextCourseId;
      const progress = textCourseProgress[id];
      return {
        id, ready: progress.ready,
        lessons: data.summaries.map((item) => ({
          id: item.id, available: progress.unlocked.has(item.id),
          coreComplete: progress.scores[item.id] !== undefined,
          complete: progress.scores[item.id] !== undefined &&
            (!hasListening(item.id, id) || isLaterListeningComplete(item.id, id, stored)),
        })),
      };
    }),
  ], [stored, unlockedLessons, part2Ready, unlockedPart2, part2Scores, textCourseProgress]);
  const overallProgress = useMemo(() => learningPathProgress(learningCourses), [learningCourses]);
  const learningStep = useMemo(() => nextLearningStep(learningCourses, {
    open: !!finalExam && examReadiness(finalExam, lessonSummaries, stored).open,
    passed: part2Ready,
  }), [learningCourses, finalExam, stored, part2Ready]);
  const continueCourse = (learningStep?.course ?? 1) as 1 | 2 | TextCourseId;
  const continueSummaries = continueCourse === 1 ? lessonSummaries
    : continueCourse === 2 ? part2Summaries : TEXT_COURSES[continueCourse].summaries;
  const continueLesson = learningStep && learningStep.kind !== "exam"
    ? continueSummaries.find((item) => item.id === learningStep.lessonId) : undefined;
  const continueIsListening = learningStep?.kind === "listening";
  const continueSession = learningStep?.kind !== "lesson" || !continueLesson ? undefined
    : continueCourse === 1 ? savedSessions[continueLesson.id]
      : continueCourse === 2 ? part2Sessions[continueLesson.id]
        : textCourseProgress[continueCourse].sessions[continueLesson.id];
  const continueListeningHref = continueLesson ? listeningHref(continueLesson.id, continueCourse) : undefined;
  const continueExamSession = learningStep?.kind === "exam" && examSession?.examId === "final" &&
    examSession.order.length === (finalExam ? visibleExamSummary(finalExam).questionCount : 0)
    ? examSession : undefined;

  const selectedSummaries = course === 1 ? lessonSummaries : course === 2 ? part2Summaries : TEXT_COURSES[course].summaries;
  const readingScores = course === 2 ? part2Scores : isTextCourse(course) ? textCourseProgress[course].scores : {};
  const readingSessions = course === 2 ? part2Sessions : isTextCourse(course) ? textCourseProgress[course].sessions : {};
  const readingUnlocked = course === 2 ? unlockedPart2 : isTextCourse(course) ? textCourseProgress[course].unlocked : new Set<number>();
  const latestReadingSession = Object.values(readingSessions)
    .filter((session) => readingScores[session.lessonId] === undefined && readingUnlocked.has(session.lessonId) &&
      selectedSummaries.some((item) => item.id === session.lessonId))
    .sort((a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId))[0];
  const recommendedReadingCoreLesson = course !== 1
    ? selectedSummaries.find((item) => item.id === latestReadingSession?.lessonId) ??
      selectedSummaries.find((item) => readingScores[item.id] === undefined && readingUnlocked.has(item.id))
    : undefined;
  const pendingReadingListeningLesson = course !== 1 ? selectedSummaries.find((item) =>
    readingScores[item.id] !== undefined && hasListening(item.id, course) &&
    !isLaterListeningComplete(item.id, course, stored) && readingUnlocked.has(item.id)) : undefined;
  const recommendedReadingListeningLesson = pendingReadingListeningLesson && (!recommendedReadingCoreLesson ||
    selectedSummaries.findIndex((item) => item.id === pendingReadingListeningLesson.id) <
      selectedSummaries.findIndex((item) => item.id === recommendedReadingCoreLesson.id))
    ? pendingReadingListeningLesson : undefined;
  const recommendedReadingLesson = recommendedReadingListeningLesson ?? recommendedReadingCoreLesson;
  const homeLesson = course === 1 ? recommendedLesson : recommendedReadingLesson;
  const firstCourseCompletedCount = lessonSummaries.filter((item) => isCourseLessonComplete(item, stored)).length;
  const completedLessonCount = course === 1
    ? firstCourseCompletedCount
    : course === 2 ? part2Summaries.filter((item) => isPart2CourseLessonComplete(item, stored)).length
      : selectedSummaries.filter((item) => readingScores[item.id] !== undefined &&
        (!hasListening(item.id, course) || isLaterListeningComplete(item.id, course, stored))).length;
  const firstCourseSummaries = showAllLessons ? lessonSummaries
    : homeLessonWindow(lessonSummaries, (item) => isCourseLessonComplete(item, stored), recommendedLesson?.id);
  const visiblePart2Summaries = showAllLessons ? part2Summaries
    : homeLessonWindow(part2Summaries, (item) => isPart2CourseLessonComplete(item, stored), homeLesson?.id);
  const visibleTextSummaries = isTextCourse(course)
    ? showAllLessons ? TEXT_COURSES[course].summaries
      : homeLessonWindow(TEXT_COURSES[course].summaries, (item) => textCourseProgress[course].scores[item.id] !== undefined &&
        (!hasListening(item.id, course) || isLaterListeningComplete(item.id, course, stored)), homeLesson?.id)
    : [];
  const focusedCurrentId = homeLesson?.id ?? (course === 1
    ? lessonSummaries.find((item) => !isCourseLessonComplete(item, stored))
    : selectedSummaries.find((item) => readingScores[item.id] === undefined))?.id;
  const focusedNextId = focusedCurrentId === undefined ? undefined
    : selectedSummaries[selectedSummaries.findIndex((item) => item.id === focusedCurrentId) + 1]?.id;
  function lessonWindowLabel(id: number) {
    return id === focusedCurrentId ? "Текущий урок" : id === focusedNextId ? "Следующий урок" : "Последний пройденный";
  }

  function continueHomeLesson() {
    if (learningStep?.kind === "exam") {
      setCourse(1);
      void startExam(learningStep.examId);
      return;
    }
    if (!continueLesson) return;
    setCourse(continueCourse);
    if (continueCourse === 1) void startLesson(continueLesson.id);
    else if (continueCourse === 2) void startPart2(continueLesson.id);
    else void startTextCourse(continueCourse, continueLesson.id);
  }

  async function restoreSession(session: SavedSession) {
    const [loaded] = await openLessonsById([session.lessonId]);
    const savedCount = session.questionCount ?? preAuditQuestionCounts[session.lessonId];
    const savedDeckCount = session.deckCount ?? preAuditDeckCounts[session.lessonId];
    const restored = loaded ? questionsForSavedSession(loaded, savedCount, savedDeckCount) : undefined;
    setSessionQuestionCount(restored?.questions.length);
    setSessionDeckCount(restored?.decks.length);
    setLessonId(session.lessonId);
    // The frozen paper and deck prefix keep the session's original boundaries.
    // Locate its actual part from the saved position within those ranges.
    const restoredParts = restored ? lessonParts(restored) : [];
    const parkedGrammarPart = restoredParts[session.partIndex ?? 0]?.kind === "grammar";
    const restoredPartIndex = restored
      ? parkedGrammarPart && session.view !== "learn"
        ? session.partIndex
        : partIndexFor(restoredParts, session, session.partIndex ?? 0)
      : session.partIndex ?? 0;
    const restoredPart = restoredParts[restoredPartIndex];
    const emptyDeck = session.view === "learn" && restored && restoredPart &&
      !restored.decks[session.deckIndex]?.words.length;
    const nextDeck = emptyDeck
      ? nextPopulatedDeck(restored, session.deckIndex, restoredPart.deckEnd)
      : session.deckIndex;
    setPartIndex(restoredPartIndex);
    setRuleIndex(session.ruleIndex ?? 0);
    setDeckIndex(nextDeck ?? session.deckIndex);
    setRound(emptyDeck ? 1 : session.round);
    setCardIndex(emptyDeck ? 0 : session.cardIndex);
    setQuestionIndex(emptyDeck && nextDeck === null ? restoredPart.questionStart : session.questionIndex);
    setScore(session.score);
    setGrammarScore(session.grammarScore ?? 0);
    setMistakes(session.mistakes);
    setSelected(session.view === "practice" ? session.answered?.option ?? null : null);
    setSelectedCorrect(session.view === "practice" ? session.answered?.correct : undefined);
    setRevealed(false);
    setView(emptyDeck && nextDeck === null ? "practice" : session.view);
  }

  // Connects the progress store to Supabase when a project is configured, and
  // does nothing otherwise. A pull after sign-in can add lessons to load, so
  // this runs before the loader below.
  useEffect(startSync, []);

  // Only what the home screen actually needs: the lesson the learner stopped
  // in, and the lessons their review cards belong to. Signing in can pull a
  // history from another device, so this is derived from the store rather than
  // read once on mount.
  const wantedLessonIds = useMemo(() => {
    const resume = Object.values(savedSessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...lessonIdsInProgress(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, savedSessions]);

  // The daily queue holds words from both courses, so the second course's
  // lessons are pulled in by exactly the same rule as the first one's.
  const wantedPart2Ids = useMemo(() => {
    const resume = Object.values(part2Sessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...part2LessonIdsInCards(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, part2Sessions]);

  const wantedPart3Ids = useMemo(() => {
    const resume = Object.values(part3Sessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...part3LessonIdsInCards(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, part3Sessions]);

  const wantedPart4Ids = useMemo(() => {
    const resume = Object.values(part4Sessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...part4LessonIdsInCards(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, part4Sessions]);

  const wantedPart5Ids = useMemo(() => {
    const resume = Object.values(part5Sessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...part5LessonIdsInCards(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, part5Sessions]);

  const wantedPart6Ids = useMemo(() => {
    const resume = Object.values(part6Sessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...part6LessonIdsInCards(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, part6Sessions]);

  const wantedPart7Ids = useMemo(() => {
    const resume = Object.values(part7Sessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...part7LessonIdsInCards(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, part7Sessions]);

  const wantedPart8Ids = useMemo(() => {
    const resume = Object.values(part8Sessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...part8LessonIdsInCards(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, part8Sessions]);

  const wantedPart9Ids = useMemo(() => {
    const resume = Object.values(part9Sessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...part9LessonIdsInCards(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, part9Sessions]);

  const wantedPart10Ids = useMemo(() => {
    const resume = Object.values(part10Sessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...part10LessonIdsInCards(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, part10Sessions]);

  const wantedPart11Ids = useMemo(() => {
    const resume = Object.values(part11Sessions).sort(
      (a, b) => (b.updatedAt ?? b.lessonId) - (a.updatedAt ?? a.lessonId),
    )[0];
    return [...new Set([...part11LessonIdsInCards(cardProgress), ...(resume ? [resume.lessonId] : [])])]
      .sort((a, b) => a - b)
      .join(",");
  }, [cardProgress, part11Sessions]);

  useEffect(() => {
    if (!wantedPart2Ids) return;

    let cancelled = false;
    loadPart2Lessons(wantedPart2Ids.split(",").map(Number)).then((loaded) => {
      if (cancelled) return;
      setOpenPart2((items) => ({ ...items, ...Object.fromEntries(loaded.map((item) => [item.id, item])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [wantedPart2Ids]);

  useEffect(() => {
    if (!wantedPart3Ids) return;

    let cancelled = false;
    loadPart3Lessons(wantedPart3Ids.split(",").map(Number)).then((loaded) => {
      if (cancelled) return;
      setOpenPart3((items) => ({ ...items, ...Object.fromEntries(loaded.map((item) => [item.id, item])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [wantedPart3Ids]);

  useEffect(() => {
    if (!wantedPart4Ids) return;

    let cancelled = false;
    loadPart4Lessons(wantedPart4Ids.split(",").map(Number)).then((loaded) => {
      if (cancelled) return;
      setOpenPart4((items) => ({ ...items, ...Object.fromEntries(loaded.map((item) => [item.id, item])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [wantedPart4Ids]);

  useEffect(() => {
    if (!wantedPart5Ids) return;

    let cancelled = false;
    loadPart5Lessons(wantedPart5Ids.split(",").map(Number)).then((loaded) => {
      if (cancelled) return;
      setOpenPart5((items) => ({ ...items, ...Object.fromEntries(loaded.map((item) => [item.id, item])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [wantedPart5Ids]);

  useEffect(() => {
    if (!wantedPart6Ids) return;

    let cancelled = false;
    loadPart6Lessons(wantedPart6Ids.split(",").map(Number)).then((loaded) => {
      if (cancelled) return;
      setOpenPart6((items) => ({ ...items, ...Object.fromEntries(loaded.map((item) => [item.id, item])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [wantedPart6Ids]);

  useEffect(() => {
    if (!wantedPart7Ids) return;

    let cancelled = false;
    loadPart7Lessons(wantedPart7Ids.split(",").map(Number)).then((loaded) => {
      if (cancelled) return;
      setOpenPart7((items) => ({ ...items, ...Object.fromEntries(loaded.map((item) => [item.id, item])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [wantedPart7Ids]);

  useEffect(() => {
    if (!wantedPart8Ids) return;

    let cancelled = false;
    loadPart8Lessons(wantedPart8Ids.split(",").map(Number)).then((loaded) => {
      if (cancelled) return;
      setOpenPart8((items) => ({ ...items, ...Object.fromEntries(loaded.map((item) => [item.id, item])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [wantedPart8Ids]);

  useEffect(() => {
    if (!wantedPart9Ids) return;

    let cancelled = false;
    loadPart9Lessons(wantedPart9Ids.split(",").map(Number)).then((loaded) => {
      if (cancelled) return;
      setOpenPart9((items) => ({ ...items, ...Object.fromEntries(loaded.map((item) => [item.id, item])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [wantedPart9Ids]);

  useEffect(() => {
    if (!wantedPart10Ids) return;

    let cancelled = false;
    loadPart10Lessons(wantedPart10Ids.split(",").map(Number)).then((loaded) => {
      if (cancelled) return;
      setOpenPart10((items) => ({ ...items, ...Object.fromEntries(loaded.map((item) => [item.id, item])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [wantedPart10Ids]);

  useEffect(() => {
    if (!wantedPart11Ids) return;

    let cancelled = false;
    loadPart11Lessons(wantedPart11Ids.split(",").map(Number)).then((loaded) => {
      if (cancelled) return;
      setOpenPart11((items) => ({ ...items, ...Object.fromEntries(loaded.map((item) => [item.id, item])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [wantedPart11Ids]);

  useEffect(() => {
    if (!wantedLessonIds) return;

    let cancelled = false;
    loadLessons(wantedLessonIds.split(",").map(Number)).then((loaded) => {
      if (!cancelled) mergeLessons(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [wantedLessonIds, mergeLessons]);

  useEffect(() => {
    if (view !== "learn" && view !== "practice" && view !== "grammar") return;
    if (!lesson) return;
    progressStore.saveSession({
      view,
      lessonId,
      partIndex,
      ruleIndex,
      deckIndex,
      round,
      cardIndex,
      questionIndex,
      questionCount: lesson.questions.length,
      deckCount: lesson.decks.length,
      answered: view === "practice" && selected
        ? { option: selected, correct: selectedCorrect ?? selected === currentQuestion?.answer }
        : undefined,
      score,
      grammarScore,
      mistakes,
      updatedAt: Date.now(),
    });
  }, [view, lessonId, partIndex, ruleIndex, deckIndex, round, cardIndex, questionIndex, score, grammarScore, mistakes, lesson, selected, selectedCorrect, currentQuestion]);

  useEffect(() => {
    if (!["learn", "practice", "grammar", "reading", "review", "exam", "p2-learn", "p2-vocabulary", "p2-practice", "p2-reading", "text-learn", "text-practice", "text-reading"].includes(view)) return;
    const recordActivity = (seconds: number) => {
      if (document.visibilityState !== "visible") return;
      progressStore.updateStats((items) => ({
        ...items,
        activeDates: items.activeDates.includes(localDate())
          ? items.activeDates
          : [...items.activeDates, localDate()],
        totalSeconds: items.totalSeconds + seconds,
      }));
    };
    recordActivity(0);
    const timer = window.setInterval(() => recordActivity(10), 10000);
    return () => window.clearInterval(timer);
  }, [view]);

  const grammarRules = lesson?.grammar?.rules ?? [];
  const progress = view === "review"
    ? ((activeReviewIndex + Number(reviewRevealed)) / Math.max(reviewQueue.length, 1)) * 100
    : view === "p2-learn"
    ? p2PlanStep ? ((2 * (p2PlanStep.groupStart - p2PlanStep.blockStart)
        + (p2Round - 1) * (p2PlanStep.groupEnd - p2PlanStep.groupStart)
        + stepIndex - p2PlanStep.groupStart) / (2 * (p2PlanStep.blockEnd - p2PlanStep.blockStart))) * 100 : 0
    : view === "p2-vocabulary" && p2PlanStep
    ? ((stepIndex - 2 * p2PlanStep.blockStart + (selected ? 1 : 0)) / (2 * (p2PlanStep.blockEnd - p2PlanStep.blockStart))) * 100
    : view === "p2-practice"
    ? ((stepIndex + (selected ? 1 : 0)) / Math.max(p2ActiveTasks.length, 1)) * 100
    : view === "text-learn"
    ? (stepIndex / Math.max(textWords.length, 1)) * 100
    : view === "text-practice"
    ? ((stepIndex + (selected ? 1 : 0)) / Math.max(textTasks.length, 1)) * 100
    : view === "exam"
    ? (examIndex / Math.max(examOrder.length, 1)) * 100
    : !lesson || !part
    ? 0
    : grammarPart
      // Reading the rules and drilling them are one run through the block.
      ? ((view === "grammar" ? ruleIndex : grammarRules.length + questionIndex + (selected ? 1 : 0)) /
          (grammarRules.length + part.questionEnd)) * 100
      : view === "practice"
      ? ((questionIndex - part.questionStart + (selected ? 1 : 0)) /
          (part.questionEnd - part.questionStart)) * 100
      : cardPhaseProgress(
          lesson.decks.slice(part.deckStart, part.deckEnd),
          deckIndex - part.deckStart,
          round,
          cardIndex,
          revealed ? 1 : 0,
        ) * 100;

  // Re-shuffles whenever the question changes, which is the only thing it reads.
  const options = useMemo(() => shuffle(currentQuestion?.options ?? []), [currentQuestion]);
  const examOptions = useMemo(() => shuffle(examQuestion?.options ?? []), [examQuestion]);
  const p2Options = useMemo(() => shuffle(p2Task?.options ?? []), [p2Task]);
  const textOptions = useMemo(() => shuffle(textTask?.options ?? []), [textTask]);

  async function startLesson(id: number) {
    if (!unlockedLessons.has(id)) return;
    const storedSession = savedSessions[id];
    if (storedSession && (GRAMMAR_ENABLED || storedSession.view !== "grammar")) {
      restoreSession(storedSession);
      return;
    }
    await openLessonsById([id]);
    setSessionQuestionCount(undefined);
    setSessionDeckCount(undefined);
    setLessonId(id);
    setPartIndex(0);
    setRuleIndex(0);
    setDeckIndex(0);
    setRound(1);
    setCardIndex(0);
    setQuestionIndex(0);
    setScore(0);
    setGrammarScore(0);
    setMistakes([]);
    setSelected(null);
    setRevealed(false);
    setView("learn");
  }

  /**
   * Opens the grammar block on its own. The words and the questions are behind
   * the learner — a lesson only offers this once its own result is stored — so
   * the block starts at the rules. A session left inside the block resumes
   * where it stopped; one left anywhere else is from an abandoned repeat of the
   * cards and must not drag the learner back through them.
   */
  async function startGrammar(id: number) {
    if (!unlockedLessons.has(id)) return;
    const [loaded] = await loadLessons([id]);
    if (!loaded?.grammar) return;
    mergeLessons([loaded]);
    const loadedParts = lessonParts(loaded);
    const parked = savedSessions[id];
    const parkedParts = parked ? lessonParts(questionsForSavedSession(loaded,
      parked.questionCount ?? preAuditQuestionCounts[id],
      parked.deckCount ?? preAuditDeckCounts[id])) : [];
    if (parked && parkedParts[parked.partIndex ?? 0]?.kind === "grammar") {
      restoreSession(parked);
      return;
    }
    setSessionQuestionCount(undefined);
    setSessionDeckCount(undefined);
    setLessonId(id);
    setPartIndex(loadedParts.length - 1);
    setRuleIndex(0);
    setQuestionIndex(0);
    setGrammarScore(0);
    setMistakes([]);
    setSelected(null);
    setRevealed(false);
    setView("grammar");
  }

  function rateLearningCard(remembered: boolean) {
    if (!lesson) return;
    const forwardId = wordCardId(lesson.id, deckIndex, cardIndex, "ar-ru");
    const reverseId = wordCardId(lesson.id, deckIndex, cardIndex, "ru-ar");
    studyWord(forwardId, reverseId, remembered);
    nextCard();
  }

  /**
   * Opens the text a lesson carries. Nothing is scored here: the learner reads,
   * taps a sentence when it does not come together, and says when they are
   * through — that is what puts the text on the repeat schedule.
   */
  async function startReading(id: number) {
    const summary = readingByLesson.get(id);
    if (!summary || !unlockedLessons.has(id)) return;
    setReading(await loadReading(id, summary.id));
    setLessonId(id);
    setOpenLines([]);
    setView("reading");
  }

  function finishReading() {
    if (!reading) return;
    progressStore.updateReadings((items) => ({
      ...items,
      [reading.lessonId]: nextReadingProgress(items[reading.lessonId]),
    }));
    setView("home");
    setBackupMessage("Текст прочитан — вернётся на повторение.");
  }

  /** Open or resume the second course's words → translation → text → audio → context sequence. */
  async function startPart2(id: number, from: "start" | "resume" = "resume") {
    if (!unlockedPart2.has(id)) return;
    const lesson = await loadPart2Lesson(id);
    const contextTotal = part2Questions(lesson).length;
    const parked = from === "resume" ? part2Sessions[id] : undefined;
    let session: Part2Session = parked ? upgradePart2Session(parked, contextTotal, lesson.revision, lesson.words.length) : {
      lessonId: id, view: lesson.words.length ? "learn" : "reading", index: 0,
      score: 0, mistakes: [], flowVersion: 3, wordPlanIndex: 0, round: 1, vocabularyScore: 0, contextIndex: 0, contentRevision: lesson.revision,
    };
    if (session.view === "listening" && (!hasListening(id, 2) || isLaterListeningComplete(id, 2, stored))) {
      session = { ...session, view: "practice", index: session.contextIndex ?? 0, answered: undefined };
    }
    setOpenPart2((items) => ({ ...items, [id]: lesson }));
    setPart2(lesson);
    setSelected(session.answered?.option ?? null);
    setRevealed(false);
    setStepOpen([]);
    setP2Round(session.round ?? 1);
    setP2PlanIndex(session.wordPlanIndex ?? 0);
    setP2PlanCredit(session.wordPlanCredit);
    setP2VocabularyScore(session.vocabularyScore ?? 0);
    setP2ContextIndex(session.contextIndex ?? 0);
    setStepIndex(session.index);
    setStepScore(session.score);
    setStepMistakes(session.mistakes);
    if (session.view === "practice" && session.index >= contextTotal) {
      progressStore.finishPart2Lesson(id, session.score, contextTotal, lesson.revision);
      setView("p2-result");
    } else {
      progressStore.savePart2Session(session);
      setView(`p2-${session.view}`);
    }
  }

  function savePart2(view: Part2Session["view"], index: number, changes: Partial<Part2Session> = {}) {
    if (!part2) return;
    progressStore.savePart2Session({
      lessonId: part2.id, view, index, score: stepScore, mistakes: stepMistakes,
      flowVersion: 3, wordPlanIndex: p2PlanIndex, wordPlanCredit: p2PlanCredit,
      contentRevision: part2.revision, round: p2Round, vocabularyScore: p2VocabularyScore,
      contextIndex: p2ContextIndex, ...changes,
    });
  }

  function advancePart2Words() {
    const cursor = nextPart2WordStep(p2Plan, p2PlanIndex + 1, p2PlanCredit);
    const step = p2Plan[cursor];
    setP2PlanIndex(cursor);
    setStepIndex(step?.index ?? 0);
    setP2Round(step?.round ?? 2);
    setSelected(null);
    setRevealed(false);
    setStepOpen([]);
    savePart2(step?.view ?? "reading", step?.index ?? 0, { wordPlanIndex: cursor, round: step?.round ?? 2 });
    setView(step ? `p2-${step.view}` : "p2-reading");
  }

  /** A word enters the shared review boxes without changing its persistent address. */
  function ratePart2Card(remembered: boolean) {
    if (!part2) return;
    const forward = part2CardId(part2.id, p2Words[stepIndex].reviewIndex ?? stepIndex, "ar-ru");
    const reverse = part2CardId(part2.id, p2Words[stepIndex].reviewIndex ?? stepIndex, "ru-ar");
    studyWord(forward, reverse, remembered);
    advancePart2Words();
  }

  function answerPart2(option: string) {
    if (!p2Task || selected) return;
    const correct = option === p2Task.answer;
    const vocabulary = view === "p2-vocabulary";
    const score = stepScore + (!vocabulary && correct ? 1 : 0);
    const vocabularyScore = p2VocabularyScore + (vocabulary && correct ? 1 : 0);
    const mistakes = correct ? stepMistakes : [...stepMistakes, p2Task.prompt];
    setSelected(option);
    setStepScore(score);
    setP2VocabularyScore(vocabularyScore);
    setStepMistakes(mistakes);
    savePart2(vocabulary ? "vocabulary" : "practice", stepIndex, {
      score, vocabularyScore, mistakes, answered: { option, correct },
    });
  }

  function nextPart2Task() {
    if (!p2Task || !selected) return;
    const vocabulary = view === "p2-vocabulary";
    if (vocabulary) { advancePart2Words(); return; }
    setSelected(null);
    if (stepIndex < p2ActiveTasks.length - 1) {
      setStepIndex(stepIndex + 1);
      savePart2(vocabulary ? "vocabulary" : "practice", stepIndex + 1);
    } else {
      finishPart2();
    }
  }

  function beginPart2Context() {
    if (p2ContextIndex >= p2Tasks.length) {
      finishPart2();
      return;
    }
    setStepIndex(p2ContextIndex);
    setSelected(null);
    savePart2("practice", p2ContextIndex);
    setView("p2-practice");
  }

  function finishPart2Reading() {
    if (!part2) return;
    if (hasListening(part2.id, 2) && !isLaterListeningComplete(part2.id, 2, stored)) {
      savePart2("listening", 0);
      setView("p2-listening");
    } else beginPart2Context();
  }

  /** Only the final context paper finishes a new lesson and opens the next one. */
  function finishPart2() {
    if (!part2) return;
    progressStore.finishPart2Lesson(part2.id, stepScore, p2Tasks.length, part2.revision);
    setView("p2-result");
  }

  /**
   * Opens a lesson of a text course: new words, one meaning question per word,
   * then reading. These courses keep their existing three-step sequence and
   * remember the position after every step.
   */
  async function startTextCourse(
    courseId: TextCourseId,
    id: number,
    from: "start" | "resume" = "resume",
  ) {
    const opening = TEXT_COURSES[courseId];
    const unlocked = textCourseProgress[courseId].unlocked;
    if (!unlocked.has(id)) return;
    const lesson = await opening.loadLesson(id);
    const met = await opening.wordsMetBefore(lesson);
    const remember = {
      3: setOpenPart3, 4: setOpenPart4, 5: setOpenPart5, 6: setOpenPart6, 7: setOpenPart7,
      8: setOpenPart8, 9: setOpenPart9, 10: setOpenPart10, 11: setOpenPart11,
    }[courseId];
    remember((items) => ({ ...items, [id]: lesson }));
    setTextCourseId(courseId);
    setTextLesson(lesson);
    setTextMet(met);
    setRevealed(false);
    setStepOpen([]);

    const sessions = textCourseProgress[courseId].sessions;
    const saved = from === "resume" ? sessions[id] : undefined;
    const parked = courseId === 4 && saved && part4SessionNeedsRestart(id, saved.view, saved.glossaryDate)
      ? undefined : saved;
    const wordIndexes = textCourseSessionWordIndexes(courseId, lesson, parked);
    setTextWordIndexes(wordIndexes);
    setStepIndex(parked?.index ?? 0);
    setStepScore(parked?.score ?? 0);
    setStepMistakes(parked?.mistakes ?? []);
    // A lesson that brings no new words has nothing to show on cards and
    // nothing to ask: the fourth course's glossary is cumulative, and deep in
    // a book a lesson can meet nothing new. Such a lesson is its text.
    const step = wordIndexes.length ? (parked?.view ?? "learn") : "reading";
    const answered = step === "practice" ? parked?.answered : undefined;
    setSelected(answered?.option ?? null);
    setSelectedCorrect(answered?.correct);
    if (courseId === 3) {
      opening.saveSession({
        lessonId: id, view: step, index: parked?.index ?? 0,
        score: parked?.score ?? 0, mistakes: parked?.mistakes ?? [], wordIndexes: [...wordIndexes], answered,
      });
    }
    setView(`text-${step}` as "text-learn" | "text-practice" | "text-reading");
  }

  function saveTextCourse(
    view: "learn" | "practice" | "reading",
    index: number,
    score = stepScore,
    mistakes = stepMistakes,
    answered?: ReadingCourseSession["answered"],
  ) {
    if (!textLesson) return;
    textCourse.saveSession({
      lessonId: textLesson.id, view, index, score, mistakes, answered,
      ...(textCourseId === 3 ? { wordIndexes: [...textWordIndexes] } : {}),
    });
  }

  /** A word of a text course enters the same boxes every course before it uses. */
  function rateTextCourseCard(remembered: boolean) {
    if (!textLesson) return;
    const wordIndex = textWordIndexes[stepIndex];
    const word = textLesson.words[wordIndex];
    const reviewLesson = word.reviewLessonId ?? textLesson.id;
    const reviewIndex = word.reviewIndex ?? wordIndex;
    const forward = textCourse.cardId(reviewLesson, reviewIndex, "ar-ru");
    const reverse = textCourse.cardId(reviewLesson, reviewIndex, "ru-ar");
    studyWord(forward, reverse, remembered);

    setRevealed(false);
    if (stepIndex < textWords.length - 1) {
      setStepIndex(stepIndex + 1);
      saveTextCourse("learn", stepIndex + 1);
      return;
    }
    setStepIndex(0);
    saveTextCourse("practice", 0);
    setView("text-practice");
  }

  function answerTextCourse(option: string) {
    if (!textTask || selected) return;
    const correct = option === textTask.answer;
    const score = stepScore + Number(correct);
    const mistakes = correct ? stepMistakes : [...stepMistakes, textTask.prompt];
    setSelected(option);
    setSelectedCorrect(correct);
    setStepScore(score);
    setStepMistakes(mistakes);
    saveTextCourse("practice", stepIndex, score, mistakes, { option, correct });
  }

  function nextTextCourseTask() {
    if (!textTask || !selected) return;
    setSelected(null);

    if (stepIndex < textTasks.length - 1) {
      setStepIndex(stepIndex + 1);
      saveTextCourse("practice", stepIndex + 1);
      return;
    }
    setStepOpen([]);
    saveTextCourse("reading", 0);
    setView("text-reading");
  }

  /** The text is the point of the lesson here too, so reading it finishes it. */
  function finishTextCourse() {
    if (!textLesson) return;
    if (textCourseId === 4) progressStore.finishPart4Lesson(textLesson.id, stepScore, textTasks.length);
    else textCourse.finishLesson(textLesson.id, stepScore);
    setView("text-result");
  }

  /**
   * Opens the paper. An exam is a checkpoint, not a gate: it may be written
   * again, and a weaker attempt never lowers what is already stored.
   */
  async function startExam(id: Exam["id"]) {
    const summary = examSummaries.find((item) => item.id === id);
    if (!summary || !examReadiness(summary, lessonSummaries, stored).open) return;
    const loaded = await loadExam(id);
    const paper = { ...loaded, questions: visibleExamQuestions(loaded) };
    // A paper parked before the shape changed indexes questions that are no
    // longer served, so it is started again rather than resumed into nothing.
    const saved = examSession?.examId === id ? examSession : null;
    const parked = saved && saved.order.length === paper.questions.length ? saved : null;
    setExam(paper);
    setExamOrder(parked?.order ?? shuffle(paper.questions.map((_, index) => index)));
    setExamIndex(parked?.index ?? 0);
    setExamScore(parked?.score ?? 0);
    setExamMistakes(parked?.mistakes ?? []);
    setSelected(null);
    setView("exam");
  }

  /**
   * An exam does not teach while it is being written: the answer is taken and
   * the next question comes up. What was missed is shown at the end.
   */
  function answerExam(option: string) {
    if (!exam || !examQuestion) return;
    const right = option === examQuestion.answer;
    const score = examScore + (right ? 1 : 0);
    const mistakes = right ? examMistakes : [...examMistakes, examQuestion.prompt];
    const next = examIndex + 1;
    setExamScore(score);
    setExamMistakes(mistakes);

    if (next < examOrder.length) {
      setExamIndex(next);
      progressStore.saveExamSession({ examId: exam.id, order: examOrder, index: next, score, mistakes });
      return;
    }

    progressStore.finishExam(exam.id, score, score >= examPassMark(exam.questions.length));
    setExamIndex(next);
    setView("exam-result");
  }

  function startDailyReview() {
    if (!dueCards.length) {
      setBackupMessage("На сегодня всё повторено.");
      return;
    }
    setReviewQueue(shuffle(dueCards));
    setReviewDay(today);
    setReviewIndex(0);
    setRevealedReviewId(undefined);
    setView("review");
  }

  function rateReviewCard(remembered: boolean) {
    if (!currentReviewCard || view !== "review") return;
    progressStore.updateCards((items) => ({
      ...items,
      [currentReviewCard.id]: {
        ...nextCardProgress(items[currentReviewCard.id], remembered),
        ...(holidayReview ? { holidayReviewedOn: today } : {}),
      },
    }));
    const retry = !remembered && !holidayReview;
    if (retry) {
      setReviewQueue((items) => [...items, currentReviewCard]);
    }
    advanceDailyReview(reviewQueue.length + Number(retry));
  }

  function masterReviewCard() {
    if (!currentReviewCard || view !== "review") return;
    const ids = bothDirections(currentReviewCard.id);
    progressStore.updateCards((items) => ({
      ...items,
      ...Object.fromEntries(ids.map((id) => [id, {
        ...masteredCardProgress(items[id]),
        ...(holidayReview && id === currentReviewCard.id ? { holidayReviewedOn: today } : {}),
      }])),
    }));
    // The reverse direction is retired too, so it must not be left waiting
    // further down today's queue.
    const queue = reviewQueue.filter((card, index) => index <= activeReviewIndex || !ids.includes(card.id));
    setReviewQueue(queue);
    advanceDailyReview(queue.length);
  }

  function advanceDailyReview(queueLength: number) {
    if (activeReviewIndex < queueLength - 1) {
      setReviewIndex(activeReviewIndex + 1);
      setRevealedReviewId(undefined);
    } else {
      setView("home");
      setBackupMessage("Повторение на сегодня завершено.");
    }
  }

  function exportProgress() {
    const payload = {
      format: "shifahiya-progress",
      version: 7,
      exportedAt: new Date().toISOString(),
      scores: savedScores,
      scoreTotals: savedScoreTotals,
      grammarScores: savedGrammarScores,
      sessions: savedSessions,
      cards: cardProgress,
      readings: savedReadings,
      listening: stored.listening,
      part2Listening: stored.part2Listening,
      listeningReviews: stored.listeningReviews,
      listeningTime: stored.listeningTime,
      exams: savedExams,
      // The paper in progress belongs in the copy as well: restoring a backup
      // onto a fresh device would otherwise drop it, and the restore writes
      // whatever the file says about it.
      examSession,
      part2Scores,
      part2Results: stored.part2Results,
      part2Sessions,
      part3Scores,
      part3Sessions,
      part4Scores: stored.part4Scores,
      part4Sessions: stored.part4Sessions,
      part4Revisions: stored.part4Revisions,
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
      stats: learningStats,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `shifahiya-progress-${localDate()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setBackupMessage("Резервная копия сохранена.");
  }

  async function importProgress(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      if (payload.format !== "shifahiya-progress" || ![1, 2, 3, 4, 5, 6, 7].includes(payload.version)) throw new Error("Invalid backup");
      const scores = payload.scores ?? {};
      // Backups written before the totals were kept simply have none of them,
      // and the card then shows the result without a denominator.
      const scoreTotals = payload.scoreTotals ?? {};
      // Backups written before the grammar block simply have none of it.
      const grammarScores = payload.grammarScores ?? {};
      const sessions = payload.sessions ?? {};
      const cards = payload.cards ?? {};
      // Backups written before the reading texts simply have none of them.
      const readings = payload.readings ?? {};
      const stats = { ...EMPTY_STATS, ...(payload.stats ?? {}) };
      progressStore.replaceAll({
        scores,
        scoreTotals,
        grammarScores,
        sessions,
        cards,
        readings,
        // Older copies predate listening marks and cannot restore them.
        listening: payload.version === 1 && payload.listening === undefined
          ? stored.listening : normalizeListeningProgress(payload.listening),
        part2Listening: payload.version < 3 && payload.part2Listening === undefined
          ? stored.part2Listening : normalizeListeningProgress(payload.part2Listening),
        listeningReviews: payload.version < 4 && payload.listeningReviews === undefined
          ? progressStore.getSnapshot().listeningReviews : normalizeListeningReviews(payload.listeningReviews),
        listeningTime: normalizeListeningTime(payload.listeningTime),
        exams: payload.exams ?? {},
        examSession: payload.examSession ?? null,
        part2Scores: payload.part2Scores ?? {},
        part2Results: payload.part2Results ?? {},
        part2Sessions: payload.part2Sessions ?? {},
        // Backups written before the third course simply have none of it.
        part3Scores: payload.part3Scores ?? {},
        part3Sessions: payload.part3Sessions ?? {},
        // And the same for the fourth and the fifth.
        part4Scores: payload.part4Scores ?? {},
        part4Sessions: payload.part4Sessions ?? {},
        part4Revisions: payload.part4Revisions === undefined
          ? progressStore.getSnapshot().part4Revisions : normalizePart4Revisions(payload.part4Revisions),
        part5Scores: payload.part5Scores ?? {},
        part5Sessions: payload.part5Sessions ?? {},
        part6Scores: payload.part6Scores ?? {},
        part6Sessions: payload.part6Sessions ?? {},
        part7Scores: payload.part7Scores ?? {},
        part7Sessions: payload.part7Sessions ?? {},
        part8Scores: payload.part8Scores ?? {},
        part8Sessions: payload.part8Sessions ?? {},
        part9Scores: payload.part9Scores ?? {},
        part9Sessions: payload.part9Sessions ?? {},
        part10Scores: payload.part10Scores ?? {},
        part10Sessions: payload.part10Sessions ?? {},
        part11Scores: payload.part11Scores ?? {},
        part11Sessions: payload.part11Sessions ?? {},
        stats,
      });
      setBackupMessage("Прогресс восстановлен.");
    } catch {
      setBackupMessage("Не удалось прочитать файл прогресса.");
    }
  }

  function nextCard() {
    if (!lesson || !part) return;
    const nextDeck = nextPopulatedDeck(lesson, deckIndex + 1, part.deckEnd);
    if (cardIndex < words.length - 1) {
      setCardIndex((value) => value + 1);
    } else if (round === 1) {
      setRound(2);
      setCardIndex(0);
    } else if (nextDeck !== null) {
      setDeckIndex(nextDeck);
      setRound(1);
      setCardIndex(0);
    } else {
      setQuestionIndex(part.questionStart);
      setSelected(null);
      setView("practice");
    }
    setRevealed(false);
  }

  function answer(option: string) {
    if (selected || !lesson || !currentQuestion) return;
    setSelected(option);
    setSelectedCorrect(option === currentQuestion.answer);
    if (option === currentQuestion.answer) {
      if (grammarPart) {
        setGrammarScore((value) => value + 1);
        return;
      }
      setScore((value) => value + 1);
      const isPhrase = currentQuestion.prompt.trim().split(/\s+/).length > 1 ||
        currentQuestion.answer.trim().split(/\s+/).length > 1;
      if (isPhrase) {
        const phraseId = `lesson-${lesson.id}-question-${questionIndex}`;
        progressStore.updateStats((items) => ({
          ...items,
          masteredPhrases: items.masteredPhrases.includes(phraseId)
            ? items.masteredPhrases
            : [...items.masteredPhrases, phraseId],
        }));
      }
    } else setMistakes((items) => [...items, currentQuestion.prompt]);
  }

  function nextQuestion() {
    if (!lesson || !part) return;
    if (questionIndex < part.questionEnd - 1) {
      setQuestionIndex((value) => value + 1);
      setSelected(null);
      return;
    }

    if (part.kind === "grammar") {
      progressStore.finishGrammar(lesson.id, grammarScore);
      setView("result");
      return;
    }

    const following = parts[partIndex + 1];
    // The lesson itself is done once the last cards part is answered. A grammar
    // block after it is a part of the same lesson but keeps its own result, so
    // adding one to a finished lesson never rewrites what was earned.
    if (!following || following.kind === "grammar") {
      progressStore.finishLesson(lesson.id, score, lesson.questions.length);
    }
    if (following) {
      // Leaving from the result screen must not lose the part just finished, so
      // the next part is parked as a resumable session right away.
      progressStore.saveSession({
        view: following.kind === "grammar" ? "grammar" : "learn",
        lessonId: lesson.id,
        partIndex: following.index,
        ruleIndex: 0,
        deckIndex: following.deckStart,
        round: 1,
        cardIndex: 0,
        questionIndex: following.questionStart,
        questionCount: lesson.questions.length,
        deckCount: lesson.decks.length,
        score,
        grammarScore: 0,
        mistakes: following.kind === "grammar" ? [] : mistakes,
        updatedAt: Date.now(),
      });
    }
    setView("result");
  }

  function startPart(index: number) {
    const following = parts[index];
    if (!following) return;
    setPartIndex(index);
    setSelected(null);
    setRevealed(false);
    if (following.kind === "grammar") {
      setRuleIndex(0);
      setQuestionIndex(0);
      setGrammarScore(0);
      setMistakes([]);
      setView("grammar");
      return;
    }
    setDeckIndex(following.deckStart);
    setRound(1);
    setCardIndex(0);
    setQuestionIndex(following.questionStart);
    setView("learn");
  }

  /** Walks the rules, then hands over to the questions that drill them. */
  function nextRule() {
    if (ruleIndex < grammarRules.length - 1) {
      setRuleIndex((value) => value + 1);
      return;
    }
    setQuestionIndex(0);
    setSelected(null);
    setView("practice");
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setView("home")} aria-label="На главную">
          <span className="brand-mark">ش</span>
          <span><strong>Аш-Шифахия</strong><small>арабский шаг за шагом</small></span>
        </button>
        <button ref={mainMenuToggle} className="menu-toggle" popoverTarget="main-menu" aria-label="Меню" aria-expanded={showMainMenu} aria-controls="main-menu"><span aria-hidden="true">☰</span></button>
      </header>

      <aside id="main-menu" className="main-menu" popover="auto" ref={mainMenu} aria-label="Меню" onBeforeToggle={(event) => {
        if (event.newState === "closed") {
          setShowLessons(false);
          setExpandedCourse(null);
          setShowCourseParts(false);
          setShowPersonalProgress(false);
          setShowAchievements(false);
          event.currentTarget.scrollTop = 0;
        }
      }} onToggle={(event) => setShowMainMenu(event.newState === "open")} onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); closeMainMenu(); }
      }} onClick={(event) => {
        if ((event.target as HTMLElement).closest("a[href]")) closeMainMenu();
      }}>
        <div className="main-menu-heading">
          <strong>Меню</strong>
          <button className="main-menu-close" onClick={closeMainMenu} aria-label="Закрыть меню">×</button>
        </div>
        <ThemePicker />
        <div className="home-extras" aria-label="Дополнительно">
          <HomeDisclosure label="Личный прогресс" detail={`${overallProgress.completed} из ${overallProgress.total} уроков завершено · ${formatStudyTime(learningStats.totalSeconds)} в учёбе`} open={showPersonalProgress} controls="personal-progress" onToggle={() => setShowPersonalProgress((value) => !value)}>
            <div className="progress-heading">
              <h2 id="student-progress-title">Ваш путь в цифрах</h2>
              <small>Статистика обновляется во время занятий</small>
            </div>
            <div className="stats-grid">
              <div><strong>{learningStats.activeDates.length}</strong><span>дней занятий</span></div>
              <div><strong>{overallProgress.completed}</strong><span>уроков завершено из {overallProgress.total}</span></div>
              <div><strong>{formatStudyTime(learningStats.totalSeconds)}</strong><span>времени в учёбе</span></div>
              <div><strong>{wordProgress.encountered}</strong><span>новых слов пройдено</span></div>
              <div><strong>{wordProgress.mastered}</strong><span>слов выучено</span></div>
              <div><strong>{learningStats.masteredPhrases.length}</strong><span>фраз освоено</span></div>
              <div><strong>{studyStreaks.longest}</strong><span>рекорд без перерыва</span></div>
              <div><strong>{listeningSeconds ? formatStudyTime(listeningSeconds) : "0 мин"}</strong><span>прослушано аудио</span></div>
            </div>
            <ul className="course-progress-list" aria-label="Прогресс по частям курса">
              {overallProgress.parts.map((part) => (
                <li key={part.course}>
                  <span>Часть {part.course} · {COURSE_NAMES[part.course as keyof typeof COURSE_NAMES]}</span>
                  <strong>{part.completed} из {part.total} уроков</strong>
                </li>
              ))}
            </ul>
            <div className="backup-tools">
              <span>{sync.email ? `Прогресс синхронизируется · ${sync.email}` : "Прогресс хранится на этом устройстве"}</span>
              <div>
                <button className="text-button" onClick={exportProgress}>Сохранить копию</button>
                <button className="text-button" onClick={() => importInput.current?.click()}>Восстановить</button>
                <input ref={importInput} type="file" accept="application/json" onChange={importProgress} hidden />
                {sync.email && <button className="text-button" onClick={() => void signOut()}>Выйти</button>}
              </div>
              {(backupMessage || sync.message) && <small>{backupMessage || sync.message}</small>}
            </div>
          </HomeDisclosure>
          <HomeDisclosure label="Достижения" detail={`${achievements.filter((item) => item.unlocked).length} из ${achievements.length} открыто`} open={showAchievements} controls="achievement-list" onToggle={() => setShowAchievements((value) => !value)}>
            <div className="achievement-list">
              {achievements.map((item) => (
                <div className={`achievement ${item.unlocked ? "unlocked" : ""}`} key={item.id} title={`${Math.round(item.progress * 100)}%`}>
                  <span>{item.unlocked ? "✓" : "◇"}</span>
                  <strong>{item.label}</strong>
                  <i><b style={{ width: `${item.progress * 100}%` }} /></i>
                </div>
              ))}
            </div>
          </HomeDisclosure>
          <HomeDisclosure label="Уроки" detail={`Часть ${course} · ${COURSE_NAMES[course]} · ${completedLessonCount}/${selectedSummaries.length} пройдено`} open={showLessons} controls="lesson-panel" onToggle={toggleLessons}>
            <div className="lesson-list-toolbar">
              <span>
                <span className="lesson-course-title">
                  <strong ref={courseHeading} tabIndex={-1} className="selected-course">Часть {course} · {COURSE_NAMES[course]}</strong>
                  <button className="text-button course-parts-button" aria-label={`${showCourseParts ? "Скрыть" : "Показать"} части курса`} aria-expanded={showCourseParts} aria-controls="course-parts" onClick={() => setShowCourseParts((value) => !value)}>
                    Части курса <span aria-hidden="true">{showCourseParts ? "−" : "+"}</span>
                  </button>
                </span>
                <small>{showAllLessons ? "Все уроки" : "Ваши ближайшие уроки"} · {completedLessonCount}/{selectedSummaries.length} пройдено</small>
              </span>
              {(showAllLessons || selectedSummaries.length > (course === 1 ? firstCourseSummaries.length : course === 2 ? visiblePart2Summaries.length : visibleTextSummaries.length)) && (
                <button className="secondary" aria-expanded={showAllLessons} aria-controls="course-lessons" onClick={() => setExpandedCourse(showAllLessons ? null : course)}>
                  {showAllLessons ? "Свернуть список" : "Показать все уроки"}
                </button>
              )}
            </div>
            <div id="course-parts" className="course-switch" role="tablist" aria-label="Части курса" hidden={!showCourseParts}>
              <button
                role="tab"
                aria-selected={course === 1}
                className={course === 1 ? "is-active" : ""}
                onClick={() => chooseCourse(1)}
              >
                1 · Шифахия
              </button>
              <button
                role="tab"
                aria-selected={course === 2}
                className={course === 2 ? "is-active" : ""}
                onClick={() => chooseCourse(2)}
              >
                2 · Чтение {part2Ready ? "" : "🔒"}
              </button>
              <button
                role="tab"
                aria-selected={course === 3}
                className={course === 3 ? "is-active" : ""}
                onClick={() => chooseCourse(3)}
              >
                3 · Акыда {part3Ready ? "" : "🔒"}
              </button>
              <button
                role="tab"
                aria-selected={course === 4}
                className={course === 4 ? "is-active" : ""}
                onClick={() => chooseCourse(4)}
              >
                4 · Фикх {part4Ready ? "" : "🔒"}
              </button>
              <button
                role="tab"
                aria-selected={course === 5}
                className={course === 5 ? "is-active" : ""}
                onClick={() => chooseCourse(5)}
              >
                5 · Грамматика {part5Ready ? "" : "🔒"}
              </button>
              <button
                role="tab"
                aria-selected={course === 6}
                className={course === 6 ? "is-active" : ""}
                onClick={() => chooseCourse(6)}
              >
                6 · Балага {part6Ready ? "" : "🔒"}
              </button>
              <button
                role="tab"
                aria-selected={course === 7}
                className={course === 7 ? "is-active" : ""}
                onClick={() => chooseCourse(7)}
              >
                7 · Логика {part7Ready ? "" : "🔒"}
              </button>
              <button
                role="tab"
                aria-selected={course === 8}
                className={course === 8 ? "is-active" : ""}
                onClick={() => chooseCourse(8)}
              >
                8 · Хадис {part8Ready ? "" : "🔒"}
              </button>
              <button
                role="tab"
                aria-selected={course === 9}
                className={course === 9 ? "is-active" : ""}
                onClick={() => chooseCourse(9)}
              >
                9 · Усуль {part9Ready ? "" : "🔒"}
              </button>
              <button
                role="tab"
                aria-selected={course === 10}
                className={course === 10 ? "is-active" : ""}
                onClick={() => chooseCourse(10)}
              >
                10 · Арбаин {part10Ready ? "" : "🔒"}
              </button>
              <button
                role="tab"
                aria-selected={course === 11}
                className={course === 11 ? "is-active" : ""}
                onClick={() => chooseCourse(11)}
              >
                11 · Тафсир {part11Ready ? "" : "🔒"}
              </button>
            </div>
            {!showAllLessons && completedLessonCount === selectedSummaries.length && (
              <p className="course-complete" role="status">Все уроки этой части пройдены. Можно повторить последний урок или открыть полный список.</p>
            )}
            <div id="course-lessons">
            {course === 2 && (
              <div className="lesson-list">
                {!part2Ready && (
                  <div className="part2-gate">
                    <strong>Вторая часть открывается по итоговому экзамену</strong>
                    <span>
                      Напишите итоговую работу первой части на проходной балл — и уроки второй части
                      станут доступны. Пересдавать можно сколько угодно раз.
                    </span>
                  </div>
                )}
                {visiblePart2Summaries.flatMap((item, index) => {
                  const score = part2Scores[item.id];
                  const result = part2ResultFor(stored.part2Results, item.id);
                  const coreCompleted = score !== undefined;
                  const done = isPart2CourseLessonComplete(item, stored);
                  const audioHref = listeningHref(item.id, 2);
                  const listeningCompleted = isLaterListeningComplete(item.id, 2, stored);
                  const listeningLeft = coreCompleted && audioHref && !listeningCompleted;
                  const parked = part2Sessions[item.id];
                  const locked = !unlockedPart2.has(item.id);
                  // The course runs through one book after another, so the list
                  // says where each one starts.
                  const opensBook = visiblePart2Summaries[index - 1]?.book !== item.book;
                  const shelf = part2Summaries.filter((other) => other.book === item.book);
                  const card = (
                    <div className={`lesson-card ${done ? "is-done" : ""} ${locked ? "is-locked" : ""}`} key={`p2-${item.id}`}>
                      <div className="lesson-number">{String(item.id).padStart(2, "0")}</div>
                      <div className="lesson-copy">
                        {!showAllLessons && <div className="lesson-window-label">{lessonWindowLabel(item.id)}</div>}
                        {/* The book stands over the whole run of its lessons, so the card names only its own place. */}
                        <div className="lesson-label">Часть 2 · урок {item.id}</div>
                        <h2>{item.title}</h2>
                        <p>
                          {plural(item.wordCount, "новое слово", "новых слова", "новых слов")} ·{" "}
                          {plural(item.sentenceCount, "фраза", "фразы", "фраз")} для чтения
                        </p>
                        <div className="chips">{item.storyTitles.map((title) => <span key={title}>{title}</span>)}</div>
                        {audioHref && !locked && !listeningLeft && (
                          <a className="listening-link" href={audioHref}>
                            Текст и аудио{listeningCompleted && <span aria-hidden="true"> · ✓</span>}
                          </a>
                        )}
                        {listeningLeft && <p className="lesson-stage-status">Чтение пройдено · остались текст и аудио</p>}
                      </div>
                      {locked ? (
                        <button className="locked" disabled>Закрыто <span>🔒</span></button>
                      ) : listeningLeft ? (
                        <div className="lesson-actions">
                          <a className="primary listening-link" href={audioHref}>Текст и аудио <span aria-hidden="true">→</span></a>
                          <button className="repeat" popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startPart2(item.id, "start")}>
                            Повторить <span>→</span>
                          </button>
                        </div>
                      ) : done ? (
                        <div className="lesson-actions">
                          <button className="done" disabled>Пройден <span>✓</span></button>
                          <button className="repeat" popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startPart2(item.id, "start")}>
                            Повторить <span>→</span>
                          </button>
                        </div>
                      ) : (
                        <button className="primary" popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startPart2(item.id)}>
                          {parked ? "Продолжить" : "Начать урок"} <span>→</span>
                        </button>
                      )}
                      {coreCompleted && result && <div className="card-score">✓ {part2ResultLabel(result)}{result.revision === "legacy" && " · прежняя редакция"}</div>}
                    </div>
                  );
                  if (!opensBook) return [card];
                  return [
                    <div className="book-divider" key={`book-${item.book}-${item.id}`}>
                      <strong>{item.book}</strong>
                      <span>
                        уроки {shelf[0].id}–{shelf[shelf.length - 1].id} ·{" "}
                        {plural(shelf.length, "урок", "урока", "уроков")}
                      </span>
                    </div>,
                    card,
                  ];
                })}
              </div>
            )}

            {isTextCourse(course) && (
              <div className="lesson-list">
                {textCourseProgress[course].ready || (
                  <div className="part2-gate">
                    <strong>{TEXT_COURSE_GATES[course].title}</strong>
                    <span>{TEXT_COURSE_GATES[course].explains}</span>
                  </div>
                )}
                {visibleTextSummaries.flatMap((item, index, all) => {
                  const { scores, sessions, unlocked } = textCourseProgress[course];
                  const score = scores[item.id];
                  const coreCompleted = score !== undefined;
                  const audioHref = listeningHref(item.id, course);
                  const listeningCompleted = isLaterListeningComplete(item.id, course, stored);
                  const listeningLeft = coreCompleted && !!audioHref && !listeningCompleted;
                  const done = coreCompleted && !listeningLeft;
                  const parked = sessions[item.id];
                  const locked = !unlocked.has(item.id);
                  // The course runs through one book after another, so the list
                  // says where each one starts.
                  const opensBook = all[index - 1]?.book !== item.book;
                  const shelf = TEXT_COURSES[course].summaries.filter((other) => other.book === item.book);
                  // A book that runs straight through has no division to draw:
                  // only the creed book has بَاب chapters, only the fiqh one
                  // كِتَاب sections.
                  const opensSection =
                    item.section !== undefined &&
                    (opensBook || all[index - 1]?.section !== item.section);
                  // Within its book: two books of one course can divide themselves
                  // into parts of the same name — both logic books open with
                  // «Введение и основы» — and a range spanning both would count
                  // lessons the divider does not head.
                  const chapter = TEXT_COURSES[course].summaries.filter(
                    (other) => other.book === item.book && other.section === item.section,
                  );
                  const key = `p${course}`;
                  const card = (
                    <div className={`lesson-card ${done ? "is-done" : ""} ${locked ? "is-locked" : ""}`} key={`${key}-${item.id}`}>
                      <div className="lesson-number">{String(item.id).padStart(2, "0")}</div>
                      <div className="lesson-copy">
                        {!showAllLessons && <div className="lesson-window-label">{lessonWindowLabel(item.id)}</div>}
                        <div className="lesson-label">
                          {/* The finer division of the book turns over too often
                              to head a run of the list, so it is named here. */}
                          Часть {course} · урок {item.id}
                          {item.chapter ? ` · ${item.chapter}` : ""}
                        </div>
                        <h2>{item.title}</h2>
                        <p className="lesson-arabic-title" lang="ar" dir="rtl">{item.arabicTitle}</p>
                        <p>
                          {/* A lesson can bring no new words: the glossary is
                              cumulative, and the card says so rather than
                              printing «0 новых слов». */}
                          {item.wordCount
                            ? `${plural(item.wordCount, "новое слово", "новых слова", "новых слов")} · `
                            : "только чтение · "}
                          {plural(item.fragmentCount, "фрагмент", "фрагмента", "фрагментов")} текста
                        </p>
                        {audioHref && !locked && !listeningLeft && (
                          <a className="listening-link" href={audioHref}>Текст и аудио{listeningCompleted && <span aria-hidden="true"> · ✓</span>}</a>
                        )}
                        {listeningLeft && <p className="lesson-stage-status">Чтение пройдено · остались текст и аудио</p>}
                      </div>
                      {locked ? (
                        <button className="locked" disabled>Закрыто <span>🔒</span></button>
                      ) : listeningLeft ? (
                        <div className="lesson-actions">
                          <a className="primary listening-link" href={audioHref}>Текст и аудио <span aria-hidden="true">→</span></a>
                          <button className="repeat" popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startTextCourse(course, item.id, "start")}>
                            Повторить <span>→</span>
                          </button>
                        </div>
                      ) : done ? (
                        <div className="lesson-actions">
                          <button className="done" disabled>Пройден <span>✓</span></button>
                          <button className="repeat" popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startTextCourse(course, item.id, "start")}>
                            Повторить <span>→</span>
                          </button>
                        </div>
                      ) : (
                        <button className="primary" popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startTextCourse(course, item.id)}>
                          {parked ? "Продолжить" : "Начать урок"} <span>→</span>
                        </button>
                      )}
                      {coreCompleted && (
                        <div className="card-score">
                          {course === 3
                            ? `✓ ${plural(score, "балл", "балла", "баллов")}`
                            : item.wordCount ? `✓ ${score}/${item.wordCount}` : "✓ прочитан"}
                        </div>
                      )}
                    </div>
                  );
                  if (!opensBook && !opensSection) return [card];
                  return [
                    ...(opensBook
                      ? [
                          <div className="book-divider" key={`${textCourseDividerKey(course, item, "book")}-${item.id}`}>
                            <strong>{item.book}</strong>
                            <span>
                              уроки {shelf[0].id}–{shelf[shelf.length - 1].id} ·{" "}
                              {plural(shelf.length, "урок", "урока", "уроков")}
                            </span>
                          </div>,
                        ]
                      : []),
                    ...(opensSection
                      ? [
                          <div className="book-divider is-section" key={`${textCourseDividerKey(course, item, "section")}-${item.id}`}>
                            <strong>{item.section}</strong>
                            <span>
                              {chapter.length > 1
                                ? `уроки ${chapter[0].id}–${chapter[chapter.length - 1].id} · ${plural(chapter.length, "урок", "урока", "уроков")}`
                                : `урок ${chapter[0].id}`}
                            </span>
                          </div>,
                        ]
                      : []),
                    card,
                  ];
                })}
              </div>
            )}

            {course === 1 && (
            <div className="lesson-list">
              {firstCourseSummaries.map((item) => {
                const saved = savedScores[item.id];
                const unfinished = savedSessions[item.id];
                const coreCompleted = isLessonComplete(item, stored);
                const completed = isCourseLessonComplete(item, stored);
                const audioHref = listeningHref(item.id);
                const listeningCompleted = stored.listening[item.id]?.completed === true;
                const listeningLeft = coreCompleted && audioHref && !listeningCompleted;
                // The words are done but the grammar block still owes an answer.
                const grammarLeft = saved !== undefined && !coreCompleted;
                const locked = !unlockedLessons.has(item.id);
                const opensAfter = lessonSummaries[lessonSummaries.findIndex((summary) => summary.id === item.id) - 1];
                const card = (
                  <div className={`lesson-card ${completed ? "is-done" : ""} ${locked ? "is-locked" : ""}`} key={item.id}>
                    <div className="lesson-number">{String(item.id).padStart(2, "0")}</div>
                    <div className="lesson-copy">
                      {!showAllLessons && <div className="lesson-window-label">{lessonWindowLabel(item.id)}</div>}
                      <div className="lesson-label">Урок {item.id} · <span dir="rtl">{item.arabicTitle}</span></div>
                      <h2>{item.title}</h2>
                      <p>{item.description}{visiblePartCount(item) > 1 ? ` · в ${visiblePartCount(item)} части` : ""}</p>
                      <div className="chips">{item.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
                      {audioHref && !locked && !listeningLeft && (
                        <a className="listening-link" href={audioHref}>
                          Текст и аудио{listeningCompleted && <span aria-hidden="true"> · ✓</span>}
                        </a>
                      )}
                      {listeningLeft && <p className="lesson-stage-status">Слова и задания пройдены · остались текст и аудио</p>}
                      {hasVisibleReading(item.id, readingByLesson) && !locked && (() => {
                        const read = savedReadings[item.id];
                        const due = read && read.nextReview <= today;
                        return (
                          <button className={`reading-link ${due ? "is-due" : ""}`} popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startReading(item.id)}>
                            ◫ Чтение
                            {read ? (due ? " · сегодня повтор" : ` · следующее чтение ${read.nextReview}`) : ""}
                          </button>
                        );
                      })()}
                    </div>
                    {locked ? (
                      <button className="locked" disabled title={`Откроется после урока ${opensAfter?.id}`}>
                        Закрыто <span>🔒</span>
                      </button>
                    ) : grammarLeft ? (
                      <button className="repeat" popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startGrammar(item.id)}>
                        Грамматика <span>→</span>
                      </button>
                    ) : listeningLeft ? (
                      <div className="lesson-actions">
                        <a className="primary listening-link" href={audioHref}>Текст и аудио <span aria-hidden="true">→</span></a>
                        <button className="repeat" popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startLesson(item.id)}>
                          Повторить слова <span>→</span>
                        </button>
                      </div>
                    ) : completed ? (
                      <div className="lesson-actions">
                        <button className="done" disabled>Пройден <span>✓</span></button>
                        {/* A repeat resumes silently where it stopped, so the
                            label stays a repeat rather than turning into a
                            "continue" the learner never asked for. */}
                        <button className="repeat" popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startLesson(item.id)}>
                          Повторить <span>→</span>
                        </button>
                      </div>
                    ) : (
                      <button className="primary" popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startLesson(item.id)}>
                        {unfinished ? "Продолжить" : "Начать урок"} <span>→</span>
                      </button>
                    )}
                    {coreCompleted && (
                      <div className="card-score">
                        {/* A result earned before the lesson grew is shown on its
                            own: printing it over today's larger total would read
                            as a loss the learner never suffered. */}
                        ✓ {saved}{savedScoreTotals[item.id] === undefined ? " верных" : `/${savedScoreTotals[item.id]}`}
                        {GRAMMAR_ENABLED && item.grammarQuestionCount > 0 &&
                          ` · грамматика ${savedGrammarScores[item.id]}/${item.grammarQuestionCount}`}
                      </div>
                    )}
                    {grammarLeft && (
                      <div className="card-lock">
                        {savedGrammarScores[item.id] === undefined
                          ? "Осталась грамматика"
                          : `Грамматика ${savedGrammarScores[item.id]}/${item.grammarQuestionCount} · нужно ${grammarPassMark(item.grammarQuestionCount)}`}
                      </div>
                    )}
                    {locked && opensAfter && <div className="card-lock">Сначала урок {opensAfter.id}</div>}
                  </div>
                );

                return card;
              })}
              {examSummaries.map((declared) => {
                // While grammar is hidden the paper is shorter, and its pass mark
                // moves with it.
                const paper = visibleExamSummary(declared);

                const ready = examReadiness(paper, lessonSummaries, stored);
                const result = savedExams[paper.id];
                const passed = isExamPassed(paper, result?.best);
                if (!showAllLessons && (passed || !ready.open)) return null;
                // A paper parked before grammar was hidden no longer fits the
                // shorter one, so the card must not promise to continue it.
                const written = examSession?.examId === paper.id ? examSession : null;
                const parked = written && written.order.length === paper.questionCount ? written : null;
                return (
                  <div
                    className={`lesson-card exam-card ${passed ? "is-done" : ""} ${ready.open ? "" : "is-locked"}`}
                    key={`exam-${paper.id}`}
                  >
                    <div className="lesson-number">✦</div>
                    <div className="lesson-copy">
                      <div className="lesson-label">Экзамен · после урока {paper.afterLesson}</div>
                      <h2>{paper.title}</h2>
                      <p>
                        {plural(paper.questionCount, "вопрос", "вопроса", "вопросов")}
                        {paper.grammarCount > 0 ? ` · грамматики ${paper.grammarCount}` : ""} · проходной
                        балл {examPassMark(paper.questionCount)}
                      </p>
                      <div className="chips">
                        <span>Лексика</span>
                        {paper.grammarCount > 0 && <span>Грамматика</span>}
                      </div>
                    </div>
                    {ready.open ? (
                      <button className={passed ? "repeat" : "primary"} popoverTarget="main-menu" popoverTargetAction="hide" onClick={() => startExam(paper.id)}>
                        {parked ? "Продолжить" : passed || result ? "Пересдать" : "Начать"} <span>→</span>
                      </button>
                    ) : (
                      <button className="locked" disabled>Закрыто <span>🔒</span></button>
                    )}
                    {result && (
                      <div className="card-score">
                        {passed ? "✓" : "•"} {result.best}/{paper.questionCount}
                      </div>
                    )}
                    {!ready.open && (
                      <div className="card-lock">Пройдено {ready.done} из {ready.total} уроков</div>
                    )}
                  </div>
                );
              })}
            </div>

            )}

            </div>
          </HomeDisclosure>
          <HomeShortcut label="Подкаст дня" detail="Один выпуск на арабском в день — своя серия и свой календарь" href="/podcasts/" />
          <HomeShortcut label="Темы наизусть" detail="Разбор темы по вашей книге: припоминание, расчёты и расписание" href="/topics/" badge={topicsDue} />
        </div>
      </aside>

      {!["home", "result", "exam-result", "p2-result", "text-result"].includes(view) && (
        <div className="lesson-progress" aria-label="Прогресс урока">
          <button className="close" onClick={() => setView("home")} aria-label="Закрыть урок">×</button>
          {parts.length > 1 && (view === "learn" || view === "practice" || view === "grammar") && (
            <span className="part-badge">
              {grammarPart ? "Грамматика" : `Часть ${partIndex + 1} из ${parts.length}`}
            </span>
          )}
          {view === "reading" && <span className="part-badge">Чтение</span>}
          {view === "exam" && <span className="part-badge">Экзамен</span>}
          {(view.startsWith("p2-") || view.startsWith("text-")) && (
            <span className="part-badge">
              {view.endsWith("-learn") ? "Слова" : view === "p2-listening" ? "Текст и аудио"
                : view.endsWith("-practice") || view === "p2-vocabulary" ? "Задания" : "Чтение"}
            </span>
          )}
          {view !== "reading" && view !== "p2-reading" && view !== "p2-listening" && view !== "text-reading" && (
          <div className="track"><span style={{ width: `${Math.min(progress, 100)}%` }} /></div>
          )}
          <span className="counter">
            {view === "p2-listening" ? "Шаг 4 из 5" : view === "p2-reading"
              ? `${plural(part2?.stories.length ?? 0, "рассказ", "рассказа", "рассказов")}`
              : view === "text-reading"
                ? `${plural(textLesson?.fragments.length ?? 0, "фрагмент", "фрагмента", "фрагментов")}`
              : view === "p2-learn"
                ? `${stepIndex + 1 - (p2PlanStep?.groupStart ?? 0)}/${p2PlanStep ? p2PlanStep.groupEnd - p2PlanStep.groupStart : p2Words.length}`
                : view === "p2-vocabulary" && p2PlanStep
                  ? `${stepIndex + 1 - p2PlanStep.blockStart * 2}/${(p2PlanStep.blockEnd - p2PlanStep.blockStart) * 2}`
                : view === "p2-practice"
                  ? `${stepIndex + 1}/${p2ActiveTasks.length}`
                  : view === "text-learn"
                    ? `${stepIndex + 1}/${textWords.length}`
                    : view === "text-practice"
                      ? `${stepIndex + 1}/${textTasks.length}`
                  : view === "exam"
              ? `${Math.min(examIndex + 1, examOrder.length)}/${examOrder.length}`
              : view === "reading"
              ? `${plural(reading?.texts.length ?? 0, "текст", "текста", "текстов")}`
              : view === "learn"
              ? `${cardIndex + 1}/${words.length}`
              : view === "grammar"
                ? `Правило ${ruleIndex + 1}/${grammarRules.length}`
                : view === "review"
                  ? `${Math.min(activeReviewIndex + 1, reviewQueue.length)}/${reviewQueue.length}`
                  : `${questionIndex - (part?.questionStart ?? 0) + 1}/${(part?.questionEnd ?? 0) - (part?.questionStart ?? 0)}`}
          </span>
        </div>
      )}

      {view === "home" && (
        <section className="home-view">
          <h1>Учимся через<br /><em>повторение и практику</em></h1>

          <ResumeAudio />

          <div className="daily-review">
            <div>
              <span className="daily-icon">◷</span>
              <div>
                <strong>{dueCards.length ? `${plural(dueCards.length, "карточка", "карточки", "карточек")} на сегодня` : "Всё повторено на сегодня"}</strong>
                <small>{holidayReview ? "Каникулы до 10 января · только вчерашние слова, по одному разу"
                  : dueCards.length ? `Около ${Math.max(1, Math.ceil(dueCards.length / 4))} мин · трудные формы вернутся в очередь`
                    : `${plural(learnedCards, "направление", "направления", "направлений")} уже в памяти`}</small>
              </div>
            </div>
            <button className="primary" onClick={startDailyReview} disabled={!dueCards.length}>
              {dueCards.length ? "Повторить сейчас" : "Готово ✓"}
            </button>
          </div>

          {listeningCatalog.some((entry) => (entry.courseId ?? 1) >= 2) && (
            <div className="daily-review listening-due" aria-label="Повторение аудио">
              <div>
                <span className="daily-icon" aria-hidden="true">▶</span>
                <div>
                  <strong>{audioReviewQueue.length
                    ? `${plural(audioReviewQueue.length, "аудиоурок", "аудиоурока", "аудиоуроков")} на повторение`
                    : "Повторение аудио"}</strong>
                  <small>{audioReviewQueue.length
                    ? `Около ${Math.max(1, Math.ceil(audioReviewQueue.reduce((total, entry) => total + (entry.duration ?? 0), 0) / 60))} мин · слушайте и повторяйте вслух`
                    : nextAudioReview
                      ? `Следующее повторение ${new Date(`${nextAudioReview}T12:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}`
                      : studiedAudio.length ? "Все семь повторений завершены"
                        : "После изучения аудиоурока здесь появятся повторения"}</small>
                </div>
              </div>
              {audioReviewHref
                ? <a className="primary listening-review-action" href={audioReviewHref}>Повторить аудио <span>→</span></a>
                : <button className="primary" disabled>Повторить аудио</button>}
            </div>
          )}

          {dueReadings.length > 0 && (
            <div className="daily-review reading-due">
              <div>
                <span className="daily-icon">◫</span>
                <div>
                  <strong>{plural(dueReadings.length, "текст", "текста", "текстов")} на повторное чтение</strong>
                  <small>{READING_SOURCE} · перевод открывается по нажатию</small>
                </div>
              </div>
              <button className="primary" onClick={() => startReading(dueReadings[0])}>
                Читать <span>→</span>
              </button>
            </div>
          )}

          {learningStep?.kind === "exam" && finalExam && (
            <button className="continue-learning" onClick={continueHomeLesson}>
              <span className="continue-mark">▶</span>
              <span className="continue-copy">
                <small>Продолжить обучение</small>
                <strong>Часть 1 · {finalExam.title}</strong>
                <em>{continueExamSession
                  ? `Продолжите с вопроса ${continueExamSession.index + 1} из ${continueExamSession.order.length}`
                  : "Уроки первой части пройдены · сдайте экзамен, чтобы открыть часть 2"}</em>
              </span>
              <span className="continue-action">{continueExamSession ? "Продолжить экзамен" : "Начать экзамен"} <b>→</b></span>
            </button>
          )}

          {continueLesson && (
            <div className="continue-learning-group">
              {continueIsListening ? (
                <a className="continue-learning" href={continueListeningHref}>
                  <span className="continue-mark">▶</span>
                  <span className="continue-copy">
                    <small>Продолжить обучение</small>
                    <strong>Часть {continueCourse} · Урок {continueLesson.id}. {continueLesson.title}</strong>
                    <em>{continueCourse !== 1 ? "Чтение пройдено" : "Слова и задания пройдены"} · остались текст и аудио</em>
                  </span>
                  <span className="continue-action">Текст и аудио <b>→</b></span>
                </a>
              ) : <button
                className="continue-learning"
                onClick={continueHomeLesson}
              >
                <span className="continue-mark">▶</span>
                <span className="continue-copy">
                  <small>{continueSession ? "Продолжить обучение" : "Следующий шаг"}</small>
                  <strong>Часть {continueCourse} · Урок {continueLesson.id}. {continueLesson.title}</strong>
                  <em>{continueSession ? (continueCourse === 1 && latestSession?.lessonId === continueLesson.id
                    ? latestSessionPosition || "Продолжите с места остановки" : "Продолжите с места остановки")
                    : "Начните урок — прогресс будет сохранён автоматически"}</em>
                  {continueCourse === 1 && <i><b style={{ width: `${continueSession && latestSession?.lessonId === continueLesson.id ? Math.min(latestSessionProgress, 100) : 0}%` }} /></i>}
                </span>
                <span className="continue-action">{continueSession ? "Продолжить" : "Начать урок"} <b>→</b></span>
              </button>}
              {continueListeningHref && !continueIsListening && <a className="listening-link continue-listening" href={continueListeningHref}>Текст и аудио</a>}
            </div>
          )}

          {/* Once signed in the panel has nothing left to say, so it goes away
              and the account lives in the quiet line under the lesson list. */}
          {sync.status !== "off" && !sync.email && (
            <div className="account-panel">
              <div className="account-copy">
                <strong>Занимаетесь с нескольких устройств?</strong>
                <span>Войдите через Google — пароль не нужен. Прогресс объединится с тем, что уже пройдено здесь, ничего не потеряется.</span>
              </div>
              <div className="account-actions">
                <button className="secondary google-button" onClick={() => void signInWithGoogle()} disabled={sync.status === "working"}>
                  <GoogleMark />
                  {sync.status === "working" ? "Открываем…" : "Войти через Google"}
                </button>
              </div>
              {sync.message && <small>{sync.message}</small>}
            </div>
          )}

        </section>
      )}

      {!lesson && !view.startsWith("p2-") && !view.startsWith("text-") && !["home", "review", "reading", "exam", "exam-result"].includes(view) && (
        <section className="study-view">
          <p className="instruction">Загружаем урок…</p>
        </section>
      )}

      {view === "learn" && lesson && deck && currentWord && (
        <section className="study-view">
          <div className="stage-label"><span>{deckIndex + 1}</span>{deck.title}</div>
          <div className={`repeat-badge ${round === 2 ? "active" : ""}`}>
            {round === 1 ? "Первое знакомство" : "Повторение без спешки"} · круг {round} из 2
          </div>
          <p className="instruction">{revealed ? "Прочитайте перевод и повторите слово вслух" : round === 1 ? "Познакомьтесь со словом и попробуйте его произнести" : "Попробуйте вспомнить значение до открытия ответа"}</p>
          <article className={`word-card ${revealed ? "is-revealed" : ""}`}>
            <div className="card-ornament">•</div>
            <button className="sound" onClick={() => speak(currentWord.arabic)} aria-label="Прослушать произношение">◖))</button>
            <div className="arabic-word" lang="ar" dir="rtl">{currentWord.arabic}</div>
            <div className="divider" />
            {revealed ? (
              <div className="translation"><strong>{currentWord.russian}</strong>{currentWord.note && <small>{currentWord.note}</small>}</div>
            ) : <div className="hidden-translation">перевод скрыт</div>}
          </article>
          <div className="study-actions">
            {!revealed ? (
              <button className="primary wide" onClick={() => setRevealed(true)}>Показать перевод</button>
            ) : (
              <><button className="secondary" onClick={() => rateLearningCard(false)}>Пока трудно</button><button className="primary" onClick={() => rateLearningCard(true)}>Запомнил <span>→</span></button></>
            )}
          </div>
          <button className="text-button" onClick={() => speak(currentWord.arabic)}>Прослушать ещё раз</button>
        </section>
      )}

      {view === "grammar" && lesson?.grammar && currentRule && (
        <section className="study-view grammar-view">
          <div className="stage-label"><span>{currentRule.kind === "nahw" ? "ن" : "ص"}</span>
            {currentRule.kind === "nahw" ? "Нахв · строение предложения" : "Сарф · строение слова"}
          </div>
          <div className="repeat-badge active">{lesson.grammar.title}</div>
          <p className="instruction">{ruleIndex === 0 ? lesson.grammar.intro : "Прочитайте правило и разберите примеры"}</p>
          <article className="rule-card">
            <header>
              <h2>{currentRule.title}</h2>
              {currentRule.term && <span className="rule-term" lang="ar" dir="rtl">{currentRule.term}</span>}
              {currentRule.termSound && <span className="rule-sound">{currentRule.termSound}</span>}
              {currentRule.pattern && <span className="rule-pattern" lang="ar" dir="rtl">{currentRule.pattern}</span>}
            </header>
            <p className="rule-text">{currentRule.explanation}</p>
            <ul className="rule-examples">
              {currentRule.examples.map((example) => (
                <li key={example.arabic}>
                  <b lang="ar" dir="rtl">{example.arabic}</b>
                  <span>{example.russian}</span>
                  {example.note && <small lang="ar" dir="rtl">{example.note}</small>}
                  <button className="mini-inline-sound" onClick={() => speak(example.arabic)} aria-label="Прослушать">◖))</button>
                </li>
              ))}
            </ul>
          </article>
          <div className="study-actions">
            {ruleIndex > 0 && (
              <button className="secondary" onClick={() => setRuleIndex((value) => value - 1)}>Назад</button>
            )}
            <button
              className={`primary ${ruleIndex > 0 ? "" : "wide"}`}
              onClick={nextRule}
            >
              {ruleIndex < grammarRules.length - 1 ? "Дальше" : "К заданиям"} <span>→</span>
            </button>
          </div>
        </section>
      )}

      {view === "reading" && reading && (
        <section className="study-view reading-view">
          <div className="stage-label"><span>◫</span>Чтение · {reading.source}</div>
          <p className="instruction">
            Читайте вслух целиком. Если предложение не сложилось — нажмите на него, и появится перевод.
          </p>
          {reading.texts.map((text, textIndex) => (
            <article className="reading-text" key={text.title}>
              <h3>{text.title}</h3>
              {text.sentences.map((line, lineIndex) => {
                const id = `${textIndex}-${lineIndex}`;
                const open = openLines.includes(id);
                return (
                  <div className={`reading-line ${open ? "is-open" : ""}`} key={id}>
                    <div className="reading-row">
                      <button
                        className="reading-arabic"
                        lang="ar"
                        dir="rtl"
                        onClick={() => setOpenLines((items) =>
                          open ? items.filter((value) => value !== id) : [...items, id])}
                        aria-expanded={open}
                      >
                        {line.arabic}
                      </button>
                      <button className="reading-sound" onClick={() => speak(line.arabic)} aria-label="Прослушать предложение">◖))</button>
                    </div>
                    {open && <p className="reading-russian">{line.russian}</p>}
                  </div>
                );
              })}
            </article>
          ))}
          <div className="study-actions">
            <button className="secondary" onClick={() => setView("home")}>Вернуться позже</button>
            <button className="primary" onClick={finishReading}>Прочитал <span>✓</span></button>
          </div>
          <p className="reading-note">
            Слова этих текстов не попадают в карточки — это чтение, а не новый список для заучивания.
          </p>
        </section>
      )}

      {view === "p2-learn" && part2 && p2Word && (
        <section className="study-view" data-part2-stage="learn">
          <div className="stage-label"><span>1</span>Новые слова урока{p2PlanStep && ` · блок ${p2PlanStep.block + 1} из ${p2PlanStep.blockCount}`}</div>
          <div className="repeat-badge active">{part2.title} · круг {p2Round} из 2 · слово {stepIndex + 1 - (p2PlanStep?.groupStart ?? 0)} из {p2PlanStep ? p2PlanStep.groupEnd - p2PlanStep.groupStart : p2Words.length}</div>
          <p className="instruction">
            {revealed
              ? "Прочитайте перевод и вспомните значение слова"
              : "Познакомьтесь со словом и попробуйте его произнести"}
          </p>
          <article className={`word-card ${revealed ? "is-revealed" : ""}`}>
            <div className="card-ornament">•</div>
            <button className="sound" onClick={() => speak(p2Word.arabic)} aria-label="Прослушать произношение">◖))</button>
            <div className="arabic-word" lang="ar" dir="rtl">{p2Word.arabic}</div>
            <div className="divider" />
            {revealed ? (
              <div className="translation">
                <strong>{p2Word.russian}</strong>
              </div>
            ) : <div className="hidden-translation">перевод скрыт</div>}
          </article>
          <div className="study-actions">
            {!revealed ? (
              <button className="primary wide" onClick={() => setRevealed(true)}>Показать перевод</button>
            ) : (
              <>
                <button className="secondary" onClick={() => ratePart2Card(false)}>Пока трудно</button>
                <button className="primary" onClick={() => ratePart2Card(true)}>Запомнил <span>→</span></button>
              </>
            )}
          </div>
        </section>
      )}

      {(view === "p2-vocabulary" || view === "p2-practice") && part2 && p2Task && (
        <section className="practice-view" data-part2-stage={view === "p2-vocabulary" ? "vocabulary" : "context"}>
          <div className="stage-label"><span>{view === "p2-vocabulary" ? 2 : 5}</span>{view === "p2-vocabulary" ? `Закрепляем новые слова${p2PlanStep ? ` · блок ${p2PlanStep.block + 1} из ${p2PlanStep.blockCount}` : ""}` : "Закрепляем слова в предложениях"}</div>
          <div className="repeat-badge active">{part2.title} · задание {stepIndex + 1 - (p2PlanStep?.blockStart ?? 0) * 2} из {p2PlanStep ? (p2PlanStep.blockEnd - p2PlanStep.blockStart) * 2 : p2ActiveTasks.length}</div>
          <p className="instruction">
            {view === "p2-vocabulary" ? (p2Task.promptLang === "ar" ? "Вспомните перевод на русский" : "Вспомните слово на арабском")
              : p2Task.prompt.includes(BLANK)
              ? "Какое слово стояло на месте пропуска"
              : "Что говорит эта фраза"}
          </p>
          <div className="prompt-card">
            <span>{p2Task.promptLang === "ar" ? "Арабский" : "Русский"}</span>
            <strong className={p2Task.promptLang === "ar" ? "arabic-prompt" : "russian-prompt"} dir={promptDirection(p2Task.prompt, p2Task.promptLang)}>
              {p2Task.prompt}
            </strong>
          </div>
          <div className="options">
            {p2Options.map((option) => {
              const state = selected
                ? option === p2Task.answer ? "correct" : option === selected ? "wrong" : "dimmed"
                : "";
              return (
                <button key={option} className={state} onClick={() => answerPart2(option)} disabled={!!selected}>
                  <span dir={/[\u0400-\u04FF]/.test(option) || !/[\u0600-\u06FF]/.test(option) ? "ltr" : "rtl"}>{option}</span>
                  {state === "correct" && <b>✓</b>}{state === "wrong" && <b>×</b>}
                </button>
              );
            })}
          </div>
          {selected && (
            <div className={`feedback ${selected === p2Task.answer ? "good" : "bad"}`}>
              <div>
                <strong>{selected === p2Task.answer ? "Верно!" : "Почти получилось"}</strong>
                <p>{p2Task.explanation}</p>
              </div>
              <button className="primary" onClick={nextPart2Task}>
                {view === "p2-vocabulary"
                  ? !p2NextPlanStep ? "К чтению" : p2NextPlanStep.view === "learn" ? "Следующий блок" : "Дальше"
                  : stepIndex === p2ActiveTasks.length - 1 ? "Завершить урок" : "Дальше"} <span>→</span>
              </button>
            </div>
          )}
        </section>
      )}

      {view === "p2-reading" && part2 && (
        <section className="study-view reading-view" data-part2-stage="reading">
          <div className="stage-label"><span>3</span>Чтение · {part2.book}</div>
          <p className="instruction">
            Читайте вслух целиком. Если предложение не сложилось — нажмите на него, и появится перевод.
          </p>
          {part2.stories.map((story, storyIndex) => (
            <article className="reading-text" key={`${story.title}-${storyIndex}`}>
              <h3 lang="ar" dir="rtl">{story.arabicTitle || story.title}</h3>
              <p className="story-title">{story.title}</p>
              {story.sentences.map((line, lineIndex) => {
                const id = `${storyIndex}-${lineIndex}`;
                const open = stepOpen.includes(id);
                return (
                  <div className={`reading-line ${open ? "is-open" : ""}`} key={id}>
                    <div className="reading-row">
                      <button
                        className="reading-arabic"
                        lang="ar"
                        dir="rtl"
                        aria-expanded={open}
                        onClick={() => setStepOpen((items) => open ? items.filter((value) => value !== id) : [...items, id])}
                      >
                        {line.arabic}
                      </button>
                      <button className="reading-sound" onClick={() => speak(line.arabic)} aria-label="Прослушать предложение">◖))</button>
                    </div>
                    {open && <p className="reading-russian">{line.russian}</p>}
                  </div>
                );
              })}
            </article>
          ))}
          <div className="study-actions">
            <button className="secondary" onClick={() => setView("home")}>Вернуться позже</button>
            <button className="primary" onClick={finishPart2Reading}>{hasListening(part2.id, 2) && !isLaterListeningComplete(part2.id, 2, stored) ? "К тексту и аудио" : "К закреплению"} <span>→</span></button>
          </div>
        </section>
      )}

      {view === "p2-listening" && part2 && (
        <section className="study-view reading-view" data-part2-stage="listening">
          <div className="stage-label"><span>4</span>Текст и аудио · урок {part2.id}</div>
          <p className="instruction">Прослушайте запись с текстом и нажмите «Прослушал». Затем закрепите слова в предложениях.</p>
          <iframe ref={lessonListeningFrame} className="lesson-listening-frame" title="Текст и аудио урока"
            src={`${listeningHref(part2.id, 2)}&embedded=1`} />
          <div ref={attachLessonPlayer} className="lesson-listening-controls" data-lesson-player="" hidden />
          <div className="study-actions">
            <button className="primary wide" disabled={!isLaterListeningComplete(part2.id, 2, stored)} onClick={beginPart2Context}>К закреплению <span>→</span></button>
          </div>
        </section>
      )}

      {view === "p2-result" && part2 && (
        <section className="study-view result-view" data-part2-stage="result">
          <div className="result-mark">✓</div>
          <h2>Урок {part2.id} пройден</h2>
          <p className="result-score">{p2VocabularyScore} из {p2VocabularyTasks.length} · перевод слов</p>
          <p className="result-score">{stepScore} из {p2Tasks.length} · слова в предложениях</p>
          <p className="instruction">
            {plural(p2Words.length, "новое слово", "новых слова", "новых слов")} ушли в повторение —
            они вернутся вместе со словами первой части.
          </p>
          <div className="study-actions">
            <button className="secondary" onClick={() => setView("home")}>Вернуться к курсу</button>
            {listeningHref(part2.id, 2) && !isLaterListeningComplete(part2.id, 2, stored) ? (
              <a className="primary result-listening" href={listeningHref(part2.id, 2)}>Текст и аудио <span>→</span></a>
            ) : part2Summaries.some((item) => item.id === part2.id + 1) && (
              <button className="primary" onClick={() => startPart2(part2.id + 1)}>
                Следующий урок <span>→</span>
              </button>
            )}
          </div>
        </section>
      )}

      {view === "text-learn" && textLesson && textWord && (
        <section className="study-view">
          <div className="stage-label"><span>1</span>Новые слова урока</div>
          <div className="repeat-badge active">{textLesson.title} · слово {stepIndex + 1} из {textWords.length}</div>
          <p className="instruction">
            {revealed
              ? "Это слово встретится вам в тексте урока"
              : "Познакомьтесь со словом и попробуйте его произнести"}
          </p>
          <article className={`word-card ${revealed ? "is-revealed" : ""}`}>
            <div className="card-ornament">•</div>
            <button className="sound" onClick={() => speak(textWord.arabic)} aria-label="Прослушать произношение">◖))</button>
            <div className="arabic-word" lang="ar" dir="rtl">{textWord.arabic}</div>
            <div className="divider" />
            {revealed ? (
              <div className="translation">
                <strong>{textWord.russian}</strong>
              </div>
            ) : <div className="hidden-translation">перевод скрыт</div>}
          </article>
          <div className="study-actions">
            {!revealed ? (
              <button className="primary wide" onClick={() => setRevealed(true)}>Показать перевод</button>
            ) : (
              <>
                <button className="secondary" onClick={() => rateTextCourseCard(false)}>Пока трудно</button>
                <button className="primary" onClick={() => rateTextCourseCard(true)}>Запомнил <span>→</span></button>
              </>
            )}
          </div>
        </section>
      )}

      {view === "text-practice" && textLesson && textTask && (
        <section className="practice-view">
          <div className="stage-label"><span>2</span>Проверяем слова урока</div>
          <div className="repeat-badge active">{textLesson.title} · задание {stepIndex + 1} из {textTasks.length}</div>
          <p className="instruction">Что означает это слово</p>
          <div className="prompt-card">
            <span>Арабский</span>
            <strong className="arabic-prompt" dir={promptDirection(textTask.prompt, textTask.promptLang)}>
              {textTask.prompt}
            </strong>
          </div>
          <div className="options">
            {textOptions.map((option) => {
              const state = selected
                ? option === textTask.answer ? "correct" : !selectedCorrect && option === selected ? "wrong" : "dimmed"
                : "";
              return (
                <button key={option} className={state} onClick={() => answerTextCourse(option)} disabled={!!selected}>
                  <span dir="ltr">{option}</span>
                  {state === "correct" && <b>✓</b>}{state === "wrong" && <b>×</b>}
                </button>
              );
            })}
          </div>
          {selected && (
            <div className={`feedback ${selectedCorrect ? "good" : "bad"}`}>
              <div>
                <strong>{selectedCorrect ? "Верно!" : "Почти получилось"}</strong>
                <p>{textTask.explanation}</p>
              </div>
              <button className="primary" onClick={nextTextCourseTask}>
                {stepIndex === textTasks.length - 1 ? "К чтению" : "Дальше"} <span>→</span>
              </button>
            </div>
          )}
        </section>
      )}

      {view === "text-reading" && textLesson && (
        <section className="study-view reading-view">
          <div className="stage-label">
            <span>{textWords.length ? 3 : 1}</span>Чтение · {textLesson.book}
          </div>
          <p className="instruction">
            Читайте вслух целиком. Если фрагмент не сложился — нажмите на него, и появится перевод.
          </p>
          <article className="reading-text">
            {textLesson.arabicTitle && <h3 lang="ar" dir="rtl">{textLesson.arabicTitle}</h3>}
            <p className="story-title">{textLesson.title}</p>
            {textLesson.fragments.map((line, lineIndex) => {
              const id = `text-${lineIndex}`;
              const open = stepOpen.includes(id);
              return (
                <div
                  className={[
                    "reading-line",
                    open ? "is-open" : "",
                    line.heading ? "is-heading" : "",
                    line.verse ? "is-verse" : "",
                    line.ayah ? "is-ayah" : "",
                  ].filter(Boolean).join(" ")}
                  data-source-id={line.sourceId}
                  data-heading-level={line.headingLevel}
                  key={id}
                >
                  {line.arabic ? <>
                  <div className="reading-row">
                    {line.russian ? (
                      <button
                        className="reading-arabic"
                        lang="ar"
                        dir="rtl"
                        aria-expanded={open}
                        onClick={() => setStepOpen((items) => open ? items.filter((value) => value !== id) : [...items, id])}
                      >
                        {line.arabic}
                      </button>
                    ) : (
                      <div className="reading-arabic" lang="ar" dir="rtl">{line.arabic}</div>
                    )}
                    <button className="reading-sound" onClick={() => speak(line.arabic)} aria-label="Прослушать фрагмент">◖))</button>
                  </div>
                  {open && line.russian && <p className="reading-russian">{line.russian}</p>}
                  </> : <p className="reading-russian">{line.russian}</p>}
                </div>
              );
            })}
          </article>
          <div className="study-actions">
            <button className="secondary" onClick={() => setView("home")}>Вернуться позже</button>
            <button className="primary" onClick={finishTextCourse}>Урок пройден <span>✓</span></button>
          </div>
        </section>
      )}

      {view === "text-result" && textLesson && (
        <section className="study-view result-view">
          <div className="result-mark">✓</div>
          <h2>Урок {textLesson.id} пройден</h2>
          {textWords.length > 0 && (
            <p className="result-score">{stepScore} из {textTasks.length}</p>
          )}
          <p className="instruction">
            {textReviewWordCount
              ? `${plural(textReviewWordCount, "новое слово", "новых слова", "новых слов")} ушли в повторение — они вернутся вместе со словами других частей.`
              : "Новых слов этот урок не приносит — он весь в тексте, и текст прочитан."}
          </p>
          <div className="study-actions">
            <button className="secondary" onClick={() => setView("home")}>Вернуться к курсу</button>
            {listeningHref(textLesson.id, textCourse.id) && !isLaterListeningComplete(textLesson.id, textCourse.id, stored) ? (
              <a className="primary result-listening" href={listeningHref(textLesson.id, textCourse.id)}>Текст и аудио <span>→</span></a>
            ) : textCourse.summaries.some((item) => item.id === textLesson.id + 1) && (
              <button className="primary" onClick={() => startTextCourse(textCourse.id, textLesson.id + 1)}>
                Следующий урок <span>→</span>
              </button>
            )}
          </div>
        </section>
      )}

      {view === "exam" && exam && examQuestion && (
        <section className="practice-view exam-view">
          <div className="stage-label"><span>✦</span>{exam.title}</div>
          <div className="repeat-badge active">
            {examQuestion.area === "grammar" ? "Грамматика" : "Лексика"} · вопрос {examIndex + 1} из {examOrder.length}
          </div>
          <p className="instruction">Ответы не разбираются по ходу — разбор будет в конце.</p>
          <div className="prompt-card">
            <span>{examQuestion.promptLang === "ar" ? "Арабский" : "Русский"}</span>
            <strong
              className={examQuestion.promptLang === "ar" ? "arabic-prompt" : ""}
              dir={promptDirection(examQuestion.prompt, examQuestion.promptLang)}
            >
              {examQuestion.prompt}
            </strong>
            {examQuestion.promptLang === "ar" && (
              <button className="mini-sound" onClick={() => speak(examQuestion.prompt)} aria-label="Прослушать">◖))</button>
            )}
          </div>
          <div className="options">
            {examOptions.map((option) => (
              <button key={option} onClick={() => answerExam(option)}>
                <span dir={/[\u0400-\u04FF]/.test(option) || !/[\u0600-\u06FF]/.test(option) ? "ltr" : "rtl"}>{option}</span>
              </button>
            ))}
          </div>
          <p className="exam-note">Работа сохраняется после каждого ответа — можно закрыть и вернуться.</p>
        </section>
      )}

      {view === "exam-result" && exam && (() => {
        const total = exam.questions.length;
        const mark = examPassMark(total);
        const passed = examScore >= mark;
        const missed = exam.questions.filter((question) => examMistakes.includes(question.prompt));
        return (
          <section className="study-view result-view">
            <div className={`result-mark ${passed ? "" : "is-short"}`}>{passed ? "✓" : "•"}</div>
            <h2>{passed ? "Экзамен сдан" : "Экзамен не сдан"}</h2>
            <p className="result-score">{examScore} из {total}</p>
            <p className="instruction">
              {passed
                ? `Проходной балл — ${mark}. Результат сохранён.`
                : `Нужно ${mark} верных. Пересдать можно сколько угодно раз, прежний результат не пропадёт.`}
            </p>
            {missed.length > 0 && (
              <div className="mistake-list">
                <strong>{plural(missed.length, "ошибка", "ошибки", "ошибок")}</strong>
                <ul>
                  {missed.slice(0, 20).map((question) => (
                    <li key={question.prompt}>
                      <span dir="auto">{question.prompt}</span>
                      <b dir="auto">{question.answer}</b>
                      <small>{question.explanation}</small>
                    </li>
                  ))}
                </ul>
                {missed.length > 20 && <small>…и ещё {missed.length - 20}</small>}
              </div>
            )}
            <div className="study-actions">
              <button className="secondary" onClick={() => setView("home")}>Вернуться к курсу</button>
              <button className="primary" onClick={() => startExam(exam.id)}>Пересдать <span>→</span></button>
            </div>
          </section>
        );
      })()}

      {view === "review" && currentReviewCard && (
        <section className="study-view">
          <div className="stage-label"><span>◷</span>Повторение на сегодня</div>
          <div className="repeat-badge active">
            Урок {currentReviewCard.lessonId} · {currentReviewCard.promptLang === "ar" ? "арабский → русский" : "русский → арабский"}
          </div>
          <p className="instruction">Сначала произнесите ответ самостоятельно, затем откройте его и оцените себя честно</p>
          <article className={`word-card ${reviewRevealed ? "is-revealed" : ""}`}>
            <div className="card-ornament">•</div>
            {currentReviewCard.promptLang === "ar" && (
              <button className="sound" onClick={() => speak(currentReviewCard.prompt)} aria-label="Прослушать произношение">◖))</button>
            )}
            <div
              className={currentReviewCard.promptLang === "ar" ? "arabic-word" : "review-russian"}
              lang={currentReviewCard.promptLang === "ar" ? "ar" : "ru"}
              dir={currentReviewCard.promptLang === "ar" ? "rtl" : "ltr"}
            >
              {currentReviewCard.prompt}
            </div>
            <div className="divider" />
            {reviewRevealed ? (
              <div className={currentReviewCard.answerLang === "ar" ? "review-arabic-answer" : "translation"} dir={currentReviewCard.answerLang === "ar" ? "rtl" : "ltr"}>
                <strong>{currentReviewCard.answer}</strong>
                {currentReviewCard.answerLang === "ar" && <button className="mini-inline-sound" onClick={() => speak(currentReviewCard.answer)}>◖))</button>}
              </div>
            ) : <div className="hidden-translation">ответ скрыт</div>}
          </article>
          <div className={`study-actions ${reviewRevealed ? "three" : ""}`}>
            {!reviewRevealed ? (
              <button className="primary wide" onClick={() => setRevealedReviewId(currentReviewCard.id)}>Показать ответ</button>
            ) : (
              <>
                <button className="secondary" onClick={() => rateReviewCard(false)}>Не вспомнил</button>
                <button className="primary" onClick={() => rateReviewCard(true)}>Вспомнил <span>→</span></button>
                <button className="mastered" onClick={masterReviewCard} title="Больше не показывать в повторении">
                  Выучил <span>✓</span>
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {view === "practice" && lesson && currentQuestion && (
        <section className="practice-view">
          <div className="stage-label"><span>{grammarPart ? "ن" : "3"}</span>{grammarPart ? "Проверяем правило" : "Закрепляем в заданиях"}</div>
          <div className="repeat-badge active">
            {grammarPart ? lesson.grammar?.title : "Слова возвращаются в обе стороны перевода"}
          </div>
          <p className="instruction">
            {grammarPart
              ? "Опирайтесь на правило, а не на память о переводе"
              : questionIndex === lesson.questions.length - 1
                ? "Найдите и исправьте ошибку"
                : "Выберите правильный ответ"}
          </p>
          {parts.length > 1 && !grammarPart && <div className="repeat-badge">Задания части {partIndex + 1} из {parts.length}</div>}
          <div className="prompt-card">
            <span>{currentQuestion.promptLang === "ar" ? "Арабский" : "Русский"}</span>
            <strong className={currentQuestion.promptLang === "ar" ? "arabic-prompt" : ""} dir={promptDirection(currentQuestion.prompt, currentQuestion.promptLang)}>{currentQuestion.prompt}</strong>
            {currentQuestion.promptLang === "ar" && <button className="mini-sound" onClick={() => speak(currentQuestion.prompt)} aria-label="Прослушать">◖))</button>}
          </div>
          <div className="options">
            {options.map((option) => {
              const wasCorrect = selectedCorrect ?? selected === currentQuestion.answer;
              const state = selected ? option === currentQuestion.answer ? "correct" : !wasCorrect && option === selected ? "wrong" : "dimmed" : "";
              return (
                <button key={option} className={state} onClick={() => answer(option)} disabled={!!selected}>
                  {/* An option that mixes the two scripts is a Russian phrase with
                      Arabic inside it, so it stays left-to-right. */}
                  <span dir={/[\u0400-\u04FF]/.test(option) || !/[\u0600-\u06FF]/.test(option) ? "ltr" : "rtl"}>{option}</span>
                  {state === "correct" && <b>✓</b>}{state === "wrong" && <b>×</b>}
                </button>
              );
            })}
          </div>
          {selected && (
            <div className={`feedback ${(selectedCorrect ?? selected === currentQuestion.answer) ? "good" : "bad"}`}>
              <div><strong>{(selectedCorrect ?? selected === currentQuestion.answer) ? "Верно!" : "Почти получилось"}</strong><p>{currentQuestion.explanation}</p></div>
              <button className="primary" onClick={nextQuestion}>{questionIndex === (part?.questionEnd ?? 0) - 1 ? "Результат" : "Дальше"} <span>→</span></button>
            </div>
          )}
        </section>
      )}

      {view === "result" && lesson && part && part.kind === "grammar" && (() => {
        const answered = part.questionEnd;
        const needed = grammarPassMark(answered);
        const passed = grammarScore >= needed;
        return (
          <section className="result-view">
            <div className={`result-mark ${passed ? "" : "is-short"}`}>{passed ? "✓" : "↻"}</div>
            <div className="eyebrow">
              {passed ? `Урок ${lesson.id} · грамматика пройдена` : `Урок ${lesson.id} · грамматика не сдана`}
            </div>
            <h1>{passed ? "Правило усвоено!" : "Правило стоит перечитать"}</h1>
            <p>
              {passed
                ? "Теперь за формами урока стоит понятное правило — следующие уроки будут опираться на него."
                : `Чтобы блок засчитался, нужно ответить верно хотя бы на ${plural(needed, "задание", "задания", "заданий")} из ${answered}. Правила остаются на месте — откройте разбор ещё раз.`}
            </p>
            <div className="result-grid">
              <div><strong>{grammarScore}/{answered}</strong><span>верных ответов</span></div>
              <div><strong>{Math.round((grammarScore / answered) * 100)}%</strong><span>точность</span></div>
              <div><strong>{passed ? grammarRules.length : needed}</strong><span>{passed ? "разобрано правил" : "нужно верных"}</span></div>
            </div>
            <div className="result-actions">
              {passed ? (
                <>
                  <button className="secondary" onClick={() => startPart(part.index)}>Пройти ещё раз</button>
                  {nextLesson
                    ? <button className="primary" onClick={() => startLesson(nextLesson.id)}>Перейти к уроку {nextLesson.id} <span>→</span></button>
                    : <button className="primary" onClick={() => setView("home")}>Вернуться к курсу <span>→</span></button>}
                </>
              ) : (
                <>
                  <button className="secondary" onClick={() => setView("home")}>Вернуться позже</button>
                  <button className="primary" onClick={() => startPart(part.index)}>Разобрать заново <span>→</span></button>
                </>
              )}
            </div>
          </section>
        );
      })()}

      {view === "result" && lesson && part && part.kind === "cards" && (() => {
        // A part's result counts everything answered in the lesson so far, so the
        // halves add up instead of restarting the score.
        const answered = part.questionEnd;
        const remaining = parts[partIndex + 1];
        const grammarNext = remaining?.kind === "grammar";
        const strong = score >= Math.ceil(answered * 0.75);
        const audioHref = !remaining && stored.listening[lesson.id]?.completed !== true
          ? listeningHref(lesson.id) : undefined;
        return (
          <section className="result-view">
            <div className="result-mark">✓</div>
            <div className="eyebrow">
              {grammarNext
                ? `Урок ${lesson.id} · слова пройдены`
                : remaining
                  ? `Урок ${lesson.id} · часть ${partIndex + 1} из ${parts.length} пройдена`
                  : audioHref ? `Урок ${lesson.id} · слова и задания пройдены` : `Урок ${lesson.id} завершён`}
            </div>
            <h1>{strong ? "Материал закреплён!" : "Хороший результат"}</h1>
            <p>
              {grammarNext
                ? "Осталась грамматика урока: правило, по которому построены эти формы, и задания к нему. Урок засчитывается вместе с ней."
                : remaining
                  ? "Следующая часть вводит остальные формы урока. Можно продолжить сейчас или вернуться позже — место сохранено."
                  : audioHref
                    ? "Остались текст и аудио этого урока. Прочитайте текст, прослушайте запись и отметьте этот этап как пройденный в плеере."
                  : strong
                    ? "Вы дважды повторили формы и применили их в предложениях. Завтра они вернутся в коротком повторении."
                    : "Ошибочные формы стоит пройти ещё раз — повторение займёт всего несколько минут."}
            </p>
            <div className="result-grid">
              <div><strong>{score}/{answered}</strong><span>верных ответов</span></div>
              <div><strong>{Math.round((score / answered) * 100)}%</strong><span>точность</span></div>
              <div><strong>{mistakes.length}</strong><span>форм повторить</span></div>
            </div>
            <div className="review-note"><span>◷</span><div><strong>Следующее повторение — завтра</strong><small>Слова, фразы и ваши ошибки · около 3 минут</small></div></div>
            <div className="result-actions">
              {remaining ? (
                <>
                  <button className="secondary" onClick={() => setView("home")}>Вернуться позже</button>
                  <button className="primary" onClick={() => startPart(remaining.index)}>
                    {grammarNext ? "Грамматика" : `Часть ${remaining.index + 1}`} <span>→</span>
                  </button>
                </>
              ) : (
                <>
                  {audioHref
                    ? <a className="primary result-listening" href={audioHref}>Текст и аудио <span aria-hidden="true">→</span></a>
                    : nextLesson
                    ? <button className="primary" onClick={() => startLesson(nextLesson.id)}>Перейти к уроку {nextLesson.id} <span>→</span></button>
                    : <button className="primary" onClick={() => setView("home")}>Вернуться к курсу <span>→</span></button>}
                </>
              )}
            </div>
          </section>
        );
      })()}

    </main>
  );
}
