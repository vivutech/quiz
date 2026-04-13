import type { TablePaginationConfig } from 'antd';
import type { ColumnType } from 'antd/es/table';
import type { Dispatch, SetStateAction } from 'react';

export type AntTablePageState = { current: number; pageSize: number };

/** STT liên tục theo trang (current × pageSize). */
export function createSttColumn<T>(pg: AntTablePageState): ColumnType<T> {
  return {
    title: 'STT',
    key: 'stt',
    width: 68,
    align: 'center',
    fixed: 'left',
    render: (_v, _r, index) => (pg.current - 1) * pg.pageSize + index + 1,
  };
}

/** Bảng `pagination={false}`: STT 1…n theo thứ tự dòng. */
export function createSttColumnStatic<T>(): ColumnType<T> {
  return {
    title: 'STT',
    key: 'stt',
    width: 60,
    align: 'center',
    fixed: 'left',
    render: (_v, _r, index) => index + 1,
  };
}

export function bindAntTablePagination(
  pg: AntTablePageState,
  setPg: Dispatch<SetStateAction<AntTablePageState>>,
  rest: Omit<TablePaginationConfig, 'current' | 'pageSize' | 'onChange'>,
): TablePaginationConfig {
  return {
    ...rest,
    current: pg.current,
    pageSize: pg.pageSize,
    onChange: (current, pageSize) => {
      setPg({
        current,
        pageSize: pageSize ?? pg.pageSize,
      });
    },
  };
}
