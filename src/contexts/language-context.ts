import { createContext } from 'react';
import type { LanguageCode, LanguageMeta, TranslationKey } from '../i18n/translations';

export interface LanguageContextType {
  lang: LanguageCode;
  setLang: (lang: LanguageCode) => void;
  t: (key: TranslationKey | (string & {}), fallback?: string) => string;
  languageMeta: LanguageMeta;
}

export const LanguageContext = createContext<LanguageContextType | undefined>(undefined);
