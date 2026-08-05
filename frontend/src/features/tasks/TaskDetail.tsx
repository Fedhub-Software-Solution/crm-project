import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import PageTabs from '../../shared/components/PageTabs';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import SlideOver from '../../shared/components/SlideOver';
import TaskForm from './TaskForm';
import { Avatar, RowActions, fmtDate, fmtRelative } from '../../shared/components/common';
import { IconCheck, IconClose, IconPlus, IconTrash } from '../../shared/components/Icons';
import {
  useGetTaskQuery,
  useDeleteTaskMutation,
  useDuplicateTaskMutation,
  usePinTaskMutation,
  useMarkTaskCompleteMutation,
  useMarkTaskIncompleteMutation,
  useGetTaskFilesQuery,
  useCreateTaskFileMutation,
  useDeleteTaskFileMutation,
  useGetTaskSubTasksQuery,
  useCreateTaskSubTaskMutation,
  useDeleteTaskSubTaskMutation,
  useGetTaskCommentsQuery,
  useCreateTaskCommentMutation,
  useDeleteTaskCommentMutation,
  useGetTaskNotesListQuery,
  useCreateTaskNoteItemMutation,
  useDeleteTaskNoteItemMutation,
  useGetTaskTimesheetsQuery,
  useStartTaskTimerMutation,
  useStopTaskTimerMutation,
  useDeleteTaskTimesheetMutation,
  useGetTaskHistoryQuery,
  useGetUsersQuery,
} from '../../shared/api/api';

const TABS = ['Files', 'Sub Task', 'Comment', 'Timesheet', 'Notes', 'History'] as const;
type TabName = (typeof TABS)[number];

const tabSlug = (tab: TabName) => {
  if (tab === 'Sub Task') return 'subtask';
  return tab.toLowerCase();
};

function tabFromSlug(value: string | null): TabName {
  if (value === 'subtask') return 'Sub Task';
  if (value === 'comment') return 'Comment';
  if (value === 'timesheet') return 'Timesheet';
  if (value === 'notes') return 'Notes';
  if (value === 'history') return 'History';
  return 'Files';
}

async function readFileAsDataUrl(file: File) {
  if (file.size > 5 * 1024 * 1024) throw new Error('File must be under 5MB');
  return new Promise<{ url: string; size: number; mime: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ url: String(reader.result), size: file.size, mime: file.type });
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function RichComposer({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) ref.current.innerHTML = value || '';
  }, [value]);
  const run = (cmd: string, val?: string) => {
    ref.current?.focus();
    document.execCommand(cmd, false, val);
    onChange(ref.current?.innerHTML || '');
  };
  return (
    <div className="rich-editor">
      <div className="rich-toolbar">
        <button type="button" onClick={() => run('bold')}><b>B</b></button>
        <button type="button" onClick={() => run('italic')}><i>I</i></button>
        <button type="button" onClick={() => run('underline')}><u>U</u></button>
        <button type="button" onClick={() => run('insertUnorderedList')}>• List</button>
        <button type="button" onClick={() => run('insertOrderedList')}>1. List</button>
      </div>
      <div
        ref={ref}
        className="rich-editor-body"
        contentEditable
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder || ''}
        onInput={() => onChange(ref.current?.innerHTML || '')}
        suppressContentEditableWarning
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="task-view-field">
      <div className="task-view-label">{label}</div>
      <div className="task-view-value">{children}</div>
    </div>
  );
}

function fmtDateTime(d?: string | null) {
  if (!d) return '--';
  const date = new Date(d);
  return `${fmtDate(d)} ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true })}`;
}

