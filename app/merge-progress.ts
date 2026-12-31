// Types only: this module stays pure so the tests can import it directly,
// without pulling in the browser-bound store it describes.
import type {
  CardProgress,
  ExamResult,
  ExamSession,
  LearningStats,
  ListeningProgress,
  Part2Session,
  Progress,
  ReadingCourseSession,
  ReadingProgress,
  SavedSession,
} from "./progress-store";
import { laterReadingSession } from "./text-course-access.ts";
import { normalizeListeningProgress } from "./listening-progress.ts";
import { mergeListeningReviews, normalizeListeningReviews } from "./listening-review.ts";
import { mergeListeningTime, normalizeListeningTime } from "./listening-time.ts";
import { mergePart2Results, normalizePart2Results, part2ScoresFromResults } from "./part2-results.ts";
import { mergePart4Revisions, normalizePart4Revisions } from "./part4-revision.ts";
import type { PodcastWatch } from "./podcast-catalog";
import type { DayPlan } from "./podcast-day";
import type { TopicCard, TopicExamResult } from "./topic-schedule";

// Two devices hold two independent histories, and neither is "the" truth: the
// phone may know about yesterday's review while the laptop knows about today's
// lesson. Overwriting one with the other loses real work, so both sides are
// merged field by field, always keeping the further-along value.

function mergeScores(mine: Record<number, number>, theirs: Record<number, number>) {
  const merged: Record<number, number> = { ...mine };
  for (const [id, score] of Object.entries(theirs)) {
    const key = Number(id);
    merged[key] = Math.max(merged[key] ?? 0, score);
  }
  return merged;
}

/**
 * The totals travel with the scores they belong to: the device holding the
 * better result also holds the number that result was earned out of. Taking
 * the larger total instead would print a loss the learner never suffered.
 */
function mergeScoreTotals(
  mine: Record<number, number>,
  theirs: Record<number, number>,
  myScores: Record<number, number>,
  theirScores: Record<number, number>,
) {
  const merged: Record<number, number> = {};
  for (const id of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const key = Number(id);
    const ours = myScores[key] ?? -1;
    const yours = theirScores[key] ?? -1;
    const winner = ours === yours
      ? Math.max(mine[key] ?? 0, theirs[key] ?? 0)
      : (ours > yours ? mine[key] : theirs[key]);
    if (winner !== undefined) merged[key] = winner;
  }
  return merged;
}

/**
 * A card the learner answered later is the one that knows its real box. Ties
 * fall through to the box and then to the number of answers behind it, so the
 * winner never depends on which side was passed first.
 */
function laterCard(mine: CardProgress, theirs: CardProgress) {
  const rank = (card: CardProgress) => [card.lastReviewed, card.box, card.correct + card.wrong];
  const [mineRank, theirsRank] = [rank(mine), rank(theirs)];
  for (let i = 0; i < mineRank.length; i += 1) {
    if (mineRank[i] !== theirsRank[i]) return mineRank[i] > theirsRank[i] ? mine : theirs;
  }
  return mine;
}

function mergeCards(mine: Record<string, CardProgress>, theirs: Record<string, CardProgress>) {
  const merged: Record<string, CardProgress> = { ...mine };
  for (const [id, card] of Object.entries(theirs)) {
    const existing = merged[id];
    if (!existing) {
      merged[id] = card;
      continue;
    }
    const studiedOn = [existing.studiedOn, card.studiedOn].filter(Boolean).sort()[0];
    const holidayReviewedOn = [existing.holidayReviewedOn, card.holidayReviewedOn].filter(Boolean).sort().at(-1);
    merged[id] = {
      ...laterCard(existing, card),
      ...(studiedOn ? { studiedOn } : {}),
      ...(holidayReviewedOn ? { holidayReviewedOn } : {}),
    };
  }
  return merged;
}

/**
 * An unfinished lesson is a position, not an accumulation: the later save is
 * simply where the learner is. A session without a timestamp predates the
 * field and loses to one that has it; saves from the same millisecond are
 * settled by which one is further into the lesson.
 */
