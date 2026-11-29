"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Word } from "@/lib/supabase";
import { ENGLISH, type Language } from "@/lib/languages";
import { distance, retry, shuffle, stepWords, type Step } from "@/lib/lessonPlan";
import { awardAnswer } from "@/lib/xp";
import { Confetti } from "@/components/Game";
import { useWordTranslations } from "@/components/TranslatedWord";
import type { WordTranslation } from "@/app/api/translate-words/route";
import type { Palette } from "@/lib/courses";

export const MAX_HEARTS = 5;

/** Bonus XP for finishing a lesson, and extra for doing it without a miss. */
const FINISH_BONUS = 10;
const PERFECT_BONUS = 10;

export type LessonResult = {
  /** Everything earned, bonus included. */
  xp: number;
  /** The finishing bonus alone, still to be awarded. */
  bonus: number;
  right: number;
  wrong: number;
  bestCombo: number;
  seconds: number;
};

const PRAISE = ["Nice!", "Awesome!", "Great job!", "You nailed it!", "Brilliant!", "Wordsmith!", "Spot on!", "Excellent!"];
const COMBO_PRAISE = ["On fire!", "Unstoppable!", "Combo king!", "Can't miss!"];

type Checked = { correct: boolean; note?: string; praise: string; xp: number };

/* ---------- Little sounds, made on the fly ---------- */

const SOUND_KEY = "wotd-sound";

function soundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

