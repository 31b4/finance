import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { en, type Messages } from '../i18n/en'
import { zhCN } from '../i18n/zh-CN'

export type Language = 'en' | 'zh-CN'

export const LANGUAGE_STORAGE_KEY = 'finance_language'

export const LANGUAGES: ReadonlyArray<{ id: Language; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'zh-CN', label: '简体中文' },
]

const DICTIONARIES: Record<Language, Messages> = {
  en,
  'zh-CN': zhCN,
}

function readStoredLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY)
    return LANGUAGES.some(item => item.id === saved) ? (saved as Language) : 'en'
  } catch {
    return 'en'
  }
}

interface LanguageContextType {
  language: Language
  setLanguage: (language: Language) => void
  messages: Messages
}

// Default to English so isolated tests without LanguageProvider stay stable.
const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  messages: en,
})

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(readStoredLanguage)

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const setLanguage = (next: Language) => {
    setLanguageState(next)
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next)
    } catch {
      // Keep the in-memory selection active if browser storage is unavailable.
    }
  }

  return (
    <LanguageContext.Provider value={{ language, setLanguage, messages: DICTIONARIES[language] }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  return useContext(LanguageContext)
}
