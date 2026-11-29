"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Word } from "@/lib/supabase";
import {
  COURSES,
  PALETTES,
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
  /** Units the player opened or closed, per course; otherwise only the current unit is open. */
  const [openUnits, setOpenUnits] = useState<Record<string, Record<number, boolean>>>({});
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
  /** Lessons are entirely in the chosen language; typing is skipped for scripts that are hard to type. */
  const spelling = !lang.nonLatin;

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
      lesson.kind === "review"
        ? buildReview(lesson.words, course.words, 10, spelling)
        : buildLesson(lesson.words, course.words, spelling);
    start(lesson, unit, title, steps);
  }

  function startPractice() {
    // Most-missed words first.
    const words = [...missedWords].sort((a, b) => cp.missed[b.id] - cp.missed[a.id]).slice(0, 8);
    start(null, null, "Practice your mistakes", buildReview(words, course.words, 8, spelling));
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
  const currentLesson = currentUnit.lessons.find((l) => l.index === cp.completed);
  const courseDone = cp.completed >= total;
  const unitsDone = units.filter((u) => u.lessons.every((l) => l.index < cp.completed)).length;
  const pct = Math.round((cp.completed / total) * 100);
  const currentNumber = currentLesson
    ? currentUnit.lessons.filter((l) => l.kind === "lesson").indexOf(currentLesson) + 1
    : 0;

  const isOpen = (u: Unit) => openUnits[course.id]?.[u.number] ?? u === currentUnit;
  const toggleUnit = (u: Unit) =>
    setOpenUnits((o) => ({ ...o, [course.id]: { ...o[course.id], [u.number]: !isOpen(u) } }));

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
            const cPct = Math.round((p.completed / lessonCount(c)) * 100);
            const selected = c.id === course.id;
            const pal = PALETTES[c.palette];
            return (
              <li key={c.id} className="flex">
                {/* Every card stretches to the tallest one, so long names don't make uneven cards. */}
                <button
                  type="button"
                  onClick={() => pickCourse(c.id)}
                  aria-pressed={selected}
                  className={`relative flex h-full w-40 flex-col items-start gap-2 rounded-3xl bg-white p-3.5 text-left ring-2 transition ${
                    selected
                      ? `-translate-y-1 ${pal.ring} shadow-[0_6px_0_0_var(--color-stone-300)]`
                      : "ring-stone-200 shadow-[0_4px_0_0_var(--color-stone-200)] hover:-translate-y-0.5"
                  }`}
                >
                  {selected && (
                    <span className={`absolute top-2.5 right-2.5 grid size-6 place-items-center rounded-full text-white ${pal.bar}`}>
                      <Check className="size-3.5" />
                    </span>
                  )}
                  <span className={`grid size-12 place-items-center rounded-2xl text-3xl ${pal.soft}`} aria-hidden>
                    {c.emoji}
                  </span>
                  <span className="text-sm leading-tight font-extrabold text-ink">{c.name}</span>
                  <span className="text-xs font-bold text-stone-400">
                    {c.tagline} &middot; {c.words.length} words
                  </span>
                  <span className="mt-auto flex w-full items-center gap-2">
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
                      <span className={`block h-full rounded-full ${pal.bar}`} style={{ width: `${cPct}%` }} />
                    </span>
                    <span className="text-[0.7rem] font-extrabold text-stone-400 tabular-nums">{cPct}%</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Course hero */}
      <div className={`relative mt-3 overflow-hidden rounded-[2rem] p-6 text-white sm:p-7 ${currentUnit.palette.banner}`}>
        <span aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-white/10" />
        <span aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-white/10" />
        <span
          aria-hidden
          className="animate-bob pointer-events-none absolute top-5 right-6 hidden text-7xl drop-shadow-[0_6px_0_rgb(0_0_0/0.12)] sm:block"
        >
          {course.emoji}
        </span>

        <div className="relative">
          <p className="text-xs font-extrabold tracking-[0.16em] uppercase opacity-80">{course.tagline}</p>
          <h2 className="mt-1 font-serif text-3xl font-bold sm:text-4xl">{course.name}</h2>

          <div className="mt-4 flex flex-wrap gap-2">
            <HeroStat icon="📚" value={`${learned}/${course.words.length}`} label="words" />
            <HeroStat icon="🏅" value={`${unitsDone}/${units.length}`} label="units" />
            <HeroStat icon="⭐" value={`${pct}%`} label="done" />
          </div>

          <div className="mt-5 h-3.5 overflow-hidden rounded-full bg-black/15">
            <div
              className="xp-shine h-full rounded-full bg-white transition-[width] duration-700"
              style={{ width: `${Math.max(pct, 2)}%` }}
            />
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            {courseDone ? (
              <p className="flex items-center gap-2 rounded-2xl bg-white/20 px-4 py-3 font-extrabold">
                <span aria-hidden>👑</span> Course complete! Replay any lesson to keep the words fresh.
              </p>
            ) : (
              currentLesson && (
                <button
                  type="button"
                  onClick={() => startLesson(currentLesson, currentUnit)}
                  className={`btn bg-white py-3.5 text-lg shadow-[0_5px_0_0_rgb(0_0_0/0.18)] hover:-translate-y-px hover:bg-white/95 active:translate-y-1 active:shadow-none ${currentUnit.palette.text}`}
                >
                  {cp.completed === 0 ? "Start course" : "Continue"}
                  <span className="text-sm font-bold opacity-70">
                    &middot; Unit {currentUnit.number}, {currentLesson.kind === "review" ? "review" : `lesson ${currentNumber}`}
                  </span>
                </button>
              )
            )}
            {missedWords.length > 0 && (
              <button
                type="button"
                onClick={startPractice}
                className="btn bg-white/15 py-3 ring-2 ring-white/50 hover:bg-white/25 active:translate-y-0.5"
              >
                <span aria-hidden>💪</span> Practice {missedWords.length} mistake{missedWords.length === 1 ? "" : "s"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Units: the current one is open; others open on tap. */}
      <div className="mt-8 flex flex-col gap-4">
        {units.map((unit, u) => {
          const unlocked = unit.lessons[0].index <= cp.completed;
          const done = unit.lessons.filter((l) => l.index < cp.completed).length;
          const finished = done === unit.lessons.length;
          const current = unit === currentUnit && !courseDone;
          const open = isOpen(unit);
          return (
            <article
              key={unit.number}
              className={`card overflow-hidden transition ${current ? `ring-4 ${unit.palette.ring}` : ""}`}
            >
              <button
                type="button"
                onClick={() => toggleUnit(unit)}
                aria-expanded={open}
                className={`flex w-full items-center gap-4 p-5 text-left transition hover:bg-stone-50/60 ${current ? unit.palette.soft : ""}`}
              >
                <span
                  className={`grid size-14 shrink-0 place-items-center rounded-2xl font-serif text-2xl font-bold ${
                    finished
                      ? "bg-amber-400 text-white shadow-[0_4px_0_0_var(--color-amber-600)]"
                      : unlocked
                        ? `${unit.palette.banner} text-white`
                        : "bg-stone-100 text-stone-400 shadow-[0_4px_0_0_var(--color-stone-200)]"
                  }`}
                  aria-hidden
                >
                  {finished ? "👑" : unlocked ? unit.number : <Lock className="size-6" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2">
                    <span className={`eyebrow ${unlocked ? unit.palette.text : ""}`}>Unit {unit.number}</span>
                    {current && (
                      <span className={`chip px-2 py-0.5 text-[0.65rem] text-white ${unit.palette.bar}`}>You&rsquo;re here</span>
                    )}
                  </p>
                  <h2 className={`font-serif text-xl leading-tight font-bold ${unlocked ? "text-ink" : "text-stone-400"}`}>
                    {unit.name}
                  </h2>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="h-2 max-w-48 flex-1 overflow-hidden rounded-full bg-stone-100">
                      <span
                        className={`block h-full rounded-full transition-[width] duration-700 ${finished ? "bg-amber-400" : unit.palette.bar}`}
                        style={{ width: `${(done / unit.lessons.length) * 100}%` }}
                      />
                    </span>
                    <span className="text-xs font-extrabold text-stone-400 tabular-nums">
                      {done}/{unit.lessons.length}
                    </span>
                  </div>
                </div>
                <Chevron className={`size-5 shrink-0 text-stone-400 transition-transform ${open ? "rotate-180" : ""}`} />
              </button>

              {open && (
                <div className="animate-rise border-t-2 border-stone-100">
                  {!unlocked && (
                    <p className="flex items-center gap-2 bg-stone-50 px-5 py-3 text-sm font-bold text-stone-500">
                      <Lock className="size-4" /> Finish Unit {unit.number - 1} to unlock these lessons.
                    </p>
                  )}
                  <ol className="flex flex-col gap-1.5 p-3">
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
                      <span className="flex items-center gap-2">
                        <span aria-hidden>📖</span> Word list &middot; {unit.words.length} words
                      </span>
                      <Chevron className={`size-4 transition-transform ${guide === u ? "rotate-180" : ""}`} />
                    </button>
                    {guide === u && (
                      <ul className="animate-rise grid gap-2 px-5 pb-5 sm:grid-cols-2">
                        {unit.words.map((w) => (
                          <li key={w.word} className={`rounded-2xl px-3.5 py-2.5 ${unit.palette.soft}`}>
                            <span className="font-serif text-lg font-bold text-ink">{w.word}</span>{" "}
                            <span className="text-xs font-bold text-stone-400 italic">{w.part_of_speech}</span>
                            <p className="text-sm leading-snug font-semibold text-stone-600">{w.definition}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <p className="mt-10 text-center text-sm font-bold text-stone-400">
        {courseDone ? "You finished every unit! 🎉" : "Finish each lesson to unlock the next one."}
      </p>
    </section>
  );
}

function HeroStat({ icon, value, label }: { icon: string; value: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 rounded-2xl bg-white/20 px-3 py-1.5 text-sm font-bold">
      <span aria-hidden>{icon}</span>
      <span className="font-serif text-base font-bold tabular-nums">{value}</span>
      <span className="opacity-85">{label}</span>
    </span>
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
  const current = state === "current";
  const locked = state === "locked";

  return (
    <li
      className={`flex items-center gap-4 rounded-2xl px-3 py-3 transition ${
        current ? `${unit.palette.soft} ring-2 ${unit.palette.ring}` : state === "done" ? "hover:bg-stone-50" : ""
      }`}
    >
      <span
        aria-hidden
        className={`grid shrink-0 place-items-center rounded-full font-serif font-bold ${current ? "size-12 text-lg" : "size-10 text-sm"} ${
          state === "done"
            ? review
              ? "bg-amber-400 text-white shadow-[0_3px_0_0_var(--color-amber-600)]"
              : `${unit.palette.bar} text-white shadow-[0_3px_0_0_rgb(0_0_0/0.18)]`
            : current
              ? `${unit.palette.banner} text-white`
              : "bg-stone-100 text-stone-300"
        }`}
      >
        {state === "done" ? review ? "🏆" : <Check className="size-5" /> : locked ? <Lock className="size-4" /> : review ? "🏆" : number}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`font-extrabold ${locked ? "text-stone-400" : "text-ink"} ${current ? "text-lg" : ""}`}>
          {label}
          {state === "done" && <span className="sr-only">, done</span>}
          {locked && <span className="sr-only">, locked</span>}
        </p>
        {review ? (
          <p className={`text-sm font-semibold ${locked ? "text-stone-300" : "text-stone-500"}`}>
            A mixed quiz on all {lesson.words.length} words
          </p>
        ) : (
          <ul className="mt-1 flex flex-wrap gap-1">
            {lesson.words.map((w) => (
              <li
                key={w.word}
                className={`rounded-lg px-2 py-0.5 text-xs font-bold ${
                  locked ? "bg-stone-50 text-stone-300" : current ? `bg-white ${unit.palette.text}` : "bg-stone-100 text-stone-500"
                }`}
              >
                {w.word}
              </li>
            ))}
          </ul>
        )}
      </div>
      {current && (
        <button
          type="button"
          onClick={onStart}
          className={`btn shrink-0 px-5 py-2.5 text-white active:translate-y-1 active:shadow-none ${unit.palette.node}`}
        >
          {review ? "Review" : "Start"}
        </button>
      )}
      {state === "done" && (
        <button type="button" onClick={onStart} aria-label={`Practice ${label} again`} className="btn-secondary shrink-0 px-3 py-2 text-sm">
          Redo
        </button>
      )}
    </li>
  );
}

function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 9 6 6 6-6" />
    </svg>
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
