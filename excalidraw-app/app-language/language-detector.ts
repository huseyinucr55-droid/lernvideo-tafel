import { defaultLang, languages } from "@excalidraw/excalidraw";
import LanguageDetector from "i18next-browser-languagedetector";

export const languageDetector = new LanguageDetector();

languageDetector.init({
  languageUtils: {},
});

export const getPreferredLanguage = () => {
  // Lernvideo-Tafel: Deutsch als Standard, solange niemand im Menü eine andere Sprache gewählt hat
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem("i18nextLng");
  } catch {}
  if (!stored) {
    return languages.find((lang) => lang.code === "de-DE")?.code || defaultLang.code;
  }
  const detectedLanguages = languageDetector.detect();

  const detectedLanguage = Array.isArray(detectedLanguages)
    ? detectedLanguages[0]
    : detectedLanguages;

  const initialLanguage =
    (detectedLanguage
      ? // region code may not be defined if user uses generic preferred language
        // (e.g. chinese vs instead of chinese-simplified)
        languages.find((lang) => lang.code.startsWith(detectedLanguage))?.code
      : null) || defaultLang.code;

  return initialLanguage;
};
