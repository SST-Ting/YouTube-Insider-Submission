import { useState, type FormEvent } from 'react';
import { Globe2, Moon, Plus, Sun, ChevronDown } from 'lucide-react';
import { useAppearance } from '@/core/appearance/appearance';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupInput, InputGroupAddon } from '@/components/ui/input-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Field, FieldLabel } from '@/components/ui/field';
import { useCopy } from './copy';
import { channels } from './fixtures';
export function ResearchHeader({ onAdd, real = false, busy = false }: {
    onAdd: (url: string) => void;
    real?: boolean;
    busy?: boolean;
}) {
    const { locale, t } = useCopy();
    const { theme, setTheme, setLocale } = useAppearance();
    const [url, setUrl] = useState('');
    const [examples, setExamples] = useState(false);
    function submit(e: FormEvent) { e.preventDefault(); if (!busy)
        onAdd(url); }
    return <header className="insider-header">
    <a className="insider-brand" href="/dashboard" aria-label="YouTube Insider"><img src="/insider/brand.svg" width="34" height="25" alt=""/><span>YouTube<span className="brand-insider">Insider</span></span></a>
    <form className="header-search" onSubmit={submit}>
      <Field><FieldLabel className="sr-only" htmlFor="channel-url">{t('url')}</FieldLabel><InputGroup>
        <InputGroupInput id="channel-url" name="channelUrl" inputMode="url" spellCheck={false} value={url} onChange={e => setUrl(e.target.value)} placeholder={t('urlPlaceholder')} autoComplete="off"/>
        <InputGroupAddon align="inline-end"><Button type="submit" disabled={busy} size="sm" aria-label={t('add')}><Plus aria-hidden="true" data-icon="inline-start"/><span className="add-label">{t('add')}</span><span className="add-short-label">{t('addShort')}</span></Button></InputGroupAddon>
      </InputGroup></Field>
    </form>
    <div className="header-controls">{!real && <Popover open={examples} onOpenChange={setExamples}><PopoverTrigger render={<Button variant="ghost" size="sm" className="sample-trigger"/>}><span>{t('examples')}</span><ChevronDown aria-hidden="true" data-icon="inline-end"/></PopoverTrigger><PopoverContent align="end"><p className="popover-heading">{t('examples')}</p>{channels.map(c => <Button key={c.id} variant="ghost" className="sample-option" onClick={() => { onAdd('https://youtube.com/@' + c.handle); setExamples(false); }}>{c.name[locale]}<span>@{c.handle}</span></Button>)}</PopoverContent></Popover>}
      <Button variant="ghost" size="icon" aria-label={t('language')} title={t('language')} onClick={() => setLocale(locale === 'en' ? 'zh-Hant' : 'en')}><Globe2 aria-hidden="true"/></Button>
      <Button variant="ghost" size="icon" aria-label={t('theme')} title={t('theme')} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun aria-hidden="true"/> : <Moon aria-hidden="true"/>}</Button>
    </div>
  </header>;
}
