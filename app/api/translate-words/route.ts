import { pinyin } from "pinyin-pro";
import { ENGLISH, findLanguage } from "@/lib/languages";
import { translateText } from "@/lib/translate";
import { COURSES } from "@/lib/courses";

export type WordTranslation = {
  word: string;
  part_of_speech: string;
  /** Romanization of the word, for Mandarin only. */
  pinyin?: string;
  /** The definition in the same language, when asked for with `def=1`. */
  definition?: string;
};

/** Course definitions by word and part of speech, so only known definitions get translated. */
const DEFINITIONS = new Map<string, string>();
for (const c of COURSES) {
  for (const w of c.words) DEFINITIONS.set(`${w.word.toLowerCase()}|${w.part_of_speech}`, w.definition);
}

/** Most words asked for at once (a quiz question has four choices). */
const MAX_WORDS = 8;
const WORD = /^[a-z][a-z' -]{0,39}$/i;
const POS = /^[a-z ]{0,20}$/i;

const CJK = /[一-鿿]/;

/**
 * The translation service sometimes adds a part-of-speech tag ("adj. reacio")
 * or romanization ("预测 yùcè"). Strip those so only the word itself is left.
 */
function tidy(text: string, lang: string): string {
  // Crowd entries can list alternatives ("exécrons/abhorrez/…"); keep the first.
  let t = text.split("/")[0].trim().replace(/^(adj|adv|n|v|vt|vi|prep|conj)\.\s*/i, "");
  if (lang.startsWith("zh") && CJK.test(t)) t = t.replace(/[^　-〿一-鿿＀-￯]/g, "");
  return t.trim() || text.trim();
}

/**
 * GET /api/translate-words?lang=zh-CN&w=abhor:verb&w=zest:noun
 * Translates quiz words (and their parts of speech) out of English.
 * With `def=1`, course words also get their definitions translated.
 * Only short dictionary words are accepted and definitions come from the
 * course lists, so this can't be used as a general translation proxy.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const lang = findLanguage(params.get("lang"));
  const withDefs = params.get("def") === "1";
  const items = params.getAll("w").map((s) => {
    const i = s.lastIndexOf(":");
    return i < 0 ? { word: s, pos: "" } : { word: s.slice(0, i), pos: s.slice(i + 1) };
  });
  if (
    !lang ||
    lang.code === ENGLISH.code ||
    !items.length ||
    items.length > MAX_WORDS ||
    !items.every((x) => WORD.test(x.word) && POS.test(x.pos))
  ) {
    return Response.json(
      { error: `Expected a supported language and 1–${MAX_WORDS} words` },
      { status: 400 },
    );
  }

  try {
    const words = await Promise.all(
      items.map(async ({ word, pos }) => {
        const def = withDefs ? DEFINITIONS.get(`${word.toLowerCase()}|${pos}`) : undefined;
        const [w, p, d] = await Promise.all([
          translateText(word, lang.code),
          pos ? translateText(pos, lang.code) : "",
          def ? translateText(def, lang.code) : undefined,
        ]);
        const result: WordTranslation = { word: tidy(w, lang.code), part_of_speech: tidy(p, lang.code) };
        if (d) result.definition = d.trim();
        if (lang.code.startsWith("zh")) result.pinyin = pinyin(result.word);
        return result;
      }),
    );
    return Response.json({ words });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
