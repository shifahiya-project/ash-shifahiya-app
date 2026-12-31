import type { CardProgress } from "./progress-store.ts";
import { readingDate } from "./reading-review.ts";

export function isHolidayWordReview(day: string) {
  return day >= "2027-01-01" && day <= "2027-01-10";
}

/** A legacy, unanswered reverse card still carries the day the word was added. */
export function firstWordStudy(forward?: CardProgress, reverse?: CardProgress) {
  if (forward?.studiedOn) return forward.studiedOn;
  if (forward && reverse?.lastReviewed === "") return reverse.nextReview;
  if (forward && forward.correct + forward.wrong === 1) return forward.lastReviewed;
}

export function dueWordCards<Card extends { id: string }>(
  catalog: Card[], progress: Record<string, CardProgress>, day: string,
) {
  if (!isHolidayWordReview(day)) {
    return catalog.filter(({ id }) => progress[id] && progress[id].nextReview <= day);
  }

  const yesterday = readingDate(-1, new Date(`${day}T12:00:00`));
  const due = new Map<string, Card>();
  for (const card of catalog) {
    const { id } = card;
    if (!id.endsWith("-ar-ru") || due.has(id)) continue;
    const forward = progress[id];
    const reverse = progress[id.replace(/-ar-ru$/, "-ru-ar")];
    if (forward?.holidayReviewedOn !== day && firstWordStudy(forward, reverse) === yesterday) {
      due.set(id, card);
    }
  }
  return [...due.values()];
}