function laterSession(mine: SavedSession, theirs: SavedSession) {
  const rank = (session: SavedSession) => [
    session.updatedAt ?? 0,
    session.partIndex ?? 0,
    Number(session.view === "practice"),
    session.questionIndex,
    session.deckIndex,
    session.round,
    session.cardIndex,
    Number(!!session.answered),
  ];
  const [mineRank, theirsRank] = [rank(mine), rank(theirs)];
  for (let i = 0; i < mineRank.length; i += 1) {
    if (mineRank[i] !== theirsRank[i]) return mineRank[i] > theirsRank[i] ? mine : theirs;
  }
  return JSON.stringify(mine) >= JSON.stringify(theirs) ? mine : theirs;
}

function mergeSessions(mine: Record<number, SavedSession>, theirs: Record<number, SavedSession>) {
  const merged: Record<number, SavedSession> = { ...mine };
  for (const [id, session] of Object.entries(theirs)) {
    const key = Number(id);
    const existing = merged[key];
    merged[key] = existing ? laterSession(existing, session) : session;
  }
  return merged;
}

/**
 * A text read on either device is read. The later reading knows the real box,
 * and a tie falls through to the box and the number of readings behind it, so
 * the winner does not depend on which side was passed first.
 */
function laterReading(mine: ReadingProgress, theirs: ReadingProgress) {
  const rank = (item: ReadingProgress) => [item.lastRead, item.box, item.reads];
  const [mineRank, theirsRank] = [rank(mine), rank(theirs)];
  for (let i = 0; i < mineRank.length; i += 1) {
    if (mineRank[i] !== theirsRank[i]) return mineRank[i] > theirsRank[i] ? mine : theirs;
  }
  return mine;
}

function mergeReadings(mine: Record<number, ReadingProgress>, theirs: Record<number, ReadingProgress>) {
  const merged: Record<number, ReadingProgress> = { ...mine };
  for (const [id, reading] of Object.entries(theirs)) {
    const key = Number(id);
    const existing = merged[key];
    merged[key] = existing ? laterReading(existing, reading) : reading;
  }
  return merged;
}

/** A later completion change wins, including explicitly marking it unfinished. */
function mergeListening(
  mine: Record<number, ListeningProgress>,
  theirs: Record<number, ListeningProgress>,
) {
  const merged = normalizeListeningProgress(mine);
  for (const [id, item] of Object.entries(normalizeListeningProgress(theirs))) {
    const key = Number(id);
    const existing = merged[key];
    // Simultaneous changes settle on completion on both devices.
    if (!existing || item.updatedAt > existing.updatedAt
      || (item.updatedAt === existing.updatedAt && item.completed)) {
      merged[key] = item;
    }
  }
  return merged;
}

/**
 * Two devices can hold two papers of the same exam. The better result stands,
 * the attempts are the larger count rather than the sum — the same paper synced
 * twice must not read as two — and a pass, once earned, keeps its date.
 */
function mergeExams(mine: Record<string, ExamResult>, theirs: Record<string, ExamResult>) {
  const merged: Record<string, ExamResult> = { ...mine };
  for (const [id, result] of Object.entries(theirs)) {
    const existing = merged[id];
    if (!existing) {
      merged[id] = result;
      continue;
    }
    const passed = [existing.passedAt, result.passedAt].filter(Boolean).sort();
    merged[id] = {
      best: Math.max(existing.best, result.best),
      attempts: Math.max(existing.attempts, result.attempts),
      ...(passed[0] ? { passedAt: passed[0] } : {}),
    };
  }
  return merged;
}

/** An unfinished paper is a position, like an unfinished lesson: the later save wins. */
function laterExamSession(mine: ExamSession | null, theirs: ExamSession | null) {
  if (!mine) return theirs ?? null;
  if (!theirs) return mine;
  const rank = (session: ExamSession) => [session.updatedAt ?? 0, session.index];
  const [mineRank, theirsRank] = [rank(mine), rank(theirs)];
  for (let i = 0; i < mineRank.length; i += 1) {
    if (mineRank[i] !== theirsRank[i]) return mineRank[i] > theirsRank[i] ? mine : theirs;
  }
  return mine;
}

function mergeReadingSessions(
  mine: Record<number, ReadingCourseSession>,
  theirs: Record<number, ReadingCourseSession>,
) {
  const merged: Record<number, ReadingCourseSession> = { ...mine };
  for (const [id, session] of Object.entries(theirs)) {
    const key = Number(id);
    const existing = merged[key];
    merged[key] = existing ? laterReadingSession(existing, session) : session;
  }
  return merged;
}

