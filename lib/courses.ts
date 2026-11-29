import type { Word } from "@/lib/supabase";
import { ISEE_WORDS } from "@/lib/iseeWords";
import { MORE } from "@/lib/courseWordsMore";
import { ACT, GRE, LOWER_ISEE, MIDDLE_ISEE, PHD, SAT, SSAT, WORD_NERD, type Entry } from "@/lib/courseWords";

/** Words per lesson, and lessons per unit (each unit also ends in a review). */
export const LESSON_SIZE = 5;
export const LESSONS_PER_UNIT = 4;

/**
 * Colors for a unit's banner and path. Full class names are spelled out so
 * Tailwind can find them.
 */
export type Palette = {
  banner: string;
  node: string;
  soft: string;
  text: string;
  ring: string;
  bar: string;
};

export const PALETTES: Palette[] = [
  {
    banner: "bg-emerald-500 shadow-[0_6px_0_0_var(--color-emerald-700)]",
    node: "bg-emerald-500 shadow-[0_7px_0_0_var(--color-emerald-700)] hover:bg-emerald-400",
    soft: "bg-emerald-50",
    text: "text-emerald-700",
    ring: "ring-emerald-300",
    bar: "bg-emerald-500",
  },
  {
    banner: "bg-sky-500 shadow-[0_6px_0_0_var(--color-sky-700)]",
    node: "bg-sky-500 shadow-[0_7px_0_0_var(--color-sky-700)] hover:bg-sky-400",
    soft: "bg-sky-50",
    text: "text-sky-700",
    ring: "ring-sky-300",
    bar: "bg-sky-500",
  },
  {
    banner: "bg-violet-500 shadow-[0_6px_0_0_var(--color-violet-700)]",
    node: "bg-violet-500 shadow-[0_7px_0_0_var(--color-violet-700)] hover:bg-violet-400",
    soft: "bg-violet-50",
    text: "text-violet-700",
    ring: "ring-violet-300",
    bar: "bg-violet-500",
  },
  {
    banner: "bg-pink-500 shadow-[0_6px_0_0_var(--color-pink-700)]",
    node: "bg-pink-500 shadow-[0_7px_0_0_var(--color-pink-700)] hover:bg-pink-400",
    soft: "bg-pink-50",
    text: "text-pink-700",
    ring: "ring-pink-300",
    bar: "bg-pink-500",
  },
  {
    banner: "bg-orange-500 shadow-[0_6px_0_0_var(--color-orange-700)]",
    node: "bg-orange-500 shadow-[0_7px_0_0_var(--color-orange-700)] hover:bg-orange-400",
    soft: "bg-orange-50",
    text: "text-orange-700",
    ring: "ring-orange-300",
    bar: "bg-orange-500",
  },
  {
    banner: "bg-teal-500 shadow-[0_6px_0_0_var(--color-teal-700)]",
    node: "bg-teal-500 shadow-[0_7px_0_0_var(--color-teal-700)] hover:bg-teal-400",
    soft: "bg-teal-50",
    text: "text-teal-700",
    ring: "ring-teal-300",
    bar: "bg-teal-500",
  },
  {
    banner: "bg-indigo-500 shadow-[0_6px_0_0_var(--color-indigo-700)]",
    node: "bg-indigo-500 shadow-[0_7px_0_0_var(--color-indigo-700)] hover:bg-indigo-400",
    soft: "bg-indigo-50",
    text: "text-indigo-700",
    ring: "ring-indigo-300",
    bar: "bg-indigo-500",
  },
  {
    banner: "bg-rose-500 shadow-[0_6px_0_0_var(--color-rose-700)]",
    node: "bg-rose-500 shadow-[0_7px_0_0_var(--color-rose-700)] hover:bg-rose-400",
    soft: "bg-rose-50",
    text: "text-rose-700",
    ring: "ring-rose-300",
    bar: "bg-rose-500",
  },
];

/** Fun names for units, used in order. */
const UNIT_NAMES = [
  "Warm-up",
  "Building blocks",
  "Level up",
  "Power words",
  "Brain gains",
  "Word wizardry",
  "Heavy lifting",
  "Smooth talker",
  "Big league",
  "Lexicon legend",
];

export type Course = {
  id: string;
  name: string;
  /** Who it's for, shown under the name. */
  tagline: string;
  emoji: string;
  /** First palette; later units step through the rest. */
  palette: number;
  words: Word[];
};

export type Lesson = {
  /** Position on the course path; the path is played in this order. */
  index: number;
  kind: "lesson" | "review";
  /** The words this node teaches (a lesson) or quizzes (a review). */
  words: Word[];
};

