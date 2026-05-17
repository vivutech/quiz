'use client';

/**
 * ExamPicker — search + select đề (đã APPROVED) để gán vào course/class.
 * Dùng AutoComplete trên `/exams` với debounce search.
 */

import { Select, Spin } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';

type ExamOption = {
  id: string;
  title: string;
  type?: string;
  status?: string;
  reviewState?: string;
};

type ExamListResp =
  | { rows: ExamOption[]; total?: number }
  | ExamOption[]
  | { data: ExamOption[] };

function extractRows(resp: ExamListResp): ExamOption[] {
  if (Array.isArray(resp)) return resp;
  if ('rows' in resp && Array.isArray(resp.rows)) return resp.rows;
  if ('data' in resp && Array.isArray(resp.data)) return resp.data;
  return [];
}

export function ExamPicker({
  value,
  onChange,
  placeholder = 'Tìm đề theo tên...',
  disabled,
  /** Filter chỉ lấy đề đã APPROVED + PUBLISHED. Mặc định true. */
  approvedOnly = true,
}: {
  value?: string;
  onChange?: (id: string | undefined, exam?: ExamOption) => void;
  placeholder?: string;
  disabled?: boolean;
  approvedOnly?: boolean;
}) {
  const [options, setOptions] = useState<ExamOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Initial load + when keyword changes (debounced).
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: '20' });
        if (keyword) params.set('search', keyword);
        if (approvedOnly) {
          params.set('reviewState', 'APPROVED');
          params.set('status', 'PUBLISHED');
        }
        const resp = await apiFetch<ExamListResp>(`/exams?${params.toString()}`);
        setOptions(extractRows(resp));
      } catch {
        setOptions([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [keyword, approvedOnly]);

  const items = useMemo(
    () =>
      options.map((o) => ({
        value: o.id,
        label: (
          <span>
            {o.title}
            {o.type ? ` · ${o.type}` : ''}
          </span>
        ),
      })),
    [options],
  );

  return (
    <Select
      showSearch
      allowClear
      filterOption={false}
      placeholder={placeholder}
      disabled={disabled}
      value={value}
      onSearch={setKeyword}
      onChange={(v) => onChange?.(v, options.find((o) => o.id === v))}
      options={items}
      style={{ width: '100%' }}
      notFoundContent={loading ? <Spin size="small" /> : null}
    />
  );
}
