import { useEffect, useRef, useState } from 'react';

export function EditorDialog({ title, close, className = '', children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector('[data-focus]')?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={'editor-dialog ' + className}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="editor-title">
        <h2>{title}</h2>
        <button type="button" aria-label="Close" onClick={close}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Pencil() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4" />
    </svg>
  );
}

export function InlineEditor({
  label,
  preview,
  children,
  save,
  remove,
  className = '',
  empty = false,
  heading = false,
}) {
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const form = useRef(null);
  useEffect(() => {
    if (editing) form.current.querySelector('input, textarea, select')?.focus();
  }, [editing]);
  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => setMessage(''), 1800);
    return () => clearTimeout(timeout);
  }, [message]);
  function commit(action) {
    try {
      action();
      setEditing(false);
      setMessage('Saved to draft');
    } catch (e) {
      setError(e.message);
    }
  }
  const action = (empty ? 'Add ' : 'Edit ') + label.toLowerCase();
  const Tag = heading ? 'h1' : 'div';
  if (!editing)
    return (
      <Tag className={'quick-text ' + className}>
        <button
          type="button"
          aria-label={action}
          title={action}
          onClick={() => {
            setError('');
            setMessage('');
            setEditing(true);
          }}
        >
          {preview}
        </button>
        {message && <small role="status">{message}</small>}
      </Tag>
    );
  return (
    <form
      ref={form}
      className={'quick-text guide-entry-editor ' + className}
      onSubmit={(event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        commit(() => save(fields));
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setEditing(false);
        if ((event.metaKey || event.ctrlKey) && ['Enter', 's'].includes(event.key)) {
          event.preventDefault();
          event.currentTarget.requestSubmit();
        }
      }}
    >
      {children}
      <div className="entry-edit-controls">
        <button type="submit" aria-label={'Save ' + label.toLowerCase()}>
          Save
        </button>
        <button type="button" onClick={() => setEditing(false)}>
          Cancel
        </button>
        {remove && (
          <button
            className="remove-inline"
            type="button"
            onClick={() => {
              if (confirm('Remove this ' + label.toLowerCase() + ' from your draft?')) commit(remove);
            }}
          >
            Remove
          </button>
        )}
      </div>
      {error && <span role="alert">{error}</span>}
    </form>
  );
}

export function QuickText({
  label,
  field,
  entry,
  save,
  type = 'textarea',
  options,
  required,
  suffix = '',
  className = '',
  placeholder,
  limit,
  heading = false,
}) {
  const current = String(entry[field] ?? '');
  const display = options?.find((item) => item.value === current)?.label ?? current;
  const props = { name: field, required, defaultValue: current, 'aria-label': label };
  return (
    <InlineEditor
      label={label}
      heading={heading}
      className={className}
      empty={!current}
      preview={
        <>
          <span className="field-name">{label}</span>
          <Pencil />
          <span className={display ? 'quick-value' : 'quick-empty'}>
            {display ? display + suffix : (placeholder ?? 'Add ' + label.toLowerCase())}
          </span>
        </>
      }
      save={(fields) => {
        const raw = fields[field].trim();
        if (required && !raw) throw new Error('Enter ' + label.toLowerCase() + '.');
        if (raw !== current) save({ [field]: !raw ? null : type === 'number' ? Number(raw) : raw });
      }}
    >
      <label>
        {label}
        {options ? (
          <select {...props}>
            {options.map((option) => (
              <option value={option.value} key={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : type === 'textarea' ? (
          <textarea
            {...props}
            rows={Math.min(14, Math.max(3, Math.ceil(current.length / 45)))}
            maxLength={limit ?? 6000}
          />
        ) : (
          <input {...props} type={type} maxLength={limit ?? 100} step={field === 'topoNumber' ? 1 : 'any'} />
        )}
      </label>
    </InlineEditor>
  );
}
