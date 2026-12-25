import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ActivityPanel, AdminPageHero, AdminPageLayout, AdminSummaryCards, TwoPaneDialog, useRowSelection } from '@okjt/dashboard';
import { Button } from '@okjt/ui';
import api from '../services/api';

/**
 * Small pieces the dashboard pages share, written once: the page's frame, a
 * dialog's save button, form fields and photos.
 */

/**
 * A dashboard page (Kevin, 22 December 2026): the title and its figures in
 * one row, then one card that fits the screen, with the page's sections on
 * the right (chips on a phone) above who changed what. Every action, the
 * page's and the picked row's, is on the floating bar.
 *
 * @param {Array} stats       [{ label, value }]
 * @param {Array} sections    the kit's sections; `flush` for a table
 * @param {Function} [onSection]  the section switched to, for a page that calls useSection itself
 * @param {ReactNode} [children]  the page's dialogs
 */
export function JobPage({ title, description, stats, sections, onSection, selection, children, ...rest }) {
  // A picked row with nothing to do leaves the page's own actions on the bar.
  const picked = selection?.actions.some((a) => !a.hidden) ? selection : null;
  return (
    <>
      <AdminPageLayout
        compact
        hero={<AdminPageHero title={title} breadcrumb={title} description={description} />}
        summary={stats && <AdminSummaryCards variant="stats" cards={stats} />}
        sections={sections}
        sectionsTitle={title}
        onSectionChange={onSection}
        panel={{ id: 'job-page', content: <ActivityPanel /> }}
        selection={picked}
        {...rest}
      />
      {/* The page's dialogs: beside the layout, so they take no room above the card. */}
      {children}
    </>
  );
}

/**
 * The kit's useRowSelection, starting on the record the address names
 * (`?pick=12`, from the header's search): once its row is there it's picked,
 * with its actions on the bar, and brought into view. `shown` is for a table
 * someone may only read: the row found is marked, and rows can't be picked.
 */
export function usePickedRow(rows, describe) {
  const pick = useRowSelection(rows, describe);
  const [params] = useSearchParams();
  const wanted = useRef(Number(params.get('pick')) || null);
  const there = rows.some((r) => r.id === wanted.current);
  const { onSelect } = pick.table;
  useEffect(() => {
    if (!there || !wanted.current) return;
    onSelect(wanted.current);
    wanted.current = null; // once: letting the row go is up to them
    requestAnimationFrame(() => document.querySelector('[data-picked]')?.scrollIntoView?.({ block: 'center' }));
  }, [there, onSelect]);
  const { selectedId, rowId } = pick.table;
  return { ...pick, shown: { selectedId, rowId } };
}

/** Words above or between a flush section's rows. */
export function Note({ children }) {
  return <p className="border-b border-line px-5 py-3 text-sm text-soft">{children}</p>;
}

/** What a section holds, as label and value rows. */
export function Facts({ rows }) {
  return (
    <dl className="divide-y divide-line">
      {rows.filter(([, v]) => v || v === 0).map(([k, v]) => (
        <div key={k} className="grid gap-1 py-2.5 text-sm sm:grid-cols-[12rem_1fr] sm:gap-4">
          <dt className="text-soft">{k}</dt><dd className="min-w-0 text-ink [overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A link inside a sentence or a row's details. */
export const TEXT_LINK = 'font-medium text-accent-strong hover:underline';

export function OutLink({ href, children = 'Open the link' }) {
  return href ? <a href={href} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>{children}</a> : null;
}

/** The save button of a dialog. A page's own form saves from the floating bar. */
export function SaveButton({ pending, children = 'Save', form }) {
  return <Button type="submit" form={form} variant="secondary" loading={pending}>{children}</Button>;
}

/** A group of checkboxes, labelled like the kit's fields. */
export function CheckboxGroup({ legend, options, value = [], onChange }) {
  const toggle = (o) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium text-tone-600">{legend}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {options.map((o) => {
          const v = typeof o === 'string' ? o : o.value;
          return (
            <label key={v} className="inline-flex items-center gap-2 text-sm text-body">
              <input type="checkbox" checked={value.includes(v)} onChange={() => toggle(v)} className="h-4 w-4 accent-[var(--color-accent)]" />
              {typeof o === 'string' ? o : o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** One yes/no, labelled like the kit's fields. */
export function Checkbox({ label, checked, onChange }) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-body">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
      {label}
    </label>
  );
}

/**
 * A photo kept on the job (a shortlist option, the mood board): it needs the
 * sign-in, so it's fetched with your token and shown from memory.
 */
export function AuthPhoto({ path, alt, className = '' }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let url = null;
    let live = true;
    api.get(path, { responseType: 'blob' })
      .then((res) => { url = URL.createObjectURL(res.data); if (live) setSrc(url); })
      .catch(() => {});
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [path]);
  return src ? <img src={src} alt={alt} className={className} /> : <span className={`block bg-tone-100 ${className}`} aria-hidden="true" />;
}

/**
 * A form in a dialog, a section at a time: the sections on the left (a row
 * at the top on a phone), the fields on the right. The page holds the
 * values, so what's typed in one section stays while you look at another.
 * The kit's dialog has the arrows from one section to the next.
 * If the server turns something down, the section it's in opens and says so.
 *
 * @param {Array} sections  [{ id, label, hint?, fields: [names], content }]
 * @param {object} errors   the server's errors by field
 */
export function FormDialog({ open, title, subtitle, sections, errors = {}, onClose, onSubmit, pending, submitLabel = 'Save' }) {
  const id = useId();
  const [active, setActive] = useState(null);
  const wrong = (s) => s.fields.some((f) => Object.keys(errors).some((k) => k === f || k.startsWith(`${f}.`)));
  useEffect(() => { if (open) setActive(null); }, [open]);
  useEffect(() => { const first = sections.find(wrong); if (first) setActive(first.id); }, [errors]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const index = Math.max(0, sections.findIndex((s) => s.id === active));
  return (
    <TwoPaneDialog open title={title} subtitle={subtitle} active={sections[index].id} onSelect={setActive} onClose={onClose}
      sections={sections.map((s) => ({ id: s.id, label: s.label, hint: wrong(s) ? 'Something to fix' : s.hint }))}
      footer={<SaveButton pending={pending} form={id}>{submitLabel}</SaveButton>}>
      <form id={id} noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="space-y-4">{sections[index].content}</form>
    </TwoPaneDialog>
  );
}
