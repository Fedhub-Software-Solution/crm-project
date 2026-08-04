import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import PageTabs from '../../shared/components/PageTabs';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import ClientForm from './ClientForm';
import {
  ProjectForm,
  InvoiceForm,
  EstimateForm,
  CreditNoteForm,
  PaymentForm,
  ContactForm,
  TicketForm,
  OrderForm,
  ClientNoteFormSimple,
} from './ClientModuleForms';
import { Avatar, RowActions, StatusBadge, money, fmtDate } from '../../shared/components/common';
import { IconExport, IconFile, IconPlus, IconSearch } from '../../shared/components/Icons';
import {
  useDeleteClientMutation,
  useGetClientQuery,
  useGetClientStatsQuery,
  useGetClientChartSummaryQuery,
  useGetClientProjectsQuery,
  useCreateClientProjectMutation,
  useUpdateClientProjectMutation,
  useDeleteClientProjectMutation,
  useGetClientInvoicesQuery,
  useCreateClientInvoiceMutation,
  useDeleteClientInvoiceMutation,
  useGetClientEstimatesQuery,
  useCreateClientEstimateMutation,
  useDeleteClientEstimateMutation,
  useGetClientCreditNotesQuery,
  useCreateClientCreditNoteMutation,
  useDeleteClientCreditNoteMutation,
  useGetClientPaymentsQuery,
  useCreateClientPaymentMutation,
  useDeleteClientPaymentMutation,
  useGetClientContactsQuery,
  useCreateClientContactMutation,
  useUpdateClientContactMutation,
  useDeleteClientContactMutation,
  useGetClientDocumentsQuery,
  useCreateClientDocumentMutation,
  useDeleteClientDocumentMutation,
  useGetClientNotesQuery,
  useCreateClientNoteMutation,
  useUpdateClientNoteMutation,
  useDeleteClientNoteMutation,
  useGetClientTicketsQuery,
  useCreateClientTicketMutation,
  useDeleteClientTicketMutation,
  useGetClientOrdersQuery,
  useCreateClientOrderMutation,
  useDeleteClientOrderMutation,
} from '../../shared/api/api';
import type {
  Client,
  ClientContactRecord,
  ClientCreditNote,
  ClientDocument,
  ClientEstimate,
  ClientInvoice,
  ClientNote,
  ClientOrder,
  ClientPayment,
  ClientProject,
  ClientTicket,
} from '../../shared/types';

const TABS = [
  'Profile',
  'Projects',
  'Invoices',
  'Estimates',
  'Credit Note',
  'Payments',
  'Contacts',
  'Documents',
  'Notes',
  'Tickets',
  'Orders',
] as const;

type TabName = (typeof TABS)[number];

const tabSlug = (tab: TabName) => tab.toLowerCase().replace(/\s+/g, '-');
const dash = (value?: string | null) => value?.trim() || '--';

const CHART_COLORS = ['#2563eb', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

type DrawerState = { module: string; mode: 'add' | 'edit'; id?: number } | null;
type PendingDelete = { module: string; id: number } | null;

async function readFileAsDataUrl(file: File): Promise<{ url: string; size: number; mime: string }> {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('File must be under 5MB');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ url: String(reader.result), size: file.size, mime: file.type });
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function formatFileSize(size?: number | null) {
  if (!size) return '--';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function ProfileRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="profile-row">
      <div className="profile-label">{label}</div>
      <div className="profile-value">{children}</div>
    </div>
  );
}

