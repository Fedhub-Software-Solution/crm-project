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
  useGetProposalQuery,
  useDeleteProposalMutation,
} from '../../shared/api/api';
import type { Proposal, ProposalItem } from '../../shared/types';

function downloadProposal(proposal: Proposal) {
  const itemLines = (proposal.items || []).flatMap((item) => [
    `${item.item_name} | Qty ${item.quantity} ${item.unit_type || 'Pcs'} | ${money(item.unit_price, proposal.currency)} | Tax ${item.tax_percent || 0}% | ${money(item.amount, proposal.currency)}`,
    item.description ? `  ${String(item.description).replace(/<[^>]+>/g, '')}` : '',
  ]);
  const lines = [
    `PROPOSAL ${proposal.proposal_no}`,
    `Billed To: ${proposal.deal_name || proposal.contact_name || '--'}`,
    `Contact: ${proposal.contact_name || '--'}`,
    `Email: ${proposal.contact_email || '--'}`,
    `Phone: ${proposal.contact_mobile || proposal.contact_office_phone || '--'}`,
    `Valid Till: ${fmtDate(proposal.valid_till)}`,
    `Date: ${fmtDate(proposal.proposal_date)}`,
    `Status: ${proposal.status}`,
    '',
    'ITEMS',
    ...itemLines.filter(Boolean),
    '',
    `Sub Total: ${money(proposal.sub_total ?? proposal.amount, proposal.currency)}`,
    `Tax: ${money(proposal.tax_total || 0, proposal.currency)}`,
    `Total: ${money(proposal.amount, proposal.currency)}`,
    '',
    'Terms and Conditions',
    proposal.terms || 'Thank you for your business.',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${proposal.proposal_no}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

function addressLines(p: Proposal) {
  const lines = [
    p.contact_address,
    [p.contact_city, p.contact_state, p.contact_postal_code].filter(Boolean).join(', '),
    p.contact_country,
  ].filter(Boolean);
  return lines as string[];
}

function stripHtml(html?: string | null) {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export default function ProposalDetail() {
  const { id } = useParams<{ id: string }>();
  const proposalId = Number(id);
  const navigate = useNavigate();
  const { data: proposal, isLoading, isError } = useGetProposalQuery(proposalId, { skip: !proposalId });
  const [deleteProposal] = useDeleteProposalMutation();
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

  const items = useMemo<ProposalItem[]>(() => proposal?.items || [], [proposal?.items]);

  if (!proposalId) {
    navigate('/finance/proposals', { replace: true });
    return null;
  }
  if (isLoading) return <div className="page-loading">Loading proposal…</div>;
  if (isError || !proposal) return <div className="page-loading">Proposal not found.</div>;

  const currency = proposal.currency || 'USD';
  const billedName = proposal.deal_name || proposal.contact_name || '--';
  const phone = proposal.contact_mobile || proposal.contact_office_phone || '--';

  const copyPublicLink = () => {
    const token = proposal.public_token || proposal.id;
    const url = `${window.location.origin}/proposals/public/${token}`;
    void navigator.clipboard.writeText(url).then(() => {
      setToast('Public link copied to clipboard.');
    }).catch(() => {
      window.prompt('Copy this public link:', url);
    });
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteProposal(proposalId).unwrap();
      navigate('/finance/proposals');
    } catch {
      window.alert('Failed to delete proposal.');
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  return (
    <>
      <Header
        title={proposal.proposal_no}
        breadcrumb={`Proposals • ${proposal.proposal_no}`}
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
              <div className="proposal-view-heading">PROPOSAL</div>
              <table className="proposal-meta-table">
                <tbody>
                  <tr>
                    <td>Proposal</td>
                    <td>{proposal.proposal_no}</td>
                  </tr>
                  <tr>
                    <td>Valid Till</td>
                    <td>{fmtDate(proposal.valid_till)}</td>
                  </tr>
                  <tr>
                    <td>Date</td>
                    <td>{fmtDate(proposal.proposal_date)}</td>
                  </tr>
                </tbody>
              </table>
              <div className={`proposal-view-status proposal-status-${String(proposal.status || '').toLowerCase()}`}>
                {String(proposal.status || 'Waiting').toUpperCase()}
              </div>
            </div>
          </div>

          <div className="proposal-billed-to">
            <div className="proposal-billed-label">Billed To</div>
            <div className="proposal-billed-name">{billedName}</div>
            {proposal.contact_name && proposal.deal_name && (
              <div>{proposal.contact_name}</div>
            )}
            {proposal.contact_email && <div>{proposal.contact_email}</div>}
            {phone !== '--' && <div>{phone}</div>}
            {addressLines(proposal).map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>

          {proposal.description && stripHtml(proposal.description) && (
            <div
              className="proposal-view-description"
              dangerouslySetInnerHTML={{ __html: proposal.description }}
            />
          )}

          <div className="proposal-view-items">
            <div className="proposal-view-items-head">
              <span>Description</span>
              <span>Quantity</span>
              <span>Unit Price ({currency})</span>
              <span>Tax</span>
              <span>Amount ({currency})</span>
            </div>
            {items.length === 0 ? (
              <div className="proposal-view-empty">No items on this proposal.</div>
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
                  <div className="proposal-view-amount">{Number(item.amount || 0).toFixed(2)}</div>
                </div>
              ))
            )}
          </div>

          <div className="proposal-view-bottom">
            <div className="proposal-view-terms">
              <div className="proposal-terms-label">Terms and Conditions</div>
              <div className="cell-muted">{proposal.terms || 'Thank you for your business.'}</div>
              {proposal.note_for_recipient && (
                <>
                  <div className="proposal-terms-label" style={{ marginTop: 14 }}>Note</div>
                  <div className="cell-muted">{proposal.note_for_recipient}</div>
                </>
              )}
            </div>

            <div className="proposal-view-totals">
              <div className="proposal-total-row">
                <span>Sub Total</span>
                <strong>{Number(proposal.sub_total ?? proposal.amount).toFixed(2)}</strong>
              </div>
              {Number(proposal.discount_value || 0) > 0 && (
                <div className="proposal-total-row">
                  <span>Discount</span>
                  <strong>
                    {proposal.discount_type === 'fixed'
                      ? Number(proposal.discount_value).toFixed(2)
                      : `${Number(proposal.discount_value).toFixed(2)}%`}
                  </strong>
                </div>
              )}
              {Number(proposal.tax_total || 0) > 0 && (
                <div className="proposal-total-row">
                  <span>Tax</span>
                  <strong>{Number(proposal.tax_total).toFixed(2)}</strong>
                </div>
              )}
              <div className="proposal-total-row proposal-total-final">
                <span>Total</span>
                <strong>{Number(proposal.amount).toFixed(2)}</strong>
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
                  <button type="button" onClick={() => { setActionOpen(false); downloadProposal(proposal); }}>
                    <span className="actions-menu-icon"><IconDownload size={15} /></span>
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionOpen(false);
                      navigate(`/finance/proposals/${proposalId}/edit`);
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
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/finance/proposals')}>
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