export default function TaskDetail() {
  const { id } = useParams<{ id: string }>();
  const taskId = Number(id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<TabName>(tabFromSlug(searchParams.get('tab')));
  const [toast, setToast] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingFileDelete, setPendingFileDelete] = useState<number | null>(null);

  const [subForm, setSubForm] = useState({ title: '', start_date: '', due_date: '', assigned_to: '', description: '' });
  const [subOpen, setSubOpen] = useState(true);
  const [pendingSubDelete, setPendingSubDelete] = useState<number | null>(null);

  const [commentHtml, setCommentHtml] = useState('');
  const [pendingCommentDelete, setPendingCommentDelete] = useState<number | null>(null);

  const [noteHtml, setNoteHtml] = useState('');
  const [pendingNoteDelete, setPendingNoteDelete] = useState<number | null>(null);

  const [pendingTimesheetDelete, setPendingTimesheetDelete] = useState<number | null>(null);

  const { data: task, isLoading, isError } = useGetTaskQuery(taskId, { skip: !taskId });
  const { data: files = [], isLoading: filesLoading } = useGetTaskFilesQuery(taskId, { skip: !taskId || activeTab !== 'Files' });
  const { data: subtasks = [], isLoading: subLoading } = useGetTaskSubTasksQuery(taskId, { skip: !taskId || activeTab !== 'Sub Task' });
  const { data: comments = [], isLoading: commentsLoading } = useGetTaskCommentsQuery(taskId, { skip: !taskId || activeTab !== 'Comment' });
  const { data: notes = [], isLoading: notesLoading } = useGetTaskNotesListQuery(taskId, { skip: !taskId || activeTab !== 'Notes' });
  const { data: timesheets = [], isLoading: timesheetsLoading } = useGetTaskTimesheetsQuery(taskId, { skip: !taskId || activeTab !== 'Timesheet' });
  const { data: history = [], isLoading: historyLoading } = useGetTaskHistoryQuery(taskId, { skip: !taskId || activeTab !== 'History' });
  const { data: users = [] } = useGetUsersQuery();

  const [deleteTask] = useDeleteTaskMutation();
  const [duplicateTask] = useDuplicateTaskMutation();
  const [pinTask] = usePinTaskMutation();
  const [markComplete, { isLoading: completing }] = useMarkTaskCompleteMutation();
  const [markIncomplete, { isLoading: incompleting }] = useMarkTaskIncompleteMutation();
  const [createFile] = useCreateTaskFileMutation();
  const [deleteFile] = useDeleteTaskFileMutation();
  const [createSubTask] = useCreateTaskSubTaskMutation();
  const [deleteSubTask] = useDeleteTaskSubTaskMutation();
  const [createComment] = useCreateTaskCommentMutation();
  const [deleteComment] = useDeleteTaskCommentMutation();
  const [createNote] = useCreateTaskNoteItemMutation();
  const [deleteNote] = useDeleteTaskNoteItemMutation();
  const [startTimer, { isLoading: startingTimer }] = useStartTaskTimerMutation();
  const [stopTimer, { isLoading: stoppingTimer }] = useStopTaskTimerMutation();
  const [deleteTimesheet] = useDeleteTaskTimesheetMutation();

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const switchTab = (tab: TabName) => {
    setActiveTab(tab);
    if (tab === 'Files') setSearchParams({}, { replace: true });
    else setSearchParams({ tab: tabSlug(tab) }, { replace: true });
  };

  const tabItems = useMemo(
    () =>
      TABS.map((tab) => {
        let label: string = tab;
        if (tab === 'Sub Task') label = `Sub Task (${task?.subtasks_count ?? 0})`;
        if (tab === 'Timesheet') label = `Timesheet (${task?.timesheets_count ?? 0})`;
        return { value: tab, label };
      }),
    [task?.subtasks_count, task?.timesheets_count]
  );

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await readFileAsDataUrl(file);
      await createFile({
        taskId,
        file_name: file.name,
        file_url: payload.url,
        file_size: payload.size,
        mime_type: payload.mime,
      }).unwrap();
      setToast('File uploaded.');
    } catch (err: unknown) {
      window.alert(err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  const submitSubTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!subForm.title.trim()) return;
    await createSubTask({
      taskId,
      title: subForm.title.trim(),
      start_date: subForm.start_date || undefined,
      due_date: subForm.due_date || undefined,
      assigned_to: subForm.assigned_to || null,
      description: subForm.description || undefined,
    }).unwrap();
    setSubForm({ title: '', start_date: '', due_date: '', assigned_to: '', description: '' });
    setToast('Sub task added.');
  };

  const submitComment = async () => {
    const text = commentHtml.replace(/<[^>]+>/g, '').trim();
    if (!text) return;
    await createComment({ taskId, message: commentHtml }).unwrap();
    setCommentHtml('');
    setToast('Comment added.');
  };

  const submitNote = async () => {
    const text = noteHtml.replace(/<[^>]+>/g, '').trim();
    if (!text) return;
    await createNote({ taskId, note: noteHtml }).unwrap();
    setNoteHtml('');
    setToast('Note added.');
  };

  if (!taskId) {
    navigate('/work/tasks', { replace: true });
    return null;
  }
  if (isLoading) return <div className="page-loading">Loading task…</div>;
  if (isError || !task) return <div className="page-loading">Task not found.</div>;

  const isComplete = String(task.status_name || '').toLowerCase() === 'completed';

  return (
    <>
      <Header title={`Task # ${task.code || task.id}`} breadcrumb={`Tasks • ${task.code || task.id}`} />
      {toast && <div className="toast-success">{toast}</div>}

      <div className="page-body">
        <div className="task-view-header">
          <div>
            <div className="task-view-code">Task # {task.code || task.id}</div>
            <h1 className="task-view-title">{task.title}</h1>
          </div>
          <div className="task-view-header-actions">
            {!isComplete && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={completing}
                onClick={() =>
                  void markComplete(taskId)
                    .unwrap()
                    .then(() => setToast('Task marked as complete.'))
                }
              >
                <IconCheck size={16} /> Mark As Complete
              </button>
            )}
            {task.timer_running ? (
              <button
                type="button"
                className="btn"
                disabled={stoppingTimer}
                onClick={() =>
                  void stopTimer({ id: taskId })
                    .unwrap()
                    .then(() => setToast('Timer stopped.'))
                }
              >
                Stop Timer
              </button>
            ) : (
              <button
                type="button"
                className="btn"
                disabled={startingTimer || isComplete}
                onClick={() =>
                  void startTimer(taskId)
                    .unwrap()
                    .then(() => setToast('Timer started.'))
                    .catch((err: unknown) => {
                      const message =
                        err && typeof err === 'object' && 'data' in err
                          ? String((err as { data?: { message?: string } }).data?.message || 'Could not start timer.')
                          : 'Could not start timer.';
                      window.alert(message);
                    })
                }
              >
                ▶ Start Timer
              </button>
            )}
            <RowActions
              onEdit={() => setEditOpen(true)}
              onDuplicate={() =>
                void duplicateTask(taskId).unwrap().then(() => setToast('Task duplicated.'))
              }
              onPin={() =>
                void pinTask(taskId).unwrap().then((t) => setToast(t.is_pinned ? 'Task pinned.' : 'Task unpinned.'))
              }
              pinLabel="Pin Task"
              onDelete={() => setDeleteOpen(true)}
            />
          </div>
        </div>

        <div className="task-view-layout">
          <div className="detail-card task-view-main">
            {isComplete && (
              <div className="task-incomplete-action">
                <button
                  type="button"
                  className="btn"
                  disabled={incompleting}
                  onClick={() =>
                    void markIncomplete(taskId)
                      .unwrap()
                      .then(() => setToast('Task marked as incomplete.'))
                  }
                >
                  <IconClose size={16} /> Mark As Incomplete
                </button>
              </div>
            )}
            <div className="task-view-grid">
              <Field label="Project">
                {task.project_name ? (
                  <span className="with-dot"><span className="badge-dot" style={{ background: '#3b82f6' }} />{task.project_name}</span>
                ) : '--'}
              </Field>
              <Field label="Priority">
                <span className="with-dot">
                  <span
                    className="badge-dot"
                    style={{
                      background:
                        task.priority === 'High' ? '#ef4444' : task.priority === 'Low' ? '#22c55e' : '#f59e0b',
                    }}
                  />
                  {task.priority}
                </span>
              </Field>
              <Field label="Assigned To">
                {task.assignee_name ? (
                  <div>
                    <div className="name-cell">
                      <Avatar name={task.assignee_name} url={task.assignee_avatar} sm />
                      <span className="cell-primary">{task.assignee_name}</span>
                    </div>
                    <div className="cell-muted" style={{ marginTop: 4 }}>1 person assigned</div>
                  </div>
                ) : (
                  '--'
                )}
              </Field>
              <Field label="Short Code">{task.code || '--'}</Field>
              <Field label="Milestones">{task.milestone_title || '--'}</Field>
              <Field label="Label">--</Field>
              <Field label="Task category">{task.category_name || '--'}</Field>
            </div>
            <div className="task-view-description">
              <div className="task-view-label">Description</div>
              {task.description ? (
                <div className="detail-content" dangerouslySetInnerHTML={{ __html: task.description }} />
              ) : (
                <div className="cell-muted">--</div>
              )}
            </div>
          </div>

          <div className="detail-card task-view-side">
            <div className="task-side-row">
              <span>Status</span>
              <strong className="with-dot">
                <span className="badge-dot" style={{ background: task.status_color || '#ef4444' }} />
                {task.status_name || '--'}
              </strong>
            </div>
            <div className="task-side-row"><span>Created On</span><strong>{fmtDateTime(task.created_at)}</strong></div>
            <div className="task-side-row"><span>Start Date</span><strong>{fmtDate(task.start_date)}</strong></div>
            <div className="task-side-row">
              <span>Due Date</span>
              <strong>{task.without_due_date ? '--' : fmtDate(task.due_date)}</strong>
            </div>
            <div className="task-side-row">
              <span>Hours Logged</span>
              <strong>{task.hours_logged_label || '0s'}</strong>
            </div>
          </div>
        </div>

        <div className="detail-card" style={{ marginTop: 16 }}>
          <PageTabs items={tabItems} value={activeTab} onChange={(tab) => switchTab(tab as TabName)} />

          <div className="detail-card-body">
            {activeTab === 'Files' && (
              <>
                <button type="button" className="btn btn-link" onClick={() => fileInputRef.current?.click()}>
                  <IconPlus size={14} /> Upload File
                </button>
                <input ref={fileInputRef} type="file" hidden onChange={(e) => void handleUpload(e)} />
                {filesLoading ? (
                  <div className="empty-state">Loading files…</div>
                ) : files.length === 0 ? (
                  <div className="empty-state">- No file uploaded. -</div>
                ) : (
                  <div className="task-file-list">
                    {files.map((file) => (
                      <div key={file.id} className="task-file-row">
                        <a href={file.file_url} download={file.file_name} className="cell-link">{file.file_name}</a>
                        <span className="cell-muted">{fmtRelative(file.created_at)}</span>
                        <button type="button" className="btn btn-sm" onClick={() => setPendingFileDelete(file.id)}>
                          <IconTrash size={14} /> Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === 'Sub Task' && (
              <>
                {subOpen && (
                  <form className="inline-panel" onSubmit={(e) => void submitSubTask(e)}>
                    <div className="form-group">
                      <label className="form-label">Title<span className="req">*</span></label>
                      <input
                        className="form-control"
                        placeholder="Enter a task title"
                        value={subForm.title}
                        onChange={(e) => setSubForm((f) => ({ ...f, title: e.target.value }))}
                      />
                    </div>
                    <div className="form-grid form-grid-3">
                      <div className="form-group">
                        <label className="form-label">Start Date</label>
                        <input type="date" className="form-control" value={subForm.start_date} onChange={(e) => setSubForm((f) => ({ ...f, start_date: e.target.value }))} />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Due Date</label>
                        <input type="date" className="form-control" value={subForm.due_date} onChange={(e) => setSubForm((f) => ({ ...f, due_date: e.target.value }))} />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Assigned To</label>
                        <select className="form-control" value={subForm.assigned_to} onChange={(e) => setSubForm((f) => ({ ...f, assigned_to: e.target.value }))}>
                          <option value="">---</option>
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>{u.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Description</label>
                      <textarea
                        className="form-control"
                        rows={4}
                        value={subForm.description}
                        onChange={(e) => setSubForm((f) => ({ ...f, description: e.target.value }))}
                      />
                    </div>
                    <div className="contract-comment-actions" style={{ justifyContent: 'flex-end' }}>
                      <button type="button" className="btn btn-ghost" onClick={() => setSubOpen(false)}>Cancel</button>
                      <button type="submit" className="btn btn-primary">Submit</button>
                    </div>
                  </form>
                )}
                {!subOpen && (
                  <button type="button" className="btn btn-primary" onClick={() => setSubOpen(true)}>
                    <IconPlus size={14} /> Add Sub Task
                  </button>
                )}
                {subLoading ? (
                  <div className="empty-state">Loading sub tasks…</div>
                ) : subtasks.length === 0 ? (
                  <div className="empty-state">No sub tasks yet.</div>
                ) : (
                  <div className="task-file-list" style={{ marginTop: 14 }}>
                    {subtasks.map((item) => (
                      <div key={item.id} className="task-file-row">
                        <div>
                          <div className="cell-primary">{item.title}</div>
                          <div className="cell-muted">
                            {fmtDate(item.start_date)} → {fmtDate(item.due_date)} · {item.assignee_name || 'Unassigned'}
                          </div>
                        </div>
                        <button type="button" className="btn btn-sm" onClick={() => setPendingSubDelete(item.id)}>
                          <IconTrash size={14} /> Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === 'Comment' && (
              <>
                <div className="composer-row">
                  <Avatar name="You" sm />
                  <div style={{ flex: 1 }}>
                    <RichComposer value={commentHtml} onChange={setCommentHtml} placeholder="Write a comment…" />
                    <div className="contract-comment-actions" style={{ justifyContent: 'flex-end' }}>
                      <button type="button" className="btn btn-ghost" onClick={() => setCommentHtml('')}>Cancel</button>
                      <button type="button" className="btn btn-primary" onClick={() => void submitComment()}>Submit</button>
                    </div>
                  </div>
                </div>
                {commentsLoading ? (
                  <div className="empty-state">Loading comments…</div>
                ) : comments.length === 0 ? (
                  <div className="empty-state">No comments yet.</div>
                ) : (
                  <div className="contract-discussion-list">
                    {comments.map((item) => (
                      <div key={item.id} className="contract-discussion-item">
                        <Avatar name={item.user_name || 'User'} url={item.user_avatar} sm />
                        <div>
                          <div className="contract-discussion-meta">
                            <strong>{item.user_name || 'User'}</strong>
                            <span className="cell-muted">{fmtRelative(item.created_at)}</span>
                          </div>
                          <div dangerouslySetInnerHTML={{ __html: item.message }} />
                        </div>
                        <RowActions onDelete={() => setPendingCommentDelete(item.id)} />
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === 'Timesheet' && (
              <>
                <div className="contract-comment-actions" style={{ marginBottom: 12 }}>
                  {task.timer_running ? (
                    <button type="button" className="btn btn-primary" disabled={stoppingTimer} onClick={() => void stopTimer({ id: taskId })}>
                      Stop Timer
                    </button>
                  ) : (
                    <button type="button" className="btn btn-primary" disabled={startingTimer || isComplete} onClick={() => void startTimer(taskId)}>
                      ▶ Start Timer
                    </button>
                  )}
                </div>
                {timesheetsLoading ? (
                  <div className="empty-state">Loading timesheet…</div>
                ) : timesheets.length === 0 ? (
                  <div className="empty-state">No timesheet entries.</div>
                ) : (
                  <div className="task-file-list">
                    {timesheets.map((entry) => (
                      <div key={entry.id} className="task-file-row">
                        <div>
                          <div className="cell-primary">
                            {entry.is_running ? 'Running…' : entry.duration_label || `${entry.minutes}m`}
                          </div>
                          <div className="cell-muted">
                            {entry.user_name || 'User'} · {fmtDateTime(entry.started_at)}
                            {entry.ended_at ? ` → ${fmtDateTime(entry.ended_at)}` : ''}
                          </div>
                        </div>
                        {!entry.is_running && (
                          <button type="button" className="btn btn-sm" onClick={() => setPendingTimesheetDelete(entry.id)}>
                            <IconTrash size={14} /> Delete
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === 'Notes' && (
              <>
                <div className="composer-row">
                  <Avatar name="You" sm />
                  <div style={{ flex: 1 }}>
                    <RichComposer value={noteHtml} onChange={setNoteHtml} placeholder="Write a note…" />
                    <div className="contract-comment-actions" style={{ justifyContent: 'flex-end' }}>
                      <button type="button" className="btn btn-ghost" onClick={() => setNoteHtml('')}>Cancel</button>
                      <button type="button" className="btn btn-primary" onClick={() => void submitNote()}>Submit</button>
                    </div>
                  </div>
                </div>
                {notesLoading ? (
                  <div className="empty-state">Loading notes…</div>
                ) : notes.length === 0 ? (
                  <div className="empty-state">No notes yet.</div>
                ) : (
                  <div className="contract-discussion-list">
                    {notes.map((item) => (
                      <div key={item.id} className="contract-discussion-item">
                        <Avatar name={item.user_name || 'User'} url={item.user_avatar} sm />
                        <div>
                          <div className="contract-discussion-meta">
                            <strong>{item.user_name || 'User'}</strong>
                            <span className="cell-muted">{fmtRelative(item.created_at)}</span>
                          </div>
                          <div dangerouslySetInnerHTML={{ __html: item.note }} />
                        </div>
                        <RowActions onDelete={() => setPendingNoteDelete(item.id)} />
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === 'History' && (
              historyLoading ? (
                <div className="empty-state">Loading history…</div>
              ) : history.length === 0 ? (
                <div className="empty-state">No history yet.</div>
              ) : (
                <div className="task-history-list">
                  {history.map((item) => (
                    <div key={item.id} className="task-history-item">
                      <Avatar name={item.user_name || 'System'} url={item.user_avatar} sm />
                      <div>
                        <div className="cell-primary">{item.action.replace(/_/g, ' ')}</div>
                        <div className="cell-muted">{item.details || '--'}</div>
                        <div className="cell-muted">{fmtRelative(item.created_at)} · {item.user_name || 'System'}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      </div>

      <SlideOver
        open={editOpen}
        title={task?.is_recurring ? 'Update Recurring Task' : 'Update Task'}
        onClose={() => setEditOpen(false)}
      >
        {editOpen && (
          <TaskForm
            key={`edit-${taskId}`}
            id={taskId}
            recurringMode={Boolean(task?.is_recurring)}
            onClose={() => setEditOpen(false)}
            onSaved={() => setEditOpen(false)}
          />
        )}
      </SlideOver>

      <ConfirmDialog
        open={deleteOpen}
        loading={deleting}
        onCancel={() => { if (!deleting) setDeleteOpen(false); }}
        onConfirm={async () => {
          setDeleting(true);
          try {
            await deleteTask(taskId).unwrap();
            navigate('/work/tasks');
          } catch {
            setDeleting(false);
          }
        }}
      />
      <ConfirmDialog open={pendingFileDelete !== null} onCancel={() => setPendingFileDelete(null)} onConfirm={async () => {
        if (!pendingFileDelete) return;
        await deleteFile({ taskId, id: pendingFileDelete }).unwrap();
        setPendingFileDelete(null);
      }} />
      <ConfirmDialog open={pendingSubDelete !== null} onCancel={() => setPendingSubDelete(null)} onConfirm={async () => {
        if (!pendingSubDelete) return;
        await deleteSubTask({ taskId, id: pendingSubDelete }).unwrap();
        setPendingSubDelete(null);
      }} />
      <ConfirmDialog open={pendingCommentDelete !== null} onCancel={() => setPendingCommentDelete(null)} onConfirm={async () => {
        if (!pendingCommentDelete) return;
        await deleteComment({ taskId, id: pendingCommentDelete }).unwrap();
        setPendingCommentDelete(null);
      }} />
      <ConfirmDialog open={pendingNoteDelete !== null} onCancel={() => setPendingNoteDelete(null)} onConfirm={async () => {
        if (!pendingNoteDelete) return;
        await deleteNote({ taskId, id: pendingNoteDelete }).unwrap();
        setPendingNoteDelete(null);
      }} />
      <ConfirmDialog open={pendingTimesheetDelete !== null} onCancel={() => setPendingTimesheetDelete(null)} onConfirm={async () => {
        if (!pendingTimesheetDelete) return;
        await deleteTimesheet({ taskId, id: pendingTimesheetDelete }).unwrap();
        setPendingTimesheetDelete(null);
      }} />
    </>
  );
}