/** Second-course phases have different index ranges, so an index alone cannot settle a tie. */
function mergePart2Sessions(mine: Record<number, Part2Session>, theirs: Record<number, Part2Session>) {
  const phases = { learn: 0, vocabulary: 1, reading: 2, listening: 3, practice: 4 };
  const rank = (session: Part2Session) => [
    session.updatedAt ?? 0,
    session.flowVersion ?? 1,
    session.flowVersion === 3 ? Math.max(0, phases[session.view] - 1)
      : session.flowVersion === 2 ? phases[session.view] : ({ learn: 0, practice: 1, reading: 2 }[session.view as ReadingCourseSession["view"]] ?? 0),
    session.flowVersion === 3 ? session.wordPlanIndex ?? 0 : session.view === "learn" ? session.round ?? 1 : 0,
    session.index,
    Number(!!session.answered),
    session.vocabularyScore ?? 0,
    session.score,
    session.wordPlanCredit?.firstPass ?? 0,
    session.wordPlanCredit?.secondPass ?? 0,
    session.wordPlanCredit?.vocabulary ?? 0,
    // A deterministic final tie-break keeps same-millisecond merges commutative.
    JSON.stringify(session),
  ];
  const merged = { ...mine };
  for (const [id, session] of Object.entries(theirs)) {
    const key = Number(id);
    const existing = merged[key];
    if (!existing) {
      merged[key] = session;
      continue;
    }
    const [ours, incoming] = [rank(existing), rank(session)];
    const difference = ours.findIndex((value, index) => value !== incoming[index]);
    if (difference !== -1 && incoming[difference] > ours[difference]) merged[key] = session;
  }
  return merged;
}

function mergeStats(mine: LearningStats, theirs: LearningStats): LearningStats {
  return {
    // A day spent studying on either device is a day studied.
    activeDates: [...new Set([...mine.activeDates, ...theirs.activeDates])].sort(),
    // Time is counted per device without a shared clock, so adding the two
    // would invent minutes that were never spent. The larger side is the one
    // that has seen more of the history.
    totalSeconds: Math.max(mine.totalSeconds, theirs.totalSeconds),
    // Sorted, like the dates above, so that merging two devices gives the same
    // result no matter which of them synced first.
    masteredPhrases: [...new Set([...mine.masteredPhrases, ...theirs.masteredPhrases])].sort(),
  };
}

/**
 * Combines two snapshots of a learner's progress. Order does not matter: the
 * result is the same whichever side is passed first.
 */
