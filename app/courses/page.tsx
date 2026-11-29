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

/** Sideways offsets (px) for nodes in a unit, so the path winds like a trail. */
const WIND = [0, 52, 80, 52, 0, -52, -80, -52];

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
  const [open, setOpen] = useState<number | null>(null);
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
    setOpen(null);
    setGuide(null);
    update({ ...progress!, current: id });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function start(lesson: Lesson | null, unit: Unit | null, title: string, steps: Step[]) {
    missedRef.current = { ...cp.missed };
    setOpen(null);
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

      {/* The path */}
      <div className="mt-8 flex flex-col gap-10">
        {units.map((unit, u) => {
          const unlocked = unit.lessons[0].index <= cp.completed;
          const side = u % 2 ? -1 : 1;
          return (
            <div key={unit.number}>
              <div className={`rounded-3xl p-5 text-white ${unlocked ? unit.palette.banner : "bg-stone-300 shadow-[0_6px_0_0_var(--color-stone-400)]"}`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold tracking-[0.14em] uppercase opacity-80">
                      Unit {unit.number}
                    </p>
                    <p className="font-serif text-2xl font-bold">{unit.name}</p>
                    <p className="text-sm font-bold opacity-90">
                      {unit.words.length} words &middot; {unit.words[0].word} to {unit.words[unit.words.length - 1].word}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGuide(guide === u ? null : u)}
                    aria-expanded={guide === u}
                    className="flex shrink-0 items-center gap-2 rounded-2xl bg-white/15 px-3 py-2.5 text-sm font-extrabold ring-2 ring-white/40 transition hover:bg-white/25"
                  >
                    <span aria-hidden>📖</span>
                    <span className="hidden sm:inline">Guidebook</span>
                  </button>
                </div>
                {guide === u && (
                  <ul className="animate-rise mt-4 grid gap-2 rounded-2xl bg-white p-3 text-ink sm:grid-cols-2">
                    {unit.words.map((w) => (
                      <li key={w.word} className="rounded-xl bg-stone-50 px-3 py-2">
                        <span className="font-serif font-bold">{w.word}</span>{" "}
                        <span className="text-xs font-bold text-stone-400 italic">{w.part_of_speech}</span>
                        <p className="text-sm leading-snug font-semibold text-stone-600">{w.definition}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="relative mt-12 flex flex-col items-center gap-6">
                {/* A big friend beside the trail. */}
                <span
                  aria-hidden
                  className={`animate-bob pointer-events-none absolute top-1/2 hidden -translate-y-1/2 text-7xl select-none sm:block ${
                    side > 0 ? "left-[8%]" : "right-[8%]"
                  } ${unlocked ? "" : "opacity-30 grayscale"}`}
                >
                  {course.emoji}
                </span>
                {unit.lessons.map((lesson, i) => {
                  const offset = WIND[i % WIND.length] * side;
                  const n = unit.lessons.filter((l) => l.kind === "lesson").indexOf(lesson) + 1;
                  return (
                    <PathNode
                      key={lesson.index}
                      lesson={lesson}
                      unit={unit}
                      number={n}
                      offset={offset}
                      state={lesson.index < cp.completed ? "done" : lesson.index === cp.completed ? "current" : "locked"}
                      open={open === lesson.index}
                      onToggle={() => setOpen(open === lesson.index ? null : lesson.index)}
                      onStart={() => startLesson(lesson, unit)}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-12 text-center text-sm font-bold text-stone-400">
        {courseDone ? "You finished every unit! 🎉" : "Finish each lesson to unlock the next one."}
      </p>
    </section>
  );
}

function PathNode({
  lesson,
  unit,
  number,
  offset,
  state,
  open,
  onToggle,
  onStart,
}: {
  lesson: Lesson;
  unit: Unit;
  number: number;
  offset: number;
  state: "done" | "current" | "locked";
  open: boolean;
  onToggle: () => void;
  onStart: () => void;
}) {
  const review = lesson.kind === "review";
  const label = review ? `Unit ${unit.number} review` : `Lesson ${number}`;
  const look =
    state === "locked"
      ? "bg-stone-200 text-stone-400 shadow-[0_7px_0_0_var(--color-stone-300)]"
      : state === "done" && review
        ? "bg-amber-400 text-white shadow-[0_7px_0_0_var(--color-amber-600)] hover:bg-amber-300"
        : `${unit.palette.node} text-white`;

  return (
    <div className={`relative flex w-full justify-center ${open ? "z-30" : ""}`}>
      <div className="relative" style={{ transform: `translateX(${offset}px)` }}>
        {state === "current" && !open && (
          <span
            className={`animate-bob pointer-events-none absolute -top-11 left-1/2 z-10 -translate-x-1/2 rounded-xl bg-white px-3 py-1.5 text-sm font-extrabold tracking-wide whitespace-nowrap uppercase ring-2 ring-stone-200 ${unit.palette.text}`}
          >
            {review ? "Review!" : "Start"}
            <span className="absolute top-full left-1/2 -mt-[5px] size-2.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-stone-200 bg-white" />
          </span>
        )}
        {state === "current" && (
          <span
            aria-hidden
            className={`absolute -inset-2.5 rounded-full ring-[6px] ${unit.palette.ring} animate-ring`}
          />
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={`${label}${state === "done" ? ", done" : state === "locked" ? ", locked" : ""}`}
          className={`relative grid place-items-center rounded-full transition active:translate-y-1.5 active:shadow-none ${look} ${
            review ? "size-20" : "size-[4.5rem]"
          }`}
        >
          <span className="pointer-events-none absolute inset-x-3 top-1.5 h-3 rounded-full bg-white/25" aria-hidden />
          <NodeIcon review={review} state={state} />
        </button>
      </div>

      {open && (
        <div
          className={`animate-rise absolute top-full z-20 mt-3 w-72 max-w-[calc(100vw-2rem)] rounded-2xl p-4 ${
            state === "locked" ? "bg-stone-100 ring-2 ring-stone-200" : `${unit.palette.banner} text-white`
          }`}
        >
          <p className="font-serif text-xl font-bold">{label}</p>
          {state === "locked" ? (
            <p className="mt-1 text-sm font-bold text-stone-500">Finish the lessons above to unlock this one. 🔒</p>
          ) : (
            <>
              <p className="mt-1 text-sm font-bold opacity-90">
                {review
                  ? `A mixed quiz on all ${lesson.words.length} words in this unit.`
                  : `New words: ${lesson.words.map((w) => w.word).join(", ")}`}
              </p>
              <button
                type="button"
                onClick={onStart}
                autoFocus
                className={`btn mt-4 w-full bg-white py-3 shadow-[0_4px_0_0_rgb(0_0_0/0.15)] hover:bg-white/90 active:translate-y-1 active:shadow-none ${unit.palette.text}`}
              >
                {state === "done" ? "Practice again +XP" : review ? "Start review" : "Start +XP"}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function NodeIcon({ review, state }: { review: boolean; state: "done" | "current" | "locked" }) {
  if (review) {
    return (
      <svg viewBox="0 0 24 24" className="relative size-10" fill="currentColor" aria-hidden>
        <path d="M7 3.5h10v5a5 5 0 0 1-10 0v-5Z" />
        <path d="M7 5H4.5v1.5A3.5 3.5 0 0 0 8 10M17 5h2.5v1.5A3.5 3.5 0 0 1 16 10" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M10.5 13h3v3.5h-3zM8 17h8a1 1 0 0 1 1 1v2.5H7V18a1 1 0 0 1 1-1Z" />
      </svg>
    );
  }
  if (state === "done") {
    return (
      <svg viewBox="0 0 24 24" className="relative size-9" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
    );
  }
  if (state === "locked") {
    return (
      <svg viewBox="0 0 24 24" className="relative size-8" fill="currentColor" aria-hidden>
        <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
        <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="relative size-9" fill="currentColor" aria-hidden>
      <path d="m12 2.6 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9L12 2.6Z" />
    </svg>
  );
}
