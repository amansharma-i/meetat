export type LanguageOption = {
  code: string;
  label: string;
  /** BCP-47 speech recognition tag; "auto" resolves to navigator.language at runtime. */
  nativeLabel?: string;
};

export const TRANSCRIPT_LANGUAGES: LanguageOption[] = [
  { code: "auto", label: "Auto (Browser default)" },
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "en-IN", label: "English (India)" },
  { code: "hi-IN", label: "Hindi", nativeLabel: "हिन्दी" },
  { code: "es-ES", label: "Spanish", nativeLabel: "Español" },
  { code: "fr-FR", label: "French", nativeLabel: "Français" },
  { code: "de-DE", label: "German", nativeLabel: "Deutsch" },
  { code: "pt-BR", label: "Portuguese (BR)", nativeLabel: "Português" },
  { code: "ar-SA", label: "Arabic", nativeLabel: "العربية" },
  { code: "zh-CN", label: "Chinese (Simplified)", nativeLabel: "简体中文" },
  { code: "ja-JP", label: "Japanese", nativeLabel: "日本語" },
  { code: "ko-KR", label: "Korean", nativeLabel: "한국어" },
  { code: "ru-RU", label: "Russian", nativeLabel: "Русский" },
  { code: "it-IT", label: "Italian", nativeLabel: "Italiano" },
  { code: "nl-NL", label: "Dutch", nativeLabel: "Nederlands" },
  { code: "tr-TR", label: "Turkish", nativeLabel: "Türkçe" },
  { code: "ta-IN", label: "Tamil", nativeLabel: "தமிழ்" },
  { code: "te-IN", label: "Telugu", nativeLabel: "తెలుగు" },
  { code: "bn-IN", label: "Bengali", nativeLabel: "বাংলা" },
  { code: "mr-IN", label: "Marathi", nativeLabel: "मराठी" },
  { code: "gu-IN", label: "Gujarati", nativeLabel: "ગુજરાતી" },
  { code: "pa-IN", label: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ" },
  { code: "kn-IN", label: "Kannada", nativeLabel: "ಕನ್ನಡ" },
  { code: "ml-IN", label: "Malayalam", nativeLabel: "മലയാളം" },
  { code: "ur-PK", label: "Urdu", nativeLabel: "اردو" },
  { code: "id-ID", label: "Indonesian", nativeLabel: "Bahasa Indonesia" },
  { code: "vi-VN", label: "Vietnamese", nativeLabel: "Tiếng Việt" },
  { code: "th-TH", label: "Thai", nativeLabel: "ไทย" },
  { code: "pl-PL", label: "Polish", nativeLabel: "Polski" },
  { code: "uk-UA", label: "Ukrainian", nativeLabel: "Українська" },
];

export const SUMMARY_LANGUAGES: LanguageOption[] = [
  { code: "auto", label: "Same as transcript" },
  ...TRANSCRIPT_LANGUAGES.filter((l) => l.code !== "auto"),
];

export function resolveSpeechLang(code: string): string {
  if (code && code !== "auto") return code;
  if (typeof navigator !== "undefined" && navigator.language) {
    return navigator.language;
  }
  return "en-US";
}

export function getLanguageName(code: string): string {
  if (!code || code === "auto") return "the same language as the transcript";
  const match = TRANSCRIPT_LANGUAGES.find(
    (l) => l.code.toLowerCase() === code.toLowerCase()
  );
  return match ? match.label : code;
}
