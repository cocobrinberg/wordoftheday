/** Pro codes, compared ignoring case and spaces. PRO_CODES (comma-separated) overrides the default. */
const CODES = (process.env.PRO_CODES ?? "WORDTODAY26")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter(Boolean);

/** POST /api/redeem { code } → { ok: true } when the code unlocks Pro. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.replace(/\s+/g, "").toUpperCase() : "";
  if (!code || code.length > 64) {
    return Response.json({ ok: false, error: "Enter a code" }, { status: 400 });
  }
  if (!CODES.includes(code)) {
    return Response.json({ ok: false, error: "That code isn't valid" }, { status: 400 });
  }
  return Response.json({ ok: true });
}
