import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import ClientForm from './ClientForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetClientsQuery,
  useDeleteClientMutation,
  useGetClientCategoriesQuery,
  useGetClientSubCategoriesQuery,
} from '../../shared/api/api';
import { RowActions, Avatar, StatusBadge, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch, IconFilter } from '../../shared/components/Icons';
import type { Client } from '../../shared/types';

type DrawerState = { mode: 'add' } | { mode: 'edit'; id: number } | null;

function downloadClientsCsv(clients: Client[]) {
  const header = [
    'Id',
    'Name',
    'Company',
    'Email',
    'Mobile',
    'Category',
    'Sub Category',
    'Status',
    'City',
    'Country',
    'Created',
  ];
  const rows = clients.map((c) => [
    String(c.id),
    c.name || '',
    c.company_name || '',
    c.email || '',
    c.mobile || '',
    c.category || '',
    c.sub_category || '',
    c.status || '',
    c.city || '',
    c.country || '',
    fmtDate(c.created_at),
  ]);
  const csv = [header, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clients-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Clients() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [category, setCategory] = useState('all');
  const [subCategory, setSubCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: categories = [] } = useGetClientCategoriesQuery();
  const { data: subCategories = [] } = useGetClientSubCategoriesQuery(
    category !== 'all' ? { category } : {}
  );
  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const queryArgs = useMemo(() => {
    const args: {
      search?: string;
      from?: string;
      to?: string;
      category?: string;
      sub_category?: string;
      status?: string;
    } = {};
    if (search) args.search = search;
    if (dateRange.from) args.from = dateRange.from;
    if (dateRange.to) args.to = dateRange.to;
    if (category !== 'all') args.category = category;
    if (subCategory !== 'all') args.sub_category = subCategory;
    if (status !== 'all') args.status = status;
    return args;
  }, [search, dateRange.from, dateRange.to, category, subCategory, status]);

  const { data: clients = [], isLoading, isFetching } = useGetClientsQuery(queryArgs, {
    refetchOnMountOrArgChange: true,
  });
  const [deleteClient] = useDeleteClientMutation();

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setSubCategory('all');
  }, [category]);

  const closeDrawer = () => setDrawer(null);

  const handleExport = () => {
    if (!clients.length) {
      window.alert('No clients to export for the current filters.');
      return;
    }
    downloadClientsCsv(clients);
  };

  const columns = useMemo<MRT_ColumnDef<Client>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Id',
        size: 70,
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<number>()}</span>,
      },
      {
        id: 'name',
        header: 'Name',
        accessorFn: (row) => row.name,
        Cell: ({ row }) => (
          <div className="name-cell">
            <Avatar name={row.original.name} url={row.original.avatar_url} />
            <div>
              <button
                type="button"
                className="cell-link"
                onClick={() => navigate(`/clients/${row.original.id}`)}
              >
                {row.original.name}
              </button>
              <div className="cell-sub">{row.original.company_name || '--'}</div>
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'email',
        header: 'Email',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'mobile',
        header: 'Mobile',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'category',
        header: 'Category',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        Cell: ({ cell }) => <StatusBadge status={cell.getValue<string>()} />,
      },
      {
        accessorKey: 'created_at',
        header: 'Created',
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
            onView={() => navigate(`/clients/${row.original.id}`)}
            onEdit={() => navigate(`/clients/${row.original.id}`, { state: { edit: true } })}
            onDelete={() => setDeleteTarget(row.original)}
          />
        ),
      },
    ],
    [navigate]
  );

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteClient(deleteTarget.id).unwrap();
      setDeleteTarget(null);
    } catch {
      window.alert('Failed to delete client.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Header title="Clients" breadcrumb="Clients" />
      <div className="page-body">
        <div className="toolbar toolbar-deals">
          <div className="toolbar-field">
            <span className="toolbar-label">Added On</span>
            <select
              className="toolbar-select"
              value={duration}
              onChange={(e) => setDuration(e.target.value as DurationKey)}
            >
              {DURATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {duration === 'custom' && (
            <div className="toolbar-field toolbar-dates">
              <input type="date" className="toolbar-select" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} aria-label="Start date" />
              <span className="toolbar-label">to</span>
              <input type="date" className="toolbar-select" value={customTo} onChange={(e) => setCustomTo(e.target.value)} aria-label="End date" />
            </div>
          )}

          <div className="toolbar-field">
            <span className="toolbar-label">Category</span>
            <select className="toolbar-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All</option>
              {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Sub Category</span>
            <select className="toolbar-select" value={subCategory} onChange={(e) => setSubCategory(e.target.value)}>
              <option value="all">All</option>
              {subCategories.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </div>

          <div className="search-box toolbar-search">
            <IconSearch size={16} />
            <input placeholder="Start typing to search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          </div>

          <button
            type="button"
            className={`btn btn-filter ${filtersOpen ? 'is-active' : ''}`}
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
          >
            <IconFilter size={16} /> Filters
          </button>
        </div>

        {filtersOpen && (
          <div className="toolbar toolbar-advanced">
            <div className="toolbar-field">
              <span className="toolbar-label">Status</span>
              <select className="toolbar-select" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          <button type="button" className="btn btn-primary" onClick={() => setDrawer({ mode: 'add' })}>
            <IconPlus size={16} /> Add Client
          </button>
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={clients}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
        />
      </div>

      <SlideOver open={Boolean(drawer)} title={drawer?.mode === 'edit' ? 'Update Client' : 'Add Client'} onClose={closeDrawer}>
        {drawer && (
          <ClientForm
            key={drawer.mode === 'edit' ? `edit-${drawer.id}` : 'add'}
            id={drawer.mode === 'edit' ? drawer.id : undefined}
            onClose={closeDrawer}
          />
        )}
      </SlideOver>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        loading={deleting}
        onCancel={() => { if (!deleting) setDeleteTarget(null); }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
