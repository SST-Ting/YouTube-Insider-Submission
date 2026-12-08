import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { appConfig } from '@/core/config/app-config';
let storedLocale: string | null = null;
try {
    storedLocale = localStorage.getItem(`${appConfig.projectId}:locale`);
}
catch { }
const locale = storedLocale === 'zh-Hant' || storedLocale === 'en'
    ? storedLocale
    : appConfig.defaultLocale;
void i18n.use(initReactI18next).init({
    resources: {},
    lng: locale,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
});
export default i18n;
