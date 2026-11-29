"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ENGLISH,
  FREE_LANGUAGES,
  LANGUAGES,
  PRO_LANGUAGES,
  findLanguage,
  type Language,
} from "@/lib/languages";
import { useAccount } from "@/components/Account";
import { ProDialog } from "@/components/GetPro";
import { usePro } from "@/lib/pro";

const STORAGE_KEY = "wotd-language";

const listeners = new Set<() => void>();
let memory: string | null = null; // fallback when localStorage is unavailable

function readCode(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? memory;
  } catch {
    return memory;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** The chosen language, remembered in this browser. Pro languages need Pro. */
export function useLanguage(): [Language, (l: Language) => void] {
  const { account } = useAccount();
  const pro = usePro(account.username);
  const code = useSyncExternalStore(subscribe, readCode, () => null);
  const found = findLanguage(code);
  const lang = found && (!found.pro || pro) ? found : ENGLISH;

  function choose(l: Language) {
    memory = l.code;
    try {
      localStorage.setItem(STORAGE_KEY, l.code);
    } catch {}
    listeners.forEach((cb) => cb());
  }

  return [lang, choose];
}

const pill = (active: boolean) =>
  `rounded-xl px-3 py-1.5 text-sm font-extrabold transition ${
    active
      ? "bg-orange-500 text-white shadow-[0_3px_0_0_var(--color-orange-700)]"
      : "text-stone-500 hover:bg-stone-100 hover:text-ink"
  }`;

// Other names people might type for a language.
const ALIASES: Record<string, string[]> = {
  "zh-CN": ["chinese", "putonghua"],
  id: ["bahasa"],
  nl: ["flemish"],
  he: ["ivrit"],
  pt: ["brazilian"],
};

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Languages whose English name, own name, code or alias matches the search, best first. */
function searchLanguages(query: string): Language[] {
  const q = fold(query);
  if (!q) return PRO_LANGUAGES;
  return LANGUAGES.map((l) => {
    const names = [l.name, l.native, l.code, ...(ALIASES[l.code] ?? [])].map(fold);
    const rank = names.some((n) => n.startsWith(q)) ? 0 : names.some((n) => n.includes(q)) ? 1 : -1;
    return { l, rank };
  })
    .filter((h) => h.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((h) => h.l);
}

export default function LanguagePicker({
  value,
  onChange,
}: {
  value: Language;
  onChange: (l: Language) => void;
}) {
  const { account } = useAccount();
  const pro = usePro(account.username);
  const [showPro, setShowPro] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLFieldSetElement>(null);

  // Close the search on a click outside it.
  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  return (
    <fieldset ref={box} className="relative">
      <legend className="sr-only">Language</legend>
      <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-white p-1 ring-2 ring-stone-200 shadow-[0_4px_0_0_var(--color-stone-200)]">
        {FREE_LANGUAGES.map((l) => (
          <button
            key={l.code}
            type="button"
            onClick={() => onChange(l)}
            aria-pressed={l.code === value.code}
            title={l.name}
            lang={l.code}
            className={pill(l.code === value.code)}
          >
            {l.native}
          </button>
        ))}
        <MoreButton
          pro={pro}
          open={open}
          picked={value.pro ? value : null}
          onClick={() => (pro ? setOpen((o) => !o) : setShowPro(true))}
        />
      </div>
      {open && (
        <LanguageSearch
          value={value}
          onPick={(l) => {
            onChange(l);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
      {showPro && <ProDialog onClose={() => setShowPro(false)} />}
    </fieldset>
  );
}

/** A shiny "More" button: opens the language search with Pro, or the Pro offer without. */
function MoreButton({
  pro,
  open,
  picked,
  onClick,
}: {
  pro: boolean;
  open: boolean;
  picked: Language | null;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={pro ? open : undefined}
      aria-haspopup={pro ? "dialog" : undefined}
      title={pro ? "Search all languages" : `${PRO_LANGUAGES.length} more languages with Pro`}
      className={`xp-shine group inline-flex items-center gap-1.5 rounded-xl py-1 ps-1 pe-2.5 text-sm font-extrabold text-white transition [text-shadow:0_1px_0_rgb(0_0_0/0.18)] hover:brightness-110 ${
        pro
          ? "bg-linear-to-br from-sky-400 via-indigo-500 to-fuchsia-500 shadow-[0_3px_0_0_var(--color-indigo-800)]"
          : "bg-linear-to-br from-amber-300 via-orange-400 to-pink-500 shadow-[0_3px_0_0_var(--color-pink-700)]"
      } ${picked || open ? "ring-2 ring-indigo-300" : ""}`}
    >
      <span
        aria-hidden
        className="grid size-7 place-items-center rounded-lg bg-white/25 text-base transition-transform group-hover:scale-110 group-hover:rotate-12"
      >
        {pro ? "🌍" : "👑"}
      </span>
      <span lang={picked?.code} className="max-w-28 truncate">
        {picked ? picked.native : "More"}
      </span>
      {pro ? (
        <svg
          viewBox="0 0 24 24"
          aria-hidden
          className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      ) : (
        <span className="rounded-md bg-white/25 px-1.5 text-[0.7rem] leading-5">
          +{PRO_LANGUAGES.length}
        </span>
      )}
    </button>
  );
}

/** Pop-over to search every language; says so kindly when one isn't available yet. */
function LanguageSearch({
  value,
  onPick,
  onClose,
}: {
  value: Language;
  onPick: (l: Language) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const results = searchLanguages(query);
  const typed = query.trim();

  return (
    <div
      role="dialog"
      aria-label="Search languages"
      // Phones: a sheet above the tab bar. Wider screens: drops down under the picker.
      className="animate-rise fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 overflow-hidden rounded-2xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:bottom-auto sm:mt-3 sm:w-80 bg-white ring-2 ring-stone-200 shadow-[0_5px_0_0_var(--color-stone-200),0_24px_40px_-20px_rgb(0_0_0/0.35)] sm:right-0 sm:left-auto"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="border-b-2 border-stone-100 p-2">
        <label className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 ring-2 ring-stone-200 focus-within:bg-white focus-within:ring-orange-400">
          <svg
            viewBox="0 0 24 24"
            aria-hidden
            className="size-4 shrink-0 text-stone-400"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.5-3.5" />
          </svg>
          <span className="sr-only">Search for a language</span>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results[0]) {
                e.preventDefault();
                onPick(results[0]);
              }
            }}
            placeholder="Search for your language…"
            className="w-full bg-transparent py-2.5 text-sm font-semibold text-ink outline-none placeholder:font-medium placeholder:text-stone-400"
          />
        </label>
      </div>

      {results.length ? (
        <ul className="max-h-72 overflow-y-auto p-1.5">
          {results.map((l) => {
            const active = l.code === value.code;
            return (
              <li key={l.code}>
                <button
                  type="button"
                  onClick={() => onPick(l)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${
                    active ? "bg-orange-100 text-orange-700" : "hover:bg-stone-100"
                  }`}
                >
                  <span lang={l.code} dir={l.rtl ? "rtl" : undefined} className="font-bold text-ink">
                    {l.native}
                  </span>
                  <span className="flex-1 text-sm text-stone-500">{l.name}</span>
                  {active && <span aria-hidden>✓</span>}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="p-5 text-center" aria-live="polite">
          <p className="text-3xl" aria-hidden>
            🛠️
          </p>
          <p className="mt-2 font-serif text-lg font-semibold text-ink">
            We haven&rsquo;t added {typed ? <>&ldquo;{typed}&rdquo;</> : "that language"} yet!
          </p>
          <p className="mt-1 text-sm text-stone-600">
            New languages are on the way. Keep an eye on our update feed to see when yours lands.
          </p>
          <Link href="/feed" onClick={onClose} className="btn-secondary mt-4 px-4 py-2 text-sm">
            📣 See the update feed
          </Link>
        </div>
      )}
    </div>
  );
}
