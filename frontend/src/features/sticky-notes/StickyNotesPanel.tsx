import { useEffect, useRef, useState } from 'react';
import SlideOver from '../../shared/components/SlideOver';
import {
  useGetStickyNotesQuery,
  useCreateStickyNoteMutation,
  useUpdateStickyNoteMutation,
  useDeleteStickyNoteMutation,
} from '../../shared/api/api';
import { IconPlus, IconCheck, IconDots } from '../../shared/components/Icons';
import { fmtDate } from '../../shared/components/common';
import type { StickyNote, StickyNoteInput } from '../../shared/types';

export const NOTE_COLORS = [
  { value: '#3b82f6', label: 'Blue' },
  { value: '#ef4444', label: 'Red' },
  { value: '#22c55e', label: 'Green' },
  { value: '#f59e0b', label: 'Amber' },
  { value: '#a855f7', label: 'Purple' },
  { value: '#06b6d4', label: 'Cyan' },
  { value: '#ec4899', label: 'Pink' },
  { value: '#64748b', label: 'Slate' },
];

interface NoteCardProps {
  note: StickyNote;
  onEdit: (note: StickyNote) => void;
  onDelete: (id: number) => void;
}

function NoteCard({ note, onEdit, onDelete }: NoteCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div className="sticky-note-card">
      <div className="sticky-note-top">
        <div className="sticky-note-text">{note.note}</div>
        <div className="row-actions" ref={menuRef}>
          <button type="button" className="actions-btn" onClick={() => setMenuOpen((o) => !o)}>
            <IconDots size={16} />
          </button>
          {menuOpen && (
            <div className="actions-menu">
              <button type="button" onClick={() => { setMenuOpen(false); onEdit(note); }}>Edit</button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  setMenuOpen(false);
                  if (window.confirm('Delete this note?')) onDelete(note.id);
                }}
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="sticky-note-footer">
        <span className="sticky-note-date">{fmtDate(note.created_at)}</span>
        <span className="badge-dot" style={{ background: note.color || '#3b82f6' }} />
      </div>
    </div>
  );
}

interface NoteFormProps {
  initial?: StickyNote | null;
  onSave: (payload: StickyNoteInput) => Promise<void>;
  onCancel: () => void;
  saving?: boolean;
}

function NoteForm({ initial, onSave, onCancel, saving }: NoteFormProps) {
  const [color, setColor] = useState(initial?.color || '#3b82f6');
  const [note, setNote] = useState(initial?.note || '');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    await onSave({ note: note.trim(), color });
  };

  return (
    <form className="form-card" onSubmit={submit}>
      <div className="form-section-title">Note Details</div>
      <div className="form-body">
        <div className="form-group" style={{ maxWidth: 280 }}>
          <label className="form-label">Color Code</label>
          <div className="select-with-dot">
            <span className="badge-dot" style={{ background: color }} />
            <select className="form-control" value={color} onChange={(e) => setColor(e.target.value)}>
              {NOTE_COLORS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-group" style={{ marginTop: 18 }}>
          <label className="form-label">Note</label>
          <textarea
            className="form-control"
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Write your note…"
            required
          />
        </div>
      </div>
      <div className="form-footer">
        <button type="submit" className="btn btn-primary" disabled={saving || !note.trim()}>
          <IconCheck size={16} /> Save
        </button>
        <button type="button" className="btn btn-ghost link-cancel" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

interface StickyNotesPanelProps {
  open: boolean;
  onClose?: () => void;
}

type View = 'list' | 'add' | 'edit';

export default function StickyNotesPanel({ open, onClose }: StickyNotesPanelProps) {
  const [view, setView] = useState<View>('list');
  const [editing, setEditing] = useState<StickyNote | null>(null);
  const { data: notes = [], isLoading } = useGetStickyNotesQuery(undefined, { skip: !open });
  const [createNote, { isLoading: creating }] = useCreateStickyNoteMutation();
  const [updateNote, { isLoading: updating }] = useUpdateStickyNoteMutation();
  const [deleteNote] = useDeleteStickyNoteMutation();

  useEffect(() => {
    if (!open) {
      setView('list');
      setEditing(null);
    }
  }, [open]);

  const title = view === 'add' ? 'Add Note' : view === 'edit' ? 'Update Note' : 'Sticky Notes';

  const handleClose = () => {
    if (view !== 'list') {
      setView('list');
      setEditing(null);
      return;
    }
    onClose?.();
  };

  const handleSave = async (payload: StickyNoteInput) => {
    if (view === 'edit' && editing) {
      await updateNote({ id: editing.id, ...payload }).unwrap();
    } else {
      await createNote(payload).unwrap();
    }
    setView('list');
    setEditing(null);
  };

  return (
    <SlideOver open={open} title={title} onClose={handleClose}>
      {view === 'list' ? (
        <div className="sticky-notes-panel">
          <button type="button" className="btn btn-primary" onClick={() => setView('add')}>
            <IconPlus size={16} /> Add Note
          </button>

          {isLoading ? (
            <div className="empty-state">Loading…</div>
          ) : notes.length === 0 ? (
            <div className="empty-state">No sticky notes yet. Click Add Note to create one.</div>
          ) : (
            <div className="sticky-notes-grid">
              {notes.map((n) => (
                <NoteCard
                  key={n.id}
                  note={n}
                  onEdit={(note) => { setEditing(note); setView('edit'); }}
                  onDelete={(id) => deleteNote(id)}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <NoteForm
          key={editing?.id || 'add'}
          initial={editing}
          saving={creating || updating}
          onSave={handleSave}
          onCancel={() => { setView('list'); setEditing(null); }}
        />
      )}
    </SlideOver>
  );
}
