import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { appConfig } from '@/core/config/app-config';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AppearanceProvider } from '@/core/appearance/appearance';
import App from './App';
import './index.css';
import { themePresets, themeStyle } from '@/core/appearance/theme-presets';
const defaultPreset = themePresets.find(p => p.id === appConfig.appearance.defaultThemeId && appConfig.appearance.approvedThemeIds.includes(p.id))
    ?? themePresets.find(p => appConfig.appearance.approvedThemeIds.includes(p.id)) ?? themePresets[0];
for (const [key, value] of Object.entries(themeStyle(defaultPreset, 'light')))
    document.documentElement.style.setProperty(key, String(value));
document.documentElement.dataset.brandTheme = defaultPreset.id;
document.documentElement.dataset.layoutPreset = appConfig.layoutPreset;
if (!appConfig.features.theme) {
    document.documentElement.classList.remove('dark');
    document.documentElement.dataset.theme = 'light';
}
if (!appConfig.features.textScale)
    document.documentElement.dataset.textScale = 'default';
const root = document.getElementById('root');
if (!root)
    throw new Error('Missing application root element.');
createRoot(root).render(<StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <TooltipProvider>
        <AppearanceProvider><App /></AppearanceProvider>
      </TooltipProvider>
    </BrowserRouter>
  </StrictMode>);