let audio: AudioContext | null = null;
function chime(kind: "right" | "wrong" | "done") {
  if (!soundOn()) return;
  try {
    audio ??= new AudioContext();
    const notes = kind === "right" ? [660, 880] : kind === "wrong" ? [220, 185] : [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      osc.type = kind === "wrong" ? "sawtooth" : "triangle";
      osc.frequency.value = f;
      const t = audio!.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(kind === "wrong" ? 0.05 : 0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      osc.connect(gain).connect(audio!.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  } catch {}
}

function say(text: string, lang: string) {
  if (!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === ENGLISH.code ? "en-US" : lang;
  u.rate = 0.85;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

/* ---------- Pieces ---------- */

export function Heart({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path
        d="M12 20.5s-7.5-4.6-9.3-9.6C1.5 7.6 3.6 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.6 0 5.7 3.6 4.5 6.9-1.8 5-9.3 9.6-9.3 9.6Z"
        className="fill-rose-500 stroke-rose-600"
        strokeWidth="1"
      />
      <path d="M7 7.5c-1.3.3-2.2 1.4-2.2 2.8" className="stroke-white/70" strokeWidth="1.8" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function SpeakButton({ text, lang, label }: { text: string; lang: string; label: string }) {
  return (
    <button
      type="button"
      onClick={() => say(text, lang)}
      aria-label={label}
      title={label}
      className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky-500 text-white shadow-[0_4px_0_0_var(--color-sky-700)] transition hover:bg-sky-400 active:translate-y-1 active:shadow-none"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/** The translated form of a word, with pinyin for Mandarin. */
function Translation({ t, lang, className = "" }: { t: WordTranslation | undefined; lang: Language; className?: string }) {
  if (!t) return null;
  return (
    <span lang={lang.code} dir={lang.rtl ? "rtl" : "ltr"} className={`inline-flex flex-col ${className}`}>
      <span className="font-serif font-semibold">{t.word}</span>
      {t.pinyin && (
        <span lang="zh-Latn-pinyin" className="text-[0.8em] font-bold tracking-wide opacity-80">
          {t.pinyin}
        </span>
      )}
    </span>
  );
}

function Prompt({ eyebrow, children }: { eyebrow: ReactNode; children: ReactNode }) {
  return (
    <div className="animate-rise">
      <p className="eyebrow">{eyebrow}</p>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function ChoiceButton({
  index,
  state,
  onClick,
  disabled,
  children,
}: {
  index: number;
  state: "idle" | "selected" | "right" | "wrong" | "faded";
  onClick: () => void;
  disabled: boolean;
  children: ReactNode;
}) {
  const styles = {
    idle: "bg-white ring-stone-200 shadow-[0_5px_0_0_var(--color-stone-200)] hover:-translate-y-0.5 hover:bg-stone-50 active:translate-y-1 active:shadow-none",
    selected: "bg-sky-50 ring-sky-400 text-sky-950 shadow-[0_5px_0_0_var(--color-sky-400)] -translate-y-0.5",
    right: "bg-emerald-50 ring-emerald-500 text-emerald-950 shadow-[0_5px_0_0_var(--color-emerald-500)]",
    wrong: "animate-shake bg-rose-50 ring-rose-400 text-rose-950 shadow-[0_5px_0_0_var(--color-rose-400)]",
    faded: "bg-white/60 ring-black/[0.06] text-stone-400",
  }[state];
  const badge = {
    idle: "bg-stone-100 text-stone-500",
    selected: "bg-sky-500 text-white",
    right: "animate-pop bg-emerald-500 text-white",
    wrong: "bg-rose-400 text-white",
    faded: "bg-stone-100 text-stone-400",
  }[state];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={state === "selected"}
      className={`flex w-full items-center gap-4 rounded-2xl px-4 py-3.5 text-left ring-2 transition disabled:cursor-default ${styles}`}
    >
      <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-sm font-extrabold transition-colors ${badge}`}>
        {state === "right" ? "✓" : state === "wrong" ? "✕" : index + 1}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

/* ---------- Match pairs ---------- */

function MatchBoard({
  words,
  lang,
  tr,
  onMiss,
  onDone,
}: {
  words: Word[];
  lang: Language;
  tr: (w: Word) => WordTranslation | undefined;
  onMiss: (w: Word) => void;
  onDone: () => void;
}) {
  const english = lang.code === ENGLISH.code;
  const [left] = useState(() => words);
  // The right column is shuffled once, when the step first shows.
  const [right] = useState(() => shuffle(words));
  const [pick, setPick] = useState<{ side: "l" | "r"; word: string } | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [justMatched, setJustMatched] = useState<string | null>(null);

  function tap(side: "l" | "r", word: string) {
    if (matched.includes(word)) return;
    if (!pick || pick.side === side) {
      setPick(pick?.side === side && pick.word === word ? null : { side, word });
      return;
    }
    if (pick.word === word) {
      const next = [...matched, word];
      setMatched(next);
      setJustMatched(word);
      setPick(null);
      chime("right");
      if (next.length === words.length) onDone();
    } else {
      const missed = words.find((w) => w.word === (side === "l" ? word : pick.word));
      if (missed) onMiss(missed);
      setWrong([`l:${side === "l" ? word : pick.word}`, `r:${side === "r" ? word : pick.word}`]);
      setPick(null);
      chime("wrong");
      setTimeout(() => setWrong([]), 450);
    }
  }

  const tile = (side: "l" | "r", w: Word, label: ReactNode) => {
    const done = matched.includes(w.word);
    const selected = pick?.side === side && pick.word === w.word;
    const bad = wrong.includes(`${side}:${w.word}`);
    return (
      <button
        key={w.word}
        type="button"
        disabled={done}
        onClick={() => tap(side, w.word)}
        className={`flex min-h-16 w-full items-center justify-center rounded-2xl px-3 py-2.5 text-center ring-2 transition ${
          done
            ? `${justMatched === w.word ? "animate-pop" : ""} bg-emerald-50 text-emerald-700/60 ring-emerald-200 shadow-none`
            : bad
              ? "animate-shake bg-rose-50 text-rose-900 ring-rose-400 shadow-[0_4px_0_0_var(--color-rose-400)]"
              : selected
                ? "-translate-y-0.5 bg-sky-50 text-sky-950 ring-sky-400 shadow-[0_4px_0_0_var(--color-sky-400)]"
                : "bg-white ring-stone-200 shadow-[0_4px_0_0_var(--color-stone-200)] hover:-translate-y-0.5 active:translate-y-1 active:shadow-none"
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="flex flex-col gap-3">
        {left.map((w) => tile("l", w, <span className="font-serif text-lg font-semibold">{w.word}</span>))}
      </div>
      <div className="flex flex-col gap-3">
        {right.map((w) =>
          tile(
            "r",
            w,
            english ? (
              <span className="text-sm leading-snug font-semibold">{w.definition}</span>
            ) : (
              <Translation t={tr(w)} lang={lang} className="text-lg" />
            ),
          ),
        )}
      </div>
    </div>
  );
}

/* ---------- The lesson ---------- */

export default function LessonPlayer({
  title,
  steps: initialSteps,
  pool,
  palette,
  lang,
  startedAt,
  unlimitedHearts = false,
  onAnswer,
  onQuit,
  onFinish,
  onRetry,
}: {
  title: string;
  steps: Step[];
  pool: Word[];
  palette: Palette;
  lang: Language;
  startedAt: number;
  /** Pro: mistakes never end the lesson, and no hearts are shown. */
  unlimitedHearts?: boolean;
  onAnswer: (w: Word, correct: boolean) => void;
  onQuit: () => void;
  onFinish: (r: LessonResult) => void;
  onRetry: () => void;
}) {
  const [steps, setSteps] = useState(initialSteps);
  const [pos, setPos] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [selected, setSelected] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [checked, setChecked] = useState<Checked | null>(null);
  const [stats, setStats] = useState({ xp: 0, right: 0, wrong: 0, combo: 0, bestCombo: 0 });
  const [phase, setPhase] = useState<"play" | "done" | "failed">("play");
  const [result, setResult] = useState<LessonResult | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [sound, setSound] = useState(true);
  const [heartPop, setHeartPop] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const step = steps[pos];
  const english = lang.code === ENGLISH.code;
  const want = [...stepWords(step), ...stepWords(steps[pos + 1])];
  const unique = want.filter((w, i) => want.findIndex((x) => x.word === w.word) === i);
  const translations = useWordTranslations(unique, lang);
  const tr = (w: Word) => translations.get(w);
  const ready =
    english || !!translations.error || stepWords(step).every((w) => translations.get(w) !== undefined);

  useEffect(() => {
    // Sound preference is per browser, read after the first render.
    Promise.resolve().then(() => setSound(soundOn()));
  }, []);

  useEffect(() => {
    if (step?.kind === "spell" && !checked) inputRef.current?.focus();
  }, [step, checked]);

  function toggleSound() {
    const next = !sound;
    setSound(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {}
  }

  function grade(correct: boolean, word: Word, note?: string) {
    const combo = correct ? stats.combo + 1 : 0;
    const xp = awardAnswer(correct, combo, false);
    onAnswer(word, correct);
    chime(correct ? "right" : "wrong");
    setStats((s) => ({
      xp: s.xp + xp,
      right: s.right + (correct ? 1 : 0),
      wrong: s.wrong + (correct ? 0 : 1),
      combo,
      bestCombo: Math.max(s.bestCombo, combo),
    }));
    const pickFrom = combo >= 3 ? COMBO_PRAISE : PRAISE;
    setChecked({ correct, note, xp, praise: pickFrom[Math.floor(Math.random() * pickFrom.length)] });
    if (!correct) {
      if (!unlimitedHearts) {
        setHearts((h) => h - 1);
        setHeartPop((k) => k + 1);
      }
      // Missed questions come back at the end, with fresh choices.
      setSteps((s) => [...s, retry(step, pool)]);
    }
  }

  function check() {
    if (!step || checked || !ready) return;
    if (step.kind === "intro") return advance();
    if (step.kind === "spell") {
      const guess = typed.trim().toLowerCase();
      if (!guess) return;
      const answer = step.word.word.toLowerCase();
      if (guess === answer) return grade(true, step.word);
      if (answer.length >= 6 && distance(guess, answer) === 1)
        return grade(true, step.word, `Watch the spelling: ${step.word.word}`);
      return grade(false, step.word);
    }
    if (step.kind === "pick-word" || step.kind === "pick-meaning") {
      if (!selected) return;
      grade(selected === step.word.word, step.word);
    }
  }

  function finish() {
    const bonus = FINISH_BONUS + (stats.wrong === 0 ? PERFECT_BONUS : 0);
    const r: LessonResult = {
      xp: stats.xp + bonus,
      bonus,
      right: stats.right,
      wrong: stats.wrong,
      bestCombo: stats.bestCombo,
      seconds: Math.round((Date.now() - startedAt) / 1000),
    };
    setResult(r);
    setPhase("done");
    chime("done");
    onFinish(r);
  }

  function advance() {
    if (checked && !checked.correct && !unlimitedHearts && hearts <= 0) {
      setPhase("failed");
      return;
    }
    setChecked(null);
    setSelected(null);
    setTyped("");
    if (pos + 1 >= steps.length) finish();
    else setPos(pos + 1);
  }

  // Keyboard: 1–4 picks a choice, Enter checks or continues.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (phase !== "play" || confirmQuit) return;
      if (e.key === "Enter") {
        if (e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        if (checked) advance();
        else check();
        return;
      }
      if (checked || !step || (step.kind !== "pick-word" && step.kind !== "pick-meaning")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= step.choices.length) setSelected(step.choices[n - 1].word);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const progress = phase === "done" ? 1 : pos / steps.length;

  /* ----- End screens ----- */

  if (phase === "done" && result) {
    const total = result.right + result.wrong;
    const accuracy = total ? Math.round((result.right / total) * 100) : 100;
    const perfect = result.wrong === 0;
    const mins = Math.floor(result.seconds / 60);
    const secs = String(result.seconds % 60).padStart(2, "0");
    return (
      <Shell>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="relative">
            <span className="animate-pop block text-8xl" aria-hidden>
              {perfect ? "🏆" : "🎉"}
            </span>
            <Confetti count={32} />
          </div>
          <h2 className="mt-6 font-serif text-4xl font-bold text-amber-500">
            {perfect ? "Perfect lesson!" : "Lesson complete!"}
          </h2>
          <p className="mt-2 font-bold text-stone-500">{title}</p>
          <div className="mt-8 grid w-full max-w-md grid-cols-3 gap-3">
            <StatTile label="Total XP" value={`${result.xp}`} color="amber" icon="⚡" />
            <StatTile label={accuracy >= 90 ? "Amazing" : "Accuracy"} value={`${accuracy}%`} color="emerald" icon="🎯" />
            <StatTile label="Time" value={`${mins}:${secs}`} color="sky" icon="⏱️" />
          </div>
          {result.bestCombo >= 3 && (
            <p className="chip mt-5 bg-orange-100 text-orange-700 ring-2 ring-orange-200">
              🔥 Best combo: {result.bestCombo} in a row
            </p>
          )}
        </div>
        <div className="flex justify-center pb-6">
          <button type="button" onClick={onQuit} className="btn-go w-full max-w-md py-3.5 text-lg">
            Continue
          </button>
        </div>
      </Shell>
    );
  }

  if (phase === "failed") {
    return (
      <Shell>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <span className="animate-shake block text-8xl" aria-hidden>
            💔
          </span>
          <h2 className="mt-6 font-serif text-4xl font-bold text-rose-500">Out of hearts!</h2>
          <p className="mt-3 max-w-sm font-semibold text-stone-500">
            Mistakes are how words stick. You got {stats.right} right &mdash; give it another go!
          </p>
        </div>
        <div className="mx-auto flex w-full max-w-md flex-col gap-3 pb-6">
          <button type="button" onClick={onRetry} className="btn-primary py-3.5 text-lg">
            Try again
          </button>
          <button type="button" onClick={onQuit} className="btn-secondary py-3">
            Back to the path
          </button>
        </div>
      </Shell>
    );
  }

  /* ----- Playing ----- */

  return (
    <Shell>
      {/* Top bar */}
      <div className="flex items-center gap-3 py-4">
        <button
          type="button"
          onClick={() => setConfirmQuit(true)}
          aria-label="Quit lesson"
          className="grid size-10 shrink-0 place-items-center rounded-xl text-stone-400 transition hover:bg-stone-900/5 hover:text-stone-600"
        >
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
        <div
          className="h-4 flex-1 overflow-hidden rounded-full bg-stone-200"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          aria-label="Lesson progress"
        >
          <div
            className={`xp-shine h-full rounded-full ${palette.bar} transition-[width] duration-500 ease-out`}
            style={{ width: `${Math.max(progress * 100, 4)}%` }}
          >
            <div className="mx-2 mt-1 h-1 rounded-full bg-white/35" />
          </div>
        </div>
        {stats.combo >= 3 && (
          <span key={stats.combo} className="animate-pop chip hidden bg-orange-100 text-orange-700 sm:inline-flex">
            🔥 {stats.combo}
          </span>
        )}
        {unlimitedHearts ? (
          <span
            className="shrink-0 rounded-xl bg-linear-to-br from-amber-300 to-amber-500 px-2 py-1 text-xs font-extrabold tracking-[0.12em] text-amber-950 uppercase"
            title="Pro: no hearts, keep going after mistakes"
          >
            👑 Pro
          </span>
        ) : (
          <span
            key={heartPop}
            className={`flex items-center gap-1 font-serif text-lg font-bold tabular-nums text-rose-500 ${heartPop ? "animate-shake" : ""}`}
            aria-label={`${hearts} hearts left`}
          >
            <Heart className="size-7" />
            {hearts}
          </span>
        )}
        <button
          type="button"
          onClick={toggleSound}
          aria-label={sound ? "Mute sounds" : "Turn sounds on"}
          title={sound ? "Mute sounds" : "Turn sounds on"}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-stone-400 transition hover:bg-stone-900/5 hover:text-stone-600"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
            {sound ? (
              <path d="M15.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            ) : (
              <path d="m15.5 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>

      {translations.error && (
        <p className="alert-note mb-2">
          Couldn&rsquo;t translate into {lang.name} right now. Showing English.
        </p>
      )}

      {/* Question */}
      <div className="-mx-2 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2 pt-2 pb-6" key={pos}>
        {!ready ? (
          <div className="space-y-3 pt-6" aria-label="Translating…">
            <div className="h-6 w-40 animate-pulse rounded-lg bg-stone-200" />
            <div className="h-24 animate-pulse rounded-3xl bg-stone-200" />
            <div className="h-14 animate-pulse rounded-2xl bg-stone-200" />
            <div className="h-14 animate-pulse rounded-2xl bg-stone-200" />
          </div>
        ) : step.kind === "intro" ? (
          <Prompt
            eyebrow={
              <span className="chip bg-violet-100 text-violet-700 ring-2 ring-violet-200">✨ New word</span>
            }
          >
            <div className="card relative overflow-hidden px-6 py-7 sm:px-8">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-serif text-4xl font-bold break-words text-ink sm:text-5xl">{step.word.word}</p>
                  <p className="mt-1 text-sm font-extrabold tracking-wide text-stone-400 italic">
                    {step.word.part_of_speech}
                  </p>
                </div>
                <SpeakButton text={step.word.word} lang={ENGLISH.code} label={`Hear “${step.word.word}”`} />
              </div>
              <p className="mt-5 text-xl leading-snug font-semibold text-stone-700">{step.word.definition}</p>
              {!english && tr(step.word) && (
                <div className={`mt-6 flex items-center justify-between gap-3 rounded-2xl ${palette.soft} px-4 py-3`}>
                  <div>
                    <p className="eyebrow">In {lang.name}</p>
                    <Translation t={tr(step.word)} lang={lang} className={`mt-1 text-2xl ${palette.text}`} />
                  </div>
                  <SpeakButton text={tr(step.word)!.word} lang={lang.code} label={`Hear it in ${lang.name}`} />
                </div>
              )}
            </div>
          </Prompt>
        ) : step.kind === "pick-word" ? (
          <Prompt eyebrow="Which word means…">
            <p className="font-serif text-2xl leading-snug font-semibold text-ink sm:text-3xl">{step.word.definition}</p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {step.choices.map((c, i) => (
                <li key={c.word}>
                  <ChoiceButton
                    index={i}
                    disabled={!!checked}
                    onClick={() => setSelected(c.word)}
                    state={choiceState(c, step.word, selected, checked)}
                  >
                    {english || !tr(c) ? (
                      <span className="font-serif text-xl font-semibold">{c.word}</span>
                    ) : (
                      <span className="flex flex-col">
                        <Translation t={tr(c)} lang={lang} className="text-xl" />
                        {checked && <span className="text-xs font-bold text-stone-500">English: {c.word}</span>}
                      </span>
                    )}
                  </ChoiceButton>
                </li>
              ))}
            </ul>
          </Prompt>
        ) : step.kind === "pick-meaning" ? (
          <Prompt eyebrow="What does this word mean?">
            <div className="flex items-center gap-4">
              <SpeakButton text={step.word.word} lang={ENGLISH.code} label={`Hear “${step.word.word}”`} />
              <div>
                <p className="font-serif text-4xl font-bold text-ink">{step.word.word}</p>
                {!english && <Translation t={tr(step.word)} lang={lang} className={`text-base ${palette.text}`} />}
              </div>
            </div>
            <ul className="mt-6 grid gap-3">
              {step.choices.map((c, i) => (
                <li key={c.word}>
                  <ChoiceButton
                    index={i}
                    disabled={!!checked}
                    onClick={() => setSelected(c.word)}
                    state={choiceState(c, step.word, selected, checked)}
                  >
                    <span className="font-semibold leading-snug">{c.definition}</span>
                  </ChoiceButton>
                </li>
              ))}
            </ul>
          </Prompt>
        ) : step.kind === "match" ? (
          <Prompt eyebrow={english ? "Tap the matching pairs" : `Match each word to its ${lang.name}`}>
            <MatchBoard
              words={step.words}
              lang={lang}
              tr={tr}
              onMiss={(w) => {
                onAnswer(w, false);
                setStats((s) => ({ ...s, combo: 0 }));
              }}
              onDone={() => {
                const combo = stats.combo + 1;
                const xp = awardAnswer(true, combo, false);
                setStats((s) => ({ ...s, xp: s.xp + xp, right: s.right + 1, combo, bestCombo: Math.max(s.bestCombo, combo) }));
                setChecked({ correct: true, xp, praise: "Perfect pairs!" });
              }}
            />
          </Prompt>
        ) : (
          <Prompt eyebrow="Type the word">
            <p className="font-serif text-2xl leading-snug font-semibold text-ink sm:text-3xl">{step.word.definition}</p>
            {!english && tr(step.word) && (
              <p className="mt-3 flex items-center gap-2 font-bold text-stone-500">
                Hint:
                <Translation t={tr(step.word)} lang={lang} className={palette.text} />
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-1.5" aria-hidden>
              {step.word.word.split("").map((ch, i) => (
                <span
                  key={i}
                  className={`grid h-9 w-7 place-items-center rounded-lg font-serif text-lg font-bold ${
                    ch === " " || ch === "-"
                      ? "text-stone-400"
                      : typed[i]
                        ? `${palette.soft} ${palette.text} ring-2 ${palette.ring}`
                        : "bg-stone-200/70 text-stone-400"
                  }`}
                >
                  {ch === " " ? "·" : ch === "-" ? "-" : i === 0 ? ch.toUpperCase() : (typed[i] ?? "").toLowerCase()}
                </span>
              ))}
            </div>
            <input
              ref={inputRef}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={!!checked}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              placeholder={`Starts with “${step.word.word[0]}”…`}
              aria-label="Your answer"
              className={`input mt-5 font-serif text-xl ${
                checked ? (checked.correct ? "ring-emerald-500 bg-emerald-50" : "ring-rose-400 bg-rose-50") : ""
              }`}
            />
          </Prompt>
        )}
      </div>

      {/* Footer: check, then feedback */}
      <div
        className={`relative left-1/2 w-screen -translate-x-1/2 border-t-2 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] transition-colors ${
          checked
            ? checked.correct
              ? "border-emerald-200 bg-emerald-100"
              : "border-rose-200 bg-rose-100"
            : "border-stone-200 bg-white/70 backdrop-blur"
        }`}
      >
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
        {checked ? (
          <div
            className="animate-rise flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
            aria-live="polite"
          >
            <div className="flex items-center gap-3">
              <span
                className={`relative grid size-14 shrink-0 place-items-center rounded-full bg-white text-3xl ${
                  checked.correct ? "text-emerald-500" : "text-rose-500"
                }`}
                aria-hidden
              >
                {checked.correct ? "✓" : "✕"}
                {checked.correct && <Confetti count={14} />}
              </span>
              <div className={checked.correct ? "text-emerald-800" : "text-rose-800"}>
                {checked.correct ? (
                  <>
                    <p className="font-serif text-2xl font-bold">
                      {checked.praise}{" "}
                      {checked.xp > 0 && <span className="text-base font-extrabold text-amber-600">+{checked.xp} XP</span>}
                    </p>
                    {checked.note && <p className="font-bold">{checked.note}</p>}
                  </>
                ) : (
                  <>
                    <p className="font-serif text-2xl font-bold">Correct answer:</p>
                    <p className="font-bold">{answerText(step, lang, tr)}</p>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={advance}
              autoFocus
              className={`${checked.correct ? "btn-go" : "btn bg-rose-500 text-white shadow-[0_5px_0_0_var(--color-rose-700)] hover:bg-rose-400 active:translate-y-1 active:shadow-none"} py-3.5 text-lg sm:min-w-44`}
            >
              {checked.correct ? "Continue" : "Got it"}
            </button>
          </div>
        ) : (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={check}
              disabled={
                !ready ||
                step.kind === "match" ||
                ((step.kind === "pick-word" || step.kind === "pick-meaning") && !selected) ||
                (step.kind === "spell" && !typed.trim())
              }
              className="btn-go w-full py-3.5 text-lg sm:w-auto sm:min-w-44"
            >
              {step.kind === "intro" ? "Got it!" : "Check"}
            </button>
          </div>
        )}
        </div>
      </div>

      {confirmQuit && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-stone-900/40 p-4 sm:place-items-center" role="dialog" aria-modal>
          <div className="card animate-rise w-full max-w-sm p-6 text-center">
            <p className="text-5xl" aria-hidden>
              🥺
            </p>
            <h3 className="mt-3 font-serif text-2xl font-bold text-ink">Wait, don&rsquo;t go!</h3>
            <p className="mt-2 font-semibold text-stone-500">You&rsquo;ll lose your progress in this lesson.</p>
            <div className="mt-6 flex flex-col gap-3">
              <button type="button" onClick={() => setConfirmQuit(false)} autoFocus className="btn-primary py-3">
                Keep learning
              </button>
              <button type="button" onClick={onQuit} className="btn font-extrabold text-rose-500 hover:bg-rose-50">
                End lesson
              </button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

function choiceState(
  c: Word,
  answer: Word,
  selected: string | null,
  checked: Checked | null,
): "idle" | "selected" | "right" | "wrong" | "faded" {
  if (!checked) return selected === c.word ? "selected" : "idle";
  if (c.word === answer.word) return "right";
  if (c.word === selected) return "wrong";
  return "faded";
}

function answerText(step: Step, lang: Language, tr: (w: Word) => WordTranslation | undefined): string {
  if (step.kind === "pick-meaning") return step.word.definition;
  if (step.kind === "pick-word" || step.kind === "spell") {
    const t = lang.code === ENGLISH.code ? undefined : tr(step.word);
    return t ? `${step.word.word} (${t.word}${t.pinyin ? ` · ${t.pinyin}` : ""})` : step.word.word;
  }
  return "";
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-(--page-bg) pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col px-4 sm:px-6">{children}</div>
    </div>
  );
}

function StatTile({ label, value, color, icon }: { label: string; value: string; color: "amber" | "emerald" | "sky"; icon: string }) {
  const c = {
    amber: "bg-amber-400 ring-amber-400 text-amber-600",
    emerald: "bg-emerald-500 ring-emerald-500 text-emerald-600",
    sky: "bg-sky-500 ring-sky-500 text-sky-600",
  }[color];
  const [bg, ring, text] = c.split(" ");
  return (
    <div className={`animate-pop overflow-hidden rounded-2xl ${bg} ring-2 ${ring}`}>
      <p className="px-2 py-1 text-[0.7rem] font-extrabold tracking-wider text-white uppercase">{label}</p>
      <p className={`flex items-center justify-center gap-1 rounded-xl bg-white px-2 py-3 font-serif text-2xl font-bold ${text}`}>
        <span className="text-lg" aria-hidden>
          {icon}
        </span>
        {value}
      </p>
    </div>
  );
}
