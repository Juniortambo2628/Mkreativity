import { useEffect, useState } from 'react';
import api from '../services/api';
/**
 * Small pieces the dashboard pages share, written once: the save button of a
 * dialog or form, and a field label row for checkboxes.
 */
export function SaveButton({ pending, children = 'Save' }) {
  return (
    <button type="submit" disabled={pending} className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-[color:var(--color-on-accent,#ffffff)] hover:bg-accent-strong disabled:opacity-60">
      {children}
    </button>
  );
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

/** A secondary button beside content (Copy link). */
export function OutlineButton({ icon: Icon, children, ...rest }) {
  return (
    <button type="button" className="inline-flex items-center gap-2 rounded-full border border-tone-200 px-4 py-2 text-sm font-semibold text-ink hover:bg-tone-50 disabled:opacity-60" {...rest}>
      {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}{children}
    </button>
  );
}

/** A quieter button for the less usual choice (Make a new link). */
export function QuietButton({ icon: Icon, children, ...rest }) {
  return (
    <button type="button" className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-soft hover:bg-tone-50 hover:text-ink disabled:opacity-60" {...rest}>
      {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}{children}
    </button>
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
