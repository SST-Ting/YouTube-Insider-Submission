import { useState, type RefObject } from 'react';
import { ArrowUpRight, Check, Clock3, Eye, LayoutGrid, List, MessageCircle, Search, Sparkles, ThumbsUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Field, FieldLabel } from '@/components/ui/field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useCopy } from './copy';
import { Choice } from './filters';
import { useResearchEnvironment } from './environment';
import { durationText, formats, hkDate, topics, realFormats, realTopics, type Format, type Topic, type Video } from './model';
export function VideoResults({ videos, group, query, onQuery, view, onView, sort, onSort, onClearGroup, onOpen, onReset }: {
    videos: Video[];
    group: string | null;
    query: string;
    onQuery: (value: string) => void;
    view: string;
    onView: (value: string) => void;
    sort: string;
    onSort: (value: string) => void;
    onClearGroup: () => void;
    onOpen: (video: Video, trigger: HTMLElement) => void;
    onReset: () => void;
}) {
    const { t, locale, number } = useCopy();
    const { channels } = useResearchEnvironment();
    const [limit, setLimit] = useState(12);
    const shown = videos.slice(0, limit);
    return <section className="video-results" aria-labelledby="videos-title"><div className="section-heading"><div><h2 id="videos-title">{t('results')}<span className="heading-count" data-testid="result-count">{videos.length}</span></h2><p>{t('resultsHint')}</p></div><ToggleGroup className="view-toggle" aria-label={t('cards') + ' / ' + t('table')} value={[view]} onValueChange={values => { if (values.length)
        onView(values[0]); }}><ToggleGroupItem value="cards" aria-label={t('cards')}><LayoutGrid aria-hidden="true" size={16}/><span>{t('cards')}</span></ToggleGroupItem><ToggleGroupItem value="table" aria-label={t('table')}><List aria-hidden="true" size={16}/><span>{t('table')}</span></ToggleGroupItem></ToggleGroup></div>
    <div className="results-toolbar"><Field><FieldLabel htmlFor="title-search" className="sr-only">{t('search')}</FieldLabel><InputGroup><InputGroupAddon><Search aria-hidden="true"/></InputGroupAddon><InputGroupInput id="title-search" name="titleQuery" autoComplete="off" value={query} onChange={e => onQuery(e.target.value)} placeholder={t('search')}/>{query && <InputGroupAddon align="inline-end"><Button variant="ghost" size="icon-sm" aria-label={t('close')} onClick={() => onQuery('')}><X aria-hidden="true"/></Button></InputGroupAddon>}</InputGroup></Field><Choice label={t('sort')} value={sort} options={['popular', 'newest', 'longest'].map(value => ({ value, label: t(value) }))} onChange={onSort}/></div>
    {group && <div className="selected-group"><span>{t('viewing')}：<strong>{t(group)}</strong></span><Button variant="ghost" size="icon-sm" aria-label={t('clearGroup')} onClick={onClearGroup}><X aria-hidden="true"/></Button></div>}
    {!videos.length ? <div className="results-empty"><Search aria-hidden="true" size={28}/><h3>{t('empty')}</h3><p>{t('emptyHint')}</p><Button variant="outline" onClick={onReset}>{t('reset')}</Button></div> : view === 'cards' ? <div className="video-grid">{shown.map(v => { const channel = channels.find(c => c.id === v.channelId)!; return <article className="video-card" key={v.id}><button className="video-thumbnail" onClick={e => onOpen(v, e.currentTarget)} aria-label={t('details') + ': ' + v.title[locale]}><img src={v.thumbnail} alt="" loading="lazy" width="640" height="360"/><span className="thumbnail-format">{t(v.format)}</span><span className="video-duration">{durationText(v.duration)}</span><span className="thumbnail-open"><ArrowUpRight aria-hidden="true" size={22}/></span></button><div className="video-card-body"><span className={'channel-avatar small avatar-' + channel.id}>{channel.initials}</span><div className="video-info"><button className="video-title" onClick={e => onOpen(v, e.currentTarget)}>{v.title[locale]}</button><p className="video-channel">{channel.name[locale]}</p><p className="video-meta"><span>{number(v.views, true)} {t('views')}</span><span>·</span><time dateTime={v.publishedAt}>{hkDate(v)}</time></p><div className="video-tags"><Badge variant="secondary">{t(v.topic)}</Badge><span><ThumbsUp aria-hidden="true" size={12}/>{number(v.likes, true)}</span></div></div></div></article>; })}</div> : <div className="video-table-wrap"><Table><TableHeader><TableRow><TableHead>{t('results')}</TableHead><TableHead>{t('topic')}</TableHead><TableHead>{t('format')}</TableHead><TableHead>{t('duration')}</TableHead><TableHead>{t('date')}</TableHead><TableHead>{t('views')}</TableHead><TableHead>{t('likes')}</TableHead><TableHead>{t('comments')}</TableHead></TableRow></TableHeader><TableBody>{shown.map(v => <TableRow key={v.id}><TableCell><button className="table-video" onClick={e => onOpen(v, e.currentTarget)}><img src={v.thumbnail} width="104" height="59" alt=""/><span>{v.title[locale]}<small>{channels.find(c => c.id === v.channelId)!.name[locale]}</small></span></button></TableCell><TableCell>{t(v.topic)}</TableCell><TableCell>{t(v.format)}</TableCell><TableCell>{durationText(v.duration)}</TableCell><TableCell>{hkDate(v)}</TableCell><TableCell>{number(v.views)}</TableCell><TableCell title={v.likes === null ? t('notProvided') : undefined}>{number(v.likes)}</TableCell><TableCell title={v.comments === null ? t('notProvided') : undefined}>{number(v.comments)}</TableCell></TableRow>)}</TableBody></Table></div>}
    {!!videos.length && <div className="results-pagination"><span>{t('showing')} {shown.length} {t('of')} {videos.length}</span>{limit < videos.length && <Button variant="outline" onClick={() => setLimit(n => n + 12)}>{t('loadMore')}</Button>}</div>}
  </section>;
}
export function VideoDetails({ video, trigger, onClose, onSave, onRestore }: {
    video: Video;
    trigger: RefObject<HTMLElement | null>;
    onClose: () => void;
    onSave: (id: string, topic: Topic, format: Format) => void;
    onRestore?: () => void;
}) {
    const { t, locale, number } = useCopy();
    const { channels, real } = useResearchEnvironment();
    const [editing, setEditing] = useState(false);
    const [topic, setTopic] = useState(video.topic);
    const [format, setFormat] = useState(video.format);
    const channel = channels.find(c => c.id === video.channelId)!;
    return <Sheet open onOpenChange={open => { if (!open)
        onClose(); }}><SheetContent className="video-detail-sheet" finalFocus={trigger} showCloseButton={false}><SheetHeader><div className="detail-title-row"><SheetTitle>{t('details')}</SheetTitle><Button variant="ghost" size="icon" aria-label={t('close')} onClick={onClose}><X aria-hidden="true"/></Button></div><SheetDescription>{t(real ? 'classificationNote' : 'sampleDetails')}</SheetDescription></SheetHeader><div className="detail-body"><div className="detail-thumbnail"><img src={video.thumbnail} alt="" width="640" height="360"/><span className="video-duration">{durationText(video.duration)}</span></div><h3>{video.title[locale]}</h3><p className="detail-channel"><span className={'channel-avatar small avatar-' + channel.id}>{channel.initials}</span>{channel.name[locale]}</p><p className="detail-published"><Clock3 aria-hidden="true" size={14}/>{new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Hong_Kong' }).format(new Date(video.publishedAt))} · HKT</p><div className="detail-metrics">{([{ key: 'views', icon: Eye }, { key: 'likes', icon: ThumbsUp }, { key: 'comments', icon: MessageCircle }] as const).map(({ key, icon: Icon }) => <div key={key}><Icon aria-hidden="true" size={16}/><strong>{number(video[key])}</strong><span>{t(key)}{video[key] === null ? ' · ' + t('notProvided') : ''}</span></div>)}</div><section className="classification-panel"><div className="detail-title-row"><h4><Sparkles aria-hidden="true" size={16}/>{t('classification')}</h4>{!editing && <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>{t('edit')}</Button>}</div>{editing ? <div className="classification-edit"><Field><FieldLabel>{t('topic')}</FieldLabel><Choice label={t('topic')} value={topic} options={(real ? realTopics : topics).map(value => ({ value, label: t(value) }))} onChange={value => setTopic(value as Topic)}/></Field><Field><FieldLabel>{t('format')}</FieldLabel><Choice label={t('format')} value={format} options={(real ? realFormats : formats).map(value => ({ value, label: t(value) }))} onChange={value => setFormat(value as Format)}/></Field><div className="edit-actions"><Button variant="outline" onClick={() => { setTopic(video.topic); setFormat(video.format); setEditing(false); }}>{t('cancel')}</Button><Button onClick={() => { onSave(video.id, topic, format); setEditing(false); }}><Check aria-hidden="true" data-icon="inline-start"/>{t('save')}</Button></div></div> : <dl className="classification-list"><div><dt>{t('topic')}</dt><dd><Badge variant="secondary">{t(video.topic)}</Badge></dd></div><div><dt>{t('format')}</dt><dd><Badge variant="secondary">{t(video.format)}</Badge></dd></div>{!real && <div><dt>{t('titleStyle')}</dt><dd>{t(video.titleStyle)}</dd></div>}{real && <div><dt>{t('originalCategory')}</dt><dd>{video.categoryId || '—'}</dd></div>}</dl>}<div className="classification-evidence"><h4>{t('evidence')}</h4><blockquote>“{video.title[locale]}”</blockquote><p>{real ? video.classification?.reason ?? t('pending') : t('evidenceText')}</p>{real && <><p>{t('localLabels')}</p>{onRestore && <Button variant="outline" size="sm" onClick={onRestore}>{t('restore')}</Button>}{!!video.classification?.evidence.length && <ul>{video.classification.evidence.map(e => <li key={e}>{e}</li>)}</ul>}{!!video.classification?.sources.length && <><h4>{t('sources')}</h4><ul>{video.classification.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title || new URL(source.url).hostname}</a></li>)}</ul></>}<a href={'https://www.youtube.com/watch?v=' + video.id} target="_blank" rel="noopener noreferrer">{t('watch')}</a></>}</div></section></div></SheetContent></Sheet>;
}
