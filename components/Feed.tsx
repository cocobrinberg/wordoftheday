"use client";

import { useEffect } from "react";
import { useXp, levelFor } from "@/lib/xp";
import { useStreak, shiftDay } from "@/lib/streak";
import { todayInNewYork } from "@/lib/supabase";
import {
  STREAK_MILESTONES,
  WORD_MILESTONES,
  postFeedEvent,
  readPosted,
  writePosted,
  type FeedKind,
} from "@/lib/feed";

type Candidate = { kind: FeedKind; value: number; key: string };

/**
 * Announces the player's milestones on the Feed as they reach them. When
 * several of one kind are new at once (say, the first visit after this
 * shipped), only the biggest is posted so the feed doesn't get flooded.
 */
const inFlight = new Set<string>();

async function announce(token: string, username: string, candidates: Candidate[]) {
  const already = readPosted(username) ?? new Set<string>();
  const fresh = candidates.filter((c) => !already.has(c.key) && !inFlight.has(c.key));
  if (!fresh.length) return;
  const top = new Map<FeedKind, Candidate>();
  for (const c of fresh) if (!top.has(c.kind) || c.value > top.get(c.kind)!.value) top.set(c.kind, c);
  fresh.forEach((c) => inFlight.add(c.key));
  try {
    const results = await Promise.all(
      [...top.values()].map((c) => postFeedEvent(token, c.kind, c.value)),
    );
    // Only remember them once the database took them (e.g. after feed.sql is run).
    if (results.every(Boolean)) {
      const posted = readPosted(username) ?? new Set<string>();
      fresh.forEach((c) => posted.add(c.key));
      writePosted(username, posted);
    }
  } finally {
    fresh.forEach((c) => inFlight.delete(c.key));
  }
}

export function FeedSync({ token, username }: { token: string; username: string }) {
  const xp = useXp();
  const streak = useStreak();

  const right = xp?.right ?? null;
  const level = xp ? levelFor(xp.xp).level : null;
  useEffect(() => {
    if (right === null || level === null) return;
    const candidates: Candidate[] = WORD_MILESTONES.filter((m) => right >= m).map((m) => ({
      kind: "words",
      value: m,
      key: `words:${m}`,
    }));
    for (let l = 2; l <= level; l++) candidates.push({ kind: "level", value: l, key: `level:${l}` });
    announce(token, username, candidates);
  }, [token, username, right, level]);

  const current = streak?.current ?? 0;
  const playedToday = streak?.playedToday ?? false;
  useEffect(() => {
    if (current < STREAK_MILESTONES[0]) return;
    // Keyed by the day the streak began, so a rebuilt streak can be celebrated again.
    const today = todayInNewYork();
    const end = playedToday ? today : shiftDay(today, -1);
    const start = shiftDay(end, -(current - 1));
    const candidates: Candidate[] = STREAK_MILESTONES.filter((m) => current >= m).map((m) => ({
      kind: "streak",
      value: m,
      key: `streak:${m}:${start}`,
    }));
    announce(token, username, candidates);
  }, [token, username, current, playedToday]);

  return null;
}
