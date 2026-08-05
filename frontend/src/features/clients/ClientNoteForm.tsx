import { useEffect, useRef, useState } from 'react';
import { IconCheck } from '../../shared/components/Icons';
import type { ClientNote } from '../../shared/types';

interface ClientNoteFormProps {
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
  initial?: Partial<ClientNote> | Record<string, unknown>;
}

function apiErrorMessage(err: unknown, fallback: string) {
  if (err && typeof err === 'object' && 'data' in err) {
    const message = (err as { data?: { message?: string } }).data?.message;
    if (message) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

const BLOCK_STYLES = [
  { label: 'Normal', value: 'p' },
  { label: 'Heading 1', value: 'h1' },
  { label: 'Heading 2', value: 'h2' },
  { label: 'Heading 3', value: 'h3' },
];

const EMOJIS = ['😀', '🙂', '😂', '😍', '👍', '👏', '🎉', '✅', '⚠️', '💡'];

export default function ClientNoteForm({ onClose, onSave, initial }: ClientNoteFormProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const colorRef = useRef<HTMLInputElement>(null);
  const hiliteRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [noteType, setNoteType] = useState<'public' | 'private'>('public');
  const [blockStyle, setBlockStyle] = useState('p');
  const [showEmoji, setShowEmoji] = useState(false);
  const [error, setError] = useState('');
  const [titleError, setTitleError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTitle(String(initial?.title || ''));
    setNoteType(String(initial?.note_type || 'public').toLowerCase() === 'private' ? 'private' : 'public');
    if (editorRef.current) {
      editorRef.current.innerHTML = String(initial?.details || '');
    }
  }, [initial]);

  const runCmd = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
  };

  const applyBlockStyle = (tag: string) => {
    setBlockStyle(tag);
    runCmd('formatBlock', tag);
  };

  const insertLink = () => {
    const url = window.prompt('Enter URL');
    if (!url) return;
    runCmd('createLink', url);
  };

  const insertImageFromFile = (file?: File | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Image must be under 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      runCmd('insertImage', String(reader.result || ''));
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const insertEmoji = (emoji: string) => {
    runCmd('insertText', emoji);
    setShowEmoji(false);
  };

  const submit = async () => {
    setError('');
    const trimmed = title.trim();
    if (!trimmed) {
      setTitleError('Note title is required');
      return;
    }
    setTitleError('');
    setSaving(true);
    try {
      await onSave({
        title: trimmed,
        note_type: noteType,
        details: editorRef.current?.innerHTML || '',
      });
      onClose();
    } catch (err: unknown) {
      setError(apiErrorMessage(err, 'Could not save note.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="form-card client-note-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      noValidate
    >
      <div className="form-section-title">Client Note Details</div>
      <div className="form-body">
        {error && <div className="form-error" style={{ marginBottom: 14 }}>{error}</div>}

        <div className="form-grid form-grid-2">
          <div className="form-group">
            <label className="form-label">Note Title<span className="req">*</span></label>
            <input
              className={`form-control ${titleError ? 'is-invalid' : ''}`}
              placeholder="Enter note title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (titleError) setTitleError('');
              }}
            />
            {titleError && <span className="field-error">{titleError}</span>}
          </div>

          <div className="form-group">
            <label className="form-label">Note Type</label>
            <div className="radio-row">
              <label className="form-radio">
                <input
                  type="radio"
                  checked={noteType === 'public'}
                  onChange={() => setNoteType('public')}
                />
                Public
              </label>
              <label className="form-radio">
                <input
                  type="radio"
                  checked={noteType === 'private'}
                  onChange={() => setNoteType('private')}
                />
                Private
              </label>
            </div>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Note Detail</label>
          <div className="rich-editor rich-editor-lg client-note-editor">
            <div className="rich-toolbar client-note-toolbar">
              <select
                className="rich-toolbar-select"
                value={blockStyle}
                onChange={(e) => applyBlockStyle(e.target.value)}
                title="Text style"
              >
                {BLOCK_STYLES.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>

              <span className="rich-toolbar-sep" />
              <button type="button" title="Bullet list" onClick={() => runCmd('insertUnorderedList')}>• List</button>
              <button type="button" title="Numbered list" onClick={() => runCmd('insertOrderedList')}>1. List</button>

              <span className="rich-toolbar-sep" />
              <button type="button" title="Align left" onClick={() => runCmd('justifyLeft')}>Left</button>
              <button type="button" title="Align center" onClick={() => runCmd('justifyCenter')}>Center</button>
              <button type="button" title="Align right" onClick={() => runCmd('justifyRight')}>Right</button>
              <button type="button" title="Justify" onClick={() => runCmd('justifyFull')}>Justify</button>

              <span className="rich-toolbar-sep" />
              <button type="button" title="Bold" onClick={() => runCmd('bold')}><b>B</b></button>
              <button type="button" title="Italic" onClick={() => runCmd('italic')}><i>I</i></button>
              <button type="button" title="Underline" onClick={() => runCmd('underline')}><u>U</u></button>
              <button type="button" title="Strikethrough" onClick={() => runCmd('strikeThrough')}><s>S</s></button>

              <span className="rich-toolbar-sep" />
              <button type="button" title="Insert image" onClick={() => fileInputRef.current?.click()}>Image</button>
              <button type="button" title="Insert link" onClick={insertLink}>Link</button>

              <span className="rich-toolbar-sep" />
              <button type="button" title="Text color" onClick={() => colorRef.current?.click()}>A</button>
              <button type="button" title="Highlight" onClick={() => hiliteRef.current?.click()}>Highlight</button>
              <button type="button" title="Clear formatting" onClick={() => runCmd('removeFormat')}>Clear</button>

              <span className="rich-toolbar-sep" />
              <div className="client-note-emoji-wrap">
                <button type="button" title="Emoji" onClick={() => setShowEmoji((v) => !v)}>Emoji</button>
                {showEmoji && (
                  <div className="client-note-emoji-pop">
                    {EMOJIS.map((emoji) => (
                      <button key={emoji} type="button" onClick={() => insertEmoji(emoji)}>{emoji}</button>
                    ))}
                  </div>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  insertImageFromFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <input
                ref={colorRef}
                type="color"
                hidden
                defaultValue="#111827"
                onChange={(e) => runCmd('foreColor', e.target.value)}
              />
              <input
                ref={hiliteRef}
                type="color"
                hidden
                defaultValue="#fef08a"
                onChange={(e) => {
                  // hiliteColor works in most Chromium/Firefox; fallback to backColor
                  try {
                    runCmd('hiliteColor', e.target.value);
                  } catch {
                    runCmd('backColor', e.target.value);
                  }
                }}
              />
            </div>

            <div
              ref={editorRef}
              className="rich-editor-body"
              contentEditable
              role="textbox"
              aria-multiline="true"
              data-placeholder="Enter note details…"
              suppressContentEditableWarning
            />
          </div>
        </div>
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <IconCheck size={16} /> Save
        </button>
        <button type="button" className="btn btn-ghost link-cancel" onClick={onClose} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
