import { useCallback, useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { IconCheck, IconClose } from '../../shared/components/Icons';
import { useSignContractMutation } from '../../shared/api/api';
import type { Contract } from '../../shared/types';

type Point = { x: number; y: number };
type Stroke = Point[];

interface ContractSignatureModalProps {
  open: boolean;
  contract: Contract | null;
  onClose: () => void;
  onSigned?: (contract: Contract) => void;
}

function readImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose an image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.onload = () => {
      const url = String(reader.result || '');
      if (url.length > 8_000_000) reject(new Error('Image is too large (max ~5MB).'));
      else resolve(url);
    };
    reader.readAsDataURL(file);
  });
}

export default function ContractSignatureModal({
  open,
  contract,
  onClose,
  onSigned,
}: ContractSignatureModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const currentStrokeRef = useRef<Stroke>([]);
  const drawingRef = useRef(false);
  const uploadPreviewRef = useRef<string | null>(null);

  const [mode, setMode] = useState<'draw' | 'upload'>('draw');
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [signContract, { isLoading }] = useSignContractMutation();

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawStroke = (stroke: Stroke) => {
      if (stroke.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      for (let i = 1; i < stroke.length; i += 1) {
        ctx.lineTo(stroke[i].x, stroke[i].y);
      }
      ctx.stroke();
    };

    strokesRef.current.forEach(drawStroke);
    if (uploadPreviewRef.current) {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(canvas.width / img.width, canvas.height / img.height, 1);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      };
      img.src = uploadPreviewRef.current;
    }
  }, []);

  const resetPad = useCallback(() => {
    strokesRef.current = [];
    currentStrokeRef.current = [];
    uploadPreviewRef.current = null;
    setUploadPreview(null);
    setError('');
    setMode('draw');
    redraw();
  }, [redraw]);

  useEffect(() => {
    if (!open) return;
    resetPad();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, isLoading, onClose, resetPad]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      canvas.width = Math.floor(rect.width);
      canvas.height = Math.floor(rect.height);
      redraw();
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [open, mode, redraw]);

  const canvasPoint = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'draw' || uploadPreview) return;
    drawingRef.current = true;
    currentStrokeRef.current = [canvasPoint(e)];
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || mode !== 'draw') return;
    currentStrokeRef.current.push(canvasPoint(e));
    redraw();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || currentStrokeRef.current.length < 2) return;
    const stroke = currentStrokeRef.current;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(stroke[stroke.length - 2].x, stroke[stroke.length - 2].y);
    ctx.lineTo(stroke[stroke.length - 1].x, stroke[stroke.length - 1].y);
    ctx.stroke();
  };

  const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (currentStrokeRef.current.length > 0) {
      strokesRef.current.push([...currentStrokeRef.current]);
      currentStrokeRef.current = [];
    }
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const handleUndo = () => {
    if (uploadPreview) {
      uploadPreviewRef.current = null;
      setUploadPreview(null);
      redraw();
      return;
    }
    strokesRef.current.pop();
    redraw();
  };

  const handleClear = () => {
    strokesRef.current = [];
    uploadPreviewRef.current = null;
    setUploadPreview(null);
    redraw();
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const url = await readImageFile(file);
      uploadPreviewRef.current = url;
      setUploadPreview(url);
      strokesRef.current = [];
      setMode('draw');
      redraw();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const getSignatureDataUrl = (): string | null => {
    if (uploadPreview) return uploadPreview;
    const canvas = canvasRef.current;
    if (!canvas) return null;
    if (strokesRef.current.length === 0) return null;
    return canvas.toDataURL('image/png');
  };

  const handleSign = async () => {
    if (!contract) return;
    setError('');
    const signatureUrl = getSignatureDataUrl();
    if (!signatureUrl) {
      setError('Please draw or upload a signature.');
      return;
    }
    try {
      const updated = await signContract({ id: contract.id, signature_url: signatureUrl }).unwrap();
      onSigned?.(updated);
      onClose();
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'data' in err
          ? String((err as { data?: { message?: string } }).data?.message || 'Failed to save signature.')
          : 'Failed to save signature.';
      setError(message);
    }
  };

  if (!open || !contract) return null;

  return createPortal(
    <div
      className="signature-modal-overlay"
      role="presentation"
      onMouseDown={isLoading ? undefined : onClose}
    >
      <div
        className="signature-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="signature-modal-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="signature-modal-header">
          <h2 id="signature-modal-title">Signature</h2>
          <button type="button" className="signature-modal-close" onClick={onClose} disabled={isLoading}>
            <IconClose size={18} />
          </button>
        </div>

        <div className="signature-modal-body">
          <label className="signature-modal-label">
            Signature<span className="req">*</span>
          </label>

          {mode === 'upload' ? (
            <div className="signature-upload-zone">
              <button
                type="button"
                className="signature-upload-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path
                    d="M12 16V4m0 0l-4 4m4-4l4 4M4 17v1a2 2 0 002 2h12a2 2 0 002-2v-1"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Choose a file</span>
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={(e) => void handleFilePick(e)} />
            </div>
          ) : (
            <div className="signature-canvas-wrap">
              <canvas
                ref={canvasRef}
                className="signature-canvas"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerLeave={onPointerUp}
              />
            </div>
          )}

          <div className="signature-toolbar">
            {mode === 'draw' ? (
              <>
                <button type="button" className="signature-tool-btn" onClick={handleUndo}>Undo</button>
                <button type="button" className="signature-tool-btn" onClick={handleClear}>Clear</button>
                <button
                  type="button"
                  className="signature-tool-btn"
                  onClick={() => {
                    setMode('upload');
                    setError('');
                  }}
                >
                  Upload Signature
                </button>
              </>
            ) : (
              <button
                type="button"
                className="signature-tool-btn"
                onClick={() => {
                  setMode('draw');
                  setError('');
                }}
              >
                Sign
              </button>
            )}
          </div>

          {error && <div className="signature-error">{error}</div>}
        </div>

        <div className="signature-modal-footer">
          <button type="button" className="btn btn-ghost link-cancel" onClick={onClose} disabled={isLoading}>
            Cancel
          </button>
          <button type="button" className="signature-submit-btn" disabled={isLoading} onClick={() => void handleSign()}>
            <IconCheck size={16} /> Sign
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
