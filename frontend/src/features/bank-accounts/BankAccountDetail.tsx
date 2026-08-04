import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import { money, fmtDate, RowActions } from '../../shared/components/common';
import { IconExport, IconFile, IconPlus } from '../../shared/components/Icons';
import {
  useGetBankAccountQuery,
  useDeleteBankTransactionMutation,
} from '../../shared/api/api';
import type { BankChartPoint, BankTransaction } from '../../shared/types';

function niceMax(value: number) {
  if (value <= 0) return 100;
  const exp = Math.floor(Math.log10(value));
  const step = 10 ** exp;
  return Math.ceil(value / step) * step;
}

function formatAxis(n: number) {
  if (n >= 1_000_000) return `${Math.round(n / 100_000) / 10}M`;
  if (n >= 1_000) return `${Math.round(n / 100) / 10}K`.replace(/\.0K$/, 'K');
  return String(Math.round(n));
}

function CreditDebitChart({ points }: { points: BankChartPoint[] }) {
  const width = 640;
  const height = 260;
  const padL = 52;
  const padR = 24;
  const padT = 24;
  const padB = 36;

  const data = useMemo(() => {
    if (points.length) return points;
    return [
      { month_label: 'Apr', credit: 0, debit: 0 },
      { month_label: 'May', credit: 0, debit: 0 },
      { month_label: 'Jun', credit: 0, debit: 0 },
      { month_label: 'Jul', credit: 0, debit: 0 },
    ];
  }, [points]);

  const maxVal = niceMax(
    Math.max(1, ...data.map((p) => Math.max(Number(p.credit || 0), Number(p.debit || 0))))
  );
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * maxVal);
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const stepX = data.length <= 1 ? plotW / 2 : plotW / (data.length - 1);

  const yFor = (v: number) => padT + plotH - (v / maxVal) * plotH;
  const xFor = (i: number) => (data.length <= 1 ? padL + plotW / 2 : padL + i * stepX);

  const creditPath = data
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i)} ${yFor(Number(p.credit || 0))}`)
    .join(' ');
  const debitPath = data
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i)} ${yFor(Number(p.debit || 0))}`)
    .join(' ');

  return (
    <div className="bank-chart-wrap">
      <div className="bank-chart-title">Credit vs Debit</div>
      <svg viewBox={`0 0 ${width} ${height}`} className="bank-chart-svg" role="img" aria-label="Credit vs Debit chart">
        {ticks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#eef2f7" strokeWidth="1" />
              <text x={padL - 10} y={y + 4} textAnchor="end" fontSize="11" fill="#9ca3af">
                {formatAxis(tick)}
              </text>
            </g>
          );
        })}

        <path d={debitPath} fill="none" stroke="#ef4444" strokeWidth="2" />
        <path d={creditPath} fill="none" stroke="#22c55e" strokeWidth="2.5" />

        {data.map((p, i) => {
          const x = xFor(i);
          const credit = Number(p.credit || 0);
          const debit = Number(p.debit || 0);
          const cy = yFor(credit);
          const dy = yFor(debit);
          const showCreditLabel = credit > 0 && (i === data.length - 1 || credit === Math.max(...data.map((d) => Number(d.credit || 0))));
          return (
            <g key={`${p.month_label}-${i}`}>
              <circle cx={x} cy={dy} r="3.5" fill="#ef4444" />
              <circle cx={x} cy={cy} r="4" fill="#22c55e" />
              {showCreditLabel && (
                <text x={x} y={cy - 10} textAnchor="middle" fontSize="11" fill="#16a34a" fontWeight="600">
                  {Math.round(credit).toLocaleString()}
                </text>
              )}
              <text x={x} y={height - 10} textAnchor="middle" fontSize="12" fill="#6b7280">
                {p.month_label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="bank-chart-legend">
        <span><i className="credit" /> Credit</span>
        <span><i className="debit" /> Debit</span>
      </div>
    </div>
  );
}

export default function BankAccountDetail() {
  const { id } = useParams<{ id: string }>();
  const accountId = Number(id);
  const navigate = useNavigate();
  const { data: account, isLoading, isError } = useGetBankAccountQuery(accountId, { skip: !accountId });
  const [deleteTxn] = useDeleteBankTransactionMutation();
  const [pendingTxn, setPendingTxn] = useState<BankTransaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!accountId) navigate('/finance/bank-accounts', { replace: true });
  }, [accountId, navigate]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const transactions = useMemo(() => account?.transactions || [], [account?.transactions]);
  const recent = useMemo(() => transactions.slice(0, 5), [transactions]);

  const columns = useMemo<MRT_ColumnDef<BankTransaction>[]>(
    () => [
      {
        accessorKey: 'amount',
        header: 'Amount',
        size: 120,
        Cell: ({ row }) => money(row.original.amount, account?.currency || 'USD'),
      },
      {
        accessorKey: 'txn_type',
        header: 'Bank Transaction Type',
        size: 160,
        Cell: ({ row }) => (
          <span className={`txn-type-pill ${row.original.txn_type === 'credit' ? 'credit' : 'debit'}`}>
            {row.original.txn_type === 'credit' ? 'Credit' : 'Debit'}
          </span>
        ),
      },
      {
        accessorKey: 'transaction_date',
        header: 'Transaction Date',
        size: 130,
        Cell: ({ cell }) => <span className="cell-muted">{fmtDate(cell.getValue<string>())}</span>,
      },
      {
        accessorKey: 'balance_after',
        header: 'Bank Balance',
        size: 130,
        Cell: ({ row }) => money(row.original.balance_after, account?.currency || 'USD'),
      },
      {
        accessorKey: 'title',
        header: 'Title',
        Cell: ({ row }) => (
          <span className="cell-muted">
            {row.original.title || '--'}
            {row.original.memo ? ` (${row.original.memo})` : ''}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) =>
          row.original.txn_kind === 'opening_balance' ? null : (
            <RowActions
              variant="payment"
              onDelete={() => setPendingTxn(row.original)}
            />
          ),
      },
    ],
    [account?.currency]
  );

  if (!accountId) return null;
  if (isLoading) return <div className="page-loading">Loading bank account…</div>;
  if (isError || !account) return <div className="page-loading">Bank account not found.</div>;

  const confirmDeleteTxn = async () => {
    if (!pendingTxn) return;
    setDeleting(true);
    try {
      await deleteTxn({ id: accountId, txnId: pendingTxn.id }).unwrap();
      setPendingTxn(null);
      setToast('Transaction deleted.');
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to delete transaction.')
          : 'Failed to delete transaction.';
      window.alert(message);
    } finally {
      setDeleting(false);
    }
  };

  const generateStatement = () => {
    const lines = [
      `Bank Statement — ${account.bank_name}`,
      `Holder: ${account.account_holder_name}`,
      `Currency: ${account.currency}`,
      `Balance: ${money(account.balance, account.currency)}`,
      '',
      'Date,Type,Amount,Balance,Title',
      ...transactions.map((t) =>
        [
          fmtDate(t.transaction_date),
          t.txn_type,
          String(t.amount),
          String(t.balance_after),
          `"${String(t.title || '').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${account.bank_name.replace(/\s+/g, '-')}-statement.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const metaBits = [
    account.account_holder_name,
    account.account_type || (account.type === 'cash' ? 'Cash' : null),
    account.account_number ? `#${account.account_number}` : null,
  ].filter(Boolean);

  return (
    <>
      <Header
        title={account.bank_name}
        breadcrumb={`Bank Accounts • ${account.bank_name}`}
      />
      {toast && <div className="toast-success">{toast}</div>}

      <div className="page-body">
        <div className="bank-detail-top">
          <div className="bank-summary-card">
            <div className="bank-summary-head">
              <div className="bank-summary-identity">
                {account.logo_url ? (
                  <img className="bank-logo" src={account.logo_url} alt="" />
                ) : (
                  <div className="bank-logo placeholder"><IconFile size={22} /></div>
                )}
                <div>
                  <div className="bank-summary-title">{account.bank_name}</div>
                  <div className="bank-summary-meta">{metaBits.join(' • ')}</div>
                </div>
              </div>
              <div className="bank-summary-balance">
                <div className="bank-balance-label">Bank Balance</div>
                <div className="bank-balance-value">{money(account.balance, account.currency)}</div>
              </div>
            </div>

            <div className="bank-action-row">
              <button
                type="button"
                className="btn bank-action-btn"
                onClick={() => navigate(`/finance/bank-accounts/${accountId}/deposit`)}
              >
                <IconPlus size={15} /> Deposit
              </button>
              <button
                type="button"
                className="btn bank-action-btn"
                onClick={() => navigate(`/finance/bank-accounts/${accountId}/withdraw`)}
              >
                <span className="bank-action-glyph">↓</span> Withdraw
              </button>
              <button
                type="button"
                className="btn bank-action-btn"
                onClick={() => navigate(`/finance/bank-accounts/${accountId}/transfer`)}
              >
                <span className="bank-action-glyph">⇄</span> Bank Account Transfer
              </button>
            </div>

            <CreditDebitChart points={account.chart || []} />

            <button type="button" className="btn btn-primary bank-statement-btn" onClick={generateStatement}>
              <IconExport size={16} /> Generate Statement
            </button>
          </div>

          <div className="bank-recent-card">
            <div className="bank-recent-title">Recent Transactions</div>
            {recent.length === 0 ? (
              <div className="cell-muted" style={{ padding: '8px 0' }}>No transactions yet.</div>
            ) : (
              <ol className="bank-recent-list">
                {recent.map((t, idx) => (
                  <li key={t.id}>
                    <span className="bank-recent-idx">{idx + 1}</span>
                    <div className="bank-recent-main">
                      <div className="bank-recent-name">{t.title || t.txn_kind}</div>
                      <div className="bank-recent-date">{fmtDate(t.transaction_date)}</div>
                    </div>
                    <div className={`bank-recent-amount ${t.txn_type === 'credit' ? 'credit' : 'debit'}`}>
                      {t.txn_type === 'credit' ? '+' : '-'}
                      {money(t.amount, account.currency)}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        <div className="bank-txn-table-wrap">
          <DataTable
            columns={columns}
            data={transactions}
            getRowId={(row) => String(row.id)}
            tableOptions={{ localization: { noRecordsToDisplay: 'No transactions found' } }}
          />
        </div>
      </div>

      <ConfirmDialog
        open={pendingTxn !== null}
        loading={deleting}
        onCancel={() => { if (!deleting) setPendingTxn(null); }}
        onConfirm={() => void confirmDeleteTxn()}
      />
    </>
  );
}