export function mergeProgress(mine: Progress, theirs: Progress): Progress {
  const part2Results = mergePart2Results(
    normalizePart2Results(mine.part2Scores, mine.part2Results),
    normalizePart2Results(theirs.part2Scores, theirs.part2Results),
  );
  return {
    scores: mergeScores(mine.scores, theirs.scores),
    scoreTotals: mergeScoreTotals(
      mine.scoreTotals ?? {},
      theirs.scoreTotals ?? {},
      mine.scores,
      theirs.scores,
    ),
    grammarScores: mergeScores(mine.grammarScores, theirs.grammarScores),
    sessions: mergeSessions(mine.sessions, theirs.sessions),
    cards: mergeCards(mine.cards, theirs.cards),
    readings: mergeReadings(mine.readings ?? {}, theirs.readings ?? {}),
    listening: mergeListening(mine.listening ?? {}, theirs.listening ?? {}),
    part2Listening: mergeListening(mine.part2Listening ?? {}, theirs.part2Listening ?? {}),
    listeningReviews: mergeListeningReviews(mine.listeningReviews, theirs.listeningReviews),
    listeningTime: mergeListeningTime(mine.listeningTime, theirs.listeningTime),
    exams: mergeExams(mine.exams ?? {}, theirs.exams ?? {}),
    examSession: laterExamSession(mine.examSession ?? null, theirs.examSession ?? null),
    part2Scores: part2ScoresFromResults(part2Results),
    part2Results,
    part2Sessions: mergePart2Sessions(mine.part2Sessions ?? {}, theirs.part2Sessions ?? {}),
    part3Scores: mergeScores(mine.part3Scores ?? {}, theirs.part3Scores ?? {}),
    part3Sessions: mergeReadingSessions(mine.part3Sessions ?? {}, theirs.part3Sessions ?? {}),
    part4Scores: mergeScores(mine.part4Scores ?? {}, theirs.part4Scores ?? {}),
    part4Sessions: mergeReadingSessions(mine.part4Sessions ?? {}, theirs.part4Sessions ?? {}),
    part4Revisions: mergePart4Revisions(mine.part4Revisions, theirs.part4Revisions),
    part5Scores: mergeScores(mine.part5Scores ?? {}, theirs.part5Scores ?? {}),
    part5Sessions: mergeReadingSessions(mine.part5Sessions ?? {}, theirs.part5Sessions ?? {}),
    part6Scores: mergeScores(mine.part6Scores ?? {}, theirs.part6Scores ?? {}),
    part6Sessions: mergeReadingSessions(mine.part6Sessions ?? {}, theirs.part6Sessions ?? {}),
    part7Scores: mergeScores(mine.part7Scores ?? {}, theirs.part7Scores ?? {}),
    part7Sessions: mergeReadingSessions(mine.part7Sessions ?? {}, theirs.part7Sessions ?? {}),
    part8Scores: mergeScores(mine.part8Scores ?? {}, theirs.part8Scores ?? {}),
    part8Sessions: mergeReadingSessions(mine.part8Sessions ?? {}, theirs.part8Sessions ?? {}),
    part9Scores: mergeScores(mine.part9Scores ?? {}, theirs.part9Scores ?? {}),
    part9Sessions: mergeReadingSessions(mine.part9Sessions ?? {}, theirs.part9Sessions ?? {}),
    part10Scores: mergeScores(mine.part10Scores ?? {}, theirs.part10Scores ?? {}),
    part10Sessions: mergeReadingSessions(mine.part10Sessions ?? {}, theirs.part10Sessions ?? {}),
    part11Scores: mergeScores(mine.part11Scores ?? {}, theirs.part11Scores ?? {}),
    part11Sessions: mergeReadingSessions(mine.part11Sessions ?? {}, theirs.part11Sessions ?? {}),
    stats: mergeStats(mine.stats, theirs.stats),
  };
}

/** Fills in anything a stored payload is missing, so old backups still load. */
export function normalizeProgress(value: Partial<Progress> | null | undefined): Progress {
  const part2Results = normalizePart2Results(value?.part2Scores, value?.part2Results);
  return {
    scores: value?.scores ?? {},
    scoreTotals: value?.scoreTotals ?? {},
    grammarScores: value?.grammarScores ?? {},
    sessions: value?.sessions ?? {},
    cards: value?.cards ?? {},
    readings: value?.readings ?? {},
    listening: normalizeListeningProgress(value?.listening),
    part2Listening: normalizeListeningProgress(value?.part2Listening),
    listeningReviews: normalizeListeningReviews(value?.listeningReviews),
    listeningTime: normalizeListeningTime(value?.listeningTime),
    exams: value?.exams ?? {},
    examSession: value?.examSession ?? null,
    part2Scores: part2ScoresFromResults(part2Results),
    part2Results,
    part2Sessions: value?.part2Sessions ?? {},
    part3Scores: value?.part3Scores ?? {},
    part3Sessions: value?.part3Sessions ?? {},
    part4Scores: value?.part4Scores ?? {},
    part4Sessions: value?.part4Sessions ?? {},
    part4Revisions: normalizePart4Revisions(value?.part4Revisions),
    part5Scores: value?.part5Scores ?? {},
    part5Sessions: value?.part5Sessions ?? {},
    part6Scores: value?.part6Scores ?? {},
    part6Sessions: value?.part6Sessions ?? {},
    part7Scores: value?.part7Scores ?? {},
    part7Sessions: value?.part7Sessions ?? {},
    part8Scores: value?.part8Scores ?? {},
    part8Sessions: value?.part8Sessions ?? {},
    part9Scores: value?.part9Scores ?? {},
    part9Sessions: value?.part9Sessions ?? {},
    part10Scores: value?.part10Scores ?? {},
    part10Sessions: value?.part10Sessions ?? {},
    part11Scores: value?.part11Scores ?? {},
    part11Sessions: value?.part11Sessions ?? {},
    stats: {
      activeDates: [],
      totalSeconds: 0,
      masteredPhrases: [],
      ...(value?.stats ?? {}),
    },
  };
}

