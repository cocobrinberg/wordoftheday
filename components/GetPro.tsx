"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useAccount } from "@/components/Account";
import { Heart } from "@/components/Lesson";
import { LANGUAGES } from "@/lib/languages";
import { redeemPro, usePro } from "@/lib/pro";
import { postFeedEvent } from "@/lib/feed";

/** The gold "PRO" tag shown once Pro is unlocked. */
export function ProBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-xl bg-linear-to-br from-amber-300 to-amber-500 px-2.5 py-1 text-xs font-extrabold tracking-[0.12em] text-amber-950 uppercase shadow-[0_3px_0_0_var(--color-amber-600)] ${className}`}
    >
      <span aria-hidden>👑</span> Pro
    </span>
  );
}

/** "Get Pro" button that opens the redeem dialog, or the Pro badge once unlocked. */
export default function GetPro({ className = "" }: { className?: string }) {
  const { account } = useAccount();
  const pro = usePro(account.username);
  const [open, setOpen] = useState(false);

  if (pro) return <ProBadge className={className} />;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`btn bg-linear-to-br from-amber-300 to-amber-500 px-4 py-2 text-sm font-extrabold text-amber-950 shadow-[0_4px_0_0_var(--color-amber-600)] hover:from-amber-200 hover:to-amber-400 active:translate-y-1 active:shadow-none ${className}`}
      >
        <span aria-hidden>👑</span> Get Pro
      </button>
      {open && <ProDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Explains Pro and takes a code to unlock it. */
export function ProDialog({ onClose }: { onClose: () => void }) {
  const { account, token } = useAccount();
  const pro = usePro(account.username);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await redeemPro(account.username, code);
      postFeedEvent(token, "pro");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 grid place-items-end bg-stone-900/40 p-4 sm:place-items-center"
      role="dialog"
      aria-modal
      aria-labelledby="pro-title"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="card animate-rise relative w-full max-w-sm p-6 text-center">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 grid size-9 place-items-center rounded-xl text-stone-400 transition hover:bg-stone-900/5 hover:text-stone-600"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>

        {pro ? (
          <>
            <p className="animate-pop text-6xl" aria-hidden>
              👑
            </p>
            <h3 id="pro-title" className="mt-3 font-serif text-3xl font-bold text-amber-500">
              You&rsquo;re Pro!
            </h3>
            <p className="mt-2 font-semibold text-stone-500">
              No more hearts in courses, and all {LANGUAGES.length} languages are unlocked.
            </p>
            <button type="button" onClick={onClose} autoFocus className="btn-go mt-6 w-full py-3">
              Let&rsquo;s go
            </button>
          </>
        ) : (
          <>
            <p className="text-6xl" aria-hidden>
              👑
            </p>
            <h3 id="pro-title" className="mt-3 font-serif text-3xl font-bold text-ink">
              Word of the Day Pro
            </h3>
            <ul className="mt-5 flex flex-col gap-2 text-left">
              <li className="flex items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 font-bold text-rose-700">
                <span className="relative shrink-0">
                  <Heart className="size-7" />
                  <span className="absolute inset-x-[-3px] top-1/2 h-[3px] -rotate-45 rounded-full bg-rose-700" aria-hidden />
                </span>
                No hearts in courses: keep going after mistakes
              </li>
              <li className="flex items-center gap-3 rounded-2xl bg-sky-50 px-4 py-3 font-bold text-sky-700">
                <span className="shrink-0 text-2xl" aria-hidden>
                  🌍
                </span>
                {LANGUAGES.length} languages, from French to Japanese
              </li>
            </ul>
            <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
              <label htmlFor="pro-code" className="text-left text-sm font-extrabold text-stone-500">
                Have a code?
              </label>
              <input
                id="pro-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter your code"
                autoFocus
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="input text-center font-extrabold tracking-[0.14em] uppercase"
              />
              {error && <p className="alert-error">{error}</p>}
              <button type="submit" disabled={busy || !code.trim()} className="btn-primary py-3 disabled:opacity-50">
                {busy ? "Checking…" : "Redeem"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
