import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import PageTabs from '../../shared/components/PageTabs';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import SlideOver from '../../shared/components/SlideOver';
import ContractSignatureModal from './ContractSignatureModal';
import ContractForm from './ContractForm';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import {
  Avatar,
  RowActions,
  money,
  fmtDate,
  fmtRelative,
} from '../../shared/components/common';
import { IconCheck, IconPlus, IconExport } from '../../shared/components/Icons';
import {
  useGetContractQuery,
  useDeleteContractMutation,
  useCopyContractMutation,
  useGetContractDiscussionsQuery,
  useCreateContractDiscussionMutation,
  useUpdateContractDiscussionMutation,
  useDeleteContractDiscussionMutation,
  useGetContractFilesQuery,
  useCreateContractFileMutation,
  useDeleteContractFileMutation,
  useGetContractRenewalsQuery,
  useCreateContractRenewalMutation,
  useDeleteContractRenewalMutation,
} from '../../shared/api/api';
import type { Contract, ContractDiscussion, ContractFile } from '../../shared/types';

const TABS = ['Summary', 'Discussion', 'Contract Files', 'Contract Renewal History'] as const;
type TabName = (typeof TABS)[number];

const tabSlug = (tab: TabName) => {
  if (tab === 'Summary') return 'summary';
  if (tab === 'Discussion') return 'discussion';
  if (tab === 'Contract Files') return 'files';
  return 'renew';
};

function tabFromSlug(value: string | null): TabName {
  if (value === 'discussion') return 'Discussion';
  if (value === 'files') return 'Contract Files';
  if (value === 'renew') return 'Contract Renewal History';
  return 'Summary';
}

function formatFileSize(size?: number | null) {
  if (!size) return '--';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

async function readFileAsDataUrl(file: File): Promise<{ url: string; size: number; mime: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => {
      const url = String(reader.result || '');
      if (url.length > 8_000_000) {
        reject(new Error('File is too large (max ~5MB)'));
        return;
      }
      resolve({ url, size: file.size, mime: file.type });
    };
    reader.readAsDataURL(file);
  });
}

