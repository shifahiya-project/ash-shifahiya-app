// Drives the published site in a real browser: walks lessons of the eighth and
// eleventh courses from their first cards to stored results, then works through
// a memorised topic and one repeat from its queue.
//
//   npm run build:static && npm run smoke
//
// The suite in tests/ checks the data and the modules around it; it cannot
// tell whether the page comes alive. Twice already that was the difference
// that mattered: a static build rendered while React never hydrated, and a
// lesson's Arabic showed Qur'anic verses as unreadable font glyphs. Both are
// invisible to a green `npm test` and obvious on screen.
//
// What is served is `.static-site`, the directory deploy.yml publishes — not
// the Worker build behind `vinext start`. The difference is the whole point of
// build-static.mjs: it rewrites asset addresses in the markup and inside the
// escaped hydration payload, and a miss there leaves a page that renders and
// stays dead. Checking the Worker would step around exactly that.
//
// The eighth covers the shared screens and poetic verse; the eleventh adds
// Qur'anic ayat and exact preservation of partly unvowelled source text.
// Storage is seeded so the courses it waits on count as finished.
//
// The topics screen is walked too, and for the same reason the course is: its
// forms of asking — choice, free recall, a checked list, a generated
// calculation — are all client-side, and nothing but a browser can say whether
// a grade actually reaches the schedule.
//
// A machine with no Chromium skips instead of failing: this check is not part
// of `npm test`, and a missing browser is not a broken change.
import { access, readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join, normalize } from "node:path";
import assert from "node:assert/strict";
import { part11LessonOne } from "../content/part11/lesson-001.ts";
import { part11LessonNinetyFour } from "../content/part11/lesson-094.ts";
import { part2LessonOne } from "../content/part2/lesson-01.ts";
import { part2LessonTwo } from "../content/part2/lesson-02.ts";
import { part2LessonEleven } from "../content/part2/lesson-11.ts";
import { part8LessonTwo } from "../content/part8/lesson-002.ts";
import { part2Questions } from "../content/part2/questions.ts";
import { part2VocabularyQuestions } from "../content/part2/vocabulary-questions.ts";

const SITE = ".static-site";

/**
 * Pages serves this project from a subdirectory, not from a domain root, and
 * that is the whole reason build-static.mjs rewrites asset addresses at all.
 * Serving from "/" here would resolve an unrewritten "/assets/…" perfectly
 * well and let exactly the defect this check exists for walk past it.
 */
const BASE = process.env.SMOKE_BASE ?? "/ash-shifahiya-app";

const exists = (path) => access(path).then(() => true, () => false);

function skip(reason) {
  console.log(`ПРОПУЩЕНО: ${reason}`);
  console.log("Задайте SMOKE_CHROMIUM=/путь/к/chrome, если браузер лежит не там.");
  process.exit(0);
}

/**
 * Chromium as this machine happens to hold it. Playwright's own answer comes
 * first — it knows the standard cache (~/.cache/ms-playwright) and honours
 * PLAYWRIGHT_BROWSERS_PATH — but it answers with a path whether or not the
 * browser is actually there, so every candidate is checked before it is used.
 */
async function findChromium(playwright) {
  // A path given by hand is a claim about this machine: if it is wrong, say so
  // rather than quietly falling through to some other browser.
  const named = process.env.SMOKE_CHROMIUM ?? process.env.CHROME_PATH;
  if (named) {
    if (await exists(named)) return named;
    console.error(`Указанный браузер не найден: ${named}`);
    process.exit(1);
  }

  const own = (() => {
    try {
      return playwright.chromium.executablePath();
    } catch {
      return null;
    }
  })();
  if (own && (await exists(own))) return own;

  // Images that unpack the browser themselves do not always follow Playwright's
  // layout, so the store is also read as it lies.
  const store = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (store) {
    const direct = join(store, "chromium");
    if (await exists(direct)) return direct;
    for (const entry of await readdir(store).catch(() => [])) {
      if (!entry.startsWith("chromium")) continue;
      for (const layout of ["chrome-linux/chrome", "chrome-linux64/chrome"]) {
        const path = join(store, entry, layout);
        if (await exists(path)) return path;
      }
    }
  }

  for (const path of [
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
  ]) {
    if (await exists(path)) return path;
  }
  return null;
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
};

/**
 * Serves the published directory in this process. GitHub Pages resolves a
 * directory to its index.html; so does this, and nothing else — a request that
 * misses is a 404 here just as it would be there.
 */
function serveSite() {
  const server = createServer(async (request, response) => {
    const requested = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    // Outside the subdirectory there is nothing, just as on Pages.
    if (!requested.startsWith(`${BASE}/`) && requested !== BASE) {
      response.writeHead(404, { "content-type": TYPES[".html"] }).end("not found");
      return;
    }
    const path = requested.slice(BASE.length) || "/";
    // normalize() first, so "../" cannot walk out of the published directory.
    let file = join(SITE, normalize(path));
    if (!file.startsWith(SITE)) {
      response.writeHead(403).end();
      return;
    }
    if (!/\.[a-z0-9]+$/i.test(path)) file = join(file, "index.html");

    try {
      const body = await readFile(file);
      const extension = file.slice(file.lastIndexOf("."));
      response.setHeader("content-type", TYPES[extension] ?? "application/octet-stream");
      response.setHeader("accept-ranges", "bytes");
      // Restoring a paused recording needs the same byte-range support as Pages.
      const range = request.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      if (range) {
        const start = Number(range[1]);
        const end = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
        if (start > end) { response.writeHead(416).end(); return; }
        response.writeHead(206, { "content-range": `bytes ${start}-${end}/${body.length}`, "content-length": end - start + 1 });
        response.end(body.subarray(start, end + 1));
      } else {
        response.writeHead(200, { "content-length": body.length });
        response.end(body);
      }
    } catch {
      response.writeHead(404, { "content-type": TYPES[".html"] }).end("not found");
    }
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, origin: `http://127.0.0.1:${server.address().port}${BASE}/` });
    });
  });
}

if (!(await exists(join(SITE, "index.html")))) {
  console.error(`Нет опубликованной сборки в ${SITE}/: сначала \`npm run build:static\`.`);
  process.exit(1);
}

let playwright;
try {
  playwright = await import("playwright-core");
} catch {
  skip("playwright-core не установлен (npm ci)");
}

const chromium = await findChromium(playwright);
if (!chromium) skip("Chromium не найден");

