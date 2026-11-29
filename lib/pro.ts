"use client";

import { useSyncExternalStore } from "react";

/**
 * Word of the Day Pro: no hearts in course lessons and 20 languages.
 * Unlocked by redeeming a code (checked by /api/redeem) and remembered per
 * account in this browser, like course progress.
 */
const key = (username: string) => `wotd-pro:${username}`;

const listeners = new Set<() => void>();
const memory = new Set<string>(); // fallback when localStorage is unavailable

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function read(username: string): boolean {
  try {
    return localStorage.getItem(key(username)) === "1" || memory.has(username);
  } catch {
    return memory.has(username);
  }
}

export function usePro(username: string): boolean {
  return useSyncExternalStore(subscribe, () => read(username), () => false);
}

/** Sends the code to the server; on success the account becomes Pro here. */
export async function redeemPro(username: string, code: string): Promise<void> {
  const res = await fetch("/api/redeem", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !body.ok) throw new Error(body.error || "That code didn't work");
  memory.add(username);
  try {
    localStorage.setItem(key(username), "1");
  } catch {}
  listeners.forEach((cb) => cb());
}
