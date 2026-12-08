import type { Env } from './types';
export function analyticsMode(env: Env): 'enabled' | 'disabled' {
    return env.AI_ANALYSIS_ENABLED === 'false' ? 'disabled' : 'enabled';
}
