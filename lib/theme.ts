/**
 * Builds a whole color scheme from the one background color a user picks.
 *
 * Components use Tailwind's `stone` scale for text and borders and the `amber`
 * scale for accents. Tailwind reads those from CSS variables, so overriding
 * the variables re-themes every page at once:
 *  - stone becomes a neutral gently tinted toward the chosen hue,
 *  - amber becomes a full accent scale in a deeper shade of that hue,
 *  - --ink (headings, primary buttons) becomes a near-black of that hue.
 *  - the orange and yellow "game" colors (streak flames, XP, stars) follow the
 *    accent hue too, unless the pick is already warm (butter, peach).
 * Neutral picks (white, sand) keep the default warm-amber look.
 *
 * Adult accounts get a calmer, professional palette instead: the accent and
 * game colors become a fixed deep navy and soft slate whatever the background,
 * and the neutrals stay a cool gray.
 */

export type Audience = "kid" | "adult";

type Oklch = { l: number; c: number; h: number };

function hexToOklch(hex: string): Oklch {
  const n = parseInt(hex.replace("#", ""), 16);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const r = lin((n >> 16) & 255);
  const g = lin((n >> 8) & 255);
  const b = lin(n & 255);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

const css = (l: number, c: number, h: number) =>
  `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`;

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
// Lightness and chroma per step, modelled on Tailwind's own scales.
const NEUTRAL_L = [0.985, 0.97, 0.923, 0.869, 0.709, 0.553, 0.444, 0.374, 0.268, 0.216, 0.147];
const ACCENT_L = [0.982, 0.955, 0.91, 0.855, 0.78, 0.7, 0.6, 0.5, 0.43, 0.37, 0.26];
const ACCENT_C = [0.02, 0.05, 0.095, 0.13, 0.15, 0.16, 0.155, 0.14, 0.12, 0.1, 0.07];
// Brighter, punchier scales for the game colors, modelled on Tailwind's orange and yellow.
const GAME_L = [0.98, 0.954, 0.901, 0.837, 0.75, 0.68, 0.6, 0.52, 0.45, 0.4, 0.27];
const GAME_C = [0.016, 0.04, 0.08, 0.13, 0.18, 0.2, 0.2, 0.17, 0.14, 0.11, 0.08];
const GLOW_L = [0.987, 0.973, 0.945, 0.905, 0.852, 0.795, 0.681, 0.554, 0.476, 0.421, 0.286];
const GLOW_C = [0.026, 0.06, 0.1, 0.14, 0.16, 0.16, 0.14, 0.12, 0.1, 0.08, 0.06];
// Adult palette: a darker, quieter navy for buttons and banners, near-gray slate for highlights.
const PRO_HUE = 262;
const PRO_L = [0.975, 0.935, 0.87, 0.78, 0.6, 0.47, 0.41, 0.35, 0.3, 0.26, 0.19];
const PRO_C = [0.012, 0.03, 0.055, 0.085, 0.13, 0.135, 0.12, 0.1, 0.085, 0.07, 0.05];
const SLATE_L = [0.985, 0.965, 0.93, 0.88, 0.78, 0.68, 0.56, 0.47, 0.4, 0.34, 0.24];
const SLATE_C = [0.006, 0.012, 0.02, 0.03, 0.04, 0.045, 0.04, 0.035, 0.03, 0.025, 0.02];

export const THEME_VARS = [
  "--page-bg",
  "--ink",
  "--accent",
  "--accent-soft",
  ...STEPS.flatMap((s) => [
    `--color-stone-${s}`,
    `--color-amber-${s}`,
    `--color-orange-${s}`,
    `--color-yellow-${s}`,
  ]),
];

/** CSS variables for a background color; null values fall back to the stylesheet. */
export function themeFor(hex: string, audience: Audience = "kid"): Record<string, string | null> {
  const vars: Record<string, string | null> = Object.fromEntries(THEME_VARS.map((v) => [v, null]));
  const bg = hexToOklch(hex);

  // Too dark to read text on: use a pale wash of that color for the page instead.
  vars["--page-bg"] = bg.l < 0.82 ? css(0.965, Math.min(bg.c, 0.035), bg.h) : hex;

  if (audience === "adult") {
    // A faint tint of the background in the grays; the accents are fixed.
    const neutral = bg.c < 0.012;
    const h = neutral ? PRO_HUE : bg.h;
    const tint = neutral ? 0.008 : Math.min(0.012, bg.c * 0.4);
    STEPS.forEach((step, i) => {
      vars[`--color-stone-${step}`] = css(NEUTRAL_L[i], tint * (i < 2 ? 0.6 : 1), h);
      vars[`--color-amber-${step}`] = css(PRO_L[i], PRO_C[i] * 0.8, PRO_HUE);
      vars[`--color-orange-${step}`] = css(PRO_L[i], PRO_C[i], PRO_HUE);
      vars[`--color-yellow-${step}`] = css(SLATE_L[i], SLATE_C[i], PRO_HUE - 10);
    });
    vars["--ink"] = css(0.21, 0.025, PRO_HUE);
    vars["--accent"] = css(PRO_L[6], PRO_C[6], PRO_HUE);
    vars["--accent-soft"] = css(PRO_L[1], PRO_C[1], PRO_HUE);
    return vars;
  }

  // White, gray and other near-neutral picks keep the default palette.
  if (bg.c < 0.012) return vars;

  const h = bg.h;
  // Pale yellows make muddy olive accents; nudge them toward a golden amber.
  const accentH = h > 85 && h < 115 ? 70 : h;
  const tint = Math.min(0.018, bg.c * 0.6);

  STEPS.forEach((step, i) => {
    vars[`--color-stone-${step}`] = css(NEUTRAL_L[i], tint * (i < 2 ? 0.6 : 1), h);
    vars[`--color-amber-${step}`] = css(ACCENT_L[i], ACCENT_C[i], accentH);
  });
  // Warm picks already match the default orange/yellow; others get their own.
  const warm = h >= 40 && h <= 115;
  if (!warm) {
    STEPS.forEach((step, i) => {
      vars[`--color-orange-${step}`] = css(GAME_L[i], GAME_C[i], accentH);
      vars[`--color-yellow-${step}`] = css(GLOW_L[i], GLOW_C[i], (accentH + 25) % 360);
    });
  }
  vars["--ink"] = css(0.22, 0.035, h);
  vars["--accent"] = css(ACCENT_L[7], ACCENT_C[7], accentH);
  vars["--accent-soft"] = css(ACCENT_L[1], ACCENT_C[1], accentH);
  return vars;
}

/** Apply a background color's scheme, and the kid or adult look, to the whole page. */
export function applyTheme(hex: string, audience: Audience = "kid") {
  const root = document.documentElement;
  root.dataset.audience = audience;
  const style = root.style;
  for (const [name, value] of Object.entries(themeFor(hex, audience))) {
    if (value) style.setProperty(name, value);
    else style.removeProperty(name);
  }
}