function ChartLegend({ title, items }: { title: string; items: { status: string; count: number }[] }) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  return (
    <div className="detail-card">
      <div className="detail-card-head"><h2>{title}</h2></div>
      <div style={{ padding: '0 22px 18px' }}>
        {items.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 0' }}>No data available.</div>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
            {items.map((item, idx) => (
              <li
                key={item.status}
                style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: CHART_COLORS[idx % CHART_COLORS.length],
                    flexShrink: 0,
                  }}
                />
                <span style={{ flex: 1, textTransform: 'capitalize' }}>{item.status}</span>
                <strong>{item.count}</strong>
                {total > 0 && (
                  <span className="cell-muted">({Math.round((item.count / total) * 100)}%)</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ProgressBar({ value }: { value: number }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 120 }}>
      <div
        style={{
          flex: 1,
          height: 8,
          background: 'var(--border)',
          borderRadius: 999,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: 'var(--primary)',
            borderRadius: 999,
          }}
        />
      </div>
      <span className="cell-muted" style={{ fontSize: 12, minWidth: 34 }}>{pct}%</span>
    </div>
  );
}

function ClientIdentityCell({ client, fullName }: { client: Client; fullName: string }) {
  return (
    <div className="name-cell">
      <Avatar name={fullName} url={client.avatar_url} sm />
      <div>
        <div className="profile-user-name">{fullName}</div>
        <div className="cell-muted">{dash(client.company_name)}</div>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status?: string | null }) {
  const label = String(status || '--');
  return (
    <span className={`note-type-pill note-type-${label === 'paid' || label === 'complete' || label === 'closed' ? 'public' : 'private'}`}>
      {label.charAt(0).toUpperCase() + label.slice(1)}
    </span>
  );
}

export default function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const clientId = Number(id);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const initialTab = TABS.find((item) => tabSlug(item) === requestedTab) || 'Profile';

  const [activeTab, setActiveTab] = useState<TabName>(initialTab);
  const [editOpen, setEditOpen] = useState(
    Boolean((location.state as { edit?: boolean } | null)?.edit)
  );
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [deletingModule, setDeletingModule] = useState(false);
  const [invoiceStatus, setInvoiceStatus] = useState('all');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: client, isLoading, isError } = useGetClientQuery(clientId, { skip: !clientId });
  const { data: stats } = useGetClientStatsQuery(clientId, { skip: !clientId || activeTab !== 'Profile' });
  const { data: chartSummary } = useGetClientChartSummaryQuery(clientId, { skip: !clientId || activeTab !== 'Profile' });

  const { data: projects = [], isLoading: projectsLoading } = useGetClientProjectsQuery(clientId, {
    skip: !clientId || activeTab !== 'Projects',
  });
  const { data: invoices = [], isLoading: invoicesLoading } = useGetClientInvoicesQuery(
    { clientId, status: invoiceStatus === 'all' ? undefined : invoiceStatus, search: invoiceSearch || undefined },
    { skip: !clientId || activeTab !== 'Invoices' }
  );
  const { data: estimates = [], isLoading: estimatesLoading } = useGetClientEstimatesQuery(clientId, {
    skip: !clientId || activeTab !== 'Estimates',
  });
  const { data: creditNotes = [], isLoading: creditNotesLoading } = useGetClientCreditNotesQuery(clientId, {
    skip: !clientId || activeTab !== 'Credit Note',
  });
  const { data: payments = [], isLoading: paymentsLoading } = useGetClientPaymentsQuery(clientId, {
    skip: !clientId || activeTab !== 'Payments',
  });
  const { data: contacts = [], isLoading: contactsLoading } = useGetClientContactsQuery(clientId, {
    skip: !clientId || activeTab !== 'Contacts',
  });
  const { data: documents = [], isLoading: documentsLoading } = useGetClientDocumentsQuery(clientId, {
    skip: !clientId || activeTab !== 'Documents',
  });
  const { data: notes = [], isLoading: notesLoading } = useGetClientNotesQuery(clientId, {
    skip: !clientId || activeTab !== 'Notes',
  });
  const { data: tickets = [], isLoading: ticketsLoading } = useGetClientTicketsQuery(clientId, {
    skip: !clientId || activeTab !== 'Tickets',
  });
  const { data: orders = [], isLoading: ordersLoading } = useGetClientOrdersQuery(clientId, {
    skip: !clientId || activeTab !== 'Orders',
  });

  const [deleteClient] = useDeleteClientMutation();
  const [createProject] = useCreateClientProjectMutation();
  const [updateProject] = useUpdateClientProjectMutation();
  const [deleteProject] = useDeleteClientProjectMutation();
  const [createInvoice] = useCreateClientInvoiceMutation();
  const [deleteInvoice] = useDeleteClientInvoiceMutation();
  const [createEstimate] = useCreateClientEstimateMutation();
  const [deleteEstimate] = useDeleteClientEstimateMutation();
  const [createCreditNote] = useCreateClientCreditNoteMutation();
  const [deleteCreditNote] = useDeleteClientCreditNoteMutation();
  const [createPayment] = useCreateClientPaymentMutation();
  const [deletePayment] = useDeleteClientPaymentMutation();
  const [createContact] = useCreateClientContactMutation();
  const [updateContact] = useUpdateClientContactMutation();
  const [deleteContact] = useDeleteClientContactMutation();
  const [createDocument] = useCreateClientDocumentMutation();
  const [deleteDocument] = useDeleteClientDocumentMutation();
  const [createNote] = useCreateClientNoteMutation();
  const [updateNote] = useUpdateClientNoteMutation();
  const [deleteNote] = useDeleteClientNoteMutation();
  const [createTicket] = useCreateClientTicketMutation();
  const [deleteTicket] = useDeleteClientTicketMutation();
  const [createOrder] = useCreateClientOrderMutation();
  const [deleteOrder] = useDeleteClientOrderMutation();

  useEffect(() => {
    if ((location.state as { edit?: boolean } | null)?.edit) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  const switchTab = (tab: TabName) => {
    setActiveTab(tab);
    if (tab === 'Profile') setSearchParams({}, { replace: true });
    else setSearchParams({ tab: tabSlug(tab) }, { replace: true });
  };

  const confirmDelete = async () => {
    if (!client) return;
    setDeleting(true);
    try {
      await deleteClient(client.id).unwrap();
      navigate('/clients', { replace: true });
    } catch {
      setDeleting(false);
      window.alert('Failed to delete client.');
    }
  };

  const confirmModuleDelete = async () => {
    if (!pendingDelete || !clientId) return;
    setDeletingModule(true);
    try {
      const { module, id } = pendingDelete;
      switch (module) {
        case 'project':
          await deleteProject({ clientId, id }).unwrap();
          break;
        case 'invoice':
          await deleteInvoice({ clientId, id }).unwrap();
          break;
        case 'estimate':
          await deleteEstimate({ clientId, id }).unwrap();
          break;
        case 'creditNote':
          await deleteCreditNote({ clientId, id }).unwrap();
          break;
        case 'payment':
          await deletePayment({ clientId, id }).unwrap();
          break;
        case 'contact':
          await deleteContact({ clientId, id }).unwrap();
          break;
        case 'document':
          await deleteDocument({ clientId, id }).unwrap();
          break;
        case 'note':
          await deleteNote({ clientId, id }).unwrap();
          break;
        case 'ticket':
          await deleteTicket({ clientId, id }).unwrap();
          break;
        case 'order':
          await deleteOrder({ clientId, id }).unwrap();
          break;
        default:
          break;
      }
      setPendingDelete(null);
    } catch {
      window.alert('Failed to delete record.');
    } finally {
      setDeletingModule(false);
    }
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !clientId) return;
    setUploadError('');
    setUploading(true);
    try {
      const payload = await readFileAsDataUrl(file);
      await createDocument({
        clientId,
        file_name: file.name,
        file_url: payload.url,
        file_size: payload.size,
        mime_type: payload.mime,
      }).unwrap();
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Could not upload file.');
    } finally {
      setUploading(false);
    }
  };

  const fullName = client ? [client.salutation, client.name].filter(Boolean).join(' ') : '';

  const projectColumns = useMemo<MRT_ColumnDef<ClientProject>[]>(
    () => [
      { accessorKey: 'code', header: 'Code', size: 90, Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'name', header: 'Project Name', Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>()}</span> },
      { accessorKey: 'members', header: 'Members', Cell: ({ cell }) => <span className="cell-muted">{dash(cell.getValue<string>())}</span> },
      { accessorKey: 'start_date', header: 'Start Date', size: 110, Cell: ({ cell }) => fmtDate(cell.getValue<string>()) },
      { accessorKey: 'deadline', header: 'Deadline', size: 110, Cell: ({ cell }) => fmtDate(cell.getValue<string>()) },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 120,
        Cell: ({ cell }) => <StatusPill status={cell.getValue<string>()} />,
      },
      {
        accessorKey: 'progress',
        header: 'Progress',
        size: 170,
        Cell: ({ cell }) => <ProgressBar value={Number(cell.getValue<number>())} />,
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions
            onEdit={() => setDrawer({ module: 'project', mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingDelete({ module: 'project', id: row.original.id })}
          />
        ),
      },
    ],
    []
  );

  const invoiceColumns = useMemo<MRT_ColumnDef<ClientInvoice>[]>(
    () => [
      { accessorKey: 'code', header: 'Code', size: 90, Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'invoice_no', header: 'Invoice #', Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>()}</span> },
      { accessorKey: 'project_name', header: 'Project', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      {
        id: 'client',
        header: 'Client',
        Cell: () => (client ? <ClientIdentityCell client={client} fullName={fullName} /> : '--'),
      },
      {
        accessorKey: 'total',
        header: 'Total',
        size: 110,
        Cell: ({ cell }) => money(cell.getValue<number>()),
      },
      {
        accessorKey: 'paid',
        header: 'Paid',
        size: 110,
        Cell: ({ cell }) => money(cell.getValue<number>()),
      },
      {
        id: 'unpaid',
        header: 'Unpaid',
        size: 110,
        accessorFn: (row) => row.unpaid ?? Number(row.total) - Number(row.paid),
        Cell: ({ cell }) => money(cell.getValue<number>()),
      },
      { accessorKey: 'invoice_date', header: 'Invoice Date', size: 120, Cell: ({ cell }) => fmtDate(cell.getValue<string>()) },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 100,
        Cell: ({ cell }) => <StatusPill status={cell.getValue<string>()} />,
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions onDelete={() => setPendingDelete({ module: 'invoice', id: row.original.id })} />
        ),
      },
    ],
    [client, fullName]
  );

  const estimateColumns = useMemo<MRT_ColumnDef<ClientEstimate>[]>(
    () => [
      { accessorKey: 'estimate_no', header: 'Estimate #', Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>()}</span> },
      { accessorKey: 'project_name', header: 'Project', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'total', header: 'Total', size: 110, Cell: ({ cell }) => money(cell.getValue<number>()) },
      { accessorKey: 'valid_till', header: 'Valid Till', size: 120, Cell: ({ cell }) => fmtDate(cell.getValue<string>()) },
      { accessorKey: 'status', header: 'Status', size: 110, Cell: ({ cell }) => <StatusPill status={cell.getValue<string>()} /> },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions onDelete={() => setPendingDelete({ module: 'estimate', id: row.original.id })} />
        ),
      },
    ],
    []
  );

  const creditNoteColumns = useMemo<MRT_ColumnDef<ClientCreditNote>[]>(
    () => [
      { accessorKey: 'credit_note_no', header: 'Credit Note #', Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>()}</span> },
      { accessorKey: 'invoice_ref', header: 'Invoice', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'name', header: 'Name', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'total', header: 'Total', size: 110, Cell: ({ cell }) => money(cell.getValue<number>()) },
      { accessorKey: 'credit_note_date', header: 'Date', size: 120, Cell: ({ cell }) => fmtDate(cell.getValue<string>()) },
      { accessorKey: 'status', header: 'Status', size: 100, Cell: ({ cell }) => <StatusPill status={cell.getValue<string>()} /> },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions onDelete={() => setPendingDelete({ module: 'creditNote', id: row.original.id })} />
        ),
      },
    ],
    []
  );

  const paymentColumns = useMemo<MRT_ColumnDef<ClientPayment>[]>(
    () => [
      { accessorKey: 'code', header: 'Code', size: 90, Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'project_name', header: 'Project', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'invoice_no', header: 'Invoice #', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'order_no', header: 'Order #', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      {
        id: 'client',
        header: 'Client',
        Cell: () => (client ? <ClientIdentityCell client={client} fullName={fullName} /> : '--'),
      },
      { accessorKey: 'amount', header: 'Amount', size: 110, Cell: ({ cell }) => money(cell.getValue<number>()) },
      { accessorKey: 'paid_on', header: 'Paid On', size: 120, Cell: ({ cell }) => fmtDate(cell.getValue<string>()) },
      { accessorKey: 'payment_gateway', header: 'Payment Gateway', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'status', header: 'Status', size: 110, Cell: ({ cell }) => <StatusPill status={cell.getValue<string>()} /> },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions onDelete={() => setPendingDelete({ module: 'payment', id: row.original.id })} />
        ),
      },
    ],
    [client, fullName]
  );

  const contactColumns = useMemo<MRT_ColumnDef<ClientContactRecord>[]>(
    () => [
      { accessorKey: 'title', header: 'Title', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'name', header: 'Name', Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>()}</span> },
      { accessorKey: 'email', header: 'Email', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'phone', header: 'Phone', Cell: ({ cell }) => dash(cell.getValue<string>()) },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions
            onEdit={() => setDrawer({ module: 'contact', mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingDelete({ module: 'contact', id: row.original.id })}
          />
        ),
      },
    ],
    []
  );

  const documentColumns = useMemo<MRT_ColumnDef<ClientDocument>[]>(
    () => [
      {
        accessorKey: 'file_name',
        header: 'File Name',
        Cell: ({ row }) => (
          <a href={row.original.file_url} download={row.original.file_name} className="cell-link">
            {row.original.file_name}
          </a>
        ),
      },
      {
        id: 'size',
        header: 'Size',
        size: 100,
        accessorFn: (row) => row.file_size,
        Cell: ({ row }) => <span className="cell-muted">{formatFileSize(row.original.file_size)}</span>,
      },
      {
        accessorKey: 'created_at',
        header: 'Uploaded',
        size: 130,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions onDelete={() => setPendingDelete({ module: 'document', id: row.original.id })} />
        ),
      },
    ],
    []
  );

  const noteColumns = useMemo<MRT_ColumnDef<ClientNote>[]>(
    () => [
      {
        accessorKey: 'title',
        header: 'Note Title',
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => setDrawer({ module: 'note', mode: 'edit', id: row.original.id })}
          >
            {row.original.title}
          </button>
        ),
      },
      {
        accessorKey: 'note_type',
        header: 'Note Type',
        size: 120,
        Cell: ({ cell }) => {
          const type = String(cell.getValue<string>() || 'public');
          return (
            <span className={`note-type-pill note-type-${type}`}>
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </span>
          );
        },
      },
      {
        accessorKey: 'created_at',
        header: 'Created',
        size: 130,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions
            onEdit={() => setDrawer({ module: 'note', mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingDelete({ module: 'note', id: row.original.id })}
          />
        ),
      },
    ],
    []
  );

  const ticketColumns = useMemo<MRT_ColumnDef<ClientTicket>[]>(
    () => [
      { accessorKey: 'subject', header: 'Subject', Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>()}</span> },
      { accessorKey: 'status', header: 'Status', size: 110, Cell: ({ cell }) => <StatusPill status={cell.getValue<string>()} /> },
      { accessorKey: 'priority', header: 'Priority', size: 110, Cell: ({ cell }) => dash(cell.getValue<string>()) },
      { accessorKey: 'created_at', header: 'Created', size: 130, Cell: ({ cell }) => fmtDate(cell.getValue<string>()) },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions onDelete={() => setPendingDelete({ module: 'ticket', id: row.original.id })} />
        ),
      },
    ],
    []
  );

  const orderColumns = useMemo<MRT_ColumnDef<ClientOrder>[]>(
    () => [
      { accessorKey: 'order_no', header: 'Order #', Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>()}</span> },
      { accessorKey: 'total', header: 'Total', size: 110, Cell: ({ cell }) => money(cell.getValue<number>()) },
      { accessorKey: 'status', header: 'Status', size: 110, Cell: ({ cell }) => <StatusPill status={cell.getValue<string>()} /> },
      { accessorKey: 'created_at', header: 'Created', size: 130, Cell: ({ cell }) => fmtDate(cell.getValue<string>()) },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => (
          <RowActions onDelete={() => setPendingDelete({ module: 'order', id: row.original.id })} />
        ),
      },
    ],
    []
  );

  const drawerTitle = (() => {
    if (!drawer) return '';
    const labels: Record<string, string> = {
      project: 'Project',
      invoice: 'Invoice',
      estimate: 'Estimate',
      creditNote: 'Credit Note',
      payment: 'Payment',
      contact: 'Contact',
      note: 'Note',
      ticket: 'Ticket',
      order: 'Order',
    };
    const label = labels[drawer.module] || 'Record';
    return drawer.mode === 'edit' ? `Update ${label}` : `Add ${label}`;
  })();

  const renderDrawerForm = () => {
    if (!drawer || !clientId) return null;
    const close = () => setDrawer(null);

    if (drawer.module === 'project') {
      const initial = drawer.mode === 'edit' && drawer.id
        ? projects.find((item) => item.id === drawer.id)
        : undefined;
      return (
        <ProjectForm
          key={drawer.mode === 'edit' ? `project-${drawer.id}` : 'project-add'}
          initial={initial as unknown as Record<string, unknown> | undefined}
          onClose={close}
          onSave={async (body) => {
            if (drawer.mode === 'edit' && drawer.id) {
              await updateProject({ clientId, id: drawer.id, ...body }).unwrap();
            } else {
              await createProject({ clientId, ...body }).unwrap();
            }
          }}
        />
      );
    }

    if (drawer.module === 'invoice') {
      return (
        <InvoiceForm
          key="invoice-add"
          onClose={close}
          onSave={async (body) => {
            await createInvoice({ clientId, ...body }).unwrap();
          }}
        />
      );
    }

    if (drawer.module === 'estimate') {
      return (
        <EstimateForm
          key="estimate-add"
          onClose={close}
          onSave={async (body) => {
            await createEstimate({ clientId, ...body }).unwrap();
          }}
        />
      );
    }

    if (drawer.module === 'creditNote') {
      return (
        <CreditNoteForm
          key="credit-note-add"
          onClose={close}
          onSave={async (body) => {
            await createCreditNote({ clientId, ...body }).unwrap();
          }}
        />
      );
    }

    if (drawer.module === 'payment') {
      return (
        <PaymentForm
          key="payment-add"
          onClose={close}
          onSave={async (body) => {
            await createPayment({ clientId, ...body }).unwrap();
          }}
        />
      );
    }

    if (drawer.module === 'contact') {
      const initial = drawer.mode === 'edit' && drawer.id
        ? contacts.find((item) => item.id === drawer.id)
        : undefined;
      return (
        <ContactForm
          key={drawer.mode === 'edit' ? `contact-${drawer.id}` : 'contact-add'}
          initial={initial as unknown as Record<string, unknown> | undefined}
          onClose={close}
          onSave={async (body) => {
            if (drawer.mode === 'edit' && drawer.id) {
              await updateContact({ clientId, id: drawer.id, ...body }).unwrap();
            } else {
              await createContact({ clientId, ...body }).unwrap();
            }
          }}
        />
      );
    }

    if (drawer.module === 'note') {
      const initial = drawer.mode === 'edit' && drawer.id
        ? notes.find((item) => item.id === drawer.id)
        : undefined;
      return (
        <ClientNoteFormSimple
          key={drawer.mode === 'edit' ? `note-${drawer.id}` : 'note-add'}
          initial={initial as unknown as Record<string, unknown> | undefined}
          onClose={close}
          onSave={async (body) => {
            const payload = {
              title: String(body.title || ''),
              note_type: String(body.note_type || 'public'),
              details: String(body.details || ''),
            };
            if (drawer.mode === 'edit' && drawer.id) {
              await updateNote({ clientId, id: drawer.id, ...payload }).unwrap();
            } else {
              await createNote({ clientId, ...payload }).unwrap();
            }
          }}
        />
      );
    }

    if (drawer.module === 'ticket') {
      return (
        <TicketForm
          key="ticket-add"
          onClose={close}
          onSave={async (body) => {
            await createTicket({
              clientId,
              subject: String(body.subject || ''),
              status: String(body.status || 'open'),
              priority: String(body.priority || 'medium'),
            }).unwrap();
          }}
        />
      );
    }

    if (drawer.module === 'order') {
      return (
        <OrderForm
          key="order-add"
          onClose={close}
          onSave={async (body) => {
            await createOrder({
              clientId,
              order_no: String(body.order_no || ''),
              total: Number(body.total) || 0,
              status: String(body.status || 'pending'),
            }).unwrap();
          }}
        />
      );
    }

    return null;
  };

  if (!clientId || isError) {
    return (
      <>
        <Header title="Client" breadcrumb="Clients" />
        <div className="page-body">
          <div className="empty-state">
            Client not found. <Link to="/clients">Back to clients</Link>
          </div>
        </div>
      </>
    );
  }

  if (isLoading || !client) {
    return (
      <>
        <Header title="Client" breadcrumb="Clients" />
        <div className="page-body"><div className="page-loading">Loading…</div></div>
      </>
    );
  }

  return (
    <>
      <Header title={fullName} breadcrumb={`Clients • ${fullName}`} />

      <PageTabs
        items={TABS.map((tab) => ({ value: tab, label: tab }))}
        value={activeTab}
        onChange={(value) => switchTab(value as TabName)}
      />

      <div className="page-body client-detail-body">
        {activeTab === 'Profile' && (
          <>
            <div className="client-summary-grid">
              <div className="client-identity-card">
                <Avatar name={fullName} url={client.avatar_url} />
                <div className="client-identity-copy">
                  <div className="client-identity-name">{fullName}</div>
                  <div className="cell-muted">{dash(client.company_name)}</div>
                  <div className="cell-muted">Last login at --</div>
                </div>
                <RowActions
                  onEdit={() => setEditOpen(true)}
                  onDelete={() => setDeleteOpen(true)}
                />
              </div>

              <div className="client-stat-card">
                <span>Total Projects</span>
                <strong>{stats?.total_projects ?? 0}</strong>
              </div>
              <div className="client-stat-card">
                <span>Total Earnings</span>
                <strong>{money(stats?.total_earnings ?? 0)}</strong>
              </div>
              <div className="client-stat-card">
                <span>Due Invoices</span>
                <strong>{stats?.due_invoices ?? 0}</strong>
              </div>
            </div>

            <div className="client-profile-layout">
              <div className="detail-card">
                <div className="detail-card-head"><h2>Profile Info</h2></div>
                <div className="profile-grid client-profile-grid">
                  <ProfileRow label="Full Name">{fullName}</ProfileRow>
                  <ProfileRow label="Email">{dash(client.email)}</ProfileRow>
                  <ProfileRow label="Company Name">{dash(client.company_name)}</ProfileRow>
                  <ProfileRow label="Company Logo">
                    {client.company_logo_url ? (
                      <img
                        className="client-company-logo"
                        src={client.company_logo_url}
                        alt={client.company_name || 'Company'}
                      />
                    ) : '--'}
                  </ProfileRow>
                  <ProfileRow label="Mobile">
                    {client.mobile
                      ? `${client.mobile_country_code || ''} ${client.mobile}`.trim()
                      : '--'}
                  </ProfileRow>
                  <ProfileRow label="Gender">{dash(client.gender)}</ProfileRow>
                  <ProfileRow label="Office Phone Number">{dash(client.office_phone)}</ProfileRow>
                  <ProfileRow label="Official Website">
                    {client.website ? (
                      <a
                        href={client.website.startsWith('http') ? client.website : `https://${client.website}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {client.website}
                      </a>
                    ) : '--'}
                  </ProfileRow>
                  <ProfileRow label="GST/VAT Number">{dash(client.gst_number)}</ProfileRow>
                  <ProfileRow label="Address">{dash(client.address)}</ProfileRow>
                  <ProfileRow label="State">{dash(client.state)}</ProfileRow>
                  <ProfileRow label="City">{dash(client.city)}</ProfileRow>
                  <ProfileRow label="Postal code">{dash(client.postal_code)}</ProfileRow>
                  <ProfileRow label="Country">{dash(client.country)}</ProfileRow>
                  <ProfileRow label="Language">{dash(client.language)}</ProfileRow>
                  <ProfileRow label="Category">{dash(client.category)}</ProfileRow>
                  <ProfileRow label="Sub Category">{dash(client.sub_category)}</ProfileRow>
                  <ProfileRow label="Status"><StatusBadge status={client.status} /></ProfileRow>
                  <ProfileRow label="Created">{fmtDate(client.created_at)}</ProfileRow>
                </div>
              </div>

              <div className="client-side-widgets">
                <ChartLegend title="Projects" items={chartSummary?.projects ?? []} />
                <ChartLegend title="Invoices" items={chartSummary?.invoices ?? []} />
              </div>
            </div>
          </>
        )}

        {activeTab === 'Projects' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDrawer({ module: 'project', mode: 'add' })}
              >
                <IconPlus size={16} /> Add Project
              </button>
            </div>
            <DataTable
              columns={projectColumns}
              data={projects}
              isLoading={projectsLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
            />
          </>
        )}

        {activeTab === 'Invoices' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDrawer({ module: 'invoice', mode: 'add' })}
              >
                <IconPlus size={16} /> Create Invoice
              </button>
            </div>
            <div className="toolbar">
              <div className="toolbar-field">
                <span className="toolbar-label">Status</span>
                <select
                  className="toolbar-select"
                  value={invoiceStatus}
                  onChange={(e) => setInvoiceStatus(e.target.value)}
                >
                  <option value="all">All</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="paid">Paid</option>
                  <option value="partial">Partial</option>
                </select>
              </div>
              <div className="search-box" style={{ marginLeft: 'auto' }}>
                <IconSearch size={16} />
                <input
                  placeholder="Start typing to search"
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                />
              </div>
            </div>
            <DataTable
              columns={invoiceColumns}
              data={invoices}
              isLoading={invoicesLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
            />
          </>
        )}

        {activeTab === 'Estimates' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDrawer({ module: 'estimate', mode: 'add' })}
              >
                <IconPlus size={16} /> Create Estimate
              </button>
            </div>
            <DataTable
              columns={estimateColumns}
              data={estimates}
              isLoading={estimatesLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
            />
          </>
        )}

        {activeTab === 'Credit Note' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button type="button" className="btn" disabled title="Export coming soon">
                <IconExport size={16} /> Export
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDrawer({ module: 'creditNote', mode: 'add' })}
              >
                <IconPlus size={16} /> Create Credit Note
              </button>
            </div>
            <DataTable
              columns={creditNoteColumns}
              data={creditNotes}
              isLoading={creditNotesLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
            />
          </>
        )}

        {activeTab === 'Payments' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDrawer({ module: 'payment', mode: 'add' })}
              >
                <IconPlus size={16} /> Add Payment
              </button>
              <button type="button" className="btn" disabled title="Export coming soon">
                <IconExport size={16} /> Export
              </button>
            </div>
            <DataTable
              columns={paymentColumns}
              data={payments}
              isLoading={paymentsLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
            />
          </>
        )}

        {activeTab === 'Contacts' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDrawer({ module: 'contact', mode: 'add' })}
              >
                <IconPlus size={16} /> Add Contact
              </button>
              <button type="button" className="btn" disabled title="Export coming soon">
                <IconExport size={16} /> Export
              </button>
            </div>
            <DataTable
              columns={contactColumns}
              data={contacts}
              isLoading={contactsLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
            />
          </>
        )}

        {activeTab === 'Documents' && (
          <div className="detail-card">
            <div className="detail-card-head">
              <input ref={fileInputRef} type="file" hidden onChange={(e) => void handleFilePick(e)} />
              <button
                type="button"
                className="deal-upload-link"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <IconPlus size={14} /> {uploading ? 'Uploading…' : 'Upload File'}
              </button>
            </div>
            {uploadError && <div className="form-error" style={{ padding: '0 22px 12px' }}>{uploadError}</div>}
            {documents.length === 0 && !documentsLoading ? (
              <div className="deal-files-empty">
                <IconFile size={28} />
                <span>- No file uploaded. -</span>
              </div>
            ) : (
              <DataTable
                columns={documentColumns}
                data={documents}
                isLoading={documentsLoading}
                getRowId={(row) => String(row.id)}
                tableOptions={{ localization: { noRecordsToDisplay: '- No file uploaded. -' } }}
              />
            )}
          </div>
        )}

        {activeTab === 'Notes' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDrawer({ module: 'note', mode: 'add' })}
              >
                <IconPlus size={16} /> Add Note
              </button>
            </div>
            <DataTable
              columns={noteColumns}
              data={notes}
              isLoading={notesLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
            />
          </>
        )}

        {activeTab === 'Tickets' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDrawer({ module: 'ticket', mode: 'add' })}
              >
                <IconPlus size={16} /> Add Ticket
              </button>
            </div>
            <DataTable
              columns={ticketColumns}
              data={tickets}
              isLoading={ticketsLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
            />
          </>
        )}

        {activeTab === 'Orders' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDrawer({ module: 'order', mode: 'add' })}
              >
                <IconPlus size={16} /> Add Order
              </button>
            </div>
            <DataTable
              columns={orderColumns}
              data={orders}
              isLoading={ordersLoading}
              getRowId={(row) => String(row.id)}
              tableOptions={{ localization: { noRecordsToDisplay: 'No data available in table' } }}
            />
          </>
        )}
      </div>

      <SlideOver open={editOpen} title="Update Client" onClose={() => setEditOpen(false)}>
        <ClientForm
          key={`edit-${client.id}`}
          id={client.id}
          onClose={() => setEditOpen(false)}
        />
      </SlideOver>

      <SlideOver open={Boolean(drawer)} title={drawerTitle} onClose={() => setDrawer(null)}>
        {renderDrawerForm()}
      </SlideOver>

      <ConfirmDialog
        open={deleteOpen}
        loading={deleting}
        onCancel={() => { if (!deleting) setDeleteOpen(false); }}
        onConfirm={() => void confirmDelete()}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        loading={deletingModule}
        onCancel={() => { if (!deletingModule) setPendingDelete(null); }}
        onConfirm={() => void confirmModuleDelete()}
      />
    </>
  );
}
