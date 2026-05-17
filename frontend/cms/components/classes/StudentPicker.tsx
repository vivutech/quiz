'use client';

/**
 * StudentPicker — search user theo email/tên để thêm vào lớp.
 * Hỗ trợ multi-select, filter chỉ STUDENT.
 */

import { Select, Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';

type UserOption = {
  id: string;
  fullName: string;
  email: string;
  role: string;
  status: string;
};

type UserListResp = { rows: UserOption[]; total: number } | UserOption[];

function extractRows(resp: UserListResp): UserOption[] {
  if (Array.isArray(resp)) return resp;
  return resp.rows;
}

export function StudentPicker({
  value,
  onChange,
  excludeIds = [],
  placeholder = 'Tìm theo tên hoặc email...',
  courseId,
}: {
  value?: string[];
  onChange?: (ids: string[]) => void;
  excludeIds?: string[];
  placeholder?: string;
  /**
   * Filter chỉ những user thuộc khoá này. Dùng cho class detail (Hybrid
   * model: học viên phải vào khoá trước, sau đó mới phân lớp).
   */
  courseId?: string;
}) {
  const [options, setOptions] = useState<UserOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: '50', role: 'STUDENT' });
        if (keyword) params.set('search', keyword);
        if (courseId) params.set('courseId', courseId);
        const resp = await apiFetch<UserListResp>(`/users?${params.toString()}`);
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
  }, [keyword, courseId]);

  const filteredOptions = options.filter((o) => !excludeIds.includes(o.id));

  return (
    <Select
      mode="multiple"
      showSearch
      allowClear
      filterOption={false}
      placeholder={placeholder}
      value={value}
      onSearch={setKeyword}
      onChange={(v) => onChange?.(v as string[])}
      options={filteredOptions.map((o) => ({
        value: o.id,
        label: `${o.fullName} (${o.email})`,
      }))}
      style={{ width: '100%' }}
      notFoundContent={loading ? <Spin size="small" /> : null}
    />
  );
}
