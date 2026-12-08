import { BarChart3, Blocks, FileChartColumn, LayoutDashboard, Settings, Users, CircleDot, type LucideIcon, } from 'lucide-react';
import { project } from './project';
export type FeatureKey = 'workbench' | 'auth' | 'passwordRecovery' | 'profile' | 'avatar' | 'language' | 'theme' | 'textScale' | 'charts' | 'table' | 'smartFilter' | 'ranking' | 'csvExport' | 'realtime' | 'pretext' | 'componentGallery' | 'layoutStyle' | 'textEngine';
export type HeaderMode = 'always' | 'mobile-only' | 'hidden';
export type SidebarMode = 'icons' | 'expanded';
export type LayoutStyle = 'sidebar' | 'header';
export type TextEngine = 'pretext' | 'native';
export interface NavigationItem {
    id: string;
    labelKey: string;
    mobileLabelKey?: string;
    to: string;
    icon: LucideIcon;
    feature?: FeatureKey;
    accessKey?: string;
}
export interface AppConfig {
    projectId: string;
    layoutPreset: 'dashboard' | 'mobile-first';
    textEngine: TextEngine;
    mobileNavigation: {
        itemIds: string[];
        centralId: string;
        centralMode: 'page' | 'action';
        hiddenPaths: string[];
    };
    appearance: {
        approvedThemeIds: string[];
        defaultThemeId: string;
        allowThemeSelection: boolean;
        defaultMode: 'system' | 'light' | 'dark';
        defaultTextScale: 'small' | 'default' | 'large';
    };
    brand: {
        name: string;
        logoFallback: string;
        logoPath: string;
        homePath: string;
    };
    timezone: string;
    defaultLocale: 'en' | 'zh-Hant';
    shell: {
        header: HeaderMode;
        layoutStyle: LayoutStyle;
        sidebar: {
            enabled: boolean;
            defaultMode: SidebarMode;
            hoverPreview: boolean;
        };
    };
    features: Record<FeatureKey, boolean>;
    navigation: NavigationItem[];
}
export const featureDependencies: Partial<Record<FeatureKey, readonly FeatureKey[]>> = {
    passwordRecovery: ['auth'], profile: ['auth'], avatar: ['profile'],
    smartFilter: ['table'], csvExport: ['table'], realtime: ['table'],
};
export function resolveFeatures(features: AppConfig['features']): AppConfig['features'] {
    const resolved = { ...features };
    const enabled = (key: FeatureKey): boolean => features[key] === true
        && (featureDependencies[key] ?? []).every(enabled);
    for (const key of Object.keys(features) as FeatureKey[])
        resolved[key] = enabled(key);
    return resolved;
}
export const hasAppearanceFeatures = (config: AppConfig) => (config.features.theme || config.features.language || config.features.textScale || config.appearance.allowThemeSelection);
const defaults: AppConfig = {
    projectId: project.id,
    layoutPreset: 'dashboard',
    textEngine: 'native',
    mobileNavigation: { itemIds: ['overview', 'reports', 'workbench', 'components', 'profile'], centralId: 'workbench', centralMode: 'page', hiddenPaths: ['/login', '/forgot-password', '/reset-password'] },
    appearance: { approvedThemeIds: ['youtube'], defaultThemeId: 'youtube', allowThemeSelection: false, defaultMode: 'light', defaultTextScale: 'default' },
    brand: {
        name: project.name,
        logoFallback: 'YI',
        logoPath: '/insider/brand.svg',
        homePath: '/dashboard',
    },
    timezone: 'Asia/Hong_Kong',
    defaultLocale: 'en',
    shell: {
        header: 'always',
        layoutStyle: 'header',
        sidebar: { enabled: false, defaultMode: 'icons', hoverPreview: true },
    },
    features: {
        workbench: false,
        auth: false,
        passwordRecovery: false,
        profile: false,
        avatar: false,
        language: true,
        theme: true,
        textScale: false,
        charts: true,
        table: true,
        smartFilter: false,
        ranking: false,
        csvExport: false,
        realtime: false,
        pretext: false,
        componentGallery: false,
        layoutStyle: false,
        textEngine: false,
    },
    navigation: [
        { id: 'workbench', labelKey: 'workflow.workbench', to: '/workbench', icon: CircleDot, feature: 'workbench' },
        { id: 'overview', labelKey: 'nav.overview', mobileLabelKey: 'workflow.home', to: '/dashboard', icon: LayoutDashboard },
        { id: 'analytics', labelKey: 'nav.analytics', to: '/analytics', icon: BarChart3, feature: 'charts' },
        { id: 'reports', labelKey: 'nav.reports', mobileLabelKey: 'workflow.data', to: '/reports', icon: FileChartColumn, feature: 'table' },
        { id: 'users', labelKey: 'nav.users', to: '/users', icon: Users, feature: 'table', accessKey: 'users.view' },
        { id: 'components', labelKey: 'nav.components', to: '/components', icon: Blocks, feature: 'componentGallery' },
        { id: 'settings', labelKey: 'nav.settings', to: '/settings/appearance', icon: Settings },
        { id: 'profile', labelKey: 'common.profile', mobileLabelKey: 'workflow.mine', to: '/profile', icon: Users, feature: 'profile' },
    ],
};
const environment: Record<string, string | undefined> = import.meta.env;
const requestedFeatures = { ...defaults.features };
for (const name of (environment.VITE_DISABLED_FEATURES ?? '').split(',').map((value) => value.trim())) {
    if (Object.hasOwn(requestedFeatures, name))
        requestedFeatures[name as FeatureKey] = false;
}
const header = environment.VITE_HEADER_MODE;
const sidebar = environment.VITE_SIDEBAR_MODE;
const layoutStyle = environment.VITE_LAYOUT_STYLE;
export const appConfig: AppConfig = {
    ...defaults,
    projectId: environment.VITE_PROJECT_ID || defaults.projectId,
    layoutPreset: environment.VITE_LAYOUT_PRESET === 'mobile-first' ? 'mobile-first' : 'dashboard',
    textEngine: environment.VITE_TEXT_ENGINE === 'native' ? 'native' : defaults.textEngine,
    appearance: { ...defaults.appearance, defaultThemeId: environment.VITE_DEFAULT_THEME || defaults.appearance.defaultThemeId, allowThemeSelection: environment.VITE_THEME_SELECTION === undefined ? defaults.appearance.allowThemeSelection : environment.VITE_THEME_SELECTION !== 'false' },
    features: resolveFeatures(requestedFeatures),
    shell: {
        header: header === 'always' || header === 'mobile-only' || header === 'hidden'
            ? header : defaults.shell.header,
        layoutStyle: layoutStyle === 'header' || layoutStyle === 'sidebar'
            ? layoutStyle : defaults.shell.layoutStyle,
        sidebar: {
            ...defaults.shell.sidebar,
            defaultMode: sidebar === 'icons' || sidebar === 'expanded'
                ? sidebar : defaults.shell.sidebar.defaultMode,
        },
    },
};
export const supportsLayoutStyles = (config: AppConfig) => config.layoutPreset === 'dashboard'
    && config.shell.sidebar.enabled && config.shell.header !== 'hidden';
export const layoutStyleSwitchAvailable = (config: AppConfig) => supportsLayoutStyles(config) && config.features.layoutStyle;
export function resolveLayoutStyle(config: AppConfig, preference: LayoutStyle): LayoutStyle {
    if (!supportsLayoutStyles(config))
        return 'sidebar';
    return config.features.layoutStyle ? preference : config.shell.layoutStyle;
}
export function resolveTextEngine(config: AppConfig, preference: TextEngine): TextEngine {
    return config.features.textEngine ? preference : config.textEngine;
}
export const isFeatureEnabled = (config: AppConfig, feature: FeatureKey) => (resolveFeatures(config.features)[feature] === true);
export const visibleNavigation = (config: AppConfig) => config.navigation.filter((item) => (!item.feature || isFeatureEnabled(config, item.feature))
    && (item.id !== 'settings' || hasAppearanceFeatures(config)));
