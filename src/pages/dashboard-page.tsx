import { useState } from 'react';
import { ResearchEnvironment } from '@/features/research/environment';
import { useLiveResearch } from '@/features/research/live-data';
import { channels as demoChannels } from '@/features/research/fixtures';
import { ResearchWorkspace } from '@/features/research/workspace';
import '@/features/research/research.css';

export default function DashboardPage() {
  const [real, setReal] = useState(() => new URLSearchParams(location.search).get('mode') !== 'demo');
  const [liveStarted, setLiveStarted] = useState(real);
  const live = useLiveResearch(real || liveStarted);
  function changeMode(value: boolean) {
    if (value) setLiveStarted(true);
    const url = new URL(location.href); if (value) url.searchParams.delete('mode'); else url.searchParams.set('mode','demo');
    history.replaceState(null, '', url); setReal(value);
  }
  return <ResearchEnvironment value={{ channels: real ? live.channels : demoChannels, real, analyticsEnabled: !real || live.caps?.analyticsEnabled === true }}>
    <ResearchWorkspace key={String(real)} live={live} onMode={changeMode} />
  </ResearchEnvironment>;
}