const { server, origin } = await serveSite();
let browser;
let collected = [];
try {
  browser = await playwright.chromium.launch({ executablePath: chromium });
  const page = await browser.newPage({ viewport: { width: 430, height: 950 } });

  const failures = [];
  collected = failures;
  page.on("pageerror", (error) => failures.push(`ошибка страницы: ${error}`));
  page.on("console", (message) => {
    if (message.type() === "error") failures.push(`консоль: ${message.text()}`);
  });
  page.on("requestfailed", (request) => {
    const reason = request.failure()?.errorText ?? "неизвестная ошибка";
    // Browsers cancel an unfinished media preload when its frame is removed
    // or reloaded. Every other failed request is still a broken smoke run.
    if (request.resourceType() === "media" && reason === "net::ERR_ABORTED") return;
    failures.push(`запрос не выполнен: ${request.url()} (${reason})`);
  });
  // A 404 is a perfectly successful response, so requestfailed never sees it —
  // and a 404 on the entry chunk is precisely how a page renders and stays
  // dead. Without this the symptom is a timeout with no stated cause.
  page.on("response", (response) => {
    if (response.status() >= 400) {
      failures.push(`${response.status()} на ${response.url()}`);
    }
  });

  await page.goto(origin, { waitUntil: "networkidle" });
  const openMainMenu = async () => {
    const menu = page.locator("#main-menu");
    if (!(await menu.evaluate((element) => element.matches(":popover-open")))) await page.getByRole("button", { name: "Меню", exact: true }).click();
    await menu.waitFor();
  };
  const openCourseParts = async () => {
    await openMainMenu();
    const lessonsButton = page.getByRole("button", { name: "Показать уроки", exact: true });
    if (await lessonsButton.isVisible()) await lessonsButton.click();
    const button = page.getByRole("button", { name: "Показать части курса", exact: true });
    if (await button.isVisible()) await button.click();
    await page.locator("#course-parts").waitFor();
  };

  // The same open tab must pick up tomorrow's cards without another save or reload.
  const overnight = await browser.newPage({ timezoneId: "Europe/Moscow" });
  await overnight.clock.install({ time: new Date("2026-12-20T20:59:00Z") });
  await overnight.addInitScript(() => {
    const card = { box: 1, lastReviewed: "2026-12-19", correct: 1, wrong: 0 };
    localStorage.setItem("shifahiya-card-progress-v1", JSON.stringify({
      "lesson-1-deck-0-word-0-ar-ru": { ...card, nextReview: "2026-12-20" },
      "lesson-1-deck-0-word-1-ar-ru": { ...card, nextReview: "2026-12-21" },
    }));
  });
  await overnight.goto(origin);
  await overnight.getByText("1 карточка на сегодня", { exact: true }).waitFor();
  await overnight.clock.fastForward(61_000);
  await overnight.getByText("2 карточки на сегодня", { exact: true }).waitFor();
  await overnight.getByRole("button", { name: "Повторить сейчас" }).click();
  await overnight.getByRole("button", { name: "Показать ответ" }).click();
  await overnight.getByRole("button", { name: /Вспомнил/ }).click();
  assert.equal(await overnight.locator(".lesson-progress .counter").innerText(), "2/2");
  assert.equal(await overnight.locator(".track span").evaluate((bar) => bar.style.width), "50%");
  await overnight.close();

  // The hero follows the curriculum even when the menu or a saved link points
  // at another part. Completed lessons include their audio where available.
  const audioCatalog = JSON.parse(await readFile("public/text-and-audio/catalog.json", "utf8"));
  await page.evaluate((catalog) => {
    localStorage.clear();
    for (let id = 1; id <= 100; id += 1) localStorage.setItem(`shifahiya-lesson-${id}`, "10");
    const listening = Object.fromEntries(catalog.filter((entry) => !entry.courseId || entry.courseId === 1)
      .map((entry) => [entry.lessonId, { completed: true, updatedAt: Date.now() }]));
    localStorage.setItem("shifahiya-listening-progress-v1", JSON.stringify(listening));
    localStorage.setItem("shifahiya-exams-v1", JSON.stringify({ final: { best: 0, attempts: 1 } }));
  }, audioCatalog);
  await page.goto(`${origin}?course=8`, { waitUntil: "networkidle" });
  const hero = page.locator(".continue-learning");
  assert.match(await hero.innerText(), /Часть 1 · Итоговый экзамен/);
  await hero.click();
  await page.locator(".options button").first().click();
  await page.getByRole("button", { name: "На главную", exact: true }).click();
  assert.match(await hero.innerText(), /Продолжить экзамен/);
  await page.reload({ waitUntil: "networkidle" });
  assert.match(await hero.innerText(), /Продолжите с вопроса 2 из 114/);

  await page.evaluate(() => {
    localStorage.setItem("shifahiya-exams-v1", JSON.stringify({ final: { best: 114, attempts: 2 } }));
  });
  await page.reload({ waitUntil: "networkidle" });
  assert.match(await hero.innerText(), /Часть 2 · Урок 1\./);
  await openMainMenu();
  const progressToggle = page.locator('[aria-controls="personal-progress"]');
  assert.match(await progressToggle.innerText(), /100 из 205 уроков завершено/);
  await page.getByRole("button", { name: "Закрыть меню", exact: true }).click();
  await hero.click();
  await page.locator(".word-card").waitFor();
  assert.match(await page.locator(".stage-label").innerText(), /Новые слова урока/i);
  await page.getByRole("button", { name: "На главную", exact: true }).click();

  await page.evaluate((revision) => {
    localStorage.setItem("shifahiya-p2-lesson-1", "39");
    localStorage.removeItem("shifahiya-p2-session-1");
    localStorage.setItem("shifahiya-p2-listening-progress-v1", JSON.stringify({
      1: { completed: true, updatedAt: Date.now() },
    }));
    localStorage.setItem("shifahiya-p2-session-2", JSON.stringify({
      lessonId: 2, contentRevision: revision, view: "learn", index: 1, score: 0, mistakes: [], updatedAt: Date.now(),
    }));
  }, part2LessonOne.revision);
  await page.reload({ waitUntil: "networkidle" });
  assert.match(await hero.innerText(), /Часть 2 · Урок 2\./);
  await openCourseParts();
  await page.getByRole("tab", { name: /2 · Чтение/ }).click();
  const firstPart2Card = page.locator(".lesson-card").filter({ has: page.locator(".lesson-label", { hasText: /^Часть 2 · урок 1$/ }) });
  assert.match(await firstPart2Card.locator(".card-score").innerText(), /39\/39.*прежняя редакция/);
  await openCourseParts();
  await page.getByRole("tab", { name: /8 · Хадис/ }).click();
  await page.getByRole("button", { name: "Закрыть меню", exact: true }).click();
  assert.match(await hero.innerText(), /Часть 2 · Урок 2\./);
  await page.reload({ waitUntil: "networkidle" });
  assert.match(await hero.innerText(), /Часть 2 · Урок 2\./);
  await openMainMenu();
  assert.match(await progressToggle.innerText(), /101 из 205 уроков завершено/);
  await progressToggle.click();
  assert.match(await page.locator(".course-progress-list").innerText(), /Часть 2 · Чтение\s+1 из 105 уроков/);
  await page.getByRole("button", { name: "Закрыть меню", exact: true }).click();
  await hero.click();
  await page.locator(".word-card").waitFor();
  assert.match(await page.locator(".repeat-badge").innerText(), /слово 2 из/);
  await page.evaluate(() => {
    localStorage.setItem("shifahiya-p2-lesson-2", "10");
    const listening = JSON.parse(localStorage.getItem("shifahiya-p2-listening-progress-v1"));
    listening[2] = { completed: true, updatedAt: Date.now() };
    localStorage.setItem("shifahiya-p2-listening-progress-v1", JSON.stringify(listening));
  });
  await page.goto(origin, { waitUntil: "networkidle" });
  await openMainMenu();
  assert.match(await progressToggle.innerText(), /102 из 205 уроков завершено/);
  await page.getByRole("button", { name: "Закрыть меню", exact: true }).click();

  // The second part teaches words in both directions before reading, then
  // checks the words in context only after the recording has been studied.
  await page.evaluate(({ catalog, revision }) => {
    localStorage.clear();
    for (let id = 1; id <= 100; id += 1) localStorage.setItem(`shifahiya-lesson-${id}`, "10");
    localStorage.setItem("shifahiya-exams-v1", JSON.stringify({ final: { best: 114, attempts: 1 } }));
    localStorage.setItem("shifahiya-listening-progress-v1", JSON.stringify(Object.fromEntries(
      catalog.filter((entry) => !entry.courseId || entry.courseId === 1)
        .map((entry) => [entry.lessonId, { completed: true, updatedAt: Date.now() }]),
    )));
    // A previously completed lesson must remain complete when the flow changes.
    localStorage.setItem("shifahiya-p2-lesson-105", "7");
    localStorage.setItem("shifahiya-p2-session-2", JSON.stringify({
      lessonId: 2, contentRevision: revision, flowVersion: 3, view: "practice",
      index: 2, score: 2, mistakes: [], updatedAt: Date.now(),
    }));
  }, { catalog: audioCatalog, revision: part2LessonTwo.revision });
  await page.goto(`${origin}?course=2`, { waitUntil: "networkidle" });
  await hero.click();
  const p2Stage = (stage) => page.locator(`[data-part2-stage="${stage}"]`);
  const p2Session = () => page.evaluate(() => JSON.parse(localStorage.getItem("shifahiya-p2-session-1")));
  const p2NotFinished = async () => assert.equal(
    await page.evaluate(() => localStorage.getItem("shifahiya-p2-lesson-1")), null,
    "part 2 must not finish before the final contextual exercise",
  );
  const resumePart2 = async (stage) => {
    await page.reload({ waitUntil: "networkidle" });
    assert.match(await hero.innerText(), /Часть 2 · Урок 1\./);
    await hero.click();
    await p2Stage(stage).waitFor();
  };
  const checkPart2Layout = async (stage, name) => {
    const size = page.viewportSize();
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 950 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `Part 2 ${stage} must fit ${width}px`);
      if (process.env.SMOKE_ARTIFACTS) await p2Stage(stage).screenshot({ path: join(process.env.SMOKE_ARTIFACTS, `${name}-${width}.png`) });
    }
    await page.setViewportSize(size);
  };
  await checkPart2Layout('learn', 'word-group');
  for (let groupStart = 0; groupStart < part2LessonOne.words.length; groupStart += 5) {
    for (let round = 1; round <= 2; round += 1) {
      for (let index = groupStart; index < Math.min(groupStart + 5, part2LessonOne.words.length); index += 1) {
        const learning = p2Stage("learn");
        await learning.waitFor();
        assert.match(await learning.locator(".repeat-badge").innerText(), new RegExp(`круг ${round} из 2`, "i"));
        assert.equal((await learning.locator(".arabic-word").textContent()).trim(), part2LessonOne.words[index].arabic);
        await learning.getByRole("button", { name: "Показать перевод", exact: true }).click();
        assert.equal(await learning.locator(".word-context").count(), 0, "word cards must not reveal a context sentence");
        assert.equal((await learning.locator(".translation strong").textContent()).trim(), part2LessonOne.words[index].russian);
        await learning.getByRole("button", { name: /Запомнил/ }).click();
        if (round === 2 && index === 0) {
          const saved = await p2Session();
          assert.equal(saved.round, 2);
          assert.equal(saved.index, 1);
          assert.equal(saved.wordPlanIndex, 6);
          await resumePart2("learn");
        }
      }
    }
  }
  await p2Stage("vocabulary").waitFor();
  await checkPart2Layout('vocabulary', 'word-block-translation');
  await p2NotFinished();
  const p2Vocabulary = part2VocabularyQuestions(part2LessonOne);
  const seenDirections = new Set();
  for (let index = 0; index < p2Vocabulary.length; index += 1) {
    const question = p2Vocabulary[index];
    const vocabulary = p2Stage("vocabulary");
    seenDirections.add(question.promptLang);
    assert.equal((await vocabulary.locator(".prompt-card strong").textContent()).trim(), question.prompt);
    await vocabulary.locator(".options").getByRole("button", { name: question.answer, exact: true }).click();
    if (index === 0) {
      assert.equal((await p2Session()).vocabularyScore, 1);
      await resumePart2("vocabulary");
      assert.equal((await p2Session()).vocabularyScore, 1, "reload must not count the same vocabulary answer twice");
      assert.equal(await vocabulary.locator(".options button:disabled").count(), question.options.length);
    }
    await vocabulary.locator(".feedback button").click();
  }
  assert.deepEqual([...seenDirections].sort(), ["ar", "ru"]);
  await p2Stage("reading").waitFor();
  await p2NotFinished();
  assert.equal((await p2Session()).vocabularyScore, p2Vocabulary.length);
  await p2Stage("reading").getByRole("button", { name: /К тексту и аудио/ }).click();
  await p2Stage("listening").waitFor();
  await p2NotFinished();
  assert.equal(await p2Stage("listening").getByRole("button", { name: /К закреплению/ }).isDisabled(), true);
  await page.waitForLoadState("networkidle");
  await resumePart2("listening");
  const player = page.frameLocator('iframe[title="Текст и аудио урока"]');
  await page.waitForFunction(() => {
    const audio = document.querySelector('[data-lesson-player]')?.shadowRoot?.querySelector("audio");
    return audio && audio.readyState >= 1 && audio.error === null;
  });
  const dock = page.locator('[data-lesson-player]');
  const dockAudio = dock.locator('audio');
  await dockAudio.waitFor({ state: 'visible' });
  assert.equal(await player.locator('audio').count(), 0, 'The iframe must not retain a second recording');
  assert.equal(await dockAudio.count(), 1, 'The floating panel owns the original recording');
  const viewport = page.viewportSize();
  for (const size of [{ width: 320, height: 480 }, { width: 390, height: 480 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    await page.evaluate(() => {
      scrollTo(0, document.documentElement.scrollHeight);
      const frame = document.querySelector('iframe[title="Текст и аудио урока"]');
      frame.contentWindow.scrollTo(0, frame.contentDocument.documentElement.scrollHeight);
    });
    const bounds = await dock.boundingBox();
    assert(bounds && bounds.height > 0 && bounds.y >= 0 && bounds.y + bounds.height <= size.height,
      'The panel must stay in the parent viewport after both documents scroll');
    assert(bounds.x >= 0 && bounds.x + bounds.width <= size.width, 'The panel must fit a narrow screen');
    await dock.getByRole('button', { name: 'Настройки', exact: true }).click();
    const expanded = await dock.boundingBox();
    assert(expanded.y >= 0 && expanded.y + expanded.height <= size.height, 'Open settings must fit the viewport');
    await dock.getByRole('button', { name: 'Настройки', exact: true }).click();
  }
  await dock.getByRole('button', { name: 'Настройки', exact: true }).click();
  await dock.getByLabel('Скорость').selectOption('1.25');
  assert.equal(await dockAudio.evaluate(audio => audio.playbackRate), 1.25);
  await dock.getByRole('button', { name: 'Скрыть текст', exact: true }).click();
  assert(await player.locator('#listening-transcript').isHidden(), 'Docked settings must still control the transcript');
  await dock.getByRole('button', { name: 'Показать текст', exact: true }).click();
  await dock.getByRole('button', { name: 'Настройки', exact: true }).click();
  await page.setViewportSize(viewport);
  await dockAudio.evaluate(async audio => { audio.currentTime = 12; await audio.play(); });
  await page.waitForFunction(() => document.querySelector('[data-lesson-player]').shadowRoot.querySelector('audio').currentTime > 12.2);
  const unfinishedAudio = await dockAudio.elementHandle();
  await player.locator('#return-course').click();
  await page.locator('.home-view').waitFor();
  assert.equal(await unfinishedAudio.evaluate(audio => audio.paused), true, 'Returning to the course must stop playback');
  assert.equal((await p2Session()).view, 'listening');
  assert(await page.evaluate(() => JSON.parse(localStorage.getItem('shifahiya-p2-listening-1-v1')).position > 12));
  await resumePart2('listening');
  await page.waitForFunction(() => {
    const audio = document.querySelector('[data-lesson-player]')?.shadowRoot?.querySelector('audio');
    return audio && audio.currentTime > 12 && audio.playbackRate === 1.25;
  });
  await player.locator("#complete").click();
  await page.waitForFunction(() => {
    const marks = JSON.parse(localStorage.getItem("shifahiya-p2-listening-progress-v1") || "{}");
    return marks[1]?.completed === true;
  });
  const listeningSession = await p2Session();
  assert.deepEqual(await player.locator('.listening-actions button:visible').allTextContents(), ['Прослушал', 'Прослушать ещё раз']);
  const marksBeforeReplay = await page.evaluate(() => localStorage.getItem('shifahiya-p2-listening-progress-v1'));
  const reviewsBeforeReplay = await page.evaluate(() => localStorage.getItem('shifahiya-listening-reviews-v1'));
  await player.locator('#listen-again').click();
  await page.waitForFunction(() => {
    const audio = document.querySelector('[data-lesson-player]').shadowRoot.querySelector('audio');
    return !audio.paused && audio.currentTime > 0 && audio.currentTime < 4;
  });
  assert.equal(await page.evaluate(() => localStorage.getItem('shifahiya-p2-listening-progress-v1')), marksBeforeReplay);
  assert.equal(await page.evaluate(() => localStorage.getItem('shifahiya-listening-reviews-v1')), reviewsBeforeReplay);
  // Only this frame may request returning to the parent course.
  await page.evaluate(() => dispatchEvent(new MessageEvent('message', {
    origin: location.origin, source: window, data: { type: 'shifahiya:return-to-course' },
  })));
  assert(await p2Stage('listening').isVisible());
  const returningAudio = await dockAudio.elementHandle();
  await player.locator('#return-course').click();
  await page.locator('.home-view').waitFor();
  assert.equal(await returningAudio.evaluate(audio => audio.paused), true);
  assert.equal((await p2Session()).view, listeningSession.view);
  assert.equal(await p2Stage('listening').count(), 0);
  // Also exercise the direct transition while the adopted recording is playing.
  await page.evaluate(() => {
    localStorage.setItem('shifahiya-p2-listening-progress-v1', '{}');
    const reviews = JSON.parse(localStorage.getItem('shifahiya-listening-reviews-v1') || '{}');
    delete reviews['2:1'];
    localStorage.setItem('shifahiya-listening-reviews-v1', JSON.stringify(reviews));
  });
  await resumePart2('listening');
  await dockAudio.evaluate(audio => audio.play());
  await player.locator('#complete').click();
  await p2Stage('listening').getByRole('button', { name: /К закреплению/ }).waitFor();
  const completingAudio = await dockAudio.elementHandle();
  await p2Stage('listening').getByRole('button', { name: /К закреплению/ }).click();
  await p2Stage("context").waitFor();
  assert.equal(await completingAudio.evaluate(audio => audio.paused), true, 'Continuing the lesson must stop playback');
  assert.equal(await dock.count(), 0);
  await p2NotFinished();
  const p2Contexts = part2Questions(part2LessonOne);
  for (let index = 0; index < p2Contexts.length; index += 1) {
    const question = p2Contexts[index];
    const contextual = p2Stage("context");
    assert.equal((await contextual.locator(".prompt-card strong").textContent()).trim(), question.prompt);
    await contextual.locator(".options").getByRole("button", { name: question.answer, exact: true }).click();
    if (index === 0) {
      assert.equal((await p2Session()).score, 1);
      await resumePart2("context");
      assert.equal((await p2Session()).score, 1, "reload must not count the same contextual answer twice");
    }
    await contextual.locator(".feedback button").click();
  }
  await p2Stage("result").waitFor();
  assert.equal(await p2Session(), null);
  assert.equal(await page.evaluate(() => Number(localStorage.getItem("shifahiya-p2-lesson-1"))), p2Contexts.length);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("shifahiya-p2-results-v1"))[1]), [
    { revision: part2LessonOne.revision, score: p2Contexts.length, total: p2Contexts.length },
  ]);
  assert.equal(await page.evaluate(() => localStorage.getItem("shifahiya-p2-lesson-105")), "7");
  await p2Stage("result").getByRole("button", { name: /Следующий урок/ }).click();
  await p2Stage("context").waitFor();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("shifahiya-p2-session-2")).score), 2);
  assert.equal(await p2Stage("context").locator(".prompt-card strong").textContent(), part2Questions(part2LessonTwo)[2].prompt);
  await page.getByRole("button", { name: "На главную", exact: true }).click();
  assert.match(await hero.innerText(), /Часть 2 · Урок 2\./);
  console.log("Вторая часть: два круга каждой пятёрки, перевод в обе стороны, чтение, аудио, контекст в конце и возобновление проверены.");

  // The 54-word glossary has two 27-word blocks. Completing the first paper
  // must return to word cards, while the final paper must lead to reading.
  assert.equal(part2LessonEleven.words.length, 54);
  const firstPaper = part2VocabularyQuestions(part2LessonEleven, 27);
  await page.evaluate(({ revision, answer }) => {
    for (let id = 1; id <= 10; id += 1) localStorage.setItem(`shifahiya-p2-lesson-${id}`, '10');
    const marks = JSON.parse(localStorage.getItem('shifahiya-p2-listening-progress-v1') || '{}');
    for (let id = 1; id <= 10; id += 1) marks[id] = { completed: true, updatedAt: Date.now() };
    localStorage.setItem('shifahiya-p2-listening-progress-v1', JSON.stringify(marks));
    localStorage.setItem('shifahiya-p2-session-11', JSON.stringify({
      lessonId: 11, contentRevision: revision, flowVersion: 3, view: 'vocabulary',
      wordPlanIndex: 107, index: 53, round: 2, vocabularyScore: 54,
      score: 0, contextIndex: 0, mistakes: [], answered: { option: answer, correct: true }, updatedAt: Date.now(),
    }));
  }, { revision: part2LessonEleven.revision, answer: firstPaper.at(-1).answer });
  await page.reload({ waitUntil: 'networkidle' });
  await hero.click();
  await p2Stage('vocabulary').waitFor();
  assert.match(await p2Stage('vocabulary').locator('.stage-label').innerText(), /блок\s+1\s+из\s+2/i);
  assert.equal(await p2Stage('vocabulary').locator('.options button:disabled').count(), firstPaper.at(-1).options.length);
  await p2Stage('vocabulary').getByRole('button', { name: /Следующий блок/ }).click();
  await p2Stage('learn').waitFor();
  assert.match(await p2Stage('learn').locator('.stage-label').innerText(), /блок\s+2\s+из\s+2/i);
  assert.equal((await p2Stage('learn').locator('.arabic-word').textContent()).trim(), part2LessonEleven.words[27].arabic);
  await checkPart2Layout('learn', 'second-word-block');
  await page.reload({ waitUntil: 'networkidle' });
  await hero.click();
  await p2Stage('learn').waitFor();
  assert.equal((await p2Stage('learn').locator('.arabic-word').textContent()).trim(), part2LessonEleven.words[27].arabic);
  for (let index = 27; index < 32; index += 1) {
    assert.equal((await p2Stage('learn').locator('.arabic-word').textContent()).trim(), part2LessonEleven.words[index].arabic);
    await p2Stage('learn').getByRole('button', { name: 'Показать перевод', exact: true }).click();
    await p2Stage('learn').getByRole('button', { name: /Запомнил/ }).click();
  }
  assert.equal((await p2Stage('learn').locator('.arabic-word').textContent()).trim(), part2LessonEleven.words[27].arabic);
  assert.match(await p2Stage('learn').locator('.repeat-badge').innerText(), /круг 2 из 2.*слово 1 из 5/i);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('shifahiya-p2-session-11')).vocabularyScore), 54);
  assert.equal(await page.evaluate(() => localStorage.getItem('shifahiya-p2-lesson-11')), null);
  const finalPaper = part2VocabularyQuestions(part2LessonEleven);
  await page.evaluate(answer => {
    const saved = JSON.parse(localStorage.getItem('shifahiya-p2-session-11'));
    localStorage.setItem('shifahiya-p2-session-11', JSON.stringify({ ...saved, view: 'vocabulary',
      wordPlanIndex: 215, index: 107, round: 2, vocabularyScore: 108,
      answered: { option: answer, correct: true }, updatedAt: Date.now() }));
  }, finalPaper.at(-1).answer);
  await page.reload({ waitUntil: 'networkidle' });
  await hero.click();
  await p2Stage('vocabulary').getByRole('button', { name: /К чтению/ }).click();
  await p2Stage('reading').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('shifahiya-p2-lesson-11')), null);
  console.log('Вторая часть: переход между блоками по 27 слов, повтор пятёрки, сохранение счёта и чтение после последнего блока проверены.');
  await page.goto(origin, { waitUntil: "networkidle" });

  // Lesson 82 used to enter a trailing empty deck instead of its second-half
  // questions. Check both finishing the last card and resuming that stuck deck.
  for (const deckIndex of [7, 8]) {
    await page.evaluate((deckIndex) => {
      localStorage.clear();
      for (let id = 1; id < 82; id += 1) localStorage.setItem(`shifahiya-lesson-${id}`, "10");
      localStorage.setItem("shifahiya-session-82", JSON.stringify({
        view: "learn", lessonId: 82, partIndex: 1, deckIndex,
        round: 2, cardIndex: 5, questionIndex: 76, score: 60,
        mistakes: [], updatedAt: Date.now(),
      }));
    }, deckIndex);
    await page.reload({ waitUntil: "networkidle" });
    await openMainMenu();
    await page.getByRole("button", { name: "Показать уроки", exact: true }).click();
    await page.locator(".lesson-card").filter({ has: page.locator(".lesson-number", { hasText: /^82$/ }) })
      .getByRole("button", { name: /Продолжить/ }).click();
    if (deckIndex === 7) {
      await page.getByRole("button", { name: "Показать перевод" }).click();
      await page.getByRole("button", { name: /Запомнил/ }).click();
    }
    await page.waitForSelector(".practice-view .options button", { timeout: 15_000 });
    await page.locator(".options button").first().click();
    await page.locator(".feedback button").click();
    const resumed = await page.evaluate(() => JSON.parse(localStorage.getItem("shifahiya-session-82")));
    if (resumed.view !== "practice" || resumed.questionIndex !== 77 || resumed.score < 60) {
      failures.push(`урок 82: задания не продолжились после колоды ${deckIndex}`);
    }
  }

  // Each course here opens on the one before it being finished, so those
  // results are seeded rather than played through.
  await page.evaluate(() => {
    localStorage.clear();
    const finish = (part, last) => {
      for (let id = 1; id <= last; id += 1) localStorage.setItem(`shifahiya-${part}-lesson-${id}`, "10");
    };
    finish("p2", 105);
    finish("p3", 37);
    finish("p4", 145);
    finish("p5", 105);
    finish("p6", 43);
    finish("p7", 48);
  });
  await page.reload({ waitUntil: "networkidle" });

  // Opening the course selector needs React alive: a page that rendered but
  // never hydrated gets no further than this.
  await openCourseParts();
  await page.getByRole("tab", { name: /8 · Хадис/ }).click();
  const list = page.locator(".lesson-list");
  await list.getByRole("button", { name: /Начать урок/ }).first().click();
  await page.waitForSelector(".study-view", { timeout: 15_000 });

  const lesson = await page.locator(".repeat-badge").innerText();
  for (let step = 0; step < 400; step += 1) {
    if (await page.locator(".practice-view").count()) break;
    const reveal = page.getByRole("button", { name: "Показать перевод" });
    if (await reveal.count()) await reveal.click();
    await page.getByRole("button", { name: /Запомнил/ }).click();
  }
  for (let step = 0; step < 400; step += 1) {
    if (await page.locator(".reading-view").count()) break;
    await page.locator(".options button").first().click();
    await page.locator(".feedback button").click();
  }

  const fragments = await page.locator(".reading-line").count();
  if (fragments === 0) failures.push("экран чтения без фрагментов");

  // The first book of this course is a commentary on a poem, and the بَيْت it
  // explains is set apart from the prose that unfolds it. Only the browser says
  // whether the mark reached the screen.
  const verses = await page.locator(".reading-line.is-verse").count();
  if (verses === 0) failures.push("бейт не набран стихом на экране чтения");

  // Every translation opened at once, so the check reads the whole lesson.
  const lines = page.locator(".reading-arabic");
  for (let index = 0; index < fragments; index += 1) await lines.nth(index).click();

  // Presentation-form glyphs are what a broken font leaves behind; the ornate
  // Qur'anic brackets and the ligatures below are the legitimate ones. The last
  // two are the blessings a book of hadith prints after a companion's name —
  // «عَائِشَةَ ﵂», «أَبِي هُرَيْرَةَ ﵁» — and they are as much a part of the text as ﷺ.
  // Listed one by one rather than by range: a broken font lands in the same
  // block, so a new honorific is one character added here, not a widened net.
  const damaged = await page.evaluate(() => {
    const allowed = new Set([..."﴿﴾ﷺﷻ﷽ﷲ﵁﵂"]);
    let count = 0;
    for (const character of document.body.innerText) {
      const code = character.codePointAt(0);
      const presentation =
        (code >= 0xfb50 && code <= 0xfdff) || (code >= 0xfe70 && code <= 0xfeff);
      if (presentation && !allowed.has(character)) count += 1;
    }
    return count;
  });
  if (damaged) failures.push(`нечитаемых глифов на экране: ${damaged}`);

  // Completing an earlier lesson must not restart the next unfinished paper.
  await page.evaluate(() => {
    localStorage.setItem("shifahiya-p8-session-2", JSON.stringify({
      lessonId: 2, view: "practice", index: 2, score: 2, mistakes: [], updatedAt: Date.now(),
    }));
  });
  await page.getByRole("button", { name: /Урок пройден/ }).click();
  await page.waitForSelector(".result-view", { timeout: 15_000 });

  const stored = await page.evaluate(() => ({
    score: localStorage.getItem("shifahiya-p8-lesson-1"),
    cards: Object.keys(JSON.parse(localStorage.getItem("shifahiya-card-progress-v1") ?? "{}"))
      .filter((key) => key.startsWith("p8-")).length,
  }));
  if (stored.score === null) failures.push("результат урока не сохранился");
  if (!stored.cards) failures.push("карточки восьмой части не попали в коробку повторения");

  await page.getByRole("button", { name: /Следующий урок/ }).click();
  const right = part8LessonTwo.words[2].russian;
  await page.locator(".options").getByRole("button", { name: right, exact: true }).click();
  await page.reload({ waitUntil: "networkidle" });
  await openCourseParts();
  await page.getByRole("tab", { name: /8 · Хадис/ }).click();
  await list.getByRole("button", { name: /Продолжить/ }).click();
  await page.locator(".feedback.good").waitFor();
  assert.equal(await page.locator(".options button:enabled").count(), 0);
  await page.locator(".feedback button").click();
  const resumedPaper = await page.evaluate(() => JSON.parse(localStorage.getItem("shifahiya-p8-session-2")));
  assert.equal(resumedPaper.index, 3);
  assert.equal(resumedPaper.score, 3);
  assert.equal(resumedPaper.answered, undefined);

  // A lesson that brings no new words has neither cards nor questions and is
  // its text: it must open on the reading step, not on an empty card screen.
  // Only the browser shows that, so the walk ends on one.
  await page.evaluate(() => {
    for (let id = 1; id <= 27; id += 1) localStorage.setItem(`shifahiya-p8-lesson-${id}`, "5");
  });
  await page.reload({ waitUntil: "networkidle" });
  await openCourseParts();
  await page.getByRole("tab", { name: /8 · Хадис/ }).click();
  const wordless = page.locator(".lesson-card").filter({ hasText: "только чтение" }).first();
  if (!(await wordless.count())) failures.push("урока без новых слов нет в списке");
  else {
    await wordless.getByRole("button", { name: /Начать урок/ }).click();
    await page.waitForSelector(".study-view", { timeout: 15_000 });
    if (!(await page.locator(".reading-view").count())) {
      failures.push("урок без новых слов открылся не на чтении");
    }
  }

  // The ninth course opens on the eighth finished whole, and the tab is where a
  // learner meets that. The walk has just filled the eighth in, so the tab must
  // now be open — and the walk before it left the eighth unfinished, so a tab
  // that reads open in both states is not testing the gate.
  // The walk is standing inside a lesson; the tabs live on the home screen.
  await page.reload({ waitUntil: "networkidle" });
  await openCourseParts();
  const locked = await page.getByRole("tab", { name: /9 · Усуль/ }).innerText();
  if (!locked.includes("🔒")) failures.push("девятая часть открыта до того, как пройдена восьмая");
  await page.evaluate(() => {
    for (let id = 1; id <= 77; id += 1) localStorage.setItem(`shifahiya-p8-lesson-${id}`, "5");
  });
  await page.reload({ waitUntil: "networkidle" });
  await openCourseParts();
  const opened = await page.getByRole("tab", { name: /9 · Усуль/ }).innerText();
  if (opened.includes("🔒")) failures.push("девятая часть не открылась по пройденной восьмой");

  // И то же у десятой: её карточки адресуются «p10-», первым двузначным
  // префиксом в общей коробке, поэтому её гейт стоит увидеть глазами.
  const tenthLocked = await page.getByRole("tab", { name: /10 · Арбаин/ }).innerText();
  if (!tenthLocked.includes("🔒")) failures.push("десятая часть открыта до того, как пройдена девятая");
  await page.evaluate(() => {
    for (let id = 1; id <= 117; id += 1) localStorage.setItem(`shifahiya-p9-lesson-${id}`, "5");
  });
  await page.reload({ waitUntil: "networkidle" });
  await openCourseParts();
  const tenthOpen = await page.getByRole("tab", { name: /10 · Арбаин/ }).innerText();
  if (tenthOpen.includes("🔒")) failures.push("десятая часть не открылась по пройденной девятой");

  // Tafsir: the next gate, a complete lesson, resuming and transferring progress.
  const tafsirTab = page.getByRole("tab", { name: /11 · Тафсир/ });
  assert.match(await tafsirTab.innerText(), /🔒/u, "тафсир открылся до Арбаина");
  await tafsirTab.click();
  assert.equal(await page.locator(".lesson-list .lesson-card button:not(.locked)").count(), 0);
  await page.evaluate(() => {
    for (let id = 1; id <= 46; id += 1) localStorage.setItem(`shifahiya-p10-lesson-${id}`, "5");
  });
  await page.reload({ waitUntil: "networkidle" });
  await openCourseParts();
  assert.ok(!(await tafsirTab.innerText()).includes("🔒"), "тафсир не открылся по Арбаину");
  await tafsirTab.click();
  assert.deepEqual(await page.locator(".lesson-list .lesson-number").allTextContents(), ["01", "02"]);
  await page.getByRole("button", { name: "Показать все уроки", exact: true }).click();
  assert.equal(await page.locator(".lesson-card").count(), 94);
  await page.getByRole("button", { name: "Свернуть список", exact: true }).click();
  assert.deepEqual(await page.locator(".lesson-list .lesson-number").allTextContents(), ["01", "02"]);
  await page.locator(".lesson-list").getByRole("button", { name: /Начать урок/ }).first().click();
  await page.getByRole("button", { name: "Показать перевод" }).click();
  assert.equal(await page.locator(".arabic-word").textContent(), part11LessonOne.words[0].arabic);
  await page.getByRole("button", { name: /Запомнил/ }).click();
  await page.reload({ waitUntil: "networkidle" });
  await openCourseParts();
  await tafsirTab.click();
  await page.locator(".lesson-list").getByRole("button", { name: /Продолжить/ }).first().click();
  assert.equal(await page.locator(".arabic-word").textContent(), part11LessonOne.words[1].arabic);
  for (let index = 1; index < part11LessonOne.words.length; index += 1) {
    await page.getByRole("button", { name: "Показать перевод" }).click();
    await page.getByRole("button", { name: /Запомнил/ }).click();
  }
  for (const word of part11LessonOne.words) {
    await page.locator(".options").getByRole("button", { name: word.russian, exact: true }).click();
    await page.locator(".feedback button").click();
  }
  await page.waitForSelector(".reading-view");
  assert.deepEqual(await page.locator(".reading-arabic").allTextContents(), part11LessonOne.fragments.map((line) => line.arabic));
  assert.equal(await page.locator(".reading-line.is-ayah").count(), part11LessonOne.fragments.filter((line) => line.ayah).length);
  assert.equal(await page.locator(".reading-line.is-verse").count(), 0);
  for (let index = 0; index < part11LessonOne.fragments.length; index += 1) {
    await page.locator(".reading-arabic").nth(index).click();
  }
  assert.deepEqual(await page.locator(".reading-russian").allTextContents(), part11LessonOne.fragments.map((line) => line.russian));
  await page.getByRole("button", { name: /Урок пройден/ }).click();
  await page.waitForSelector(".result-view");
  const tafsirStored = await page.evaluate(() => ({
    score: localStorage.getItem("shifahiya-p11-lesson-1"),
    session: localStorage.getItem("shifahiya-p11-session-1"),
    cards: Object.keys(JSON.parse(localStorage.getItem("shifahiya-card-progress-v1"))).filter((id) => id.startsWith("p11-")),
  }));
  assert.equal(Number(tafsirStored.score), part11LessonOne.words.length);
  assert.equal(tafsirStored.session, null);
  assert.equal(tafsirStored.cards.length, part11LessonOne.words.length * 2);
  await page.evaluate(() => {
    for (let id = 1; id < 23; id += 1) localStorage.setItem(`shifahiya-p11-lesson-${id}`, "5");
  });
  await page.reload({ waitUntil: "networkidle" });
  await openCourseParts();
  await tafsirTab.click();
  const tafsirWordless = page.locator(".lesson-card").filter({ has: page.locator(".lesson-number", { hasText: /^23$/ }) });
  await tafsirWordless.getByRole("button", { name: /Начать урок/ }).click();
  await page.waitForSelector(".reading-view");
  assert.ok(await page.locator(".reading-line").count());
  await page.getByRole("button", { name: /Урок пройден/ }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem("shifahiya-p11-lesson-23")), "0");

  // The last chunk, which includes unvowelled commentary, must survive hydration.
  await page.evaluate(() => {
    for (let id = 1; id < 94; id += 1) localStorage.setItem(`shifahiya-p11-lesson-${id}`, "5");
    localStorage.setItem("shifahiya-p11-session-94", JSON.stringify({
      lessonId: 94, view: "reading", index: 0, score: 0, mistakes: [], updatedAt: Date.now(),
    }));
  });
  await page.reload({ waitUntil: "networkidle" });
  await openCourseParts();
  await tafsirTab.click();
  await page.locator(".lesson-card").last().getByRole("button", { name: /Продолжить/ }).click();
  await page.waitForSelector(".reading-view");
  assert.deepEqual(await page.locator(".reading-arabic").allTextContents(), part11LessonNinetyFour.fragments.map((line) => line.arabic));
  await page.getByRole("button", { name: "Вернуться позже" }).click();
  await openMainMenu();
  await page.getByRole("button", { name: "Показать личный прогресс", exact: true }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Сохранить копию" }).click();
  const download = await downloading;
  const backup = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(backup.part11Scores[23], 5);
  assert.equal(backup.part11Sessions[94].view, "reading");
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await openMainMenu();
  await page.getByRole("button", { name: "Показать личный прогресс", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "progress.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByText("Прогресс восстановлен.", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("shifahiya-p11-session-94")).view), "reading");
  // Keep only tafsir cards to prove this course participates in daily review.
  await page.evaluate(() => {
    const cards = JSON.parse(localStorage.getItem("shifahiya-card-progress-v1"));
    localStorage.setItem("shifahiya-card-progress-v1", JSON.stringify(Object.fromEntries(Object.entries(cards).filter(([id]) => id.startsWith("p11-")))));
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Повторить сейчас" }).click();
  await page.getByRole("button", { name: "Показать ответ" }).click();
  assert.ok(await page.locator(".review-arabic-answer").count(), "карточка тафсира не пришла в повторение");
  await page.getByRole("button", { name: /^Вспомнил/ }).click();
  console.log("Тафсир: гейт 11-й части, полный урок, точный арабский и переводы, аяты, возобновление, урок без слов, последний урок, резервная копия и повторение проверены.");

  // ——— Тема наизусть: отдельный экран, отдельное хранилище ———

  const courseCardsBeforeTopics = await page.evaluate(() => localStorage.getItem("shifahiya-card-progress-v1"));
  await page.goto(`${origin}topics/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Начать|Продолжить/ }).first().click();
  await page.waitForSelector(".topic-view h1", { timeout: 15_000 });

  const examLocked = await page.locator(".topic-exam button.locked").count();
  if (!examLocked) failures.push("зачёт открыт до того, как разобраны занятия");

  await page.locator(".lesson-card").nth(0).getByRole("button", { name: "Разобрать" }).click();
  await page.waitForSelector(".topic-run", { timeout: 15_000 });

  /** Answers whatever form the current unit takes, and grades it. */
  async function answerUnit() {
    if (await page.getByRole("button", { name: "Открыть список" }).count()) {
      await page.getByRole("button", { name: "Открыть список" }).click();
      const items = page.locator(".topic-list button");
      for (let index = 0; index < (await items.count()); index += 1) await items.nth(index).click();
      await page.locator(".feedback button").click();
      return "список";
    }
    if (await page.locator(".topic-order").count()) {
      const rows = page.locator(".order-row");
      for (let index = 0; index < (await rows.count()); index += 1) await rows.nth(index).click();
      await page.getByRole("button", { name: "Проверить" }).click();
      await page.locator(".feedback button").click();
      return "порядок";
    }
    if (await page.locator(".topic-sort").count()) {
      const rows = page.locator(".sort-row");
      for (let index = 0; index < (await rows.count()); index += 1) {
        await rows.nth(index).locator("button").first().click();
      }
      await page.getByRole("button", { name: "Проверить" }).click();
      await page.locator(".feedback button").click();
      return "разбор";
    }
    if (await page.locator(".topic-answer input").count()) {
      await page.locator(".topic-answer input").fill("0");
      await page.getByRole("button", { name: "Проверить" }).click();
      await page.locator(".feedback button").click();
      return "расчёт";
    }
    if (await page.locator(".options button").count()) {
      await page.locator(".options button").first().click();
      await page.locator(".feedback button").click();
      return "выбор";
    }
    await page.getByRole("button", { name: "Показать ответ" }).click();
    await page.locator(".topic-grades .good").click();
    return "припоминание";
  }

  const forms = new Set();
  // The first question has choices. Retire it straight to the longest topic
  // interval and make sure the separate action does not become a second button
  // inside the coloured feedback panel.
  await page.locator(".options button").first().click();
  if ((await page.locator(".feedback button").count()) !== 1) {
    failures.push("кнопка «Выучил» попала внутрь плашки ответа");
  }
  await page.getByRole("button", { name: /Выучил/ }).click();
  forms.add("выбор");
  const masteredTopicCard = await page.evaluate(() => {
    const card = JSON.parse(localStorage.getItem("shifahiya-topic-cards-v1") ?? "{}")["zakat:lang"];
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + 90);
    return { card, expected: date.toISOString().slice(0, 10) };
  });
  if (masteredTopicCard.card?.box !== 6 || masteredTopicCard.card?.nextReview !== masteredTopicCard.expected) {
    failures.push("«Выучил» не перенёс вопрос в последнюю коробку на 90 дней");
  }

  for (let step = 0; step < 80; step += 1) {
    if (await page.locator(".result-view").count()) break;
    forms.add(await answerUnit());
  }
  if (!(await page.locator(".result-view").count())) failures.push("занятие темы не дошло до итога");
  if (!forms.has("припоминание")) failures.push("свободное припоминание ни разу не встретилось");
  if (!forms.has("список")) failures.push("список ни разу не спросили целиком");
  if ((await page.locator(".topic-result-grid").innerText()).includes("1\nВЫУЧИЛ") === false) {
    failures.push("итог занятия не посчитал выученный вопрос");
  }

  const topicStored = await page.evaluate(() => ({
    cards: Object.keys(JSON.parse(localStorage.getItem("shifahiya-topic-cards-v1") ?? "{}")).length,
    steps: Object.keys(JSON.parse(localStorage.getItem("shifahiya-topic-steps-v1") ?? "{}")),
    // The course's own boxes must stay exactly as the lesson above left them.
    courseCards: localStorage.getItem("shifahiya-card-progress-v1"),
  }));
  if (!topicStored.cards) failures.push("карточки темы не попали в расписание");
  if (!topicStored.steps.length) failures.push("занятие темы не отмечено пройденным");
  if (topicStored.courseCards !== courseCardsBeforeTopics) {
    failures.push("разбор темы изменил коробки повторения курса");
  }

  // A card whose day has come is asked again — with a generated calculation
  // among them, which is the one form the first step does not carry.
  await page.evaluate(() => {
    const cards = JSON.parse(localStorage.getItem("shifahiya-topic-cards-v1") ?? "{}");
    cards["zakat:drill-sheep"] = {
      box: 1,
      nextReview: "2020-01-01",
      lastSeen: "2020-01-01",
      reps: 1,
      lapses: 0,
    };
    localStorage.setItem("shifahiya-topic-cards-v1", JSON.stringify(cards));
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Продолжить/ }).first().click();
  await page.getByRole("button", { name: "Повторить" }).click();
  await page.waitForSelector(".topic-run", { timeout: 15_000 });
  const drillAsked = await page.locator(".topic-prompt").innerText();
  // Число в задании выводится из сида, а сид — из сегодняшней даты, поэтому
  // слово идёт за числом: «10 овец», но «271 овцы». Спрашиваем предмет
  // задания, а не падеж, иначе прогон краснеет в те дни, когда выпало
  // число на «1». Проверено: 17 сентября 2026 года выпадает 271.
  if (!/овц[аыу]|овец/i.test(drillAsked)) failures.push(`из очереди пришло не то: ${drillAsked}`);
  forms.add(await answerUnit());

  // Вторая тема спрашивает обряд порядком, и эта форма есть только у неё:
  // расставить шаги можно лишь в браузере, и только он скажет, доходит ли
  // оценка до расписания.
  await page.evaluate(() => {
    const cards = JSON.parse(localStorage.getItem("shifahiya-topic-cards-v1") ?? "{}");
    cards["hajj:drill-order"] = {
      box: 1,
      nextReview: "2020-01-01",
      lastSeen: "2020-01-01",
      reps: 1,
      lapses: 0,
    };
    localStorage.setItem("shifahiya-topic-cards-v1", JSON.stringify(cards));
  });
  await page.goto(`${origin}topics/`, { waitUntil: "networkidle" });
  const pilgrimage = page.locator(".lesson-card").filter({ hasText: "Паломничество" }).first();
  if (!(await pilgrimage.count())) failures.push("второй темы нет в списке");
  else {
    await pilgrimage.getByRole("button", { name: /Начать|Продолжить/ }).click();
    await page.getByRole("button", { name: "Повторить" }).click();
    await page.waitForSelector(".topic-run", { timeout: 15_000 });
    if (!(await page.locator(".topic-order").count())) failures.push("порядок обрядов не открылся");
    else {
      forms.add(await answerUnit());
      const ordered = await page.evaluate(
        () => JSON.parse(localStorage.getItem("shifahiya-topic-cards-v1") ?? "{}")["hajj:drill-order"],
      );
      if (!ordered || ordered.nextReview === "2020-01-01") failures.push("оценка за порядок не дошла до расписания");
    }
  }

  // Третья тема считает наследство: единственная форма, где ответ вводится
  // числом и сверяется точно. Её и проверяем — заодно с тем, что разбор после
  // ответа называет основу долей, то есть расчёт показан, а не только итог.
  await page.evaluate(() => {
    const cards = JSON.parse(localStorage.getItem("shifahiya-topic-cards-v1") ?? "{}");
    cards["mirath:c3-drill-estate"] = {
      box: 1,
      nextReview: "2020-01-01",
      lastSeen: "2020-01-01",
      reps: 1,
      lapses: 0,
    };
    localStorage.setItem("shifahiya-topic-cards-v1", JSON.stringify(cards));
  });
  await page.goto(`${origin}topics/`, { waitUntil: "networkidle" });
  const inheritance = page.locator(".lesson-card").filter({ hasText: "Наследственное право" }).first();
  if (!(await inheritance.count())) failures.push("третьей темы нет в списке");
  else {
    await inheritance.getByRole("button", { name: /Начать|Продолжить/ }).click();
    await page.getByRole("button", { name: "Повторить" }).click();
    await page.waitForSelector(".topic-run", { timeout: 15_000 });
    const asked = await page.locator(".topic-prompt").innerText();
    if (!/Сколько наследует/.test(asked)) failures.push(`расчёт наследства не открылся: ${asked}`);
    else {
      // Разбор читается до оценки: она уводит с этого экрана.
      await page.locator(".topic-answer input").fill("0");
      await page.getByRole("button", { name: "Проверить" }).click();
      const shown = await page.locator(".feedback").innerText();
      if (!/Основа долей/.test(shown)) failures.push("разбор расчёта не называет основу долей");
      await page.locator(".feedback button").click();
      forms.add("расчёт наследства");
      const counted = await page.evaluate(
        () => JSON.parse(localStorage.getItem("shifahiya-topic-cards-v1") ?? "{}")["mirath:c3-drill-estate"],
      );
      if (!counted || counted.nextReview === "2020-01-01") failures.push("оценка за расчёт не дошла до расписания");
    }
  }

  // Место, где книга не сошлась, помечено знаком «?», и замечание открывается по
  // нажатию: сказать, доходит ли оно до экрана, может только браузер.
  await page.evaluate(() => {
    const cards = JSON.parse(localStorage.getItem("shifahiya-topic-cards-v1") ?? "{}");
    cards["mirath:c2-daughter-evidence"] = {
      box: 1,
      nextReview: "2020-01-01",
      lastSeen: "2020-01-01",
      reps: 1,
      lapses: 0,
    };
    // Расчёт выше отвечали нулём, а верен он не в каждом сгенерированном случае:
    // неверный ответ возвращает карточку на сегодня, и тогда из очереди первым
    // приходит расчёт, а не помеченный вопрос. Убираем его с сегодняшнего дня —
    // проверяем здесь знак «?», а не порядок очереди.
    if (cards["mirath:c3-drill-estate"]) cards["mirath:c3-drill-estate"].nextReview = "2099-01-01";
    localStorage.setItem("shifahiya-topic-cards-v1", JSON.stringify(cards));
  });
  await page.goto(`${origin}topics/`, { waitUntil: "networkidle" });
  const flagged = page.locator(".lesson-card").filter({ hasText: "Наследственное право" }).first();
  await flagged.getByRole("button", { name: /Начать|Продолжить/ }).click();
  await page.getByRole("button", { name: "Повторить" }).click();
  await page.waitForSelector(".topic-run", { timeout: 15_000 });
  const flaggedAsk = await page.locator(".topic-prompt").innerText();
  if (!/доводом книга подтверждает наследование дочери/.test(flaggedAsk)) {
    failures.push(`помеченный вопрос не открылся: ${flaggedAsk}`);
  } else {
    await page.getByRole("button", { name: "Показать ответ" }).click();
    const mark = page.locator(".topic-check > button");
    if (!(await mark.count())) failures.push("знака «?» на помеченном ответе нет");
    else {
      await mark.first().click();
      const remark = await page.locator(".topic-check-text").innerText();
      if (!/4:11/.test(remark)) failures.push(`замечание не открылось: ${remark}`);
      else forms.add("замечание по книге");
    }
  }

  // ——— Зачёт: пометка «?» у вопроса, а не только у карточки повторения ———
  //
  // Выше знак проверен на карточке темы. У зачёта своя разметка и свой
  // компонент, и однажды он ломался целиком: `check` был объявлен в типе
  // `ExamQuestionCard`, но не разобран из аргумента, — сборка выбрасывала
  // свободный идентификатор, и первое же «Показать эталон» давало
  // `ReferenceError: check is not defined`, снося React-дерево. Валился не
  // значок у четырнадцати помеченных вопросов, а эталон любого вопроса любой
  // из восьми тем. `npm test` этого не видел: дело целиком клиентское, а
  // `tsc` в прогон не входит.
  //
  // Зачёт отпирается разобранными занятиями, и они подкладываются в хранилище:
  // проходить тридцать четыре занятия ради одного экрана прогон не станет.
  const { TOPICS } = await import("../content/topics/catalog.ts");
  const salahSteps = TOPICS.find((topic) => topic.id === "salah-quduri").steps.map((step) => step.id);
  await page.evaluate((ids) => {
    const steps = JSON.parse(localStorage.getItem("shifahiya-topic-steps-v1") ?? "{}");
    for (const id of ids) steps[`salah-quduri:${id}`] = "2026-01-01";
    localStorage.setItem("shifahiya-topic-steps-v1", JSON.stringify(steps));
  }, salahSteps);
  await page.goto(`${origin}topics/`, { waitUntil: "networkidle" });
  const salah = page.locator(".lesson-card").filter({ hasText: "Намаз" }).first();
  await salah.getByRole("button", { name: /Начать|Продолжить/ }).click();
  await page.waitForSelector(".topic-view h1", { timeout: 15_000 });

  const examButton = page.locator(".topic-exam").getByRole("button", { name: /Начать зачёт|Пересдать/ });
  if (!(await examButton.count())) failures.push("зачёт не открылся по разобранным занятиям");
  else {
    await examButton.click();
    await page.getByRole("button", { name: "Показать эталон" }).waitFor({ timeout: 15_000 });
    // Помеченные вопросы этой темы стоят на одиннадцатом и двенадцатом месте.
    let marked = 0;
    for (let step = 1; step <= 12; step += 1) {
      await page.getByRole("button", { name: "Показать эталон" }).click();
      if (step >= 11) {
        const mark = page.locator(".topic-check > button");
        if (await mark.count()) {
          await mark.first().click();
          const remark = await page.locator(".topic-check-text").innerText();
          if (/с\. 209/.test(remark)) marked += 1;
        }
      }
      await page.locator(".topic-grades .good").click();
    }
    if (!marked) failures.push("знака «?» у помеченного вопроса зачёта нет");
    else forms.add("замечание в зачёте");
  }

  if (failures.length) {
    console.error("Прогон не прошёл:");
    for (const failure of failures) console.error(`  · ${failure}`);
    process.exitCode = 1;
  } else {
    console.log(
      `Опубликованный сайт живой. Урок восьмой части пройден целиком: ${lesson}, ` +
        `фрагментов ${fragments} (из них ${verses} стихом), счёт ${stored.score}, ` +
        `карточек ${stored.cards}. ` +
        "Урок без новых слов открывается сразу на чтении. " +
        `Занятие темы разобрано (${[...forms].join(", ")}), карточек в расписании ${topicStored.cards}.`,
    );
  }
} catch (error) {
  console.error(`Прогон оборвался: ${String(error.message).split("\n")[0]}`);
  // Whatever was collected before the break is usually the reason for it.
  for (const failure of collected) console.error(`  · ${failure}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.close();
}
