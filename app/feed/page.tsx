"use client";

import { useEffect, useState } from "react";
import { useAccount } from "@/components/Account";
import { Avatar } from "@/components/Follows";
import { Loading } from "@/components/Status";
import {
  UPDATES,
  FeedNotSetUp,
  fetchFeed,
  shoutOut,
  type AppUpdate,
  type PlayerEvent,
} from "@/lib/feed";

type Filter = "all" | "players" | "updates";

type Item =
  | { type: "player"; at: number; event: PlayerEvent }
  | { type: "update"; at: number; update: AppUpdate };

// Updates are dated by day; show them at noon New York time.
const updateTime = (day: string) => new Date(`${day}T12:00:00-05:00`).getTime();

function ago(at: number, now: number) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function FeedPage() {
  const { account } = useAccount();
  const [events, setEvents] = useState<PlayerEvent[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchFeed()
        .then((e) => {
          if (!alive) return;
          setEvents(e);
          setNote(null);
          setNow(Date.now());
        })
        .catch((e: Error) => {
          if (!alive) return;
          setEvents([]);
          setNote(e instanceof FeedNotSetUp ? e.message : `Couldn't load shout-outs: ${e.message}`);
        });
    load();
    // Pick up new shout-outs while the page is open.
    const id = setInterval(load, 30_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const items: Item[] = [
    ...(filter !== "updates"
      ? (events ?? []).map((event) => ({
          type: "player" as const,
          at: new Date(event.created_at).getTime(),
          event,
        }))
      : []),
    ...(filter !== "players"
      ? UPDATES.map((update) => ({ type: "update" as const, at: updateTime(update.day), update }))
      : []),
  ].sort((a, b) => b.at - a.at);

  return (
    <section className="animate-rise mx-auto max-w-xl">
      <p className="eyebrow text-accent">What&rsquo;s happening</p>
      <h1 className="page-title mt-1">Feed</h1>
      <p className="mt-2 text-stone-600">
        Cheer on other players&rsquo; wins and see what&rsquo;s new in the app.
      </p>

      <div
        role="tablist"
        aria-label="Show"
        className="mt-6 inline-flex gap-1 rounded-2xl bg-white p-1 ring-2 ring-stone-200"
      >
        {(
          [
            ["all", "Everything"],
            ["players", "🎉 Shout-outs"],
            ["updates", "📣 Updates"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            onClick={() => setFilter(value)}
            className={`rounded-xl px-3 py-1.5 text-sm font-extrabold transition ${
              filter === value
                ? "bg-orange-500 text-white"
                : "text-stone-500 hover:bg-stone-100 hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {note && filter !== "updates" && <p className="alert-note mt-6">{note}</p>}

      {events === null && filter !== "updates" ? (
        <div className="card mt-6">
          <Loading />
        </div>
      ) : items.length === 0 ? (
        <div className="card mt-6 p-8 text-center">
          <p className="text-4xl" aria-hidden>
            🌱
          </p>
          <p className="mt-3 font-serif text-xl font-semibold">No shout-outs yet</p>
          <p className="mt-1 text-sm text-stone-600">
            Keep a streak going or win a battle and you could be first!
          </p>
        </div>
      ) : (
        <ol className="mt-6 space-y-3">
          {items.map((item) =>
            item.type === "player" ? (
              <PlayerCard
                key={`p${item.event.id}`}
                event={item.event}
                mine={item.event.username === account.username}
                when={ago(item.at, now)}
              />
            ) : (
              <UpdateCard key={`u${item.update.day}${item.update.title}`} update={item.update} when={ago(item.at, now)} />
            ),
          )}
        </ol>
      )}
    </section>
  );
}

function PlayerCard({ event, mine, when }: { event: PlayerEvent; mine: boolean; when: string }) {
  const { emoji, text } = shoutOut(event);
  return (
    <li
      className={`card flex items-center gap-4 p-4 ${mine ? "bg-orange-50 ring-orange-200" : ""}`}
    >
      <span className="relative shrink-0">
        <Avatar name={event.username} size="size-11 text-xl" />
        <span
          aria-hidden
          className="absolute -right-2 -bottom-2 grid size-7 place-items-center rounded-full bg-white text-base ring-2 ring-stone-200"
        >
          {emoji}
        </span>
      </span>
      <p className="min-w-0 flex-1 leading-snug text-stone-700">
        <strong className="font-extrabold text-ink">{mine ? "You" : event.username}</strong>{" "}
        {mine && event.kind === "joined" ? "joined Word of the Day. Welcome!" : text}
      </p>
      <time className="shrink-0 text-xs font-bold text-stone-400">{when}</time>
    </li>
  );
}

function UpdateCard({ update, when }: { update: AppUpdate; when: string }) {
  return (
    <li className="card overflow-hidden">
      <div className="flex gap-4 p-4">
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-yellow-100 text-2xl ring-2 ring-yellow-200"
        >
          {update.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline justify-between gap-3">
            <span className="chip bg-orange-100 px-2 py-0.5 text-[0.65rem] text-orange-700 uppercase">
              App update
            </span>
            <time className="shrink-0 text-xs font-bold text-stone-400">{when}</time>
          </p>
          <p className="mt-1.5 font-serif text-lg font-semibold text-ink">{update.title}</p>
          <p className="mt-0.5 text-sm text-stone-600">{update.body}</p>
        </div>
      </div>
    </li>
  );
}