export type Unit = {
  number: number;
  name: string;
  palette: Palette;
  lessons: Lesson[];
  words: Word[];
};

const POS: Record<string, string> = { n: "noun", v: "verb", adj: "adjective", adv: "adverb" };

/** A course list plus its extra words from courseWordsMore.ts, without repeats. */
function toWords(entries: Entry[], courseId?: string): Word[] {
  const extra = (courseId ? (MORE[courseId] ?? "") : "")
    .split("\n")
    .map((line) => line.trim().split("|"))
    .filter((parts) => parts.length === 3)
    .map(([w, pos, def]) => [w, POS[pos] ?? pos, def] as Entry);
  const seen = new Set<string>();
  const all = [...entries, ...extra].filter(([w]) => {
    const k = w.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return all.map(([word, part_of_speech, definition], i) => ({
    id: i + 1,
    word,
    part_of_speech,
    definition,
    example: "",
    day: "",
  }));
}

export const COURSES: Course[] = [
  { id: "lower-isee", name: "Lower Level ISEE", tagline: "Grades 4–5", emoji: "🎒", palette: 0, words: toWords(LOWER_ISEE, "lower-isee") },
  { id: "middle-isee", name: "Middle Level ISEE", tagline: "Grades 6–7", emoji: "✏️", palette: 1, words: toWords(MIDDLE_ISEE, "middle-isee") },
  { id: "upper-isee", name: "Upper Level ISEE", tagline: "Grades 8–11", emoji: "🎓", palette: 2, words: ISEE_WORDS },
  { id: "ssat", name: "SSAT", tagline: "Private school entrance", emoji: "🧭", palette: 5, words: toWords(SSAT, "ssat") },
  { id: "act", name: "ACT", tagline: "College admissions", emoji: "🏁", palette: 4, words: toWords(ACT, "act") },
  { id: "sat", name: "SAT", tagline: "College admissions", emoji: "📝", palette: 3, words: toWords(SAT, "sat") },
  { id: "gre", name: "GRE", tagline: "Grad school", emoji: "🧠", palette: 6, words: toWords(GRE, "gre") },
  { id: "phd", name: "PhD Vocab", tagline: "Academic heavyweights", emoji: "🔬", palette: 7, words: toWords(PHD, "phd") },
  { id: "word-nerd", name: "Word Nerd", tagline: "Just for fun", emoji: "🤓", palette: 4, words: toWords(WORD_NERD, "word-nerd") },
];

export function findCourse(id: string | null | undefined): Course {
  return COURSES.find((c) => c.id === id) ?? COURSES[0];
}

/** Splits a course into units of lessons, each unit ending in a review. */
export function unitsFor(course: Course): Unit[] {
  const perUnit = LESSON_SIZE * LESSONS_PER_UNIT;
  const units: Unit[] = [];
  let index = 0;
  for (let start = 0; start < course.words.length; start += perUnit) {
    const words = course.words.slice(start, start + perUnit);
    const lessons: Lesson[] = [];
    for (let i = 0; i < words.length; i += LESSON_SIZE) {
      lessons.push({ index: index++, kind: "lesson", words: words.slice(i, i + LESSON_SIZE) });
    }
    lessons.push({ index: index++, kind: "review", words });
    const n = units.length;
    units.push({
      number: n + 1,
      name: UNIT_NAMES[n % UNIT_NAMES.length],
      palette: PALETTES[(course.palette + n) % PALETTES.length],
      lessons,
      words,
    });
  }
  return units;
}

export function lessonCount(course: Course): number {
  return unitsFor(course).reduce((s, u) => s + u.lessons.length, 0);
}

/* ---------- Progress, saved per account in this browser ---------- */

export type CourseProgress = {
  /** Nodes finished, in path order; the next one is unlocked. */
  completed: number;
  /** Words missed in lessons, by word id, weighted by how often. */
  missed: Record<number, number>;
};

export type Progress = { current: string; courses: Record<string, CourseProgress> };

const key = (username: string) => `wotd-courses:${username}`;

export function loadProgress(username: string): Progress {
  try {
    const raw = localStorage.getItem(key(username));
    if (raw) return JSON.parse(raw) as Progress;
  } catch {}
  return { current: COURSES[0].id, courses: {} };
}

export function saveProgress(username: string, p: Progress) {
  try {
    localStorage.setItem(key(username), JSON.stringify(p));
  } catch {}
}

export function courseProgress(p: Progress, id: string): CourseProgress {
  return p.courses[id] ?? { completed: 0, missed: {} };
}
