import { useEffect, useRef, useState } from 'react';
import {
  useCreateLeadNoteMutation,
  useGetLeadNoteQuery,
  useUpdateLeadNoteMutation,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';

interface LeadNoteFormProps {
  leadId: number;
  noteId?: number;
  onClose?: () => void;
}

function stripHtml(html: string) {
  const el = document.createElement('div');
  el.innerHTML = html;
  return (el.textContent || el.innerText || '').trim();
}

export default function LeadNoteForm({ leadId, noteId, onClose }: LeadNoteFormProps) {
  const isEdit = Boolean(noteId);
  const { data: existing } = useGetLeadNoteQuery(
    { leadId, id: noteId as number },
    { skip: !noteId }
  );

  const [title, setTitle] = useState('');
  const [noteType, setNoteType] = useState<'public' | 'private'>('public');
  const [detailsHtml, setDetailsHtml] = useState('');
  const [titleError, setTitleError] = useState('');
  const [formError, setFormError] = useState('');
  const editorRef = useRef<HTMLDivElement>(null);

  const [createNote, { isLoading: creating }] = useCreateLeadNoteMutation();
  const [updateNote, { isLoading: updating }] = useUpdateLeadNoteMutation();
  const saving = creating || updating;

  useEffect(() => {
    if (!existing) return;
    setTitle(existing.title || '');
    setNoteType(existing.note_type === 'private' ? 'private' : 'public');
    setDetailsHtml(existing.details || '');
    if (editorRef.current) editorRef.current.innerHTML = existing.details || '';
  }, [existing]);

  const runCmd = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    setDetailsHtml(editorRef.current?.innerHTML || '');
  };

  const save = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitleError('Note title is required');
      return;
    }
    setTitleError('');
    setFormError('');

    const details = editorRef.current?.innerHTML || detailsHtml;
    const body = {
      title: trimmed,
      note_type: noteType,
      details,
    };

    try {
      if (isEdit && noteId) {
        await updateNote({ leadId, id: noteId, ...body }).unwrap();
      } else {
        await createNote({ leadId, ...body }).unwrap();
      }
      onClose?.();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save note.')
          : 'Could not save note.';
      setFormError(message);
    }
  };

  return (
    <form
      className="form-card"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <div className="form-section-title">Lead Note Details</div>
      <div className="form-body">
        {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="form-grid form-grid-2">
          <div className="form-group">
            <label className="form-label">Note Title<span className="req">*</span></label>
            <input
              className={`form-control ${titleError ? 'is-invalid' : ''}`}
              placeholder="Enter note title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            {titleError && <span className="field-error">{titleError}</span>}
          </div>

          <div className="form-group">
            <label className="form-label">Note Type</label>
            <div className="radio-row">
              <label className="form-radio">
                <input
                  type="radio"
                  name="note_type"
                  checked={noteType === 'public'}
                  onChange={() => setNoteType('public')}
                />
                Public
              </label>
              <label className="form-radio">
                <input
                  type="radio"
                  name="note_type"
                  checked={noteType === 'private'}
                  onChange={() => setNoteType('private')}
                />
                Private
              </label>
            </div>
          </div>
        </div>

        <div className="form-group" style={{ marginTop: 8 }}>
          <label className="form-label">Note Detail</label>
          <div className="rich-editor">
            <div className="rich-toolbar">
              <button type="button" title="Bold" onClick={() => runCmd('bold')}><b>B</b></button>
              <button type="button" title="Italic" onClick={() => runCmd('italic')}><i>I</i></button>
              <button type="button" title="Underline" onClick={() => runCmd('underline')}><u>U</u></button>
              <span className="rich-toolbar-sep" />
              <button type="button" title="Bullet list" onClick={() => runCmd('insertUnorderedList')}>• List</button>
              <button type="button" title="Numbered list" onClick={() => runCmd('insertOrderedList')}>1. List</button>
              <span className="rich-toolbar-sep" />
              <button
                type="button"
                title="Clear formatting"
                onClick={() => {
                  if (!editorRef.current) return;
                  editorRef.current.innerText = stripHtml(editorRef.current.innerHTML);
                  setDetailsHtml(editorRef.current.innerHTML);
                }}
              >
                Clear
              </button>
            </div>
            <div
              ref={editorRef}
              className="rich-editor-body"
              contentEditable
              role="textbox"
              aria-multiline="true"
              data-placeholder="Write note details…"
              onInput={() => setDetailsHtml(editorRef.current?.innerHTML || '')}
              suppressContentEditableWarning
            />
          </div>
        </div>
      </div>

      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <IconCheck size={16} /> Save
        </button>
        <button type="button" className="btn btn-ghost link-cancel" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
