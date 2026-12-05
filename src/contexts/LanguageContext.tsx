import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LanguageContext } from './language-context';
import {
  EN_TRANSLATIONS,
  TRANSLATIONS,
  getLanguageMeta,
  isValidLanguageCode,
  type LanguageCode,
  type TranslationKey,
} from '../i18n/translations';

const STORAGE_KEY = 'benefitbridge_lang';

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LanguageCode>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (isValidLanguageCode(stored)) {
        return stored;
      }
    } catch (err) {
      console.warn('Error reading language from localStorage', err);
    }
    return 'en';
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (err) {
      console.warn('Error saving language to localStorage', err);
    }
  }, [lang]);

  const setLang = useCallback((nextLang: LanguageCode) => {
    if (isValidLanguageCode(nextLang)) {
      setLangState(nextLang);
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey | (string & {}), fallback?: string): string => {
      const activeDict = TRANSLATIONS[lang] as Record<string, string | undefined>;
      const enDict = EN_TRANSLATIONS as Record<string, string | undefined>;
      return activeDict?.[key] ?? enDict[key] ?? fallback ?? key;
    },
    [lang],
  );

  const languageMeta = useMemo(() => getLanguageMeta(lang), [lang]);

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      languageMeta,
    }),
    [lang, setLang, t, languageMeta],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
