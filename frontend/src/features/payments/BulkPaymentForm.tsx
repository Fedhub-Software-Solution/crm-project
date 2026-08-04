import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import {
  useCreateBulkPaymentsMutation,
  useGetClientsQuery,
  useGetInvoicesQuery,
  useGetBankAccountsQuery,
} from '../../shared/api/api';
import { money } from '../../shared/components/common';
import { IconCheck } from '../../shared/components/Icons';
import type { FinanceInvoice } from '../../shared/types';

type BulkRow = {
  invoice_id: number;
  invoice_no: string;
  unpaid: number;
  currency: string;
  paid_on: string;
  payment_gateway: string;
  bank_account: string;
  transaction_id: string;
  amount: string;
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function unpaidOf(inv: FinanceInvoice) {
  return Math.max(0, Number(inv.unpaid ?? Number(inv.amount) - Number(inv.paid || 0)));
}

export default function BulkPaymentForm() {
  const navigate = useNavigate();
  const { data: clients = [] } = useGetClientsQuery({});
  const { data: invoices = [], isLoading } = useGetInvoicesQuery({});
  const { data: bankAccounts = [] } = useGetBankAccountsQuery({ status: 'Active' });
  const [createBulk, { isLoading: saving }] = useCreateBulkPaymentsMutation();

  const [clientId, setClientId] = useState('');
  const [globalMethod, setGlobalMethod] = useState('');
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [formError, setFormError] = useState('');

  const unpaidInvoices = useMemo(
    () =>
      invoices.filter((inv) => {
        if (String(inv.status || '').toLowerCase() === 'paid') return false;
        if (unpaidOf(inv) <= 0) return false;
        if (clientId && String(inv.client_id) !== clientId) return false;
        return true;
      }),
    [invoices, clientId]
  );

  useEffect(() => {
    const defaultBank = bankAccounts[0]
      ? `${bankAccounts[0].bank_name} | ${bankAccounts[0].account_holder_name}`
      : '';
    setRows(
      unpaidInvoices.map((inv) => ({
        invoice_id: inv.id,
        invoice_no: inv.invoice_no,
        unpaid: unpaidOf(inv),
        currency: inv.currency || 'USD',
        paid_on: todayStr(),
        payment_gateway: '',
        bank_account: defaultBank,
        transaction_id: '',
        amount: '',
      }))
    );
  }, [unpaidInvoices, bankAccounts]);

  useEffect(() => {
    if (!globalMethod) return;
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        payment_gateway: globalMethod,
      }))
    );
  }, [globalMethod]);

  const updateRow = (invoiceId: number, patch: Partial<BulkRow>) => {
    setRows((prev) => prev.map((r) => (r.invoice_id === invoiceId ? { ...r, ...patch } : r)));
  };

  const onSave = async () => {
    setFormError('');
    const payload = rows
      .filter((r) => Number(r.amount) > 0)
      .map((r) => ({
        invoice_id: r.invoice_id,
        paid_on: r.paid_on,
        payment_gateway: r.payment_gateway || globalMethod || 'Offline Payment',
        bank_account: r.bank_account,
        transaction_id: r.transaction_id,
        amount: r.amount,
        currency: r.currency,
        exchange_rate: 1,
        status: 'Complete',
      }));

    if (!payload.length) {
      setFormError('Enter amount received for at least one invoice.');
      return;
    }

    try {
      await createBulk({ payments: payload }).unwrap();
      navigate('/finance/payments');
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save bulk payments.')
          : 'Could not save bulk payments.';
      setFormError(message);
    }
  };

  return (
    <>
      <Header title="Add Bulk Payment" breadcrumb="Payments • Add Bulk Payment" />
      <div className="page-body">
        <div className="form-card proposal-form">
          <div className="form-body">
            {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

            <div className="proposal-form-grid proposal-form-grid-2" style={{ marginBottom: 16 }}>
              <div className="form-group">
                <select className="form-control" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                  <option value="">Filter invoices by client</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <select
                  className="form-control"
                  value={globalMethod}
                  onChange={(e) => setGlobalMethod(e.target.value)}
                >
                  <option value="">Select Payment Method</option>
                  <option value="Offline Payment">Offline Payment</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>
            </div>

            {isLoading ? (
              <div className="page-loading">Loading invoices…</div>
            ) : rows.length === 0 ? (
              <div className="page-loading">No unpaid invoices found.</div>
            ) : (
              <div className="bulk-payment-table">
                <div className="bulk-payment-head">
                  <span>Invoice Number #</span>
                  <span>Payment Date *</span>
                  <span>Payment Method</span>
                  <span>Bank Account</span>
                  <span>Transaction Id</span>
                  <span>Amount Received *</span>
                  <span>Invoice Balance Due</span>
                </div>
                {rows.map((row) => (
                  <div key={row.invoice_id} className="bulk-payment-row">
                    <div className="cell-primary">{row.invoice_no}</div>
                    <input
                      type="date"
                      className="form-control"
                      value={row.paid_on}
                      onChange={(e) => updateRow(row.invoice_id, { paid_on: e.target.value })}
                    />
                    <select
                      className="form-control"
                      value={row.payment_gateway}
                      onChange={(e) => updateRow(row.invoice_id, { payment_gateway: e.target.value })}
                    >
                      <option value="">--</option>
                      <option value="Offline Payment">Offline Payment</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                    </select>
                    <select
                      className="form-control"
                      value={row.bank_account}
                      onChange={(e) => updateRow(row.invoice_id, { bank_account: e.target.value })}
                    >
                      <option value="">--</option>
                      {bankAccounts.map((b) => (
                        <option key={b.id} value={`${b.bank_name} | ${b.account_holder_name}`}>
                          {b.bank_name} | {b.account_holder_name}
                        </option>
                      ))}
                    </select>
                    <input
                      className="form-control"
                      value={row.transaction_id}
                      onChange={(e) => updateRow(row.invoice_id, { transaction_id: e.target.value })}
                    />
                    <input
                      className="form-control"
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.amount}
                      onChange={(e) => updateRow(row.invoice_id, { amount: e.target.value })}
                    />
                    <div className="cell-muted">{money(row.unpaid, row.currency)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="form-footer">
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void onSave()}>
              <IconCheck size={16} /> {saving ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="link-cancel" disabled={saving} onClick={() => navigate('/finance/payments')}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