// ── Podcasts ──────────────────────────────────────────────────────────────
//
// The habit's own record, merged on the same terms as the course: a day
// watched on either device is a day watched, and neither side is the truth.
//
// Only what the habit records travels — the watch log, the pinned episodes and
// the channels. The length window stays on its device because there is no
// timestamp to say which of two settings is the newer one, and guessing would
// silently change what a learner is offered. The YouTube key never leaves the
// device it was typed on: it is a credential, not progress.

export type SyncedPodcasts = {
  watches: PodcastWatch[];
  plans: Record<string, DayPlan>;
  sources: string[];
};

export const EMPTY_PODCASTS: SyncedPodcasts = { watches: [], plans: {}, sources: [] };

/**
 * Two notes for one episode. Neither carries a time, so the choice has to be
 * made from the text itself: something beats nothing, and the longer of two
 * answers is the one that says more. Equal lengths fall through to a
 * comparison, which decides nothing of substance but decides it the same way
 * on both devices.
 */
function pickNote(mine?: string, theirs?: string) {
  if (!mine) return theirs;
  if (!theirs) return mine;
  if (mine === theirs) return mine;
  if (mine.length !== theirs.length) return mine.length > theirs.length ? mine : theirs;
  return mine > theirs ? mine : theirs;
}

/**
 * The same episode credited on both devices is one watch, dated when it was
 * first credited: the later copy is the same viewing arriving twice, and
 * counting it again would inflate both the episode count and the minutes.
 */
function mergeWatch(mine: PodcastWatch, theirs: PodcastWatch): PodcastWatch {
  const rank = (watch: PodcastWatch) => [watch.watchedAt, watch.date, watch.seconds];
  const [mineRank, theirsRank] = [rank(mine), rank(theirs)];
  let first = mine;
  for (let i = 0; i < mineRank.length; i += 1) {
    if (mineRank[i] !== theirsRank[i]) {
      first = mineRank[i] < theirsRank[i] ? mine : theirs;
      break;
    }
  }
  const note = pickNote(mine.note, theirs.note);
  return { ...first, ...(note ? { note } : {}) };
}

function mergeWatches(mine: PodcastWatch[], theirs: PodcastWatch[]): PodcastWatch[] {
  const byId = new Map<string, PodcastWatch>();
  for (const watch of mine) byId.set(watch.videoId, watch);
  for (const watch of theirs) {
    const existing = byId.get(watch.videoId);
    byId.set(watch.videoId, existing ? mergeWatch(existing, watch) : watch);
  }
  // Sorted, so merging two devices gives the same list whichever synced first.
  return [...byId.values()].sort((a, b) => a.videoId.localeCompare(b.videoId));
}

/**
 * A day's plan is what that day was offered, not something that accumulates.
 * The side that pinned more episodes has seen more of the day, so it stands;
 * refusals are pooled, because an episode turned down on either device is one
 * the learner has already decided about.
 */
function mergePlan(mine: DayPlan, theirs: DayPlan): DayPlan {
  const skipped = [...new Set([...mine.skipped, ...theirs.skipped])].sort();
  if (mine.videoIds.length !== theirs.videoIds.length) {
    const longer = mine.videoIds.length > theirs.videoIds.length ? mine : theirs;
    return { ...longer, skipped };
  }
  const kept = mine.videoIds.join() >= theirs.videoIds.join() ? mine : theirs;
  return { ...kept, skipped };
}

function mergePlans(mine: Record<string, DayPlan>, theirs: Record<string, DayPlan>) {
  const merged: Record<string, DayPlan> = { ...mine };
  for (const [date, plan] of Object.entries(theirs)) {
    const existing = merged[date];
    merged[date] = existing ? mergePlan(existing, plan) : plan;
  }
  return merged;
}

export function mergePodcasts(mine: SyncedPodcasts, theirs: SyncedPodcasts): SyncedPodcasts {
  return {
    watches: mergeWatches(mine.watches, theirs.watches),
    plans: mergePlans(mine.plans, theirs.plans),
    // A channel added on either device is a channel the learner wants.
    sources: [...new Set([...mine.sources, ...theirs.sources])].sort(),
  };
}

export function normalizePodcasts(value: Partial<SyncedPodcasts> | null | undefined): SyncedPodcasts {
  return {
    watches: value?.watches ?? [],
    plans: value?.plans ?? {},
    sources: value?.sources ?? [],
  };
}

// The memorisation part travels too, and by the same rules as everything else:
// the further-along side wins, and nothing a device did is undone by a device
// that did not see it.

