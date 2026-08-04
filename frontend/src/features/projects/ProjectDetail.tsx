import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import PageTabs from '../../shared/components/PageTabs';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import { Avatar, RowActions, money, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch, IconTrash, IconCheck } from '../../shared/components/Icons';
import {
  useGetProjectQuery,
  useGetProjectOverviewQuery,
  useGetProjectMembersDetailQuery,
  useAddProjectMembersMutation,
  useUpdateProjectMemberMutation,
  useDeleteProjectMemberMutation,
  useGetProjectFilesQuery,
  useCreateProjectFileMutation,
  useDeleteProjectFileMutation,
  useGetProjectMilestonesQuery,
  useGetProjectTaskStatusesQuery,
  useCreateProjectTaskStatusMutation,
  useGetProjectTasksQuery,
  useCreateProjectTaskMutation,
  useUpdateProjectTaskStatusMutation,
  useDeleteProjectTaskMutation,
  useGetUsersQuery,
  useDeleteProjectMutation,
  useArchiveProjectMutation,
  usePinProjectMutation,
  useDuplicateProjectMutation,
  useGetTaskPrioritiesQuery,
} from '../../shared/api/api';
import type { ProjectFile, ProjectMemberUser, ProjectTask } from '../../shared/types';

const TABS = [
  'Overview',
  'Members',
  'Files',
  'Tasks',
  'Task Board',
] as const;
type TabName = (typeof TABS)[number];

const tabSlug = (tab: TabName) => {
  if (tab === 'Task Board') return 'task-board';
  return tab.toLowerCase().replace(/\s+/g, '-');
};

