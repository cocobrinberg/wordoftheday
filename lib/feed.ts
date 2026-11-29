"use client";

import { supabase } from "@/lib/supabase";

/**
 * The Feed: app updates (written here by hand) mixed with shout-outs when
 * players hit milestones (stored in the database by supabase/feed.sql).
 */

export type FeedKind = "joined" | "streak" | "level" | "words" | "battle_win" | "pro";

export type PlayerEvent = {
  id: number;
  username: string;
  kind: FeedKind;
  value: number;
  created_at: string;
};

export type AppUpdate = {
  /** YYYY-MM-DD, New York time. */
  day: string;
  emoji: string;
  title: string;
  body: string;
};

/** What's new in the app, newest first. Add a line here when something ships. */
export const UPDATES: AppUpdate[] = [
  {
    day: "2026-11-29",
    emoji: "📣",
    title: "Say hi to the Feed!",
    body: "Cheer on your friends when they hit streaks, level up and win battles, and see what's new in the app.",
  },
  {
    day: "2026-11-29",
    emoji: "🔎",
    title: "Search for your language",
    body: "Pro players can now search every language from the More button. Don't see yours? We're adding more!",
  },
  {
    day: "2026-11-29",
    emoji: "💼",
    title: "A grown-up look for adults",
    body: "New accounts pick kid or adult. Adults get a calm, clean design. Switch anytime in Settings.",
  },
  {
    day: "2026-11-29",
    emoji: "📚",
    title: "Courses got way bigger",
    body: "Every course now has 200+ words, laid out as units you can work through one lesson at a time.",
  },
  {
    day: "2026-11-29",
    emoji: "👑",
    title: "Word of the Day Pro is here",
    body: "Redeem a code to unlock 20 languages and lessons with no hearts to lose.",
  },
  {
    day: "2026-11-27",
    emoji: "🌏",
    title: "中文 and Español",
    body: "See every word, quiz and course in Mandarin or Spanish.",
  },
  {
    day: "2026-11-26",
    emoji: "🏆",
    title: "Everyone on the leaderboard",
    body: "Every player is ranked now, and you can follow friends from the Account tab.",
  },
  {
    day: "2026-11-25",
    emoji: "⚔️",
    title: "1v1 word battles",
    body: "Challenge someone to a 60-second battle. Most right answers wins +100 XP!",
  },
  {
    day: "2026-11-25",
    emoji: "⭐",
    title: "XP, levels and badges",
    body: "Earn XP for every answer, level up, and keep combos going for bonus points.",
  },
  {
    day: "2026-11-25",
    emoji: "🔥",
    title: "Daily streaks",
    body: "Answer a question every day to grow your streak. Don't let the flame go out!",
  },
];

export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];
export const WORD_MILESTONES = [10, 25, 50, 100, 250, 500, 1000];

/** A cheerful line for a player's milestone. */
export function shoutOut(e: Pick<PlayerEvent, "kind" | "value">): { emoji: string; text: string } {
  switch (e.kind) {
    case "joined":
      return { emoji: "👋", text: "just joined Word of the Day. Say hi!" };
    case "streak":
      return {
        emoji: "🔥",
        text:
          e.value >= 100
            ? `is on a legendary ${e.value}-day streak!`
            : e.value >= 30
              ? `kept the flame alive for ${e.value} days straight!`
              : `is on a ${e.value}-day streak. Keep it going!`,
      };
    case "level":
      return { emoji: "⭐", text: `leveled up to level ${e.value}!` };
    case "words":
      return { emoji: "📖", text: `has learned ${e.value} words. Word nerd alert!` };
    case "battle_win":
      return { emoji: "⚔️", text: "won a word battle. Victory!" };
    case "pro":
      return { emoji: "👑", text: "went Pro. Fancy!" };
  }
}

/** True when the database doesn't have the feed yet (supabase/feed.sql not run). */
export class FeedNotSetUp extends Error {}

export async function fetchFeed(): Promise<PlayerEvent[]> {
  const { data, error } = await supabase.rpc("feed", { p_limit: 60 });
  if (error) {
    if (error.code === "PGRST202" || error.message.includes("Could not find the function")) {
      throw new FeedNotSetUp("The Feed isn't set up in the database yet. Run supabase/feed.sql in Supabase.");
    }
    throw new Error(error.message);
  }
  return (data ?? []) as PlayerEvent[];
}

/**
 * Posts a milestone for the signed-in player and says whether it worked.
 * Failures only log a warning: the feed is a bonus, never a blocker.
 */
export async function postFeedEvent(token: string, kind: FeedKind, value = 0): Promise<boolean> {
  const { error } = await supabase.rpc("post_feed_event", {
    p_token: token,
    p_kind: kind,
    p_value: value,
  });
  if (error) console.warn("Feed:", error.message);
  return !error;
}

// Milestones already announced from this browser, so each one posts once.
const postedKey = (username: string) => `wotd-feed-posted:${username}`;

export function readPosted(username: string): Set<string> | null {
  try {
    const raw = localStorage.getItem(postedKey(username));
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return new Set();
  }
}

export function writePosted(username: string, posted: Set<string>) {
  try {
    localStorage.setItem(postedKey(username), JSON.stringify([...posted]));
  } catch {}
}