function downloadContract(contract: Contract) {
  const lines = [
    `Contract: ${contract.contract_no}`,
    `Subject: ${contract.subject}`,
    `Client: ${contract.client_name || '--'}`,
    `Company: ${contract.client_company || '--'}`,
    `Amount: ${money(contract.amount, contract.currency)}`,
    `Type: ${contract.contract_type || '--'}`,
    `Start: ${fmtDate(contract.start_date)}`,
    `End: ${contract.without_due_date ? 'Without Due Date' : fmtDate(contract.end_date)}`,
    '',
    contract.content?.replace(/<[^>]+>/g, '') || contract.notes || '(No content)',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${contract.contract_no}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

function clientAddress(contract: Contract) {
  const parts = [
    contract.client_alternate_address,
    [contract.client_city, contract.client_state, contract.client_postal_code].filter(Boolean).join(', '),
    contract.client_country,
  ].filter(Boolean);
  return parts.join('\n') || '--';
}

export default function ContractDetail() {
  const { id } = useParams<{ id: string }>();
  const contractId = Number(id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<TabName>(tabFromSlug(searchParams.get('tab')));
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');

  const [commentOpen, setCommentOpen] = useState(false);
  const [editingComment, setEditingComment] = useState<ContractDiscussion | null>(null);
  const [commentHtml, setCommentHtml] = useState('');
  const [pendingCommentDeleteId, setPendingCommentDeleteId] = useState<number | null>(null);
  const commentRef = useRef<HTMLDivElement>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [pendingFileDeleteId, setPendingFileDeleteId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [renewOpen, setRenewOpen] = useState(false);
  const [renewForm, setRenewForm] = useState({ start_date: '', end_date: '', amount: '' });
  const [renewError, setRenewError] = useState('');
  const [pendingRenewalDeleteId, setPendingRenewalDeleteId] = useState<number | null>(null);

  const { data: contract, isLoading, isError } = useGetContractQuery(contractId, { skip: !contractId });
  const { data: discussions = [], isLoading: discussionsLoading } = useGetContractDiscussionsQuery(contractId, {
    skip: !contractId || activeTab !== 'Discussion',
  });
  const { data: files = [], isLoading: filesLoading } = useGetContractFilesQuery(contractId, {
    skip: !contractId || activeTab !== 'Contract Files',
  });
  const { data: renewals = [], isLoading: renewalsLoading } = useGetContractRenewalsQuery(contractId, {
    skip: !contractId || activeTab !== 'Contract Renewal History',
  });

  const [deleteContract] = useDeleteContractMutation();
  const [copyContract] = useCopyContractMutation();
  const [createDiscussion, { isLoading: postingComment }] = useCreateContractDiscussionMutation();
  const [updateDiscussion, { isLoading: updatingComment }] = useUpdateContractDiscussionMutation();
  const [deleteDiscussion] = useDeleteContractDiscussionMutation();
  const [createFile] = useCreateContractFileMutation();
  const [deleteFile] = useDeleteContractFileMutation();
  const [createRenewal, { isLoading: renewing }] = useCreateContractRenewalMutation();
  const [deleteRenewal] = useDeleteContractRenewalMutation();

  useEffect(() => {
    if (!contract || activeTab !== 'Contract Renewal History') return;
    setRenewForm({
      start_date: contract.start_date ? contract.start_date.slice(0, 10) : '',
      end_date: contract.without_due_date ? '' : (contract.end_date ? contract.end_date.slice(0, 10) : ''),
      amount: String(contract.amount ?? ''),
    });
  }, [contract, activeTab]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const switchTab = (tab: TabName) => {
    setActiveTab(tab);
    if (tab === 'Summary') setSearchParams({}, { replace: true });
    else setSearchParams({ tab: tabSlug(tab) }, { replace: true });
  };

  const runCommentCmd = (command: string, value?: string) => {
    commentRef.current?.focus();
    document.execCommand(command, false, value);
    setCommentHtml(commentRef.current?.innerHTML || '');
  };

  const openAddComment = () => {
    setEditingComment(null);
    setCommentHtml('');
    if (commentRef.current) commentRef.current.innerHTML = '';
    setCommentOpen(true);
  };

  const openEditComment = (item: ContractDiscussion) => {
    setEditingComment(item);
    setCommentHtml(item.message);
    if (commentRef.current) commentRef.current.innerHTML = item.message;
    setCommentOpen(true);
  };

  const submitComment = async () => {
    const message = commentRef.current?.innerHTML || commentHtml;
    if (!message.replace(/<[^>]+>/g, '').trim()) return;
    try {
      if (editingComment) {
        await updateDiscussion({ contractId, id: editingComment.id, message }).unwrap();
      } else {
        await createDiscussion({ contractId, message }).unwrap();
      }
      setCommentOpen(false);
      setEditingComment(null);
      setCommentHtml('');
      if (commentRef.current) commentRef.current.innerHTML = '';
    } catch {
      window.alert('Failed to save comment.');
    }
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    setUploading(true);
    try {
      const payload = await readFileAsDataUrl(file);
      await createFile({
        contractId,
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

  const submitRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    setRenewError('');
    if (!renewForm.start_date || !renewForm.amount.trim()) {
      setRenewError('Start date and contract value are required.');
      return;
    }
    try {
      await createRenewal({
        contractId,
        start_date: renewForm.start_date,
        end_date: renewForm.end_date || undefined,
        amount: Number(renewForm.amount) || 0,
        currency: contract?.currency,
      }).unwrap();
      setRenewOpen(false);
      setToast('Contract renewed successfully.');
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to renew contract.')
          : 'Failed to renew contract.';
      setRenewError(message);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteContract(contractId).unwrap();
      navigate('/work/contracts');
    } catch {
      setDeleting(false);
    }
  };

  const fileColumns = useMemo<MRT_ColumnDef<ContractFile>[]>(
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
        Cell: ({ cell }) => <span className="cell-muted">{fmtRelative(cell.getValue<string>())}</span>,
      },
      {
        id: 'actions',
        header: 'Action',
        size: 80,
        enableSorting: false,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right', sx: { overflow: 'visible' } },
        Cell: ({ row }) => <RowActions onDelete={() => setPendingFileDeleteId(row.original.id)} />,
      },
    ],
    []
  );

  if (!contractId) {
    navigate('/work/contracts', { replace: true });
    return null;
  }
  if (isLoading) return <div className="page-loading">Loading contract…</div>;
  if (isError || !contract) return <div className="page-loading">Contract not found.</div>;

  return (
    <>
      <Header title={contract.contract_no} breadcrumb={`Contracts • ${contract.contract_no}`} />
      {toast && <div className="toast-success">{toast}</div>}

      <div className="page-body">
        <PageTabs
          items={TABS.map((tab) => ({ value: tab, label: tab }))}
          value={activeTab}
          onChange={(tab) => switchTab(tab as TabName)}
        />

        {activeTab === 'Summary' && (
          <div className="detail-card contract-summary-card">
            <div className="contract-summary-grid">
              <div className="contract-summary-main">
                <div className="contract-brand-row">
                  <div className="brand-logo">F</div>
                  <div>
                    <div className="cell-primary">FedHub CRM</div>
                    <div className="cell-muted">Your company address here</div>
                  </div>
                </div>

                <div className="contract-block">
                  <div className="contract-block-label">Client</div>
                  {contract.client_name ? (
                    <div className="name-cell">
                      <Avatar name={contract.client_name} url={contract.client_avatar} sm />
                      <div>
                        <div className="cell-primary">{contract.client_name}</div>
                        {contract.client_company && <div className="cell-muted">{contract.client_company}</div>}
                      </div>
                    </div>
                  ) : (
                    <div className="cell-muted">--</div>
                  )}
                  <div className="contract-address cell-muted">{clientAddress(contract)}</div>
                </div>

                <div className="contract-block">
                  <div className="contract-block-label">Subject</div>
                  <div>{contract.subject}</div>
                </div>

                {contract.notes && (
                  <div className="contract-block">
                    <div className="contract-block-label">Notes</div>
                    <div className="detail-content">{contract.notes}</div>
                  </div>
                )}

                <div className="contract-block">
                  <div className="contract-block-label">Description</div>
                  {contract.content ? (
                    <div className="detail-content" dangerouslySetInnerHTML={{ __html: contract.content }} />
                  ) : (
                    <div className="cell-muted">--</div>
                  )}
                </div>
              </div>

              <div className="contract-summary-side">
                <div className="contract-side-title">CONTRACT</div>
                <div className="contract-side-row"><span>Contract Number</span><strong>{contract.contract_no}</strong></div>
                <div className="contract-side-row"><span>Start Date</span><strong>{fmtDate(contract.start_date)}</strong></div>
                <div className="contract-side-row">
                  <span>End Date</span>
                  <strong>{contract.without_due_date ? '--' : fmtDate(contract.end_date)}</strong>
                </div>
                <div className="contract-side-row"><span>Contract Type</span><strong>{contract.contract_type || '--'}</strong></div>
                {contract.company_signed && contract.company_signature_url && (
                  <div className="contract-side-signature">
                    <span>Company Signature</span>
                    <img src={contract.company_signature_url} alt="Company signature" />
                  </div>
                )}
              </div>
            </div>

            <div className="contract-summary-footer">
              <div className="contract-value-label">
                Contract Value: <strong>{money(contract.amount, contract.currency)}</strong>
              </div>
              <div className="contract-summary-actions">
                <RowActions
                  onPublicLink={() => {
                    const url = `${window.location.origin}/contracts/public/${contract.public_token}`;
                    void navigator.clipboard.writeText(url).then(() => window.alert('Public link copied to clipboard.'));
                  }}
                  onCopy={() => void copyContract(contractId).unwrap().then((c) => {
                    setToast(`Contract copied as ${c.contract_no}`);
                  })}
                  onCompanySignature={() => {
                    if (contract.company_signed) {
                      window.alert('Company signature already recorded.');
                      return;
                    }
                    setSignatureOpen(true);
                  }}
                  onEdit={() => setEditOpen(true)}
                  onDownload={() => downloadContract(contract)}
                  onDelete={() => setDeleteOpen(true)}
                />
                <button type="button" className="btn btn-ghost link-cancel" onClick={() => navigate('/work/contracts')}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'Discussion' && (
          <div className="detail-card">
            <div className="detail-card-head">
              <h2>Discussion</h2>
              {!commentOpen && (
                <button type="button" className="btn btn-link" onClick={openAddComment}>
                  <IconPlus size={14} /> Add Comment
                </button>
              )}
            </div>
            <div className="detail-card-body">
              {commentOpen && (
                <div className="contract-comment-form">
                  <div className="rich-editor">
                    <div className="rich-toolbar">
                      <button type="button" onClick={() => runCommentCmd('bold')}><b>B</b></button>
                      <button type="button" onClick={() => runCommentCmd('italic')}><i>I</i></button>
                      <button type="button" onClick={() => runCommentCmd('underline')}><u>U</u></button>
                      <span className="rich-toolbar-sep" />
                      <button type="button" onClick={() => runCommentCmd('insertUnorderedList')}>• List</button>
                      <button type="button" onClick={() => runCommentCmd('insertOrderedList')}>1. List</button>
                    </div>
                    <div
                      ref={commentRef}
                      className="rich-editor-body"
                      contentEditable
                      role="textbox"
                      aria-multiline="true"
                      data-placeholder="Write a comment…"
                      onInput={() => setCommentHtml(commentRef.current?.innerHTML || '')}
                      suppressContentEditableWarning
                    />
                  </div>
                  <div className="contract-comment-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={postingComment || updatingComment}
                      onClick={() => void submitComment()}
                    >
                      <IconCheck size={16} /> Submit
                    </button>
                    <button type="button" className="btn btn-ghost link-cancel" onClick={() => setCommentOpen(false)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {discussionsLoading ? (
                <div className="empty-state">Loading comments…</div>
              ) : discussions.length === 0 ? (
                <div className="empty-state">No comments yet.</div>
              ) : (
                <div className="contract-discussion-list">
                  {discussions.map((item) => (
                    <div key={item.id} className="contract-discussion-item">
                      <Avatar name={item.user_name || 'User'} url={item.user_avatar} sm />
                      <div className="contract-discussion-body">
                        <div className="contract-discussion-meta">
                          <strong>{item.user_name || 'User'}</strong>
                          <span className="cell-muted">{fmtRelative(item.created_at)}</span>
                        </div>
                        <div dangerouslySetInnerHTML={{ __html: item.message }} />
                      </div>
                      <RowActions
                        onEdit={() => openEditComment(item)}
                        onDelete={() => setPendingCommentDeleteId(item.id)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'Contract Files' && (
          <div className="detail-card">
            <div className="detail-card-head">
              <h2>Files</h2>
              <button type="button" className="btn btn-primary" onClick={() => fileInputRef.current?.click()}>
                <IconPlus size={14} /> Add Files
              </button>
              <input ref={fileInputRef} type="file" hidden onChange={(e) => void handleFilePick(e)} />
            </div>
            <div className="detail-card-body">
              {uploadError && <div className="auth-error" style={{ marginBottom: 12 }}>{uploadError}</div>}
              {uploading && <div className="cell-muted" style={{ marginBottom: 12 }}>Uploading…</div>}

              {files.length > 0 && (
                <div className="contract-file-grid">
                  {files.map((file) => (
                    <div key={file.id} className="contract-file-card">
                      {file.mime_type?.startsWith('image/') ? (
                        <img src={file.file_url} alt={file.file_name} className="contract-file-thumb" />
                      ) : (
                        <div className="contract-file-thumb contract-file-thumb-doc">{file.file_name.slice(0, 1)}</div>
                      )}
                      <div className="contract-file-name">{file.file_name}</div>
                      <div className="cell-muted">{fmtRelative(file.created_at)}</div>
                      <button type="button" className="btn btn-sm" onClick={() => setPendingFileDeleteId(file.id)}>
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <DataTable
                columns={fileColumns}
                data={files}
                isLoading={filesLoading}
                getRowId={(row) => String(row.id)}
                tableOptions={{ localization: { noRecordsToDisplay: '- No file uploaded. -' } }}
              />
            </div>
          </div>
        )}

        {activeTab === 'Contract Renewal History' && (
          <div className="detail-card">
            <div className="detail-card-head">
              <h2>Contract Renewal History</h2>
              {!renewOpen && (
                <button type="button" className="btn btn-link" onClick={() => setRenewOpen(true)}>
                  <IconExport size={14} /> Renew Contract
                </button>
              )}
            </div>
            <div className="detail-card-body">
              {renewOpen && (
                <form className="contract-renew-form" onSubmit={(e) => void submitRenewal(e)}>
                  {renewError && <div className="auth-error" style={{ marginBottom: 12 }}>{renewError}</div>}
                  <div className="form-grid form-grid-3">
                    <div className="form-group">
                      <label className="form-label">Start Date<span className="req">*</span></label>
                      <input
                        type="date"
                        className="form-control"
                        value={renewForm.start_date}
                        onChange={(e) => setRenewForm((f) => ({ ...f, start_date: e.target.value }))}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">End Date</label>
                      <input
                        type="date"
                        className="form-control"
                        value={renewForm.end_date}
                        onChange={(e) => setRenewForm((f) => ({ ...f, end_date: e.target.value }))}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Contract Value<span className="req">*</span></label>
                      <div className="input-prefix-group">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="form-control"
                          value={renewForm.amount}
                          onChange={(e) => setRenewForm((f) => ({ ...f, amount: e.target.value }))}
                        />
                        <span className="input-prefix input-suffix">{contract.currency}</span>
                      </div>
                    </div>
                  </div>
                  <div className="contract-comment-actions">
                    <button type="submit" className="btn btn-primary" disabled={renewing}>
                      <IconCheck size={16} /> Renew
                    </button>
                    <button type="button" className="btn btn-ghost link-cancel" onClick={() => setRenewOpen(false)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {renewalsLoading ? (
                <div className="empty-state">Loading renewal history…</div>
              ) : renewals.length === 0 ? (
                <div className="empty-state">- No record found. -</div>
              ) : (
                <div className="contract-renewal-list">
                  {renewals.map((item) => (
                    <div key={item.id} className="contract-renewal-item">
                      <Avatar name={item.user_name || 'User'} url={item.user_avatar} sm />
                      <div className="contract-renewal-body">
                        <div className="contract-discussion-meta">
                          <strong>{item.user_name || 'User'}</strong>
                          <span className="cell-muted">Renew Date - {fmtDate(item.renew_date)}</span>
                        </div>
                        <div className="contract-renewal-details">
                          <span>Start Date: <strong>{fmtDate(item.start_date)}</strong></span>
                          <span>End Date: <strong>{fmtDate(item.end_date)}</strong></span>
                          <span>New Contract Value: <strong>{money(item.amount, item.currency)}</strong></span>
                        </div>
                      </div>
                      <RowActions onDelete={() => setPendingRenewalDeleteId(item.id)} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <SlideOver open={editOpen} title="Update Contract" onClose={() => setEditOpen(false)}>
        {editOpen && (
          <ContractForm
            key={`edit-${contractId}`}
            id={contractId}
            onClose={() => setEditOpen(false)}
            onSaved={() => setEditOpen(false)}
          />
        )}
      </SlideOver>

      <ConfirmDialog
        open={deleteOpen}
        loading={deleting}
        onCancel={() => { if (!deleting) setDeleteOpen(false); }}
        onConfirm={() => void confirmDelete()}
      />

      <ConfirmDialog
        open={pendingCommentDeleteId !== null}
        onCancel={() => setPendingCommentDeleteId(null)}
        onConfirm={async () => {
          if (!pendingCommentDeleteId) return;
          await deleteDiscussion({ contractId, id: pendingCommentDeleteId }).unwrap();
          setPendingCommentDeleteId(null);
        }}
      />

      <ConfirmDialog
        open={pendingFileDeleteId !== null}
        onCancel={() => setPendingFileDeleteId(null)}
        onConfirm={async () => {
          if (!pendingFileDeleteId) return;
          await deleteFile({ contractId, id: pendingFileDeleteId }).unwrap();
          setPendingFileDeleteId(null);
        }}
      />

      <ConfirmDialog
        open={pendingRenewalDeleteId !== null}
        onCancel={() => setPendingRenewalDeleteId(null)}
        onConfirm={async () => {
          if (!pendingRenewalDeleteId) return;
          await deleteRenewal({ contractId, id: pendingRenewalDeleteId }).unwrap();
          setPendingRenewalDeleteId(null);
        }}
      />

      <ContractSignatureModal
        open={signatureOpen}
        contract={contract}
        onClose={() => setSignatureOpen(false)}
        onSigned={() => setToast('Company signature recorded.')}
      />
    </>
  );
}