function tabFromSlug(value: string | null): TabName {
  if (!value) return 'Overview';
  const match = TABS.find((t) => tabSlug(t) === value);
  return match || 'Overview';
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

function ProgressGauge({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, value || 0));
  const r = 54;
  const c = 2 * Math.PI * r;
  const half = c / 2;
  const offset = half - (half * pct) / 100;
  return (
    <div className="progress-gauge">
      <svg viewBox="0 0 140 90" className="progress-gauge-svg">
        <path d="M16 76 A54 54 0 0 1 124 76" fill="none" stroke="#e5e7eb" strokeWidth="12" strokeLinecap="round" />
        <path
          d="M16 76 A54 54 0 0 1 124 76"
          fill="none"
          stroke="#22c55e"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${half} ${c}`}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="progress-gauge-value">{pct}%</div>
    </div>
  );
}

function MiniBarChart({
  planned,
  actual,
  plannedLabel = 'Planned',
  actualLabel = 'Actual',
}: {
  planned: number;
  actual: number;
  plannedLabel?: string;
  actualLabel?: string;
}) {
  const max = Math.max(planned, actual, 1);
  return (
    <div className="mini-bar-chart">
      <div className="mini-bar-col">
        <div className="mini-bar" style={{ height: `${(planned / max) * 120}px`, background: '#22c55e' }} />
        <span>{plannedLabel}</span>
        <strong>{planned}</strong>
      </div>
      <div className="mini-bar-col">
        <div className="mini-bar" style={{ height: `${(actual / max) * 120}px`, background: '#ef4444' }} />
        <span>{actualLabel}</span>
        <strong>{actual}</strong>
      </div>
    </div>
  );
}

function TaskPie({ items }: { items: Array<{ name: string; color: string; count: number }> }) {
  const total = items.reduce((s, i) => s + i.count, 0) || 1;
  let angle = 0;
  const slices = items.map((item) => {
    const start = angle;
    const sweep = (item.count / total) * 360;
    angle += sweep;
    return { ...item, start, sweep };
  });
  const gradient = slices
    .map((s) => `${s.color} ${s.start}deg ${s.start + s.sweep}deg`)
    .join(', ');
  return (
    <div className="task-pie-wrap">
      <div className="task-pie" style={{ background: `conic-gradient(${gradient || '#e5e7eb 0deg 360deg'})` }} />
      <div className="task-pie-legend">
        {items.map((item) => (
          <div key={item.name} className="task-pie-legend-item">
            <span className="badge-dot" style={{ background: item.color }} />
            {item.name}: {item.count}
          </div>
        ))}
      </div>
    </div>
  );
}

function PriorityBadge({ priority }: { priority?: string }) {
  const p = (priority || 'Medium').toLowerCase();
  const cls = p === 'high' ? 'priority-high' : p === 'low' ? 'priority-low' : 'priority-medium';
  return <span className={`priority-badge ${cls}`}>{priority || 'Medium'}</span>;
}

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<TabName>(tabFromSlug(searchParams.get('tab')));
  const [toast, setToast] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [memberPicker, setMemberPicker] = useState<string[]>([]);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [pendingMemberDelete, setPendingMemberDelete] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingFileDelete, setPendingFileDelete] = useState<number | null>(null);

  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('hide_completed');
  const [taskAssignee, setTaskAssignee] = useState('all');
  const [taskMilestone, setTaskMilestone] = useState('all');
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: '',
    priority: 'Medium',
    start_date: '',
    due_date: '',
    assigned_to: '',
    status_id: '',
    milestone_id: '',
    estimated_minutes: '0',
  });
  const [pendingTaskDelete, setPendingTaskDelete] = useState<number | null>(null);
  const [newStatusName, setNewStatusName] = useState('');
  const [boardSearch, setBoardSearch] = useState('');

  const { data: project, isLoading, isError } = useGetProjectQuery(projectId, { skip: !projectId });
  const { data: overview, isLoading: overviewLoading } = useGetProjectOverviewQuery(projectId, {
    skip: !projectId || activeTab !== 'Overview',
  });
  const { data: members = [], isLoading: membersLoading } = useGetProjectMembersDetailQuery(projectId, {
    skip: !projectId || (activeTab !== 'Members' && activeTab !== 'Tasks' && activeTab !== 'Task Board'),
  });
  const { data: files = [], isLoading: filesLoading } = useGetProjectFilesQuery(projectId, {
    skip: !projectId || activeTab !== 'Files',
  });
  const { data: milestones = [] } = useGetProjectMilestonesQuery(projectId, {
    skip: !projectId || activeTab !== 'Tasks',
  });
  const { data: statuses = [] } = useGetProjectTaskStatusesQuery(projectId, {
    skip: !projectId || (activeTab !== 'Tasks' && activeTab !== 'Task Board'),
  });
  const taskQuery = useMemo(
    () => ({
      projectId,
      search: taskSearch || undefined,
      assigned_to: taskAssignee === 'all' ? undefined : taskAssignee,
      milestone_id: taskMilestone === 'all' ? undefined : taskMilestone,
      hide_completed: taskStatusFilter === 'hide_completed' ? 'true' : undefined,
      status: taskStatusFilter !== 'all' && taskStatusFilter !== 'hide_completed' ? taskStatusFilter : undefined,
    }),
    [projectId, taskSearch, taskAssignee, taskMilestone, taskStatusFilter]
  );
  const { data: tasks = [], isLoading: tasksLoading } = useGetProjectTasksQuery(taskQuery, {
    skip: !projectId || (activeTab !== 'Tasks' && activeTab !== 'Task Board'),
  });
  const { data: users = [] } = useGetUsersQuery();
  const { data: priorities = [] } = useGetTaskPrioritiesQuery();

  const [addMembers] = useAddProjectMembersMutation();
  const [updateMember] = useUpdateProjectMemberMutation();
  const [deleteMember] = useDeleteProjectMemberMutation();
  const [createFile] = useCreateProjectFileMutation();
  const [deleteFile] = useDeleteProjectFileMutation();
  const [createTask] = useCreateProjectTaskMutation();
  const [updateTaskStatus] = useUpdateProjectTaskStatusMutation();
  const [deleteTask] = useDeleteProjectTaskMutation();
  const [createStatus] = useCreateProjectTaskStatusMutation();
  const [deleteProject] = useDeleteProjectMutation();
  const [archiveProject] = useArchiveProjectMutation();
  const [pinProject] = usePinProjectMutation();
  const [duplicateProject] = useDuplicateProjectMutation();

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const switchTab = (tab: TabName) => {
    setActiveTab(tab);
    if (tab === 'Overview') setSearchParams({}, { replace: true });
    else setSearchParams({ tab: tabSlug(tab) }, { replace: true });
  };

  const availableUsers = users.filter((u) => !members.some((m) => m.id === u.id));

  const handleAddMembers = async () => {
    if (!memberPicker.length) return;
    await addMembers({ projectId, user_ids: memberPicker }).unwrap();
    setMemberPicker([]);
    setAddMemberOpen(false);
    setToast('Members added.');
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await readFileAsDataUrl(file);
      await createFile({
        projectId,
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

  const submitTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskForm.title.trim()) return;
    await createTask({
      projectId,
      title: taskForm.title.trim(),
      priority: taskForm.priority,
      start_date: taskForm.start_date || undefined,
      due_date: taskForm.due_date || undefined,
      assigned_to: taskForm.assigned_to || null,
      status_id: taskForm.status_id || null,
      milestone_id: taskForm.milestone_id || null,
      estimated_minutes: Number(taskForm.estimated_minutes) || 0,
    }).unwrap();
    setTaskFormOpen(false);
    setTaskForm({
      title: '',
      priority: 'Medium',
      start_date: '',
      due_date: '',
      assigned_to: '',
      status_id: '',
      milestone_id: '',
      estimated_minutes: '0',
    });
    setToast('Task created.');
  };

  const boardTasks = useMemo(() => {
    const q = boardSearch.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter(
      (t) => t.title.toLowerCase().includes(q) || String(t.code || '').toLowerCase().includes(q)
    );
  }, [tasks, boardSearch]);

  const memberColumns = useMemo<MRT_ColumnDef<ProjectMemberUser>[]>(
    () => [
      {
        id: 'index',
        header: '#',
        size: 50,
        Cell: ({ row }) => row.index + 1,
      },
      {
        accessorKey: 'name',
        header: 'Name',
        Cell: ({ row }) => (
          <div className="name-cell">
            <Avatar name={row.original.name} url={row.original.avatar_url} sm />
            <div>
              <div className="cell-primary">{row.original.name}</div>
              <div className="cell-muted">{row.original.designation || '--'}</div>
            </div>
          </div>
        ),
      },
      {
        id: 'hourly_rate',
        header: 'Hourly Rate',
        size: 140,
        Cell: ({ row }) => (
          <input
            type="number"
            className="form-control form-control-sm"
            defaultValue={Number(row.original.hourly_rate || 0)}
            onBlur={(e) => {
              void updateMember({
                projectId,
                userId: row.original.id,
                hourly_rate: Number(e.target.value) || 0,
                is_admin: Boolean(row.original.is_admin),
              });
            }}
          />
        ),
      },
      {
        id: 'role',
        header: 'User Role',
        size: 160,
        Cell: ({ row }) => (
          <label className="radio-inline">
            <input
              type="radio"
              name={`project-admin-${projectId}`}
              checked={Boolean(row.original.is_admin)}
              onChange={() =>
                void updateMember({
                  projectId,
                  userId: row.original.id,
                  hourly_rate: Number(row.original.hourly_rate || 0),
                  is_admin: true,
                })
              }
            />
            Project Admin
          </label>
        ),
      },
      {
        id: 'actions',
        header: 'Action',
        size: 110,
        enableSorting: false,
        Cell: ({ row }) => (
          <button type="button" className="btn btn-sm" onClick={() => setPendingMemberDelete(row.original.id)}>
            <IconTrash size={14} /> Delete
          </button>
        ),
      },
    ],
    [projectId, updateMember]
  );

  const fileColumns = useMemo<MRT_ColumnDef<ProjectFile>[]>(
    () => [
      {
        accessorKey: 'file_name',
        header: 'File',
        Cell: ({ row }) => (
          <a href={row.original.file_url} download={row.original.file_name} className="cell-link">
            {row.original.file_name}
          </a>
        ),
      },
      {
        accessorKey: 'created_at',
        header: 'Uploaded',
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        Cell: ({ row }) => <RowActions onDelete={() => setPendingFileDelete(row.original.id)} />,
      },
    ],
    []
  );

  const taskColumns = useMemo<MRT_ColumnDef<ProjectTask>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Code',
        size: 100,
        Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'title',
        header: 'Task',
        Cell: ({ row }) => (
          <div>
            <div className="cell-primary">{row.original.title}</div>
            <div className="task-meta-row">
              <PriorityBadge priority={row.original.priority} />
              <span className="cell-muted">{row.original.project_name}</span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'completed_on',
        header: 'Completed On',
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'milestone_title',
        header: 'Milestones',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'start_date',
        header: 'Start Date',
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'due_date',
        header: 'Due Date',
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        id: 'estimated',
        header: 'Estimated Time',
        Cell: ({ row }) => row.original.estimated_time_label || '0s',
      },
      {
        id: 'logged',
        header: 'Hours Logged',
        Cell: ({ row }) => (
          <span className={Number(row.original.logged_minutes) > 0 ? 'text-danger' : ''}>
            {row.original.hours_logged_label || '0s'}
          </span>
        ),
      },
      {
        id: 'assignee',
        header: 'Assigned To',
        Cell: ({ row }) =>
          row.original.assignee_name ? (
            <Avatar name={row.original.assignee_name} url={row.original.assignee_avatar} sm />
          ) : (
            '--'
          ),
      },
      {
        id: 'status',
        header: 'Status',
        size: 150,
        Cell: ({ row }) => (
          <select
            className="toolbar-select"
            value={row.original.status_id || ''}
            onChange={(e) =>
              void updateTaskStatus({
                projectId,
                id: row.original.id,
                status_id: e.target.value,
              })
            }
          >
            {statuses.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        ),
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        Cell: ({ row }) => <RowActions onDelete={() => setPendingTaskDelete(row.original.id)} />,
      },
    ],
    [projectId, statuses, updateTaskStatus]
  );

  if (!projectId) {
    navigate('/work/projects', { replace: true });
    return null;
  }
  if (isLoading) return <div className="page-loading">Loading project…</div>;
  if (isError || !project) return <div className="page-loading">Project not found.</div>;

  return (
    <>
      <Header title={project.name} breadcrumb={`Projects • ${project.name}`} />
      {toast && <div className="toast-success">{toast}</div>}

      <div className="page-body">
        <div className="project-detail-top">
          <PageTabs
            items={TABS.map((tab) => ({ value: tab, label: tab }))}
            value={activeTab}
            onChange={(tab) => switchTab(tab as TabName)}
          />
          <div className="project-detail-actions">
            <RowActions
              onEdit={() => navigate(`/work/projects/${projectId}/edit`)}
              onDuplicate={() =>
                void duplicateProject(projectId).unwrap().then(() => setToast('Project duplicated.'))
              }
              onPin={() =>
                void pinProject(projectId).unwrap().then((p) => setToast(p.is_pinned ? 'Pinned.' : 'Unpinned.'))
              }
              onArchive={() =>
                void archiveProject(projectId).unwrap().then(() => {
                  setToast('Archived.');
                  navigate('/work/projects');
                })
              }
              onDelete={() => setDeleteOpen(true)}
            />
            <span className="project-status-pill">
              <span className="badge-dot" style={{ background: '#3b82f6' }} />
              {project.status}
            </span>
          </div>
        </div>

        {activeTab === 'Overview' && (
          <div className="project-overview">
            {overviewLoading || !overview ? (
              <div className="empty-state">Loading overview…</div>
            ) : (
              <>
                <div className="project-overview-grid">
                  <div className="detail-card project-widget">
                    <h3>Project Progress</h3>
                    <ProgressGauge value={overview.progress} />
                    <div className="project-date-row">
                      <div><span>Start Date</span><strong>{fmtDate(overview.start_date)}</strong></div>
                      <div><span>Deadline</span><strong>{overview.without_deadline ? '--' : fmtDate(overview.deadline)}</strong></div>
                    </div>
                  </div>

                  <div className="detail-card project-widget">
                    <h3>Client</h3>
                    {overview.client?.name ? (
                      <div className="name-cell" style={{ marginTop: 12 }}>
                        <Avatar name={overview.client.name} url={overview.client.avatar_url} />
                        <div>
                          <div className="cell-primary">{overview.client.name}</div>
                          <div className="cell-muted">{overview.client.company || '--'}</div>
                        </div>
                      </div>
                    ) : (
                      <div className="empty-state">No client linked.</div>
                    )}
                  </div>

                  <div className="detail-card project-widget">
                    <h3>Tasks</h3>
                    <TaskPie items={overview.task_stats || []} />
                  </div>
                </div>

                <div className="project-stat-grid">
                  <div className="project-stat-card">
                    <div className="project-stat-label">Project Budget</div>
                    <div className="project-stat-value">{money(overview.budget, overview.currency)}</div>
                  </div>
                  <div className="project-stat-card">
                    <div className="project-stat-label">Hours Logged</div>
                    <div className="project-stat-value">{overview.hours_logged}</div>
                  </div>
                  <div className="project-stat-card">
                    <div className="project-stat-label">Earnings</div>
                    <div className="project-stat-value text-primary">{money(overview.earnings, overview.currency)}</div>
                  </div>
                  <div className="project-stat-card">
                    <div className="project-stat-label">Expenses</div>
                    <div className="project-stat-value text-primary">{money(overview.expenses, overview.currency)}</div>
                  </div>
                  <div className="project-stat-card">
                    <div className="project-stat-label">Profit</div>
                    <div className="project-stat-value text-primary">{money(overview.profit, overview.currency)}</div>
                  </div>
                </div>

                <div className="project-overview-grid charts">
                  <div className="detail-card project-widget">
                    <h3>Hours Logged</h3>
                    <MiniBarChart
                      planned={Math.round((overview.hours_planned_minutes || 0) / 60)}
                      actual={Math.round((overview.hours_logged_minutes || 0) / 60)}
                    />
                  </div>
                  <div className="detail-card project-widget">
                    <h3>Project Budget</h3>
                    <MiniBarChart planned={Number(overview.budget || 0)} actual={Number(overview.earnings || 0)} />
                  </div>
                </div>

                <div className="detail-card project-widget">
                  <h3>Project Details</h3>
                  {overview.summary ? (
                    <div className="detail-content" dangerouslySetInnerHTML={{ __html: overview.summary }} />
                  ) : (
                    <div className="cell-muted">No project summary.</div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'Members' && (
          <div className="detail-card">
            <div className="detail-card-head">
              <h2>Members</h2>
              <button type="button" className="btn btn-primary" onClick={() => setAddMemberOpen(true)}>
                <IconPlus size={14} /> Add Project Members
              </button>
            </div>
            <div className="detail-card-body">
              {addMemberOpen && (
                <div className="inline-panel">
                  <select
                    className="form-control"
                    multiple
                    value={memberPicker}
                    onChange={(e) =>
                      setMemberPicker(Array.from(e.target.selectedOptions).map((o) => o.value))
                    }
                    style={{ minHeight: 120 }}
                  >
                    {availableUsers.map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                  <div className="contract-comment-actions">
                    <button type="button" className="btn btn-primary" onClick={() => void handleAddMembers()}>
                      <IconCheck size={16} /> Add
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setAddMemberOpen(false)}>Cancel</button>
                  </div>
                </div>
              )}
              <DataTable
                columns={memberColumns}
                data={members}
                isLoading={membersLoading}
                getRowId={(row) => String(row.id)}
                enableRowSelection={false}
              />
            </div>
          </div>
        )}

        {activeTab === 'Files' && (
          <div className="detail-card">
            <div className="detail-card-head">
              <h2>Files</h2>
              <button type="button" className="btn btn-link" onClick={() => fileInputRef.current?.click()}>
                <IconPlus size={14} /> Upload File
              </button>
              <input ref={fileInputRef} type="file" hidden onChange={(e) => void handleFileUpload(e)} />
            </div>
            <div className="detail-card-body">
              {files.length === 0 && !filesLoading ? (
                <div className="empty-state">- No file uploaded. -</div>
              ) : (
                <DataTable
                  columns={fileColumns}
                  data={files}
                  isLoading={filesLoading}
                  getRowId={(row) => String(row.id)}
                  enableRowSelection={false}
                />
              )}
            </div>
          </div>
        )}

        {activeTab === 'Tasks' && (
          <div>
            <div className="projects-toolbar-row">
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={() => setTaskFormOpen(true)}>
                  <IconPlus size={16} /> Add Task
                </button>
                <button type="button" className="btn"><IconExport size={16} /> Export</button>
              </div>
            </div>
            <div className="toolbar toolbar-deals">
              <div className="toolbar-field">
                <span className="toolbar-label">Status</span>
                <select className="toolbar-select" value={taskStatusFilter} onChange={(e) => setTaskStatusFilter(e.target.value)}>
                  <option value="hide_completed">Hide completed task</option>
                  <option value="all">All</option>
                  {statuses.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="toolbar-field">
                <span className="toolbar-label">Assigned To</span>
                <select className="toolbar-select" value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)}>
                  <option value="all">All</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
              <div className="toolbar-field">
                <span className="toolbar-label">Milestones</span>
                <select className="toolbar-select" value={taskMilestone} onChange={(e) => setTaskMilestone(e.target.value)}>
                  <option value="all">All</option>
                  {milestones.map((m) => (
                    <option key={m.id} value={m.id}>{m.title}</option>
                  ))}
                </select>
              </div>
              <div className="search-box toolbar-search">
                <IconSearch size={16} />
                <input placeholder="Start typing to search" value={taskSearch} onChange={(e) => setTaskSearch(e.target.value)} />
              </div>
            </div>

            {taskFormOpen && (
              <form className="detail-card inline-panel" onSubmit={(e) => void submitTask(e)} style={{ marginBottom: 14 }}>
                <div className="form-grid cols-2">
                  <div className="form-group">
                    <label className="form-label">Task<span className="req">*</span></label>
                    <input className="form-control" value={taskForm.title} onChange={(e) => setTaskForm((f) => ({ ...f, title: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Priority</label>
                    <select className="form-control" value={taskForm.priority} onChange={(e) => setTaskForm((f) => ({ ...f, priority: e.target.value }))}>
                      {priorities.map((p) => (
                        <option key={p.id} value={p.name}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Start Date</label>
                    <input type="date" className="form-control" value={taskForm.start_date} onChange={(e) => setTaskForm((f) => ({ ...f, start_date: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Due Date</label>
                    <input type="date" className="form-control" value={taskForm.due_date} onChange={(e) => setTaskForm((f) => ({ ...f, due_date: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Assigned To</label>
                    <select className="form-control" value={taskForm.assigned_to} onChange={(e) => setTaskForm((f) => ({ ...f, assigned_to: e.target.value }))}>
                      <option value="">--</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Status</label>
                    <select className="form-control" value={taskForm.status_id} onChange={(e) => setTaskForm((f) => ({ ...f, status_id: e.target.value }))}>
                      <option value="">Default</option>
                      {statuses.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Milestone</label>
                    <select className="form-control" value={taskForm.milestone_id} onChange={(e) => setTaskForm((f) => ({ ...f, milestone_id: e.target.value }))}>
                      <option value="">--</option>
                      {milestones.map((m) => (
                        <option key={m.id} value={m.id}>{m.title}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Estimated Minutes</label>
                    <input className="form-control" value={taskForm.estimated_minutes} onChange={(e) => setTaskForm((f) => ({ ...f, estimated_minutes: e.target.value }))} />
                  </div>
                </div>
                <div className="contract-comment-actions">
                  <button type="submit" className="btn btn-primary"><IconCheck size={16} /> Save</button>
                  <button type="button" className="btn btn-ghost" onClick={() => setTaskFormOpen(false)}>Cancel</button>
                </div>
              </form>
            )}

            <DataTable
              columns={taskColumns}
              data={tasks}
              isLoading={tasksLoading}
              getRowId={(row) => String(row.id)}
            />
          </div>
        )}

        {activeTab === 'Task Board' && (
          <div>
            <div className="projects-toolbar-row">
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={() => { switchTab('Tasks'); setTaskFormOpen(true); }}>
                  <IconPlus size={16} /> Add Task
                </button>
                <div className="form-inline-add" style={{ maxWidth: 320 }}>
                  <input
                    className="form-control"
                    placeholder="New status column"
                    value={newStatusName}
                    onChange={(e) => setNewStatusName(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      if (!newStatusName.trim()) return;
                      void createStatus({ projectId, name: newStatusName.trim() }).unwrap().then(() => {
                        setNewStatusName('');
                        setToast('Status column added.');
                      });
                    }}
                  >
                    <IconPlus size={14} /> Add Status Column
                  </button>
                </div>
              </div>
              <div className="search-box toolbar-search">
                <IconSearch size={16} />
                <input placeholder="Start typing to search" value={boardSearch} onChange={(e) => setBoardSearch(e.target.value)} />
              </div>
            </div>

            <div className="board-note">
              Note: You cannot move the task to or from the &apos;Waiting for Approval&apos; column. To update the task status, please go to the tasks menu.
            </div>

            <div className="task-board">
              {statuses.map((status) => {
                const columnTasks = boardTasks.filter((t) => t.status_id === status.id);
                const locked = status.name === 'Waiting for Approval';
                return (
                  <div key={status.id} className="task-board-column">
                    <div className="task-board-column-head">
                      <span className="badge-dot" style={{ background: status.color }} />
                      <strong>{status.name}</strong>
                      <span className="task-board-count">{columnTasks.length}</span>
                    </div>
                    <div className="task-board-cards">
                      {columnTasks.map((task) => (
                        <div key={task.id} className="task-board-card">
                          <div className="cell-primary">{task.title}</div>
                          <div className="cell-muted">#{task.code}</div>
                          <div className="task-board-card-meta">
                            <span className={task.due_date ? 'text-danger' : 'cell-muted'}>
                              {fmtDate(task.due_date)}
                            </span>
                            {task.assignee_name && (
                              <Avatar name={task.assignee_name} url={task.assignee_avatar} sm />
                            )}
                          </div>
                          <div className="cell-muted">{task.project_name}</div>
                          {!locked && (
                            <select
                              className="toolbar-select"
                              value={task.status_id || ''}
                              onChange={(e) => {
                                const next = statuses.find((s) => String(s.id) === e.target.value);
                                if (next?.name === 'Waiting for Approval') {
                                  window.alert('Use the Tasks tab to move into Waiting for Approval.');
                                  return;
                                }
                                void updateTaskStatus({
                                  projectId,
                                  id: task.id,
                                  status_id: e.target.value,
                                });
                              }}
                            >
                              {statuses
                                .filter((s) => s.name !== 'Waiting for Approval' || s.id === task.status_id)
                                .map((s) => (
                                  <option key={s.id} value={s.id}>{s.name}</option>
                                ))}
                            </select>
                          )}
                        </div>
                      ))}
                      {columnTasks.length === 0 && (
                        <button
                          type="button"
                          className="task-board-add"
                          onClick={() => {
                            switchTab('Tasks');
                            setTaskFormOpen(true);
                            setTaskForm((f) => ({ ...f, status_id: String(status.id) }));
                          }}
                        >
                          + Add Task
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        loading={deleting}
        onCancel={() => { if (!deleting) setDeleteOpen(false); }}
        onConfirm={async () => {
          setDeleting(true);
          try {
            await deleteProject(projectId).unwrap();
            navigate('/work/projects');
          } catch {
            setDeleting(false);
          }
        }}
      />
      <ConfirmDialog
        open={pendingMemberDelete !== null}
        onCancel={() => setPendingMemberDelete(null)}
        onConfirm={async () => {
          if (!pendingMemberDelete) return;
          await deleteMember({ projectId, userId: pendingMemberDelete }).unwrap();
          setPendingMemberDelete(null);
        }}
      />
      <ConfirmDialog
        open={pendingFileDelete !== null}
        onCancel={() => setPendingFileDelete(null)}
        onConfirm={async () => {
          if (!pendingFileDelete) return;
          await deleteFile({ projectId, id: pendingFileDelete }).unwrap();
          setPendingFileDelete(null);
        }}
      />
      <ConfirmDialog
        open={pendingTaskDelete !== null}
        onCancel={() => setPendingTaskDelete(null)}
        onConfirm={async () => {
          if (!pendingTaskDelete) return;
          await deleteTask({ projectId, id: pendingTaskDelete }).unwrap();
          setPendingTaskDelete(null);
        }}
      />
    </>
  );
}
