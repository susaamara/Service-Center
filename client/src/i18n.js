import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from './locales/en.json';
import si from './locales/si.json';
import ta from './locales/ta.json';
import singlish from './locales/singlish.json';

// Initialize i18next
i18n
    .use(LanguageDetector) // Detect user language
    .use(initReactI18next) // Pass i18n instance to react-i18next
    .init({
        resources: {
            en: { translation: en },
            si: { translation: si },
            ta: { translation: ta },
            singlish: { translation: singlish }
        },
        fallbackLng: 'en', // Fallback language if translation is missing
        lng: localStorage.getItem('language') || 'en', // Get saved language or default to English

        interpolation: {
            escapeValue: false // React already escapes values
        },

        detection: {
            // Order of language detection
            order: ['localStorage', 'navigator'],
            caches: ['localStorage']
        },

        react: {
            useSuspense: false // Disable suspense for now
        }
    });

// Save language preference when it changes
i18n.on('languageChanged', (lng) => {
    localStorage.setItem('language', lng);
});

export default i18n;
