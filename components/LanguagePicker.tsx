"use client";

import { useState, useSyncExternalStore } from "react";
import { ENGLISH, FREE_LANGUAGES, PRO_LANGUAGES, findLanguage, type Language } from "@/lib/languages";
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
  const morePicked = !!value.pro;

  return (
    <fieldset>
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
        {pro ? (
          <label className="relative">
            <span className="sr-only">More languages</span>
            <select
              value={morePicked ? value.code : ""}
              onChange={(e) => {
                const l = findLanguage(e.target.value);
                if (l) onChange(l);
              }}
              className={`${pill(morePicked)} cursor-pointer appearance-none pr-7 outline-none`}
            >
              <option value="" disabled>
                More 🌍
              </option>
              {PRO_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="text-ink">
                  {l.native} · {l.name}
                </option>
              ))}
            </select>
            <svg
              viewBox="0 0 24 24"
              aria-hidden
              className={`pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 ${morePicked ? "text-white" : "text-stone-400"}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </label>
        ) : (
          <button
            type="button"
            onClick={() => setShowPro(true)}
            title="More languages with Pro"
            className="flex items-center gap-1 rounded-xl px-3 py-1.5 text-sm font-extrabold text-amber-600 transition hover:bg-amber-50"
          >
            <span aria-hidden>👑</span> +{PRO_LANGUAGES.length}
          </button>
        )}
      </div>
      {showPro && <ProDialog onClose={() => setShowPro(false)} />}
    </fieldset>
  );
}
