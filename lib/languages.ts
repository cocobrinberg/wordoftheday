export type Language = {
  /** Code understood by the translation service (MyMemory). */
  code: string;
  /** English name. */
  name: string;
  /** Name in the language itself. */
  native: string;
  rtl?: boolean;
  /** Not written in the Latin alphabet, so lessons skip typing the word. */
  nonLatin?: boolean;
  /** Only available with Word of the Day Pro. */
  pro?: boolean;
};

export const ENGLISH: Language = { code: "en", name: "English", native: "English" };

/** Languages everyone can use. */
export const FREE_LANGUAGES: Language[] = [
  ENGLISH,
  { code: "zh-CN", name: "Mandarin", native: "中文", nonLatin: true },
  { code: "es", name: "Spanish", native: "Español" },
];

/** Extra languages unlocked by Pro. */
export const PRO_LANGUAGES: Language[] = [
  { code: "fr", name: "French", native: "Français" },
  { code: "de", name: "German", native: "Deutsch" },
  { code: "it", name: "Italian", native: "Italiano" },
  { code: "pt", name: "Portuguese", native: "Português" },
  { code: "ja", name: "Japanese", native: "日本語", nonLatin: true },
  { code: "ko", name: "Korean", native: "한국어", nonLatin: true },
  { code: "ru", name: "Russian", native: "Русский", nonLatin: true },
  { code: "ar", name: "Arabic", native: "العربية", rtl: true, nonLatin: true },
  { code: "hi", name: "Hindi", native: "हिन्दी", nonLatin: true },
  { code: "tr", name: "Turkish", native: "Türkçe" },
  { code: "nl", name: "Dutch", native: "Nederlands" },
  { code: "pl", name: "Polish", native: "Polski" },
  { code: "sv", name: "Swedish", native: "Svenska" },
  { code: "vi", name: "Vietnamese", native: "Tiếng Việt" },
  { code: "el", name: "Greek", native: "Ελληνικά", nonLatin: true },
  { code: "he", name: "Hebrew", native: "עברית", rtl: true, nonLatin: true },
  { code: "id", name: "Indonesian", native: "Bahasa Indonesia" },
].map((l) => ({ ...l, pro: true }));

/** Every language the word of the day can be shown in. */
export const LANGUAGES: Language[] = [...FREE_LANGUAGES, ...PRO_LANGUAGES];

export function findLanguage(code: string | null | undefined): Language | undefined {
  return LANGUAGES.find((l) => l.code === code);
}
