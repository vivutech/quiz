'use client';

/**
 * RichTextEditor — TipTap-based rich editor cho ESSAY answer + question content.
 *
 * Stack:
 *   - @tiptap/react v3 + StarterKit (bold/italic/headings/lists/code-block...)
 *   - @tiptap/extension-placeholder (UX hint)
 *   - @tiptap/extension-link (link inline)
 *   - Custom math via MathInputModal → inject HTML span (KaTeX rendered)
 *   - Geometry via GeoGebra iframe embed in modal
 *
 * Output:
 *   onChange callback: { html, text } — HTML để save DB, text để index/search
 *
 * Note: Output HTML có thể chứa KaTeX `<span class="katex">…</span>` cấu trúc.
 * Backend sẽ sanitize lại theo allowlist trong `sanitize-rich-html.util.ts`.
 */

import {
  BoldOutlined,
  CodeOutlined,
  FontColorsOutlined,
  ItalicOutlined,
  LinkOutlined,
  OrderedListOutlined,
  UnderlineOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { Button, Modal, Space, Tooltip } from 'antd';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { useEffect, useState } from 'react';
import MathInputModal from './MathInputModal';
import 'katex/dist/katex.min.css';

interface Props {
  /** Initial HTML content (sẽ sanitize ở backend khi save). */
  value?: string;
  onChange?: (payload: { html: string; text: string }) => void;
  placeholder?: string;
  /** Read-only mode — disable editing, hide toolbar. Dùng cho review attempts. */
  readOnly?: boolean;
  /** Min height của editor area (CSS). */
  minHeight?: number;
  /** Bật geometry tool (GeoGebra). Default false vì heavy iframe. */
  enableGeometry?: boolean;
}

export default function RichTextEditor({
  value = '',
  onChange,
  placeholder = 'Nhập câu trả lời… (bấm nút Toán để chèn công thức)',
  readOnly = false,
  minHeight = 180,
  enableGeometry = false,
}: Props) {
  const [mathModalOpen, setMathModalOpen] = useState(false);
  const [geoModalOpen, setGeoModalOpen] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // CodeBlock + HorizontalRule có sẵn trong StarterKit
        heading: { levels: [1, 2, 3] },
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    editable: !readOnly,
    immediatelyRender: false, // Next.js SSR friendly
    onUpdate({ editor }) {
      onChange?.({
        html: editor.getHTML(),
        text: editor.getText(),
      });
    },
  });

  // Sync prop value → editor khi external value change (vd: load saved answer)
  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    if (value !== current) {
      editor.commands.setContent(value || '', { emitUpdate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, editor]);

  if (!editor) {
    return (
      <div
        style={{
          minHeight,
          padding: 12,
          background: '#f3f4f6',
          borderRadius: 8,
          color: '#9ca3af',
          fontSize: 13,
        }}
      >
        Đang tải trình soạn thảo…
      </div>
    );
  }

  // Insert math: lấy KaTeX HTML render từ modal → inject vào editor như HTML.
  // TipTap chấp nhận inline HTML, sẽ parse và giữ làm raw HTML node.
  const handleMathInsert = ({ html, displayMode }: { latex: string; html: string; displayMode: boolean }) => {
    if (!editor) return;
    // Wrap KaTeX render trong span (inline) hoặc div (display) — backend allowlist
    // class "katex" + "katex-display". data-latex giữ raw LaTeX để future edit.
    const wrapper = displayMode
      ? `<div class="katex-display">${html}</div>`
      : `<span class="katex-inline">${html}</span>`;
    editor.chain().focus().insertContent(wrapper + '&nbsp;').run();
    setMathModalOpen(false);
  };

  const toolbarBtn = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    active?: boolean,
  ) => (
    <Tooltip title={label}>
      <Button
        size="small"
        type={active ? 'primary' : 'text'}
        icon={icon}
        onClick={onClick}
        style={{ padding: '4px 8px' }}
        aria-label={label}
        aria-pressed={active}
      />
    </Tooltip>
  );

  return (
    <div
      style={{
        border: readOnly ? 'none' : '1px solid #d1d5db',
        borderRadius: 8,
        background: '#fff',
      }}
    >
      {!readOnly && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 4,
            padding: 6,
            borderBottom: '1px solid #e5e7eb',
            background: '#fafbfc',
            borderRadius: '8px 8px 0 0',
          }}
        >
          {toolbarBtn('Bold (Ctrl+B)', <BoldOutlined />, () => editor.chain().focus().toggleBold().run(), editor.isActive('bold'))}
          {toolbarBtn('Italic (Ctrl+I)', <ItalicOutlined />, () => editor.chain().focus().toggleItalic().run(), editor.isActive('italic'))}
          {toolbarBtn(
            'Gạch chân',
            <UnderlineOutlined />,
            () => editor.chain().focus().toggleStrike().run(),
            editor.isActive('strike'),
          )}
          {toolbarBtn('Inline code', <CodeOutlined />, () => editor.chain().focus().toggleCode().run(), editor.isActive('code'))}
          <span style={{ width: 1, background: '#e5e7eb', margin: '0 4px' }} />
          {toolbarBtn(
            'Danh sách',
            <UnorderedListOutlined />,
            () => editor.chain().focus().toggleBulletList().run(),
            editor.isActive('bulletList'),
          )}
          {toolbarBtn(
            'Danh sách số',
            <OrderedListOutlined />,
            () => editor.chain().focus().toggleOrderedList().run(),
            editor.isActive('orderedList'),
          )}
          <span style={{ width: 1, background: '#e5e7eb', margin: '0 4px' }} />
          <Tooltip title="Chèn công thức toán (KaTeX)">
            <Button
              size="small"
              type="primary"
              ghost
              onClick={() => setMathModalOpen(true)}
              style={{ padding: '4px 10px', fontWeight: 600 }}
            >
              ∑ Toán
            </Button>
          </Tooltip>
          {enableGeometry && (
            <Tooltip title="Vẽ đồ thị / hình học (GeoGebra)">
              <Button
                size="small"
                type="default"
                onClick={() => setGeoModalOpen(true)}
                style={{ padding: '4px 10px' }}
              >
                📐 Đồ thị
              </Button>
            </Tooltip>
          )}
          <Tooltip title="Chèn link">
            <Button
              size="small"
              type={editor.isActive('link') ? 'primary' : 'text'}
              icon={<LinkOutlined />}
              onClick={() => {
                const url = window.prompt('URL:', editor.getAttributes('link').href || 'https://');
                if (url === null) return;
                if (url === '') {
                  editor.chain().focus().unsetLink().run();
                } else {
                  editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
                }
              }}
              style={{ padding: '4px 8px' }}
            />
          </Tooltip>
        </div>
      )}

      <EditorContent
        editor={editor}
        style={{
          minHeight,
          padding: '10px 12px',
          fontSize: 15,
          lineHeight: 1.6,
        }}
      />

      <MathInputModal
        open={mathModalOpen}
        onClose={() => setMathModalOpen(false)}
        onInsert={handleMathInsert}
      />

      {/* Geometry modal — GeoGebra Material embed. Defer load iframe until open. */}
      <Modal
        title="Vẽ đồ thị & hình học (GeoGebra)"
        open={geoModalOpen}
        onCancel={() => setGeoModalOpen(false)}
        footer={
          <Space>
            <Button onClick={() => setGeoModalOpen(false)}>Đóng</Button>
          </Space>
        }
        width={900}
        styles={{ body: { padding: 0, height: 520 } }}
        destroyOnHidden
      >
        {geoModalOpen ? (
          <iframe
            title="GeoGebra"
            src="https://www.geogebra.org/calculator?embed=1"
            style={{ width: '100%', height: '100%', border: 'none' }}
            allow="fullscreen"
          />
        ) : null}
      </Modal>

      <style jsx>{`
        :global(.ProseMirror) {
          outline: none;
          min-height: ${minHeight}px;
        }
        :global(.ProseMirror p.is-editor-empty:first-child::before) {
          content: attr(data-placeholder);
          float: left;
          color: #9ca3af;
          pointer-events: none;
          height: 0;
        }
        :global(.ProseMirror p) {
          margin: 0 0 8px 0;
        }
        :global(.ProseMirror ul, .ProseMirror ol) {
          padding-left: 24px;
        }
        :global(.ProseMirror code) {
          background: #f3f4f6;
          padding: 2px 4px;
          border-radius: 4px;
          font-size: 90%;
        }
        :global(.ProseMirror .katex-display) {
          margin: 8px 0;
          text-align: center;
        }
      `}</style>
    </div>
  );
}
