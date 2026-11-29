import type { Word } from "@/lib/supabase";

/** One screen of a lesson. */
export type Step =
  | { kind: "intro"; word: Word }
  /** Read a definition, pick the word. */
  | { kind: "pick-word"; word: Word; choices: Word[] }
  /** Read a word, pick its definition. */
  | { kind: "pick-meaning"; word: Word; choices: Word[] }
  /** Tap pairs to match words with meanings (or translations). */
  | { kind: "match"; words: Word[] }
  /** Type the word for a definition. */
  | { kind: "spell"; word: Word };

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Steps a word can be quizzed with, mid-lesson or on a retry. */
function question(word: Word, pool: Word[], kind?: "pick-word" | "pick-meaning" | "spell", spelling = true): Step {
  const kinds = spelling ? (["pick-word", "pick-meaning", "spell"] as const) : (["pick-word", "pick-meaning"] as const);
  let k = kind ?? kinds[Math.floor(Math.random() * kinds.length)];
  // Without spelling (scripts that are hard to type), pick the word instead.
  if (k === "spell" && !spelling) k = "pick-word";
  if (k === "spell") return { kind: "spell", word };
  return { kind: k, word, choices: shuffle([word, ...wrongChoices(word, pool)]) };
}

/**
 * Three wrong answers that start with the same letter as the word, so an
 * "a" word is only ever mixed with other "a" words. If the course has too
 * few words with that letter, the rest are filled from any letter.
 */
function wrongChoices(word: Word, pool: Word[]): Word[] {
  const first = (w: Word) => w.word[0]?.toLowerCase();
  const others = pool.filter((w) => w.word !== word.word);
  const same = shuffle(others.filter((w) => first(w) === first(word))).slice(0, 3);
  const rest = shuffle(others.filter((w) => first(w) !== first(word))).slice(0, 3 - same.length);
  return [...same, ...rest];
}

/** The same question again with new choices, for words missed earlier in the lesson. */
export function retry(step: Step, pool: Word[]): Step {
  if (step.kind === "intro" || step.kind === "match") return step;
  return question(step.word, pool, step.kind);
}

/**
 * A new-words lesson: each word is introduced and then asked right after the
 * next one is introduced, then everything is matched up, then each word comes
 * back once more in a harder form (its meaning, or spelling it).
 */
export function buildLesson(words: Word[], pool: Word[], spelling = true): Step[] {
  const steps: Step[] = [];
  words.forEach((w, i) => {
    steps.push({ kind: "intro", word: w });
    if (i > 0) steps.push(question(words[i - 1], pool, "pick-word"));
  });
  if (words.length) steps.push(question(words[words.length - 1], pool, "pick-word"));
  if (words.length >= 3) steps.push({ kind: "match", words: shuffle(words) });
  shuffle(words).forEach((w, i) => steps.push(question(w, pool, i % 2 ? "spell" : "pick-meaning", spelling)));
  return steps;
}

/** A review: a mix of questions on up to `size` words, with a match round in the middle. */
export function buildReview(words: Word[], pool: Word[], size = 8, spelling = true): Step[] {
  const picked = shuffle(words).slice(0, size);
  const steps = picked.map((w) => question(w, pool, undefined, spelling));
  if (picked.length >= 4) {
    steps.splice(Math.ceil(steps.length / 2), 0, { kind: "match", words: shuffle(picked).slice(0, 5) });
  }
  return steps;
}

/** Edit distance, for forgiving one typo in a long word. */
export function distance(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Every word a step shows, so translations can load for it. */
export function stepWords(step: Step | undefined): Word[] {
  if (!step) return [];
  if (step.kind === "match") return step.words;
  if (step.kind === "pick-word" || step.kind === "pick-meaning") return step.choices;
  return [step.word];
}
