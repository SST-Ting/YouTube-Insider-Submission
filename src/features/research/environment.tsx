import { createContext, useContext } from 'react';
import { channels } from './fixtures';
import type { Channel } from './model';
export const ResearchEnvironment = createContext<{ channels: Channel[]; real: boolean; analyticsEnabled: boolean }>({ channels, real: false, analyticsEnabled: true });
export const useResearchEnvironment = () => useContext(ResearchEnvironment);
