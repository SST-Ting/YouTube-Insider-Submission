import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Check, MoreHorizontal, RefreshCw, Trash2, ArrowUpRight, RotateCcw } from 'lucide-react';
import { useCopy } from './copy';
import { useResearchEnvironment } from './environment';
import type { useLiveResearch } from './live-data';
type Live = ReturnType<typeof useLiveResearch>;
export function LiveControls({ live, onMode }: {
    live: Live;
    onMode: (real: boolean) => void;
}) {
    const { real } = useResearchEnvironment();
    const { t } = useCopy();
    const error = live.error || (live.caps && (!live.caps.configured ? 'backend_not_configured' : live.caps.databaseReady === false ? 'database_setup_required' : !live.caps.youtube ? 'youtube_not_configured' : ''));
    return <div className="live-controls"><ToggleGroup aria-label={t('mode')} value={[real ? 'real' : 'demo']} onValueChange={values => { if (values.length)
        onMode(values[0] === 'real'); }} className="view-toggle data-mode"><ToggleGroupItem value="real">{t('live')}</ToggleGroupItem><ToggleGroupItem value="demo">{t('demoMode')}</ToggleGroupItem></ToggleGroup>
    {real && (error || (live.caps && !live.caps.ai) || !live.channels.length) && <div className="live-messages">{error && <Alert variant="destructive"><AlertTitle>{t('live')}</AlertTitle><AlertDescription>{t(error)}</AlertDescription></Alert>}{live.caps && !live.caps.ai && <Alert><AlertDescription>{t('ai_not_configured')}</AlertDescription></Alert>}{!live.channels.length && <p>{t('apiReady')}</p>}</div>}
  </div>;
}
export function LiveChannels({ live, selected, onSelect, onRemove }: {
    live: Live;
    selected: string[];
    onSelect: (ids: string[]) => void;
    onRemove: (id: string) => void;
}) {
    const { t, locale, number } = useCopy();
    return <ToggleGroup multiple value={selected} onValueChange={onSelect} aria-label={t('channels')} className="live-channel-picker">{live.channels.map(channel => {
            const job = live.jobs[channel.id], active = !!job && ['queued', 'running'].includes(job.status);
            const videos = live.videos.filter(v => v.channelId === channel.id);
            const processed = videos.filter(v => ['classified', 'review'].includes(v.classification?.status ?? '')).length;
            const showAI = !!live.caps?.analyticsEnabled && !!live.caps.ai;
            const analysing = showAI && processed < videos.length;
            const state = live.workStates[channel.id];
            const reading = !live.dataStates[channel.id], readError = live.dataStates[channel.id] === 'error';
            const allSaved = showAI && videos.length > 0 && processed === videos.length;
            const status = reading ? t('loadingSavedResults') : readError ? t('savedResultsUnavailable')
                : state === 'paused' || state === 'failed' ? t('work_' + state)
                    : allSaved && !active ? t('usingSavedResults')
                        : state === 'analysing' ? t('analysingRemaining')
                            : state ? t('work_' + state) : job?.status === 'failed' ? t('failed') : active ? t('running') : analysing ? t('analysingRemaining') : t('ready');
            const target = live.requestedTargets[channel.id] ?? job?.target ?? 500;
            const imported = Math.min(target, job?.kind === 'refresh' ? videos.length : job?.processed ?? videos.length);
            const importTotal = job?.status === 'completed' ? imported : target;
            return <article className="live-channel-card import-progress" key={channel.id} data-selected={selected.includes(channel.id)}>
      <div className="live-channel-top">
        <ToggleGroupItem value={channel.id} className="live-channel-select" aria-label={channel.name[locale]}>
          <Avatar size="lg"><AvatarImage src={channel.thumbnail} alt=""/><AvatarFallback>{channel.initials}</AvatarFallback></Avatar>
          <span className="live-channel-identity"><strong>{channel.name[locale]}</strong><span>{number(channel.subscribers, true)} {t('subscribers')}</span></span>
          <span className="live-selection-check"><Check aria-hidden="true" size={13}/></span>
        </ToggleGroupItem>
        <DropdownMenu><DropdownMenuTrigger disabled={!live.workspaceReady} render={<Button variant="ghost" size="icon-sm" aria-label={t('channelActions') + ': ' + channel.name[locale]}/>}><MoreHorizontal aria-hidden="true"/></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuGroup>
            {job?.status === 'failed' && <DropdownMenuItem disabled={live.busy} onClick={() => void live.submit('https://youtube.com/channel/' + channel.id, target)}><RotateCcw aria-hidden="true"/>{t('retry')}</DropdownMenuItem>}
            {live.older[channel.id] && target !== 2000 && <DropdownMenuItem disabled={active || live.busy} onClick={() => void live.submit('https://youtube.com/channel/' + channel.id, 2000)}><ArrowUpRight aria-hidden="true"/>{t('extend')}</DropdownMenuItem>}
            <DropdownMenuItem disabled={active || live.busy} onClick={() => void live.submit('', target, channel.id)}><RefreshCw aria-hidden="true"/>{t('refreshData')}</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => onRemove(channel.id)}><Trash2 aria-hidden="true"/>{t('removeChannel')}</DropdownMenuItem>
          </DropdownMenuGroup></DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="live-channel-progress">
        <div className="live-channel-status" role="status"><span className={(reading || (!readError && (state ? ['importing', 'analysing'].includes(state) : active || analysing))) ? 'status-dot working' : 'status-dot'}/><span>{status}</span></div>
        <div className="channel-progress-row"><span>{t('videoProgress')}</span><strong>{number(imported)}<span> / {number(importTotal)}</span></strong></div>
        <Progress value={importTotal ? Math.min(100, imported / importTotal * 100) : 0} aria-label={t('videoProgress')}/>
        {showAI && (reading || readError ? <div className="ai-progress-placeholder" aria-hidden="true"><Skeleton className="h-1 w-full"/></div>
                    : videos.length > 0 ? <><div className="channel-progress-row ai-progress-row"><span>{t('classificationProgress')}</span><strong>{number(processed)}<span> / {number(videos.length)}</span></strong></div><Progress className="ai-progress" value={processed / videos.length * 100} aria-label={t('classificationProgress')}/>
            {processed < videos.length && <p className="channel-analysis-note">{processed > 0 && <>{t('savedResultsLoaded').replace('{count}', number(processed))} · </>}{t('resultsPending').replace('{count}', number(videos.length - processed))}</p>}</>
                        : <p className="channel-analysis-note">{t('waitingForVideos')}</p>)}
        {job?.error && <p className="channel-error" role="alert">{t(job.error)}</p>}
      </div>
    </article>;
        })}</ToggleGroup>;
}
