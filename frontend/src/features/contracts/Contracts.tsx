import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import SlideOver from '../../shared/components/SlideOver';
import ContractSignatureModal from './ContractSignatureModal';
import ContractForm from './ContractForm';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import { DURATION_OPTIONS, rangeForDuration, type DurationKey } from '../leads/dateRanges';
import {
  useGetContractsQuery,
  useDeleteContractMutation,
  useCopyContractMutation,
  useGetClientsQuery,
  useGetContractTypesQuery,
} from '../../shared/api/api';
import { RowActions, Avatar, money, fmtDate } from '../../shared/components/common';
import { IconPlus, IconExport, IconSearch } from '../../shared/components/Icons';
import type { Contract } from '../../shared/types';

type ContractDrawer = { mode: 'add' } | { mode: 'edit'; id: number };

function csvEscape(value: string | number | null | undefined) {
  const text = value == null ? '' : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function exportContractsCsv(rows: Contract[]) {
  const header = ['#', 'Subject', 'Client', 'Company', 'Project', 'Amount', 'Currency', 'Start Date', 'End Date', 'Type'];
  const lines = [
    header.join(','),
    ...rows.map((c) =>
      [
        c.contract_no,
        c.subject,
        c.client_name || '',
        c.client_company || '',
        c.project_name || '',
        c.amount ?? '',
        c.currency || '',
        c.start_date || '',
        c.end_date || '',
        c.contract_type || '',
      ].map(csvEscape).join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `contracts-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadContract(contract: Contract) {
  const lines = [
    `Contract: ${contract.contract_no}`,
    `Subject: ${contract.subject}`,
    `Client: ${contract.client_name || '--'}`,
    `Company: ${contract.client_company || '--'}`,
    `Project: ${contract.project_name || '--'}`,
    `Amount: ${money(contract.amount, contract.currency)}`,
    `Type: ${contract.contract_type || '--'}`,
    `Start: ${fmtDate(contract.start_date)}`,
    `End: ${fmtDate(contract.end_date)}`,
    '',
    contract.content || '(No content)',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${contract.contract_no}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Contracts() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [clientId, setClientId] = useState('all');
  const [contractType, setContractType] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<Contract | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [signatureContract, setSignatureContract] = useState<Contract | null>(null);
  const [toast, setToast] = useState('');
  const [drawer, setDrawer] = useState<ContractDrawer | null>(null);

  const { data: clients = [] } = useGetClientsQuery({});
  const { data: types = [] } = useGetContractTypesQuery();
  const dateRange = useMemo(
    () => rangeForDuration(duration, customFrom, customTo),
    [duration, customFrom, customTo]
  );

  const queryArgs = useMemo(
    () => ({
      search: search || undefined,
      from: dateRange.from,
      to: dateRange.to,
      client_id: clientId === 'all' ? undefined : clientId,
      contract_type: contractType === 'all' ? undefined : contractType,
    }),
    [search, dateRange.from, dateRange.to, clientId, contractType]
  );

  const { data: contracts = [], isLoading, isFetching } = useGetContractsQuery(queryArgs);
  const [deleteContract] = useDeleteContractMutation();
  const [copyContract] = useCopyContractMutation();

  const openSignature = (contract: Contract) => {
    if (contract.company_signed) {
      window.alert('Company signature already recorded.');
      return;
    }
    setSignatureContract(contract);
  };

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteContract(pendingDelete.id).unwrap();
      setPendingDelete(null);
    } catch {
      window.alert('Failed to delete contract.');
    } finally {
      setDeleting(false);
    }
  };

  const handleCopy = async (contract: Contract) => {
    try {
      const copy = await copyContract(contract.id).unwrap();
      window.alert(`Contract copied as ${copy.contract_no}`);
    } catch {
      window.alert('Failed to copy contract.');
    }
  };

  const handleSign = openSignature;

  const handlePublicLink = (contract: Contract) => {
    const url = `${window.location.origin}/contracts/public/${contract.public_token}`;
    void navigator.clipboard.writeText(url).then(() => {
      window.alert('Public link copied to clipboard.');
    }).catch(() => {
      window.prompt('Copy this public link:', url);
    });
  };

  const columns = useMemo<MRT_ColumnDef<Contract>[]>(
    () => [
      {
        accessorKey: 'contract_no',
        header: '#',
        size: 110,
        Cell: ({ cell }) => <span className="cell-primary">{cell.getValue<string>()}</span>,
      },
      {
        accessorKey: 'subject',
        header: 'Subject',
        Cell: ({ row }) => (
          <button type="button" className="cell-link" onClick={() => navigate(`/work/contracts/${row.original.id}`)}>
            {row.original.subject}
          </button>
        ),
      },
      {
        id: 'client',
        header: 'Client',
        accessorFn: (row) => row.client_name,
        Cell: ({ row }) =>
          row.original.client_name ? (
            <div className="name-cell">
              <Avatar name={row.original.client_name} url={row.original.client_avatar} sm />
              <div>
                <div className="cell-primary">{row.original.client_name}</div>
                {row.original.client_company && (
                  <div className="cell-muted">{row.original.client_company}</div>
                )}
              </div>
            </div>
          ) : (
            '--'
          ),
      },
      {
        accessorKey: 'project_name',
        header: 'Project',
        Cell: ({ cell }) => <span className="cell-muted">{cell.getValue<string>() || '--'}</span>,
      },
      {
        accessorKey: 'amount',
        header: 'Amount',
        Cell: ({ row }) => <span className="cell-primary">{money(row.original.amount, row.original.currency)}</span>,
      },
      {
        accessorKey: 'start_date',
        header: 'Start Date',
        size: 120,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'end_date',
        header: 'End Date',
        size: 120,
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
            onView={() => navigate(`/work/contracts/${row.original.id}`)}
            onCompanySignature={() => void handleSign(row.original)}
            onPublicLink={() => handlePublicLink(row.original)}
            onCopy={() => void handleCopy(row.original)}
            onEdit={() => setDrawer({ mode: 'edit', id: row.original.id })}
            onDelete={() => setPendingDelete(row.original)}
            onDownload={() => downloadContract(row.original)}
          />
        ),
      },
    ],
    [navigate]
  );

  return (
    <>
      <Header title="Contracts" breadcrumb="Contracts" />
      {toast && <div className="toast-success">{toast}</div>}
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
              <input type="date" className="toolbar-select" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} aria-label="Start date" />
              <span className="toolbar-label">to</span>
              <input type="date" className="toolbar-select" value={customTo} onChange={(e) => setCustomTo(e.target.value)} aria-label="End date" />
            </div>
          )}

          <div className="toolbar-field">
            <span className="toolbar-label">Client</span>
            <select className="toolbar-select" value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="all">All</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="toolbar-field">
            <span className="toolbar-label">Contract Type</span>
            <select className="toolbar-select" value={contractType} onChange={(e) => setContractType(e.target.value)}>
              <option value="all">All</option>
              {types.map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
            </select>
          </div>

          <div className="search-box toolbar-search">
            <IconSearch size={16} />
            <input placeholder="Start typing to search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          <button type="button" className="btn btn-primary" onClick={() => setDrawer({ mode: 'add' })}>
            <IconPlus size={16} /> Create Contract
          </button>
          <button type="button" className="btn" onClick={() => exportContractsCsv(contracts)}>
            <IconExport size={16} /> Export
          </button>
        </div>

        <DataTable
          columns={columns}
          data={contracts}
          isLoading={isLoading || isFetching}
          enableRowSelection={false}
          getRowId={(row) => String(row.id)}
        />
      </div>

      <SlideOver
        open={Boolean(drawer)}
        title={drawer?.mode === 'edit' ? 'Update Contract' : 'Add Contract'}
        onClose={() => setDrawer(null)}
      >
        {drawer && (
          <ContractForm
            key={drawer.mode === 'edit' ? `edit-${drawer.id}` : 'add'}
            id={drawer.mode === 'edit' ? drawer.id : undefined}
            onClose={() => setDrawer(null)}
            onSaved={() => setDrawer(null)}
          />
        )}
      </SlideOver>

      <ConfirmDialog
        open={pendingDelete !== null}
        loading={deleting}
        onCancel={() => { if (!deleting) setPendingDelete(null); }}
        onConfirm={() => void confirmDelete()}
      />

      <ContractSignatureModal
        open={signatureContract !== null}
        contract={signatureContract}
        onClose={() => setSignatureContract(null)}
        onSigned={() => setToast('Company signature recorded.')}
      />
    </>
  );
}
