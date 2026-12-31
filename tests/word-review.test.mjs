import assert from "node:assert/strict";
import test from "node:test";

import { dueWordCards, isHolidayWordReview } from "../app/word-review.ts";

const old = { id: "lesson-1-deck-0-word-0-ar-ru" };
const recent = { id: "lesson-1-deck-0-word-1-ar-ru" };
const reverse = { id: "lesson-1-deck-0-word-1-ru-ar" };
const sameDay = { id: "p2-lesson-1-word-0-ar-ru" };

function card(overrides = {}) {
  return { box: 1, nextReview: "2027-01-01", lastReviewed: "2026-12-31", correct: 1, wrong: 0, ...overrides };
}

test("the holiday window runs from January 1 through 10 of 2027", () => {
  assert.equal(isHolidayWordReview("2026-12-31"), false);
  assert.equal(isHolidayWordReview("2027-01-01"), true);
  assert.equal(isHolidayWordReview("2027-01-10"), true);
  assert.equal(isHolidayWordReview("2027-01-11"), false);
  assert.equal(isHolidayWordReview("2028-01-01"), false);
});

test("holiday review shows yesterday's new words once, regardless of their usual due date", () => {
  const catalog = [old, recent, reverse, { ...recent }, sameDay];
  const progress = {
    [old.id]: card({ studiedOn: "2026-12-30" }),
    [recent.id]: card({ studiedOn: "2026-12-31", nextReview: "2027-01-03" }),
    [reverse.id]: card({ box: 0, nextReview: "2026-12-31", lastReviewed: "", correct: 0 }),
    [sameDay.id]: card({ studiedOn: "2027-01-01", lastReviewed: "2027-01-01" }),
  };
  assert.deepEqual(dueWordCards(catalog, progress, "2027-01-01"), [recent]);
  progress[recent.id] = card({
    studiedOn: "2026-12-31", holidayReviewedOn: "2027-01-01",
    box: 0, nextReview: "2027-01-01", lastReviewed: "2027-01-01", wrong: 1,
  });
  assert.deepEqual(dueWordCards(catalog, progress, "2027-01-01"), []);
  assert.deepEqual(dueWordCards(catalog, progress, "2027-01-02"), [sameDay]);
  assert.deepEqual(dueWordCards([old, recent, reverse], progress, "2027-01-11"), [old, recent, reverse]);
});

test("legacy cards use the original study date where the saved progress identifies it", () => {
  const progress = {
    [old.id]: card({ correct: 4, lastReviewed: "2026-12-31" }),
    [recent.id]: card({ correct: 2 }),
    [reverse.id]: card({ box: 0, nextReview: "2026-12-31", lastReviewed: "", correct: 0 }),
  };
  assert.deepEqual(dueWordCards([old, recent, reverse], progress, "2027-01-01"), [recent]);
  assert.deepEqual(dueWordCards([recent, reverse], {
    [recent.id]: card(),
    [reverse.id]: card(),
  }, "2027-01-01"), [recent]);
});
