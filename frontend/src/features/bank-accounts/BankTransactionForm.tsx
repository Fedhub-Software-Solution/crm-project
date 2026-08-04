import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import {
  useDepositBankAccountMutation,
  useGetBankAccountQuery,
  useGetBankAccountsQuery,
  useTransferBankAccountMutation,
  useWithdrawBankAccountMutation,
} from '../../shared/api/api';
import { IconCheck } from '../../shared/components/Icons';

type TxnMode = 'deposit' | 'withdraw' | 'transfer';

interface BankTransactionFormProps {
  mode: TxnMode;
}

export default function BankTransactionForm({ mode }: BankTransactionFormProps) {
  const { id } = useParams<{ id: string }>();
  const accountId = Number(id);
  const navigate = useNavigate();
  const { data: account, isLoading } = useGetBankAccountQuery(accountId, { skip: !accountId });
  const { data: accounts = [] } = useGetBankAccountsQuery(
    { status: 'Active' },
    { skip: mode !== 'transfer' }
  );
  const [deposit, { isLoading: depositing }] = useDepositBankAccountMutation();
  const [withdraw, { isLoading: withdrawing }] = useWithdrawBankAccountMutation();
  const [transfer, { isLoading: transferring }] = useTransferBankAccountMutation();
  const saving = depositing || withdrawing || transferring;

  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [exchangeRate, setExchangeRate] = useState('1');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const otherAccounts = useMemo(
    () => accounts.filter((a) => a.id !== accountId && String(a.status).toLowerCase() === 'active'),
    [accounts, accountId]
  );

  const title =
    mode === 'deposit' ? 'Deposit Details' : mode === 'withdraw' ? 'Withdraw Details' : 'Bank Transfer Details';

  const goBack = () => navigate(`/finance/bank-accounts/${accountId}`);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setFormError('');
    if (!amount || Number(amount) <= 0) {
      setError('Amount is required');
      return;
    }
    if (mode === 'transfer' && !toAccountId) {
      setFormError('Destination bank account is required');
      return;
    }

    try {
      if (mode === 'deposit') {
        await deposit({ id: accountId, amount, memo }).unwrap();
      } else if (mode === 'withdraw') {
        await withdraw({ id: accountId, amount, memo }).unwrap();
      } else {
        await transfer({
          id: accountId,
          to_account_id: toAccountId,
          amount,
          exchange_rate: exchangeRate || 1,
          memo,
        }).unwrap();
      }
      goBack();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Could not save transaction.')
          : 'Could not save transaction.';
      setFormError(message);
    }
  };

  if (!accountId) {
    navigate('/finance/bank-accounts', { replace: true });
    return null;
  }
  if (isLoading) return <div className="page-loading">Loading…</div>;
  if (!account) return <div className="page-loading">Bank account not found.</div>;

  const accountLabel = `${account.bank_name} | ${account.account_holder_name}`;

  return (
    <>
      <Header title="Bank Account" breadcrumb={`Bank Accounts • ${title}`} />
      <div className="page-body">
        <form className="form-card proposal-form" onSubmit={(e) => void onSubmit(e)} noValidate>
          <div className="form-section-title">{title}</div>
          <div className="form-body">
            {formError && <div className="auth-error" style={{ marginBottom: 16 }}>{formError}</div>}

            {mode === 'deposit' && (
              <div className="proposal-form-grid proposal-form-grid-2">
                <div className="form-group">
                  <label className="form-label">To Bank Account</label>
                  <input className="form-control" value={accountLabel} disabled readOnly />
                </div>
                <div className="form-group">
                  <label className="form-label">Amount<span className="req">*</span></label>
                  <input
                    className={`form-control ${error ? 'is-invalid' : ''}`}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 10000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                  <span className="form-hint">Enter the amount in {account.currency}</span>
                  {error && <div className="field-error">{error}</div>}
                </div>
              </div>
            )}

            {mode === 'withdraw' && (
              <div className="proposal-form-grid proposal-form-grid-2">
                <div className="form-group">
                  <label className="form-label">From Bank Account</label>
                  <input className="form-control" value={accountLabel} disabled readOnly />
                </div>
                <div className="form-group">
                  <label className="form-label">Amount<span className="req">*</span></label>
                  <input
                    className={`form-control ${error ? 'is-invalid' : ''}`}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 10000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                  <span className="form-hint">Enter the amount in {account.currency}</span>
                  {error && <div className="field-error">{error}</div>}
                </div>
              </div>
            )}

            {mode === 'transfer' && (
              <>
                <div className="proposal-form-grid proposal-form-grid-3">
                  <div className="form-group">
                    <label className="form-label">From Bank Account</label>
                    <input className="form-control" value={accountLabel} disabled readOnly />
                  </div>
                  <div className="form-group">
                    <label className="form-label">To Bank Account</label>
                    <select
                      className="form-control"
                      value={toAccountId}
                      onChange={(e) => setToAccountId(e.target.value)}
                    >
                      <option value="">--</option>
                      {otherAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.bank_name} | {a.account_holder_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Exchange Rate</label>
                    <input
                      className="form-control"
                      type="number"
                      min="0"
                      step="0.000001"
                      value={exchangeRate}
                      onChange={(e) => setExchangeRate(e.target.value)}
                    />
                  </div>
                </div>
                <div className="proposal-form-grid proposal-form-grid-2">
                  <div className="form-group">
                    <label className="form-label">Amount<span className="req">*</span></label>
                    <input
                      className={`form-control ${error ? 'is-invalid' : ''}`}
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="e.g. 10000"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    <span className="form-hint">Enter the amount in {account.currency}</span>
                    {error && <div className="field-error">{error}</div>}
                  </div>
                </div>
              </>
            )}

            <div className="form-group">
              <label className="form-label">Memo</label>
              <textarea
                className="form-control"
                rows={3}
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
              />
            </div>
          </div>

          <div className="form-footer">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <IconCheck size={16} /> {saving ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="link-cancel" onClick={goBack} disabled={saving}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
