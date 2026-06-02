'use client';

/**
 * FormRichTextEditor — adapter wrapping RichTextEditor để fit AntD Form.Item pattern.
 *
 * AntD Form binds child input qua `value: T` + `onChange: (v: T) => void`. Nhưng
 * RichTextEditor.onChange emit `({html, text})`. Wrapper map về string HTML cho
 * form state.
 *
 * Usage:
 *   <Form.Item name="content" label="Nội dung">
 *     <FormRichTextEditor minHeight={200} />
 *   </Form.Item>
 */

import dynamic from 'next/dynamic';

const RichTextEditor = dynamic(() => import('./RichTextEditor'), { ssr: false });

interface Props {
  /** Form.Item inject value. Empty string when uninitialized. */
  value?: string;
  /** Form.Item inject onChange — string HTML. */
  onChange?: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
}

export default function FormRichTextEditor({ value, onChange, placeholder, minHeight }: Props) {
  return (
    <RichTextEditor
      value={value ?? ''}
      placeholder={placeholder}
      minHeight={minHeight}
      onChange={({ html }) => onChange?.(html)}
    />
  );
}
