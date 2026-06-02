'use client';

/**
 * MathInputModal — modal chứa MathLive virtual keyboard để học sinh/giáo viên
 * gõ công thức toán. User gõ LaTeX (vd: `x^2 + \frac{1}{y}`) hoặc dùng virtual
 * keyboard, see live preview, click "Chèn" → callback ra LaTeX string +
 * KaTeX HTML render đã ready để inject vào TipTap.
 *
 * MathLive là Web Component (<math-field>). Next.js SSR sẽ skip vì 'use client'.
 */

import { Button, Modal, Space, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { renderMathHtml } from './math-utils';

interface Props {
  open: boolean;
  initialLatex?: string;
  onClose: () => void;
  onInsert: (payload: { latex: string; html: string; displayMode: boolean }) => void;
}

// Vì mathlive là Web Component, TypeScript không biết. Custom type cho ref.
// Khi mount, browser native HTML element handle attribute reflection.
interface MathFieldElement extends HTMLElement {
  value: string;
  setValue?: (v: string) => void;
}

export default function MathInputModal({ open, initialLatex = '', onClose, onInsert }: Props) {
  const fieldRef = useRef<MathFieldElement | null>(null);
  const [latex, setLatex] = useState(initialLatex);
  const [displayMode, setDisplayMode] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [mathliveLoaded, setMathliveLoaded] = useState(false);

  // Lazy-load mathlive chỉ khi modal mở — tránh bundle ~500KB unnecessary
  // cho mọi route có RichTextEditor.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    import('mathlive')
      .then(() => {
        if (!cancelled) setMathliveLoaded(true);
      })
      .catch(() => {
        // Network fail → user vẫn type trong textarea fallback.
        if (!cancelled) setMathliveLoaded(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Reset state khi mở/đóng modal
  useEffect(() => {
    if (open) {
      setLatex(initialLatex);
      setDisplayMode(false);
    }
  }, [open, initialLatex]);

  // FIX z-index: bàn phím ảo MathLive mặc định --keyboard-zindex=105, thấp hơn
  // overlay AntD Modal (~1000) → bị chìm dưới modal, không bấm được. Khi modal
  // mở, nâng biến này lên trên modal; khôi phục khi đóng (scoped, không rò rỉ).
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const prev = root.style.getPropertyValue('--keyboard-zindex');
    root.style.setProperty('--keyboard-zindex', '2000');
    return () => {
      if (prev) root.style.setProperty('--keyboard-zindex', prev);
      else root.style.removeProperty('--keyboard-zindex');
    };
  }, [open]);

  // Live preview qua KaTeX
  useEffect(() => {
    if (latex.trim()) {
      setPreviewHtml(renderMathHtml(latex, displayMode));
    } else {
      setPreviewHtml('');
    }
  }, [latex, displayMode]);

  // Sync MathLive web-component value ↔ React state
  useEffect(() => {
    const field = fieldRef.current;
    if (!field || !mathliveLoaded) return;
    const handler = () => setLatex(field.value || '');
    field.addEventListener('input', handler);
    return () => field.removeEventListener('input', handler);
  }, [mathliveLoaded]);

  const handleInsert = () => {
    const trimmed = latex.trim();
    if (!trimmed) return;
    onInsert({
      latex: trimmed,
      html: renderMathHtml(trimmed, displayMode),
      displayMode,
    });
  };

  return (
    <Modal
      title="Chèn công thức toán"
      open={open}
      onCancel={onClose}
      onOk={handleInsert}
      okText="Chèn"
      cancelText="Huỷ"
      okButtonProps={{ disabled: !latex.trim() }}
      width={680}
      // Đẩy modal lên cao để bàn phím ảo (cố định đáy màn hình) không che footer.
      style={{ top: 24 }}
      destroyOnHidden
    >
      <Space direction="vertical" size={14} style={{ width: '100%' }}>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Gõ công thức bằng bàn phím ảo bên dưới hoặc nhập LaTeX trực tiếp. Ví dụ:
          {' '}
          <code>x^2 + 2x + 1</code>,
          {' '}
          <code>\frac{'{1}'}{'{2}'}</code>,
          {' '}
          <code>\sqrt{'{x}'}</code>.
        </Typography.Text>

        {/* MathLive web-component — chỉ render khi đã load. JSX không có type
            cho <math-field>, dùng React.createElement workaround. */}
        {mathliveLoaded ? (
          <div
            style={{
              padding: 12,
              borderRadius: 8,
              border: '1px solid #d1d5db',
              background: '#fff',
              minHeight: 80,
            }}
          >
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {(() => {
              const MathField = 'math-field' as unknown as React.JSXElementConstructor<unknown>;
              return (
                // @ts-expect-error Web Component, custom element
                <MathField
                  ref={fieldRef}
                  style={{ width: '100%', fontSize: 18, display: 'block' }}
                  virtual-keyboard-mode="manual"
                >
                  {initialLatex}
                </MathField>
              );
            })()}
          </div>
        ) : (
          <div style={{ padding: 12, color: '#6b7280', fontSize: 13 }}>
            Đang tải trình soạn thảo toán… nếu chưa hiện, dùng ô LaTeX bên dưới.
          </div>
        )}

        {/* Fallback raw LaTeX input — luôn có để không bị block khi mathlive fail */}
        <div>
          <Typography.Text style={{ fontSize: 12, color: '#6b7280' }}>
            Hoặc gõ LaTeX trực tiếp:
          </Typography.Text>
          <textarea
            value={latex}
            onChange={(e) => setLatex(e.target.value)}
            placeholder="vd: x^2 + 2x + 1"
            rows={3}
            style={{
              width: '100%',
              marginTop: 4,
              padding: 8,
              borderRadius: 6,
              border: '1px solid #d1d5db',
              fontFamily: 'monospace',
              fontSize: 13,
              resize: 'vertical',
            }}
          />
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={displayMode}
            onChange={(e) => setDisplayMode(e.target.checked)}
          />
          Hiển thị riêng dòng (display mode — căn giữa, lớn hơn)
        </label>

        <div>
          <Typography.Text style={{ fontSize: 12, color: '#6b7280' }}>Xem trước:</Typography.Text>
          <div
            style={{
              marginTop: 4,
              padding: 12,
              borderRadius: 8,
              background: '#f8fafc',
              minHeight: 44,
              fontSize: 16,
            }}
            dangerouslySetInnerHTML={{ __html: previewHtml || '<em style="color:#9ca3af;font-size:13px">(trống)</em>' }}
          />
        </div>
      </Space>
    </Modal>
  );
}
