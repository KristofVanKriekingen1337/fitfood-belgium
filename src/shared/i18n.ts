import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en";
import nl from "./locales/nl";

export type Language = "en" | "nl";
const languageKey = "fitfood-language";

function storedLanguage(): Language {
  try {
    return localStorage.getItem(languageKey) === "nl" ? "nl" : "en";
  } catch {
    return "en";
  }
}

export const i18n = i18next.createInstance();
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, nl: { translation: nl } },
  lng: storedLanguage(),
  fallbackLng: "en",
  initAsync: false,
  interpolation: { escapeValue: false },
});

export function languageFor(code?: string): Language {
  return code?.startsWith("nl") ? "nl" : "en";
}

function syncDocument(language: string) {
  document.documentElement.lang = languageFor(language);
}

i18n.on("languageChanged", syncDocument);
syncDocument(i18n.language);

export function setLanguage(language: Language) {
  void i18n.changeLanguage(language);
  try {
    localStorage.setItem(languageKey, language);
  } catch {
    // The current selection still applies when storage is disabled.
  }
}
