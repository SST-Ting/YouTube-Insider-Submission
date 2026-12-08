import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import i18n from '@/core/i18n/i18n';
import { appConfig, resolveLayoutStyle, resolveTextEngine, supportsLayoutStyles, type LayoutStyle, type TextEngine } from '@/core/config/app-config';
import { themePresets, themeStyle } from './theme-presets';
export type ThemePreference = 'system' | 'light' | 'dark';
export type TextScale = 'small' | 'default' | 'large';
export type Locale = 'en' | 'zh-Hant';
interface Preferences {
    theme: ThemePreference;
    textScale: TextScale;
    locale: Locale;
    themeId: string;
    layoutStyle: LayoutStyle;
    textEngine: TextEngine;
}
interface AppearanceValue extends Preferences {
    setTheme: (theme: ThemePreference) => void;
    setTextScale: (scale: TextScale) => void;
    setLocale: (locale: Locale) => void;
    setThemeId: (id: string) => void;
    setLayoutStyle: (style: LayoutStyle) => void;
    setTextEngine: (engine: TextEngine) => void;
    reset: () => void;
}
export const appearanceKey = () => `${appConfig.projectId}:appearance`;
function readStored(): Partial<Preferences> {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(appearanceKey()) ?? '{}');
        return value && typeof value === 'object' ? value as Partial<Preferences> : {};
    }
    catch {
        return {};
    }
}
export function approvedThemes() {
    const allowed = themePresets.filter(p => appConfig.appearance.approvedThemeIds.includes(p.id));
    return allowed.length ? allowed : [themePresets[0]];
}
function defaults(): Preferences {
    return { theme: appConfig.appearance.defaultMode, locale: appConfig.defaultLocale, textScale: appConfig.appearance.defaultTextScale,
        themeId: approvedThemes().find(p => p.id === appConfig.appearance.defaultThemeId)?.id ?? approvedThemes()[0].id,
        layoutStyle: appConfig.shell.layoutStyle, textEngine: appConfig.textEngine };
}
const noop = () => undefined;
const inactive: AppearanceValue = { theme: 'light', textScale: 'default', locale: appConfig.defaultLocale, themeId: 'blue',
    layoutStyle: 'sidebar', textEngine: 'pretext',
    setTheme: noop, setTextScale: noop, setLocale: noop, setThemeId: noop, setLayoutStyle: noop, setTextEngine: noop, reset: noop };
const AppearanceContext = createContext<AppearanceValue>(inactive);
export function AppearanceProvider({ children }: {
    children: ReactNode;
}) {
    const [preferences, setPreferences] = useState<Preferences>(() => {
        const value = readStored(), fallback = defaults();
        return { theme: ['light', 'dark', 'system'].includes(value.theme ?? '') ? value.theme! : fallback.theme,
            textScale: ['small', 'default', 'large'].includes(value.textScale ?? '') ? value.textScale! : fallback.textScale,
            locale: value.locale === 'en' || value.locale === 'zh-Hant' ? value.locale : fallback.locale,
            themeId: approvedThemes().some(p => p.id === value.themeId) ? value.themeId! : fallback.themeId,
            layoutStyle: value.layoutStyle === 'sidebar' || value.layoutStyle === 'header' ? value.layoutStyle : fallback.layoutStyle,
            textEngine: value.textEngine === 'pretext' || value.textEngine === 'native' ? value.textEngine : fallback.textEngine };
    });
    const { features } = appConfig;
    const theme = features.theme ? preferences.theme : 'light';
    const locale = features.language ? preferences.locale : appConfig.defaultLocale;
    const textScale = features.textScale ? preferences.textScale : 'default';
    const themeId = appConfig.appearance.allowThemeSelection ? preferences.themeId : defaults().themeId;
    const layoutStyle = resolveLayoutStyle(appConfig, preferences.layoutStyle);
    const textEngine = resolveTextEngine(appConfig, preferences.textEngine);
    const preset = approvedThemes().find(p => p.id === themeId) ?? approvedThemes()[0];
    useEffect(() => {
        const apply = (dark: boolean) => {
            const root = document.documentElement;
            root.classList.toggle('dark', dark);
            root.dataset.theme = dark ? 'dark' : 'light';
            root.dataset.brandTheme = preset.id;
            root.dataset.density = preset.density;
            for (const [key, value] of Object.entries(themeStyle(preset, dark ? 'dark' : 'light')))
                root.style.setProperty(key, String(value));
            let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
            if (!meta) {
                meta = document.createElement('meta');
                meta.name = 'theme-color';
                document.head.append(meta);
            }
            meta.content = preset[dark ? 'dark' : 'light'].background;
        };
        if (theme !== 'system') {
            apply(theme === 'dark');
            return;
        }
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const changed = () => apply(media.matches);
        changed();
        media.addEventListener('change', changed);
        return () => media.removeEventListener('change', changed);
    }, [theme, preset]);
    useEffect(() => {
        document.documentElement.dataset.textScale = textScale;
        document.documentElement.lang = locale;
        void i18n.changeLanguage(locale);
        try {
            localStorage.setItem(appearanceKey(), JSON.stringify({ theme: preferences.theme, locale: preferences.locale }));
            if (features.language)
                localStorage.setItem(`${appConfig.projectId}:locale`, locale);
        }
        catch { }
    }, [preferences, features.language, locale, textScale]);
    const value = useMemo<AppearanceValue>(() => ({ theme, locale, textScale, themeId, layoutStyle, textEngine,
        setTheme: features.theme ? theme => setPreferences(p => ({ ...p, theme })) : noop,
        setTextScale: features.textScale ? textScale => setPreferences(p => ({ ...p, textScale })) : noop,
        setLocale: features.language ? locale => setPreferences(p => ({ ...p, locale })) : noop,
        setThemeId: id => { if (appConfig.appearance.allowThemeSelection && approvedThemes().some(p => p.id === id))
            setPreferences(p => ({ ...p, themeId: id })); },
        setLayoutStyle: features.layoutStyle && supportsLayoutStyles(appConfig) ? layoutStyle => setPreferences(p => ({ ...p, layoutStyle })) : noop,
        setTextEngine: features.textEngine ? textEngine => setPreferences(p => ({ ...p, textEngine })) : noop,
        reset: () => setPreferences(defaults()),
    }), [theme, locale, textScale, themeId, layoutStyle, textEngine, features.theme, features.language, features.textScale, features.layoutStyle, features.textEngine]);
    return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}
export const useAppearance = () => useContext(AppearanceContext);
