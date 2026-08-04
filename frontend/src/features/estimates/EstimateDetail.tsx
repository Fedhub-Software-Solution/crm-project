import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import { money, fmtDate } from '../../shared/components/common';
import {
  IconLink,
  IconDownload,
  IconEdit,
  IconTrash,
  IconDots,
} from '../../shared/components/Icons';
import {
  useGetEstimateQuery,
  useDeleteEstimateMutation,
} from '../../shared/api/api';
import type { EstimateItem, FinanceEstimate } from '../../shared/types';

function downloadEstimate(estimate: FinanceEstimate) {
  const itemLines = (estimate.items || []).flatMap((item) => [
    `${item.item_name} | Qty ${item.quantity} ${item.unit_type || 'Pcs'} | ${money(item.unit_price, estimate.currency)} | Tax ${item.tax_percent || 0}% | ${money(item.amount, estimate.currency)}${item.item_selected ? ' | Selected' : ''}`,
    item.description ? `  ${String(item.description).replace(/<[^>]+>/g, '')}` : '',
  ]);
  const lines = [
    `ESTIMATE ${estimate.estimate_no}`,
    `Billed To: ${estimate.client_name || '--'}`,
    `Company: ${estimate.client_company || '--'}`,
    `Email: ${estimate.client_email || '--'}`,
    `Phone: ${estimate.client_mobile || estimate.client_office_phone || '--'}`,
    `Project: ${estimate.project_name || '--'}`,
    `Valid Till: ${fmtDate(estimate.valid_till)}`,
    `Created: ${fmtDate(estimate.created_at)}`,
    `Status: ${estimate.status}`,
    '',
    'ITEMS',
    ...itemLines.filter(Boolean),
    '',
    `Sub Total: ${money(estimate.sub_total ?? estimate.amount, estimate.currency)}`,
    `Tax: ${money(estimate.tax_total || 0, estimate.currency)}`,
    `Total: ${money(estimate.amount, estimate.currency)}`,
    '',
    'Terms and Conditions',
    estimate.terms || 'Thank you for your business.',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${estimate.estimate_no}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

function addressLines(e: FinanceEstimate) {
  const lines = [
    e.client_address,
    [e.client_city, e.client_state, e.client_postal_code].filter(Boolean).join(', '),
    e.client_country,
  ].filter(Boolean);
  return lines as string[];
}

function stripHtml(html?: string | null) {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export default function EstimateDetail() {
  const { id } = useParams<{ id: string }>();
  const estimateId = Number(id);
  const navigate = useNavigate();
  const { data: estimate, isLoading, isError } = useGetEstimateQuery(estimateId, { skip: !estimateId });
  const [deleteEstimate] = useDeleteEstimateMutation();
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

  const items = useMemo<EstimateItem[]>(() => estimate?.items || [], [estimate?.items]);

  if (!estimateId) {
    navigate('/finance/estimates', { replace: true });
    return null;
  }
  if (isLoading) return <div className="page-loading">Loading estimate…</div>;
  if (isError || !estimate) return <div className="page-loading">Estimate not found.</div>;

  const currency = estimate.currency || 'USD';
  const billedName = estimate.client_name || '--';
  const phone = estimate.client_mobile || estimate.client_office_phone || '--';

  const copyPublicLink = () => {
    const token = estimate.public_token || estimate.id;
    const url = `${window.location.origin}/estimates/public/${token}`;
    void navigator.clipboard.writeText(url).then(() => {
      setToast('Public link copied to clipboard.');
    }).catch(() => {
      window.prompt('Copy this public link:', url);
    });
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteEstimate(estimateId).unwrap();
      navigate('/finance/estimates');
    } catch {
      window.alert('Failed to delete estimate.');
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  return (
    <>
      <Header
        title={estimate.estimate_no}
        breadcrumb={`Estimates • ${estimate.estimate_no}`}
      />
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
              <div className="proposal-view-heading">ESTIMATE</div>
              <table className="proposal-meta-table">
                <tbody>
                  <tr>
                    <td>Estimate Number</td>
                    <td>{estimate.estimate_no}</td>
                  </tr>
                  <tr>
                    <td>Valid Till</td>
                    <td>{fmtDate(estimate.valid_till)}</td>
                  </tr>
                  <tr>
                    <td>Created</td>
                    <td>{fmtDate(estimate.created_at)}</td>
                  </tr>
                </tbody>
              </table>
              <div className={`proposal-view-status proposal-status-${String(estimate.status || '').toLowerCase()}`}>
                {String(estimate.status || 'Waiting').toUpperCase()}
              </div>
            </div>
          </div>

          <div className="proposal-billed-to">
            <div className="proposal-billed-label">Billed To</div>
            <div className="proposal-billed-name">{billedName}</div>
            {estimate.client_company && <div>{estimate.client_company}</div>}
            {estimate.client_email && <div>{estimate.client_email}</div>}
            {phone !== '--' && <div>{phone}</div>}
            {addressLines(estimate).map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>

          {estimate.description && stripHtml(estimate.description) && (
            <div className="proposal-view-description">
              <div className="proposal-terms-label">Description</div>
              <div dangerouslySetInnerHTML={{ __html: estimate.description }} />
            </div>
          )}

          <div className="proposal-view-items estimate-view-items">
            <div className="proposal-view-items-head">
              <span>Description</span>
              <span>Quantity</span>
              <span>Unit Price ({currency})</span>
              <span>Tax</span>
              <span>Item Selection</span>
              <span>Amount ({currency})</span>
            </div>
            {items.length === 0 ? (
              <div className="proposal-view-empty">No items on this estimate.</div>
            ) : (
              items.map((item, idx) => (
                <div key={item.id || idx} className="proposal-view-item">
                  <div>
                    <div className="cell-primary">{item.item_name}</div>
                    {item.description && (
                      <div className="cell-muted proposal-item-desc-text">{stripHtml(item.description)}</div>
                    )}
                  </div>
                  <div className="proposal-view-qty">
                    <div>{item.quantity}</div>
                    <div className="cell-muted">{item.unit_type || 'Pcs'}</div>
                  </div>
                  <div>{Number(item.unit_price || 0).toFixed(2)}</div>
                  <div>
                    {item.tax_name || (Number(item.tax_percent) > 0 ? `${item.tax_percent}%` : '')}
                  </div>
                  <div>
                    {item.item_selected ? <span className="estimate-item-yes">Yes</span> : '--'}
                  </div>
                  <div className="proposal-view-amount">{Number(item.amount || 0).toFixed(2)}</div>
                </div>
              ))
            )}
          </div>

          <div className="proposal-view-bottom">
            <div className="proposal-view-terms">
              <div className="proposal-terms-label">Terms and Conditions</div>
              <div className="cell-muted">{estimate.terms || 'Thank you for your business.'}</div>
              {estimate.note_for_recipient && (
                <>
                  <div className="proposal-terms-label" style={{ marginTop: 14 }}>Note</div>
                  <div className="cell-muted">{estimate.note_for_recipient}</div>
                </>
              )}
            </div>

            <div className="proposal-view-totals">
              <div className="proposal-total-row">
                <span>Sub Total</span>
                <strong>{Number(estimate.sub_total ?? estimate.amount).toFixed(2)}</strong>
              </div>
              {Number(estimate.discount_value || 0) > 0 && (
                <div className="proposal-total-row">
                  <span>Discount</span>
                  <strong>
                    {estimate.discount_type === 'fixed'
                      ? Number(estimate.discount_value).toFixed(2)
                      : `${Number(estimate.discount_value).toFixed(2)}%`}
                  </strong>
                </div>
              )}
              {Number(estimate.tax_total || 0) > 0 && (
                <div className="proposal-total-row">
                  <span>Tax</span>
                  <strong>{Number(estimate.tax_total).toFixed(2)}</strong>
                </div>
              )}
              <div className="proposal-total-row proposal-total-final">
                <span>Total</span>
                <strong>{Number(estimate.amount).toFixed(2)}</strong>
              </div>
            </div>
          </div>

          <div className="proposal-view-actions">
            <div className="proposal-action-dropdown" ref={actionRef}>
              <button
                type="button"
                className="btn btn-dark"
                onClick={() => setActionOpen((o) => !o)}
              >
                Action <IconDots size={14} />
              </button>
              {actionOpen && (
                <div className="actions-menu proposal-action-menu">
                  <button type="button" onClick={() => { setActionOpen(false); copyPublicLink(); }}>
                    <span className="actions-menu-icon"><IconLink size={15} /></span>
                    Public Link
                  </button>
                  <button type="button" onClick={() => { setActionOpen(false); downloadEstimate(estimate); }}>
                    <span className="actions-menu-icon"><IconDownload size={15} /></span>
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionOpen(false);
                      navigate(`/finance/estimates/${estimateId}/edit`);
                    }}
                  >
                    <span className="actions-menu-icon"><IconEdit size={15} /></span>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      setActionOpen(false);
                      setDeleteOpen(true);
                    }}
                  >
                    <span className="actions-menu-icon"><IconTrash size={15} /></span>
                    Delete
                  </button>
                </div>
              )}
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/finance/estimates')}>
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
