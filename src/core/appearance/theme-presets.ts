import type { CSSProperties } from 'react';
const light = {
    background: '#f6f7fb', foreground: '#172033', card: '#ffffff', 'card-foreground': '#172033',
    popover: '#ffffff', 'popover-foreground': '#172033', primary: '#2563eb', 'primary-foreground': '#ffffff',
    secondary: '#e8eefc', 'secondary-foreground': '#1e3a8a', muted: '#eef1f6', 'muted-foreground': '#596579',
    accent: '#eaf0fb', 'accent-foreground': '#172033', border: '#dfe4ec', input: '#d6dce7', ring: '#2563eb',
    destructive: '#b91c1c', success: '#167052', warning: '#925800', sidebar: '#ffffff', 'sidebar-foreground': '#596579',
    'sidebar-primary': '#2563eb', 'sidebar-primary-foreground': '#ffffff', 'sidebar-accent': '#eaf0fb',
    'sidebar-accent-foreground': '#1e40af', 'sidebar-border': '#dfe4ec', 'sidebar-ring': '#2563eb',
    'chart-1': '#2563eb', 'chart-2': '#0f766e', 'chart-3': '#a16207', 'chart-4': '#7c3aed', 'chart-5': '#b91c1c',
};
export type ColorToken = keyof typeof light;
export const colorTokens = Object.keys(light) as ColorToken[];
export type ThemeColors = Record<ColorToken, string>;
const dark: ThemeColors = {
    background: '#0d1119', foreground: '#e7eaf0', card: '#151b26', 'card-foreground': '#edf1f7',
    popover: '#171e2a', 'popover-foreground': '#edf1f7', primary: '#7aa2ff', 'primary-foreground': '#0c1530',
    secondary: '#22304d', 'secondary-foreground': '#dce6ff', muted: '#202735', 'muted-foreground': '#9ba8bb',
    accent: '#22304d', 'accent-foreground': '#e7eaf0', border: '#2d3748', input: '#374151', ring: '#8fb0ff',
    destructive: '#f87171', success: '#5ed5a7', warning: '#f3c260', sidebar: '#151b26', 'sidebar-foreground': '#9ba8bb',
    'sidebar-primary': '#7aa2ff', 'sidebar-primary-foreground': '#0c1530', 'sidebar-accent': '#22304d',
    'sidebar-accent-foreground': '#dce6ff', 'sidebar-border': '#2d3748', 'sidebar-ring': '#8fb0ff',
    'chart-1': '#7aa2ff', 'chart-2': '#2dd4bf', 'chart-3': '#fbbf24', 'chart-4': '#a78bfa', 'chart-5': '#fb7185',
};
export const fontStacks = {
    system: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    humanist: '"Trebuchet MS", "Microsoft JhengHei", sans-serif',
    mono: 'ui-monospace, "Cascadia Code", monospace',
};
export interface ThemePreset {
    version: 1;
    id: string;
    name: {
        en: string;
        'zh-Hant': string;
    };
    light: ThemeColors;
    dark: ThemeColors;
    font: keyof typeof fontStacks;
    baseSize: number;
    lineHeight: number;
    density: 'compact' | 'comfortable';
    spacing: {
        page: number;
        section: number;
        card: number;
        form: number;
        row: number;
    };
    radius: number;
    borderWidth: number;
    shadow: 'none' | 'soft' | 'raised';
}
const base: ThemePreset = {
    version: 1, id: 'blue', name: { en: 'Blue', 'zh-Hant': '藍色' }, light, dark, font: 'system',
    baseSize: 16, lineHeight: 1.5, density: 'comfortable',
    spacing: { page: 32, section: 24, card: 16, form: 24, row: 12 }, radius: 10, borderWidth: 1, shadow: 'soft',
};
function branded(id: string, name: ThemePreset['name'], primary: string, night: string, tint: string, shade: string): ThemePreset {
    return { ...base, id, name,
        light: { ...light, primary, ring: primary, secondary: tint, 'secondary-foreground': primary, accent: tint,
            'sidebar-primary': primary, 'sidebar-ring': primary, 'sidebar-accent': tint, 'sidebar-accent-foreground': primary, 'chart-1': primary },
        dark: { ...dark, primary: night, ring: night, secondary: shade, 'secondary-foreground': night, accent: shade,
            'sidebar-primary': night, 'sidebar-ring': night, 'sidebar-accent': shade, 'sidebar-accent-foreground': night, 'chart-1': night },
    };
}
const youtube: ThemePreset = {
    ...base, id: 'youtube', name: { en: 'YouTube Insider', 'zh-Hant': 'YouTube Insider' }, font: 'system', radius: 12, shadow: 'none',
    light: { ...light, background: '#ffffff', foreground: '#171717', card: '#ffffff', 'card-foreground': '#171717', popover: '#ffffff', 'popover-foreground': '#171717', primary: '#cc0000', 'primary-foreground': '#ffffff', secondary: '#f2f2f2', 'secondary-foreground': '#303030', muted: '#f5f5f5', 'muted-foreground': '#686868', accent: '#eeeeee', 'accent-foreground': '#171717', border: '#e6e6e6', input: '#d9d9d9', ring: '#b80000', 'chart-1': '#e43d3d', 'chart-2': '#297b9a', 'chart-3': '#9b7618' },
    dark: { ...dark, background: '#101010', foreground: '#f1f1f1', card: '#181818', 'card-foreground': '#f1f1f1', popover: '#242424', 'popover-foreground': '#f1f1f1', primary: '#f36161', 'primary-foreground': '#191010', secondary: '#292929', 'secondary-foreground': '#eeeeee', muted: '#252525', 'muted-foreground': '#aaaaaa', accent: '#303030', 'accent-foreground': '#f1f1f1', border: '#343434', input: '#444444', ring: '#f36161', 'chart-1': '#f16c6c', 'chart-2': '#65b9d7', 'chart-3': '#d6b85f' },
};
export const themePresets: ThemePreset[] = [youtube, base,
    branded('red', { en: 'Red', 'zh-Hant': '紅色' }, '#b91c1c', '#fca5a5', '#fef2f2', '#45212a'),
    branded('orange', { en: 'Orange', 'zh-Hant': '橙色' }, '#c2410c', '#fdba74', '#fff7ed', '#402c22'),
];
export function parseTheme(input: unknown): ThemePreset {
    const value = typeof input === 'string' ? JSON.parse(input) as unknown : input;
    const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
    const keys = (x: Record<string, unknown>, allowed: string[]) => Object.keys(x).length === allowed.length && Object.keys(x).every(k => allowed.includes(k));
    const number = (x: unknown, min: number, max: number) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
    if (!object(value) || !keys(value, Object.keys(base)) || value.version !== 1
        || typeof value.id !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(value.id)
        || !object(value.name) || !keys(value.name, ['en', 'zh-Hant'])
        || !Object.values(value.name).every(x => typeof x === 'string' && x.trim().length > 0 && x.length <= 60)
        || typeof value.font !== 'string' || !Object.hasOwn(fontStacks, value.font)
        || !['compact', 'comfortable'].includes(String(value.density))
        || !['none', 'soft', 'raised'].includes(String(value.shadow))
        || !number(value.baseSize, 14, 20) || !number(value.lineHeight, 1.2, 2)
        || !number(value.radius, 0, 24) || !number(value.borderWidth, 0, 3)
        || !object(value.spacing) || !keys(value.spacing, Object.keys(base.spacing))
        || !Object.values(value.spacing).every(x => number(x, 4, 48)))
        throw new Error('Invalid theme');
    for (const mode of ['light', 'dark']) {
        const colors = value[mode];
        if (!object(colors) || !keys(colors, colorTokens) || !Object.values(colors).every(x => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)))
            throw new Error('Invalid colors');
    }
    return structuredClone(value) as unknown as ThemePreset;
}
export function themeStyle(preset: ThemePreset, mode: 'light' | 'dark'): CSSProperties {
    return Object.fromEntries([
        ...Object.entries(preset[mode]).map(([key, value]) => [`--${key}`, value]),
        ['--app-font', fontStacks[preset.font]], ['--base-size', `${preset.baseSize}px`], ['--app-line-height', preset.lineHeight],
        ['--radius', `${preset.radius}px`], ['--app-border-width', `${preset.borderWidth}px`],
        ['--app-shadow', preset.shadow === 'none' ? 'none' : preset.shadow === 'soft' ? '0 2px 8px #0000000a' : '0 8px 24px #00000018'],
        ...Object.entries(preset.spacing).map(([key, value]) => [`--${key}-space`, `${value}px`]),
    ]) as CSSProperties;
}
export function contrast(a: string, b: string) {
    const lum = (hex: string) => {
        const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
        return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
    };
    const x = lum(a), y = lum(b);
    return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
export const contrastPairs: [
    ColorToken,
    ColorToken
][] = [
    ['foreground', 'background'], ['card-foreground', 'card'], ['popover-foreground', 'popover'],
    ['primary-foreground', 'primary'], ['secondary-foreground', 'secondary'], ['muted-foreground', 'muted'],
    ['sidebar-foreground', 'sidebar'], ['sidebar-accent-foreground', 'sidebar-accent'],
    ['success', 'card'], ['warning', 'card'], ['destructive', 'card'],
];
