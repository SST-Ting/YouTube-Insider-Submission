import { useId, useState } from 'react';
import { CalendarDays, ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Field, FieldLabel, FieldSet, FieldLegend, FieldGroup } from '@/components/ui/field';
import { FormSelect } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { useResearchEnvironment } from './environment';
import { useCopy } from './copy';
import { ageKeys, durationKeys, formats, periodKeys, topics, realTopics, realFormats, todayHK, dateStart, type Filters } from './model';
export function Choice({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return <Field className="choice-field"><FieldLabel className="sr-only">{label}</FieldLabel><FormSelect label={label} value={value} options={options} onChange={onChange} /></Field>;
}
function Multi({ label, values, options, onChange }: { label: string; values: string[]; options: string[]; onChange: (values: string[]) => void }) {
  const { t } = useCopy(); const id = useId();
  return <FieldSet><FieldLegend>{label}</FieldLegend><FieldGroup className="filter-options">{options.map(option => <Field orientation="horizontal" key={option}><input type="checkbox" id={id + option} checked={values.includes(option)} onChange={() => onChange(values.includes(option) ? values.filter(v => v !== option) : [...values, option])} /><FieldLabel htmlFor={id + option}>{t(option)}</FieldLabel></Field>)}</FieldGroup></FieldSet>;
}
function MultiPopover({ name, values, options, onChange }: { name: string; values: string[]; options: string[]; onChange: (values: string[]) => void }) {
  const { t } = useCopy(); return <Popover><PopoverTrigger render={<Button variant="outline" className="filter-pill" />}><span>{t(name)}</span>{values.length > 0 && <span className="filter-count">{values.length}</span>}<ChevronDown aria-hidden="true" data-icon="inline-end" /></PopoverTrigger><PopoverContent><Multi label={t(name)} values={values} options={options} onChange={onChange} /><Button variant="ghost" size="sm" onClick={() => onChange([])}>{t('all')}</Button></PopoverContent></Popover>;
}
export function ResearchFilters({ filters, onChange, onReset, onError }: { filters: Filters; onChange: (value: Filters) => void; onReset: () => void; onError: () => void }) {
  const { t } = useCopy(); const { real } = useResearchEnvironment(); const today = real ? todayHK() : '2026-11-01'; const starts = [3, 6, 12].map(months => dateStart(today, months)); const [mobileOpen, setMobileOpen] = useState(false); const [datesOpen, setDatesOpen] = useState(false); const [start, setStart] = useState(filters.start); const [end, setEnd] = useState(filters.end);
  const update = (key: keyof Filters, values: string[]) => onChange({ ...filters, [key]: values });
  const dateLabel = filters.end === today ? filters.start === starts[1] ? 'sixMonths' : filters.start === starts[0] ? 'threeMonths' : filters.start === starts[2] ? 'year' : 'custom' : 'custom';
  const basic = <><Popover open={datesOpen} onOpenChange={open => { setDatesOpen(open); if (open) { setStart(filters.start); setEnd(filters.end); } }}><PopoverTrigger render={<Button variant="outline" className="filter-pill" />}><CalendarDays aria-hidden="true" data-icon="inline-start" />{t(dateLabel)}<ChevronDown aria-hidden="true" data-icon="inline-end" /></PopoverTrigger><PopoverContent className="date-popover"><p className="popover-heading">{t('date')}</p>{(['threeMonths', 'sixMonths', 'year'] as const).map((key, i) => <Button key={key} variant={dateLabel === key ? 'secondary' : 'ghost'} onClick={() => { onChange({ ...filters, start: starts[i], end: today }); setDatesOpen(false); }}>{t(key)}</Button>)}<FieldGroup><Field><FieldLabel htmlFor="date-start">{t('start')}</FieldLabel><Input id="date-start" name="startDate" type="date" value={start} max={today} onChange={e => setStart(e.target.value)} /></Field><Field><FieldLabel htmlFor="date-end">{t('end')}</FieldLabel><Input id="date-end" name="endDate" type="date" value={end} max={today} onChange={e => setEnd(e.target.value)} /></Field><Button onClick={() => { if (!start || !end || start > end || end > today) { onError(); return; } onChange({ ...filters, start, end }); setDatesOpen(false); }}>{t('done')}</Button></FieldGroup></PopoverContent></Popover>
    <MultiPopover name="topic" values={filters.topics} options={real ? realTopics : topics} onChange={v => update('topics', v)} /><MultiPopover name="format" values={filters.formats} options={real ? realFormats : formats} onChange={v => update('formats', v)} /><MultiPopover name="duration" values={filters.durations} options={durationKeys} onChange={v => update('durations', v)} /></>;
  const extra = <><Multi label={t('periods') + ' · HKT'} values={filters.periods} options={periodKeys} onChange={v => update('periods', v)} /><Multi label={t('ages')} values={filters.ages} options={ageKeys} onChange={v => update('ages', v)} /></>;
  const count = filters.topics.length + filters.formats.length + filters.durations.length + filters.periods.length + filters.ages.length;
  return <div className="research-filters"><div className="desktop-filters">{!mobileOpen && basic}<Popover><PopoverTrigger render={<Button variant="ghost" className="filter-pill" />}><SlidersHorizontal aria-hidden="true" data-icon="inline-start" />{t('more')}{(filters.periods.length + filters.ages.length) > 0 && <span className="filter-count">{filters.periods.length + filters.ages.length}</span>}</PopoverTrigger><PopoverContent className="extra-filters">{extra}</PopoverContent></Popover></div><Button className="mobile-filter-trigger" variant="outline" onClick={() => setMobileOpen(true)}><SlidersHorizontal aria-hidden="true" data-icon="inline-start" />{t('filters')}{count > 0 && <span className="filter-count">{count}</span>}</Button>
    <Button variant="ghost" size="sm" className="reset-filter" onClick={onReset}><RotateCcw aria-hidden="true" data-icon="inline-start" />{t('reset')}</Button>
    <Sheet open={mobileOpen} onOpenChange={setMobileOpen}><SheetContent className="filter-sheet" showCloseButton={false}><SheetHeader><SheetTitle>{t('filters')}</SheetTitle><SheetDescription>{t(real ? 'liveNote' : 'referenceDate')}</SheetDescription></SheetHeader><div className="mobile-filter-body">{mobileOpen && <><div className="mobile-basic-filters">{basic}</div>{extra}</>}<Button onClick={() => setMobileOpen(false)}>{t('done')}</Button></div></SheetContent></Sheet>
  </div>;
}
