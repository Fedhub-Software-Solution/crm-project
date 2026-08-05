import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import DataTable, { type MRT_ColumnDef } from '../../shared/components/DataTable';
import { RowActions } from '../../shared/components/common';
import { IconCheck, IconFile, IconExport } from '../../shared/components/Icons';
import {
  useCreateClientDocumentMutation,
  useDeleteClientDocumentMutation,
  useGetClientDocumentsQuery,
} from '../../shared/api/api';
import type { ClientDocument } from '../../shared/types';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import { fmtDate } from '../../shared/components/common';

async function readFileAsDataUrl(file: File): Promise<{ url: string; size: number; mime: string }> {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('File must be under 5MB');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ url: String(reader.result), size: file.size, mime: file.type });
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function formatFileSize(size?: number | null) {
  if (!size) return '--';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function apiErrorMessage(err: unknown, fallback: string) {
  if (err && typeof err === 'object' && 'data' in err) {
    const message = (err as { data?: { message?: string } }).data?.message;
    if (message) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

interface ClientDocumentsPanelProps {
  clientId: number;
}

export default function ClientDocumentsPanel({ clientId }: ClientDocumentsPanelProps) {
  const { data: documents = [], isLoading } = useGetClientDocumentsQuery(clientId);
  const [createDocument] = useCreateClientDocumentMutation();
  const [deleteDocument] = useDeleteClientDocumentMutation();

  const [fileName, setFileName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ fileName?: string; file?: string }>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setFileName('');
    setFile(null);
    setErrors({});
    setFormError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const pickFile = (next?: File | null) => {
    if (!next) return;
    setFile(next);
    setFileName((prev) => prev.trim() || next.name);
    setErrors((e) => ({ ...e, file: undefined, fileName: undefined }));
    setFormError('');
  };

  const onFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    pickFile(e.target.files?.[0] || null);
  };

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragOver(false);
    pickFile(e.dataTransfer.files?.[0] || null);
  };

  const submit = async () => {
    const nextErrors: { fileName?: string; file?: string } = {};
    if (!fileName.trim()) nextErrors.fileName = 'File name is required';
    if (!file) nextErrors.file = 'Please choose a file';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSaving(true);
    setFormError('');
    try {
      const payload = await readFileAsDataUrl(file!);
      await createDocument({
        clientId,
        file_name: fileName.trim(),
        file_url: payload.url,
        file_size: payload.size,
        mime_type: payload.mime,
      }).unwrap();
      resetForm();
    } catch (err: unknown) {
      setFormError(apiErrorMessage(err, 'Could not upload file.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (pendingDeleteId == null) return;
    setDeleting(true);
    try {
      await deleteDocument({ clientId, id: pendingDeleteId }).unwrap();
      setPendingDeleteId(null);
    } catch {
      window.alert('Failed to delete document.');
    } finally {
      setDeleting(false);
    }
  };

  const columns = useMemo<MRT_ColumnDef<ClientDocument>[]>(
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
          <RowActions onDelete={() => setPendingDeleteId(row.original.id)} />
        ),
      },
    ],
    []
  );

  return (
    <div className="client-documents">
      <div className="detail-card client-documents-form-card">
        <form
          className="client-documents-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          noValidate
        >
          <div className="form-section-title">Documents</div>
          {formError && <div className="form-error" style={{ marginBottom: 12 }}>{formError}</div>}

          <div className="form-group">
            <label className="form-label">File name<span className="req">*</span></label>
            <input
              className={`form-control ${errors.fileName ? 'is-invalid' : ''}`}
              value={fileName}
              onChange={(e) => {
                setFileName(e.target.value);
                setErrors((s) => ({ ...s, fileName: undefined }));
              }}
            />
            {errors.fileName && <span className="field-error">{errors.fileName}</span>}
          </div>

          <div className="form-group">
            <label className="form-label">Upload File<span className="req">*</span></label>
            <input ref={fileInputRef} type="file" hidden onChange={onFileInput} />
            <label
              className={`client-doc-dropzone ${dragOver ? 'is-dragover' : ''} ${errors.file ? 'is-invalid' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <IconExport size={28} />
              <span>{file ? file.name : 'Choose a file'}</span>
            </label>
            {errors.file && <span className="field-error">{errors.file}</span>}
          </div>

          <div className="client-documents-actions">
            <button type="button" className="btn btn-ghost link-cancel" onClick={resetForm} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <IconCheck size={16} /> {saving ? 'Submitting…' : 'Submit'}
            </button>
          </div>
        </form>
      </div>

      <div className="detail-card client-documents-list-card">
        {documents.length === 0 && !isLoading ? (
          <div className="deal-files-empty">
            <IconFile size={28} />
            <span>- No file uploaded. -</span>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={documents}
            isLoading={isLoading}
            enableRowSelection={false}
            getRowId={(row) => String(row.id)}
            tableOptions={{ localization: { noRecordsToDisplay: '- No file uploaded. -' } }}
          />
        )}
      </div>

      <ConfirmDialog
        open={pendingDeleteId != null}
        title="Delete Document"
        message="Are you sure you want to delete this document? This cannot be undone."
        confirmLabel={deleting ? 'Deleting…' : 'Yes, Delete It!'}
        loading={deleting}
        onCancel={() => { if (!deleting) setPendingDeleteId(null); }}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
