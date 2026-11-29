"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Word } from "@/lib/supabase";
import {
  COURSES,
  courseProgress,
  findCourse,
  lessonCount,
  loadProgress,
  saveProgress,
  unitsFor,
  type Course,
  type Lesson,
  type Progress,
  type Unit,
} from "@/lib/courses";
import { buildLesson, buildReview, type Step } from "@/lib/lessonPlan";
import { awardBonus } from "@/lib/xp";
import { Loading } from "@/components/Status";
import { useAccount } from "@/components/Account";
import LanguagePicker, { useLanguage } from "@/components/LanguagePicker";
import LessonPlayer, { type LessonResult } from "@/components/Lesson";
import GetPro from "@/components/GetPro";
import { usePro } from "@/lib/pro";

/** Called from click handlers only. */
const clock = () => Date.now();

type Active = {
  key: number;
  title: string;
  steps: Step[];
  lesson: Lesson | null;
  unit: Unit | null;
  startedAt: number;
};

function wordsLearned(course: Course, completed: number) {
  return unitsFor(course)
    .flatMap((u) => u.lessons)
    .filter((l) => l.kind === "lesson" && l.index < completed)
    .reduce((s, l) => s + l.words.length, 0);
}

export default function Courses() {
  const { account } = useAccount();
  const pro = usePro(account.username);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [lang, setLang] = useLanguage();
  const [active, setActive] = useState<Active | null>(null);
  const [guide, setGuide] = useState<number | null>(null);
  const missedRef = useRef<Record<number, number>>({});

  useEffect(() => {
    // Progress lives in localStorage, so it is read after the first render.
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setProgress(loadProgress(account.username));
    });
    return () => {
      cancelled = true;
    };
  }, [account.username]);

  const course = findCourse(progress?.current);
  const units = useMemo(() => unitsFor(course), [course]);

  if (!progress) return <Loading />;

  const cp = courseProgress(progress, course.id);
  const total = lessonCount(course);
  const learned = wordsLearned(course, cp.completed);
  const missedWords = course.words.filter((w) => cp.missed[w.id]);

  function update(next: Progress) {
    setProgress(next);
    saveProgress(account.username, next);
  }

  function pickCourse(id: string) {
    setGuide(null);
    update({ ...progress!, current: id });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function start(lesson: Lesson | null, unit: Unit | null, title: string, steps: Step[]) {
    missedRef.current = { ...cp.missed };
    const at = clock();
    setActive({ key: at, title, steps, lesson, unit, startedAt: at });
  }

  function startLesson(lesson: Lesson, unit: Unit) {
    const n = unit.lessons.filter((l) => l.kind === "lesson").indexOf(lesson) + 1;
    const title =
      lesson.kind === "review" ? `Unit ${unit.number} review` : `Unit ${unit.number} · Lesson ${n}`;
    const steps =
      lesson.kind === "review" ? buildReview(lesson.words, course.words, 10) : buildLesson(lesson.words, course.words);
    start(lesson, unit, title, steps);
  }

  function startPractice() {
    // Most-missed words first.
    const words = [...missedWords].sort((a, b) => cp.missed[b.id] - cp.missed[a.id]).slice(0, 8);
    start(null, null, "Practice your mistakes", buildReview(words, course.words, 8));
  }

  function restart() {
    if (!active) return;
    if (active.lesson && active.unit) startLesson(active.lesson, active.unit);
    else startPractice();
  }

  function onAnswer(w: Word, correct: boolean) {
    // A miss adds weight; a right answer takes one away until the word leaves the list.
    const m = missedRef.current;
    if (!correct) m[w.id] = (m[w.id] ?? 0) + 1;
    else if (m[w.id]) {
      m[w.id] -= 1;
      if (!m[w.id]) delete m[w.id];
    }
  }

  function onFinish(r: LessonResult) {
    awardBonus(r.bonus);
    const lesson = active?.lesson;
    const completed = lesson ? Math.max(cp.completed, lesson.index + 1) : cp.completed;
    update({
      ...progress!,
      courses: { ...progress!.courses, [course.id]: { completed, missed: { ...missedRef.current } } },
    });
  }

  function quit() {
    // Misses still count toward practice, even when a lesson is left early.
    update({
      ...progress!,
      courses: { ...progress!.courses, [course.id]: { completed: courseProgress(progress!, course.id).completed, missed: { ...missedRef.current } } },
    });
    setActive(null);
  }

  if (active) {
    return (
      <LessonPlayer
        key={active.key}
        title={active.title}
        steps={active.steps}
        pool={course.words}
        palette={active.unit?.palette ?? units[0].palette}
        lang={lang}
        startedAt={active.startedAt}
        unlimitedHearts={pro}
        onAnswer={onAnswer}
        onFinish={onFinish}
        onQuit={quit}
        onRetry={restart}
      />
    );
  }

  const currentUnit = units.find((u) => u.lessons.some((l) => l.index === cp.completed)) ?? units[units.length - 1];
  const courseDone = cp.completed >= total;

  return (
    <section className="animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-accent">Learn step by step</p>
          <h1 className="page-title mt-2">Courses</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <GetPro />
          <LanguagePicker value={lang} onChange={setLang} />
        </div>
      </div>

      {/* Course picker */}
      {/* pt-2 gives the cards' rings and the lifted selected card room inside the scroll area, which clips. */}
      <div className="-mx-4 mt-4 overflow-x-auto px-4 pt-2 pb-3 [scrollbar-width:none]">
        <ul className="flex w-max gap-3">
          {COURSES.map((c) => {
            const p = courseProgress(progress, c.id);
            const pct = Math.round((p.completed / lessonCount(c)) * 100);
            const selected = c.id === course.id;
            return (
              <li key={c.id} className="flex">
                {/* Every card stretches to the tallest one, so long names don't make uneven cards. */}
                <button
                  type="button"
                  onClick={() => pickCourse(c.id)}
                  aria-pressed={selected}
                  className={`flex h-full w-36 flex-col items-start gap-2 rounded-2xl p-3 text-left ring-2 transition ${
                    selected
                      ? "-translate-y-0.5 bg-white ring-orange-400 shadow-[0_5px_0_0_var(--color-orange-400)]"
                      : "bg-white/80 ring-stone-200 shadow-[0_4px_0_0_var(--color-stone-200)] hover:-translate-y-0.5 hover:bg-white"
                  }`}
                >
                  <span className="text-3xl leading-none" aria-hidden>
                    {c.emoji}
                  </span>
                  <span className="text-sm leading-tight font-extrabold text-ink">{c.name}</span>
                  <span className="text-xs font-bold text-stone-400">{c.tagline}</span>
                  <span className="mt-auto h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                    <span className="block h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Course summary */}
      <div className="card mt-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <span
          className={`grid size-16 shrink-0 place-items-center rounded-2xl text-4xl ${currentUnit.palette.banner}`}
          aria-hidden
        >
          {course.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-serif text-2xl font-bold text-ink">{course.name}</p>
          <p className="text-sm font-bold text-stone-500">
            {learned} of {course.words.length} words learned &middot; {units.length} unit{units.length === 1 ? "" : "s"}
          </p>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-stone-200">
            <div
              className="xp-shine h-full rounded-full bg-amber-400 transition-[width] duration-700"
              style={{ width: `${(learned / course.words.length) * 100}%` }}
            />
          </div>
        </div>
        {missedWords.length > 0 && (
          <button type="button" onClick={startPractice} className="btn-secondary shrink-0">
            <span aria-hidden>💪</span> Practice {missedWords.length} mistake{missedWords.length === 1 ? "" : "s"}
          </button>
        )}
      </div>

      {courseDone && (
        <div className="animate-pop mt-6 rounded-3xl bg-amber-100 p-5 text-center ring-2 ring-amber-300">
          <p className="text-4xl" aria-hidden>
            👑
          </p>
          <p className="mt-2 font-serif text-2xl font-bold text-amber-800">Course complete!</p>
          <p className="font-semibold text-amber-700">Replay any lesson to keep the words fresh, or try another course.</p>
        </div>
      )}

      {/* Units: each is a card with its lessons listed in order. */}
      <div className="mt-8 flex flex-col gap-6">
        {units.map((unit, u) => {
          const unlocked = unit.lessons[0].index <= cp.completed;
          const done = unit.lessons.filter((l) => l.index < cp.completed).length;
          const finished = done === unit.lessons.length;
          return (
            <article key={unit.number} className="card overflow-hidden">
              <header className="flex items-center gap-4 p-5">
                <span
                  className={`grid size-12 shrink-0 place-items-center rounded-2xl font-serif text-xl font-bold ${
                    unlocked ? `${unit.palette.bar} text-white` : "bg-stone-100 text-stone-400"
                  }`}
                  aria-hidden
                >
                  {finished ? <Check className="size-6" /> : unit.number}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`eyebrow ${unlocked ? unit.palette.text : ""}`}>Unit {unit.number}</p>
                  <h2 className="font-serif text-xl leading-tight font-bold text-ink">{unit.name}</h2>
                  <p className="truncate text-sm font-semibold text-stone-500">
                    {unit.words.length} words &middot; {unit.words[0].word} to {unit.words[unit.words.length - 1].word}
                  </p>
                </div>
                <p className="shrink-0 text-right">
                  <span className="block font-serif text-lg leading-none font-bold text-ink tabular-nums">
                    {done}/{unit.lessons.length}
                  </span>
                  <span className="text-xs font-bold text-stone-400">done</span>
                </p>
              </header>

              <div className="h-1 bg-stone-100">
                <div
                  className={`h-full ${unit.palette.bar} transition-[width] duration-700`}
                  style={{ width: `${(done / unit.lessons.length) * 100}%` }}
                />
              </div>

              <ol className="divide-y-2 divide-stone-100">
                {unit.lessons.map((lesson) => (
                  <LessonRow
                    key={lesson.index}
                    lesson={lesson}
                    unit={unit}
                    number={unit.lessons.filter((l) => l.kind === "lesson").indexOf(lesson) + 1}
                    state={lesson.index < cp.completed ? "done" : lesson.index === cp.completed ? "current" : "locked"}
                    onStart={() => startLesson(lesson, unit)}
                  />
                ))}
              </ol>

              <div className="border-t-2 border-stone-100">
                <button
                  type="button"
                  onClick={() => setGuide(guide === u ? null : u)}
                  aria-expanded={guide === u}
                  className="flex w-full items-center justify-between px-5 py-3 text-sm font-extrabold text-stone-500 transition hover:bg-stone-50 hover:text-ink"
                >
                  <span>Word list</span>
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden
                    className={`size-4 transition-transform ${guide === u ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
                {guide === u && (
                  <ul className="animate-rise grid gap-2 px-5 pb-5 sm:grid-cols-2">
                    {unit.words.map((w) => (
                      <li key={w.word} className="rounded-xl bg-stone-50 px-3 py-2">
                        <span className="font-serif font-bold text-ink">{w.word}</span>{" "}
                        <span className="text-xs font-bold text-stone-400 italic">{w.part_of_speech}</span>
                        <p className="text-sm leading-snug font-semibold text-stone-600">{w.definition}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <p className="mt-12 text-center text-sm font-bold text-stone-400">
        {courseDone ? "You finished every unit! 🎉" : "Finish each lesson to unlock the next one."}
      </p>
    </section>
  );
}

function LessonRow({
  lesson,
  unit,
  number,
  state,
  onStart,
}: {
  lesson: Lesson;
  unit: Unit;
  number: number;
  state: "done" | "current" | "locked";
  onStart: () => void;
}) {
  const review = lesson.kind === "review";
  const label = review ? "Unit review" : `Lesson ${number}`;
  const detail = review
    ? `A mixed quiz on all ${lesson.words.length} words`
    : lesson.words.map((w) => w.word).join(", ");

  return (
    <li className={`flex items-center gap-4 px-5 py-3.5 ${state === "current" ? unit.palette.soft : ""}`}>
      <span
        aria-hidden
        className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-extrabold ${
          state === "done"
            ? `${unit.palette.bar} text-white`
            : state === "current"
              ? `bg-white ring-2 ${unit.palette.ring} ${unit.palette.text}`
              : "bg-stone-100 text-stone-400"
        }`}
      >
        {state === "done" ? <Check className="size-4" /> : state === "locked" ? <Lock className="size-4" /> : review ? "★" : number}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`font-extrabold ${state === "locked" ? "text-stone-400" : "text-ink"}`}>
          {label}
          {state === "done" && <span className="sr-only">, done</span>}
          {state === "locked" && <span className="sr-only">, locked</span>}
        </p>
        <p className={`truncate text-sm font-semibold ${state === "locked" ? "text-stone-300" : "text-stone-500"}`}>
          {detail}
        </p>
      </div>
      {state === "current" && (
        <button
          type="button"
          onClick={onStart}
          className={`btn shrink-0 px-4 py-2 text-sm text-white hover:brightness-110 ${unit.palette.bar}`}
        >
          {review ? "Start review" : "Start"}
        </button>
      )}
      {state === "done" && (
        <button
          type="button"
          onClick={onStart}
          aria-label={`Practice ${label} again`}
          className="btn shrink-0 px-3 py-2 text-sm text-stone-500 ring-2 ring-stone-200 hover:bg-stone-50 hover:text-ink"
        >
          Practice
        </button>
      )}
    </li>
  );
}

function Check({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

function Lock({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}
