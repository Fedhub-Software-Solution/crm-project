import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import { money, fmtDate } from '../../shared/components/common';
import {
  IconDownload,
  IconEdit,
  IconTrash,
  IconDots,
  IconMail,
  IconCopy,
  IconLink,
  IconFile,
} from '../../shared/components/Icons';
import {
  useGetInvoiceQuery,
  useDeleteInvoiceMutation,
  useSendInvoiceMutation,
  useDuplicateInvoiceMutation,
} from '../../shared/api/api';
import type { FinanceInvoice, InvoiceItem } from '../../shared/types';

function downloadInvoice(invoice: FinanceInvoice) {
  const itemLines = (invoice.items || []).flatMap((item) => [
    `${item.item_name} | Qty ${item.quantity} ${item.unit_type || 'Pcs'} | ${money(item.unit_price, invoice.currency)} | Tax ${item.tax_percent || 0}% | ${money(item.amount, invoice.currency)}`,
    item.description ? `  ${String(item.description).replace(/<[^>]+>/g, '')}` : '',
  ]);
  const lines = [
    `INVOICE ${invoice.invoice_no}`,
    `Billed To: ${invoice.client_name || '--'}`,
    `Company: ${invoice.client_company || '--'}`,
    `Email: ${invoice.client_email || '--'}`,
    `Project: ${invoice.project_name || '--'}`,
    `Invoice Date: ${fmtDate(invoice.invoice_date)}`,
    `Due Date: ${fmtDate(invoice.due_date)}`,
    `Status: ${invoice.status}`,
    '',
    'ITEMS',
    ...itemLines.filter(Boolean),
    '',
    `Sub Total: ${money(invoice.sub_total ?? invoice.amount, invoice.currency)}`,
    `Tax: ${money(invoice.tax_total || 0, invoice.currency)}`,
    `Total: ${money(invoice.amount, invoice.currency)}`,
    `Total Paid: ${money(invoice.paid || 0, invoice.currency)}`,
    `Total Due: ${money(invoice.unpaid ?? Number(invoice.amount) - Number(invoice.paid || 0), invoice.currency)}`,
    '',
    'Terms and Conditions',
    invoice.terms || 'Thank you for your business.',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${invoice.invoice_no}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

function addressLines(inv: FinanceInvoice) {
  if (inv.billing_address) {
    return inv.billing_address.split('\n').filter(Boolean);
  }
  return [
    inv.client_address,
    [inv.client_city, inv.client_state, inv.client_postal_code].filter(Boolean).join(', '),
    inv.client_country,
  ].filter(Boolean) as string[];
}

export default function InvoiceDetail() {
  const { id } = useParams<{ id: string }>();
  const invoiceId = Number(id);
  const navigate = useNavigate();
  const { data: invoice, isLoading, isError } = useGetInvoiceQuery(invoiceId, { skip: !invoiceId });
  const [deleteInvoice] = useDeleteInvoiceMutation();
  const [sendInvoice] = useSendInvoiceMutation();
  const [duplicateInvoice] = useDuplicateInvoiceMutation();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [actionOpen, setActionOpen] = useState(false);
  const actionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!actionOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!actionRef.current?.contains(e.target as Node)) setActionOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [actionOpen]);

  const items = useMemo<InvoiceItem[]>(() => invoice?.items || [], [invoice?.items]);

  if (!invoiceId) {
    navigate('/finance/invoices', { replace: true });
    return null;
  }
  if (isLoading) return <div className="page-loading">Loading invoice…</div>;
  if (isError || !invoice) return <div className="page-loading">Invoice not found.</div>;

  const currency = invoice.currency || 'USD';
  const paid = Number(invoice.paid || 0);
  const unpaid = Number(invoice.unpaid ?? Number(invoice.amount) - paid);
  const status = String(invoice.status || 'Unpaid').toUpperCase();

  const paymentUrl = `${window.location.origin}/invoices/pay/${invoice.public_token || invoice.id}`;

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteInvoice(invoiceId).unwrap();
      navigate('/finance/invoices');
    } catch {
      window.alert('Failed to delete invoice.');
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  const handleSend = async () => {
    try {
      const result = await sendInvoice(invoiceId).unwrap();
      if (result.mailto) window.location.href = result.mailto;
      setToast(result.message || 'Invoice sent.');
    } catch {
      window.alert('Failed to send invoice.');
    }
  };

  const handleDuplicate = async () => {
    try {
      const copy = await duplicateInvoice(invoiceId).unwrap();
      navigate(`/finance/invoices/${copy.id}/edit`);
    } catch {
      window.alert('Failed to duplicate invoice.');
    }
  };

  return (
    <>
      <Header title={invoice.invoice_no} breadcrumb={`Invoices • ${invoice.invoice_no}`} />
      {toast && <div className="toast-success">{toast}</div>}

      <div className="page-body">
        <div className="detail-card proposal-view-card">
          <div className="proposal-view-top">
            <div className="proposal-view-company">
              <div className="proposal-company-logo">F</div>
              <div className="proposal-company-name">FedHub CRM</div>
              <div className="proposal-company-meta">Your Company address here</div>
              <div className="proposal-company-meta">info@fedhubsoftware.com</div>
            </div>

            <div className="proposal-view-meta">
              <div className="proposal-view-heading">INVOICE</div>
              <table className="proposal-meta-table">
                <tbody>
                  <tr>
                    <td>Invoice Number</td>
                    <td>{invoice.invoice_no}</td>
                  </tr>
                  <tr>
                    <td>Invoice Date</td>
                    <td>{fmtDate(invoice.invoice_date)}</td>
                  </tr>
                  <tr>
                    <td>Reminders Sent</td>
                    <td>{invoice.reminders_sent ?? 0}</td>
                  </tr>
                </tbody>
              </table>
              <div
                className={`proposal-view-status ${
                  status === 'PAID'
                    ? 'proposal-status-accepted'
                    : status === 'UNPAID'
                      ? 'proposal-status-rejected'
                      : 'proposal-status-waiting'
                }`}
              >
                {status}
              </div>
            </div>
          </div>

          <div className="proposal-billed-to">
            <div className="proposal-billed-label">Billed To</div>
            <div className="proposal-billed-name">{invoice.client_name || '--'}</div>
            {invoice.client_company && <div>{invoice.client_company}</div>}
            {invoice.client_email && <div>{invoice.client_email}</div>}
            {(invoice.client_mobile || invoice.client_office_phone) && (
              <div>{invoice.client_mobile || invoice.client_office_phone}</div>
            )}
            {addressLines(invoice).map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>

          <div className="proposal-view-items">
            <div className="proposal-view-items-head">
              <span>Description</span>
              <span>Quantity</span>
              <span>Unit Price ({currency})</span>
              <span>Tax</span>
              <span>Amount ({currency})</span>
            </div>
            {items.length === 0 ? (
              <div className="proposal-view-item-empty">No items</div>
            ) : (
              items.map((item, idx) => (
                <div key={item.id || idx} className="proposal-view-item-row">
                  <div>
                    <div className="cell-primary">{item.item_name}</div>
                    {item.description && <div className="cell-muted">{item.description}</div>}
                    {item.unit_type && <div className="cell-muted">{item.unit_type}</div>}
                  </div>
                  <div>{item.quantity}</div>
                  <div>{money(item.unit_price, currency)}</div>
                  <div>{item.tax_name || (Number(item.tax_percent) ? `${item.tax_percent}%` : '')}</div>
                  <div>{money(item.amount, currency)}</div>
                </div>
              ))
            )}
          </div>

          <div className="proposal-view-totals">
            <div className="proposal-total-row">
              <span>Sub Total</span>
              <strong>{money(invoice.sub_total ?? invoice.amount, currency)}</strong>
            </div>
            <div className="proposal-total-row proposal-total-final">
              <span>Total</span>
              <strong>{money(invoice.amount, currency)}</strong>
            </div>
            <div className="proposal-total-row">
              <span>Total Paid</span>
              <strong>{money(paid, currency)} {currency}</strong>
            </div>
            <div className="proposal-total-row">
              <span>Total Due</span>
              <strong>{money(unpaid, currency)} {currency}</strong>
            </div>
          </div>

          <div className="proposal-form-grid proposal-form-grid-2" style={{ marginTop: 24 }}>
            <div>
              <div className="proposal-terms-label">Note</div>
              <div>{invoice.note_for_recipient || '--'}</div>
            </div>
            <div>
              <div className="proposal-terms-label">Terms and Conditions</div>
              <div>{invoice.terms || 'Thank you for your business.'}</div>
            </div>
          </div>

          <div className="proposal-view-actions" ref={actionRef}>
            <div className="btn-split">
              <button type="button" className="btn btn-primary" onClick={() => setActionOpen((o) => !o)}>
                Action <IconDots size={14} />
              </button>
              {actionOpen && (
                <div className="actions-menu proposal-action-menu">
                  <button type="button" onClick={() => { setActionOpen(false); downloadInvoice(invoice); }}>
                    <IconDownload size={15} /> Download
                  </button>
                  <button type="button" onClick={() => { setActionOpen(false); navigate(`/finance/invoices/${invoice.id}`); }}>
                    <IconFile size={15} /> View PDF
                  </button>
                  <button type="button" onClick={() => { setActionOpen(false); void handleSend(); }}>
                    <IconMail size={15} /> Send
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionOpen(false);
                      void navigator.clipboard.writeText(paymentUrl).then(() => setToast('Payment link copied.'));
                    }}
                  >
                    <IconCopy size={15} /> Copy Payment Link
                  </button>
                  <button type="button" onClick={() => { setActionOpen(false); window.open(paymentUrl, '_blank'); }}>
                    <IconLink size={15} /> View Payment Page
                  </button>
                  <button type="button" onClick={() => { setActionOpen(false); void handleDuplicate(); }}>
                    <IconCopy size={15} /> Create Duplicate
                  </button>
                  <button type="button" onClick={() => { setActionOpen(false); navigate(`/finance/invoices/${invoice.id}/edit`); }}>
                    <IconEdit size={15} /> Edit
                  </button>
                  <button type="button" className="danger" onClick={() => { setActionOpen(false); setDeleteOpen(true); }}>
                    <IconTrash size={15} /> Delete
                  </button>
                </div>
              )}
            </div>
            <button type="button" className="link-cancel" onClick={() => navigate('/finance/invoices')}>
              Cancel
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        loading={deleting}
        onCancel={() => { if (!deleting) setDeleteOpen(false); }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