export type SyncedTopics = {
  cards: Record<string, TopicCard>;
  /** `topicId:stepId` → the day the step was first worked through. */
  steps: Record<string, string>;
  exams: Record<string, TopicExamResult>;
};

export const EMPTY_TOPICS: SyncedTopics = { cards: {}, steps: {}, exams: {} };

/**
 * A card the learner graded later knows its real box. Ties fall through to the
 * box and then to the number of answers behind it, so the winner never depends
 * on which side was passed first.
 */
function laterTopicCard(mine: TopicCard, theirs: TopicCard) {
  const rank = (card: TopicCard) => [card.lastSeen, card.box, card.reps];
  const [mineRank, theirsRank] = [rank(mine), rank(theirs)];
  for (let i = 0; i < mineRank.length; i += 1) {
    if (mineRank[i] !== theirsRank[i]) return mineRank[i] > theirsRank[i] ? mine : theirs;
  }
  return mine;
}

function mergeTopicCards(mine: Record<string, TopicCard>, theirs: Record<string, TopicCard>) {
  const merged: Record<string, TopicCard> = { ...mine };
  for (const [id, card] of Object.entries(theirs)) {
    const existing = merged[id];
    // Forgetting is counted on whichever device saw it, so the count is the
    // larger of the two rather than the winner's own.
    merged[id] = existing
      ? { ...laterTopicCard(existing, card), lapses: Math.max(existing.lapses, card.lapses) }
      : card;
  }
  return merged;
}

/** A step worked through on either device is worked through, and it keeps the
 *  earlier of the two dates: that is when the learner actually sat with it. */
function mergeSteps(mine: Record<string, string>, theirs: Record<string, string>) {
  const merged: Record<string, string> = { ...mine };
  for (const [id, date] of Object.entries(theirs)) {
    const existing = merged[id];
    merged[id] = existing && existing < date ? existing : date;
  }
  return merged;
}

/** The same rule the course uses for its exams: the better paper stands, the
 *  attempts are the larger count rather than the sum, and a pass keeps its date. */
function mergeTopicExams(
  mine: Record<string, TopicExamResult>,
  theirs: Record<string, TopicExamResult>,
) {
  const merged: Record<string, TopicExamResult> = { ...mine };
  for (const [id, result] of Object.entries(theirs)) {
    const existing = merged[id];
    if (!existing) {
      merged[id] = result;
      continue;
    }
    const passed = [existing.passedAt, result.passedAt].filter(Boolean).sort();
    merged[id] = {
      best: Math.max(existing.best, result.best),
      total: Math.max(existing.total, result.total),
      attempts: Math.max(existing.attempts, result.attempts),
      lastAt: existing.lastAt > result.lastAt ? existing.lastAt : result.lastAt,
      ...(passed[0] ? { passedAt: passed[0] } : {}),
    };
  }
  return merged;
}

export function mergeTopics(mine: SyncedTopics, theirs: SyncedTopics): SyncedTopics {
  return {
    cards: mergeTopicCards(mine.cards, theirs.cards),
    steps: mergeSteps(mine.steps, theirs.steps),
    exams: mergeTopicExams(mine.exams, theirs.exams),
  };
}

export function normalizeTopics(value: Partial<SyncedTopics> | null | undefined): SyncedTopics {
  return { cards: value?.cards ?? {}, steps: value?.steps ?? {}, exams: value?.exams ?? {} };
}

/** Everything one device syncs: the course, and the two habits beside it. */
export type SyncedProgress = Progress & { podcasts: SyncedPodcasts; topics: SyncedTopics };

export function mergeSynced(mine: SyncedProgress, theirs: SyncedProgress): SyncedProgress {
  return {
    ...mergeProgress(mine, theirs),
    podcasts: mergePodcasts(mine.podcasts, theirs.podcasts),
    topics: mergeTopics(mine.topics, theirs.topics),
  };
}

/** A payload written before podcasts or topics synced simply has none of them. */
export function normalizeSynced(
  value:
    | (Partial<Progress> & { podcasts?: Partial<SyncedPodcasts>; topics?: Partial<SyncedTopics> })
    | null
    | undefined,
): SyncedProgress {
  return {
    ...normalizeProgress(value),
    podcasts: normalizePodcasts(value?.podcasts),
    topics: normalizeTopics(value?.topics),
  };
}
