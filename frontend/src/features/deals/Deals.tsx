import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import DealForm from './DealForm';
import DealFollowUpForm from './DealFollowUpForm';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetDealsQuery,
  useDeleteDealMutation,
  useGetStagesQuery,
  useUpdateDealStageMutation,
  useGetPipelinesQuery,
  useGetDealCategoriesQuery,
  useGetProductsQuery,
} from '../../shared/api/api';
import { RowActions, Avatar, money, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch, IconFilter } from '../../shared/components/Icons';
import type { Deal } from '../../shared/types';

type DrawerState = { mode: 'add' } | { mode: 'edit'; id: number } | null;
type FollowUpState = { dealId: number } | null;

function downloadDealsCsv(deals: Deal[]) {
  const header = [
    'Id',
    'Deal Name',
    'Lead Name',
    'Contact Details',
    'Pipeline',
    'Stage',
    'Category',
    'Product',
    'Value',
    'Currency',
    'Close Date',
    'Next Follow Up',
    'Deal Agent',
    'Created',
  ];
  const rows = deals.map((deal) => [
    String(deal.id),
    deal.name || '',
    deal.lead_name || '',
    deal.contact_details || '',
    deal.pipeline_name || '',
    deal.stage_name || '',
    deal.category || '',
    deal.products || '',
    String(deal.value ?? 0),
    deal.currency || '',
    fmtDate(deal.close_date),
    fmtDate(deal.next_follow_up),
    deal.agent_name || '',
    fmtDate(deal.created_at),
  ]);
  const csv = [header, ...rows]
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `deals-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Deals() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [pipelineId, setPipelineId] = useState('all');
  const [category, setCategory] = useState('all');
  const [product, setProduct] = useState('all');
  const [stageId, setStageId] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [followUpDrawer, setFollowUpDrawer] = useState<FollowUpState>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: pipelines = [] } = useGetPipelinesQuery();
  const { data: categories = [] } = useGetDealCategoriesQuery();
  const { data: products = [] } = useGetProductsQuery();
  const { data: allStages = [] } = useGetStagesQuery({});
  const { data: pipelineStages = [] } = useGetStagesQuery(
    { pipeline_id: pipelineId },
    { skip: pipelineId === 'all' }
  );
  const stages = pipelineId === 'all' ? allStages : pipelineStages;
  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const queryArgs = useMemo(() => {
    const args: {
      search?: string;
      from?: string;
      to?: string;
      pipeline_id?: string;
      category?: string;
      products?: string;
      stage_id?: string;
    } = {};
    if (search) args.search = search;
    if (dateRange.from) args.from = dateRange.from;
    if (dateRange.to) args.to = dateRange.to;
    if (pipelineId !== 'all') args.pipeline_id = pipelineId;
    if (category !== 'all') args.category = category;
    if (product !== 'all') args.products = product;
    if (stageId !== 'all') args.stage_id = stageId;
    return args;
  }, [search, dateRange.from, dateRange.to, pipelineId, category, product, stageId]);

  const { data: deals = [], isLoading, isFetching } = useGetDealsQuery(queryArgs, {
    refetchOnMountOrArgChange: true,
  });
  const [deleteDeal] = useDeleteDealMutation();
  const [updateDealStage] = useUpdateDealStageMutation();

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (pipelineId === 'all') return;
    setStageId('all');
  }, [pipelineId]);

  const closeDrawer = () => setDrawer(null);

  const handleExport = () => {
    if (!deals.length) {
      window.alert('No deals to export for the current filters.');
      return;
    }
    downloadDealsCsv(deals);
  };

  const confirmDelete = async () => {
    if (!pendingDeleteId) return;
    setDeleting(true);
    try {
      await deleteDeal(pendingDeleteId).unwrap();
      setPendingDeleteId(null);
    } catch {
      /* keep dialog open */
    } finally {
      setDeleting(false);
    }
  };

  const columns = useMemo<MRT_ColumnDef<Deal>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Deal Name',
        Cell: ({ row }) => (
          <button
            type="button"
            className="cell-link"
            onClick={() => navigate(`/deals/${row.original.id}`)}
          >
            {row.original.name}
          </button>
        ),
      },
      {
        accessorKey: 'lead_name',
        header: 'Lead Name',
        Cell: ({ cell }) => cell.getValue<string>() || '--',
      },
      {
        accessorKey: 'contact_details',
        header: 'Contact Details',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        id: 'value',
        header: 'Value',
        accessorFn: (row) => row.value,
        Cell: ({ row }) => (
          <span className="cell-primary">{money(row.original.value, row.original.currency)}</span>
        ),
      },
      {
        accessorKey: 'close_date',
        header: 'Close Date',
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'next_follow_up',
        header: 'Next Follow Up',
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        id: 'agent',
        header: 'Deal Agent',
        accessorFn: (row) => row.agent_name,
        Cell: ({ row }) =>
          row.original.agent_name ? (
            <div className="name-cell">
              <Avatar name={row.original.agent_name} url={row.original.agent_avatar} sm />
              <span>{row.original.agent_name}</span>
            </div>
          ) : (
            '--'
          ),
      },
      {
        id: 'watcher',
        header: 'Deal Watcher',
        accessorFn: (row) => row.watcher_name,
        Cell: ({ row }) =>
          row.original.watcher_name ? (
            <div className="name-cell">
              <Avatar name={row.original.watcher_name} url={row.original.watcher_avatar} sm />
              <span>{row.original.watcher_name}</span>
            </div>
          ) : (
            '--'
          ),
      },
      {
        id: 'stage',
        header: 'Stage',
        size: 170,
        accessorFn: (row) => row.stage_name,
        Cell: ({ row }) => {
          const deal = row.original;
          const pipelineStages = stages.filter(
            (s) => !deal.pipeline_id || String(s.pipeline_id) === String(deal.pipeline_id)
          );
          const list = pipelineStages.length ? pipelineStages : stages;
          const color = list.find((s) => String(s.id) === String(deal.stage_id))?.color || deal.stage_color;
          return (
            <div className="select-with-dot stage-inline">
              <span className="badge-dot" style={{ background: color || '#facc15' }} />
              <select
                className="form-control form-control-sm"
                value={deal.stage_id}
                onChange={(e) => {
                  void updateDealStage({ id: deal.id, stage_id: Number(e.target.value) });
                }}
              >
                {list.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          );
        },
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
            onView={() => navigate(`/deals/${row.original.id}`)}
            onEdit={() => setDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingDeleteId(row.original.id)}
            onAddFollowUp={() => setFollowUpDrawer({ dealId: row.original.id })}
          />
        ),
      },
    ],
    [navigate, stages, updateDealStage]
  );

  return (
    <>
      <Header title="Deal" breadcrumb="Deal" />
      <div className="page-body">
        <div className="toolbar toolbar-deals">
          <div className="toolbar-field">
            <span className="toolbar-label">Duration</span>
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
              <input
                type="date"
                className="toolbar-select"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="Start date"
              />
              <span className="toolbar-label">to</span>
              <input
                type="date"
                className="toolbar-select"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="End date"
              />
            </div>
          )}

          <div className="toolbar-field">
            <span className="toolbar-label">Pipeline</span>
            <select
              className="toolbar-select"
              value={pipelineId}
              onChange={(e) => setPipelineId(e.target.value)}
            >
              <option value="all">All</option>
              {pipelines.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Category</span>
            <select
              className="toolbar-select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="all">All</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Product</span>
            <select
              className="toolbar-select"
              value={product}
              onChange={(e) => setProduct(e.target.value)}
            >
              <option value="all">All</option>
              {products.map((p) => (
                <option key={p.id} value={p.name}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="search-box toolbar-search">
            <IconSearch size={16} />
            <input
              placeholder="Start typing to search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <button
            type="button"
            className={`btn btn-filter ${filtersOpen ? 'is-active' : ''}`}
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
          >
            <IconFilter size={16} /> Filters
          </button>
        </div>

        {filtersOpen && (
          <div className="toolbar toolbar-advanced">
            <div className="toolbar-field">
              <span className="toolbar-label">Stage</span>
              <select
                className="toolbar-select"
                value={stageId}
                onChange={(e) => setStageId(e.target.value)}
                disabled={pipelineId === 'all'}
              >
                <option value="all">All</option>
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            {pipelineId === 'all' && (
              <span className="cell-muted" style={{ fontSize: 13 }}>Select a pipeline to filter by stage.</span>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          <button type="button" className="btn btn-primary" onClick={() => setDrawer({ mode: 'add' })}>
            <IconPlus size={16} /> Add Deal
          </button>
          <button type="button" className="btn" onClick={handleExport}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={deals}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
        />
      </div>

      <SlideOver
        open={Boolean(drawer)}
        title={drawer?.mode === 'edit' ? 'Update Deal Info' : 'Add Deal Info'}
        onClose={closeDrawer}
      >
        {drawer && (
          <DealForm
            key={drawer.mode === 'edit' ? `edit-${drawer.id}` : 'add'}
            id={drawer.mode === 'edit' ? drawer.id : undefined}
            onClose={closeDrawer}
          />
        )}
      </SlideOver>

      <SlideOver
        open={Boolean(followUpDrawer)}
        title="Add Follow Up"
        onClose={() => setFollowUpDrawer(null)}
      >
        {followUpDrawer && (
          <DealFollowUpForm
            key={`follow-up-${followUpDrawer.dealId}`}
            dealId={followUpDrawer.dealId}
            onClose={() => setFollowUpDrawer(null)}
          />
        )}
      </SlideOver>

      <ConfirmDialog
        open={pendingDeleteId !== null}
        loading={deleting}
        onCancel={() => { if (!deleting) setPendingDeleteId(null); }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
