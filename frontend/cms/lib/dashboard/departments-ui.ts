import type { CSSProperties } from 'react';

export const DEPT_UI = {
  primary: '#1d8fcf',
  primarySoft: 'rgba(29, 143, 207, 0.1)',
  violet: '#7c3aed',
  violetSoft: 'rgba(124, 58, 237, 0.1)',
  emerald: '#059669',
  emeraldSoft: 'rgba(5, 150, 105, 0.1)',
  ink: 'rgba(0, 0, 0, 0.88)',
} as const;

export const DEPT_MODAL_SECTION_PICK: CSSProperties = {
  borderRadius: 14,
  border: `1px solid rgba(29, 143, 207, 0.22)`,
  background: 'linear-gradient(165deg, rgba(29, 143, 207, 0.09) 0%, rgba(255, 255, 255, 0.97) 38%, #fff 100%)',
  padding: 16,
  boxShadow: '0 4px 24px rgba(29, 143, 207, 0.07)',
};

export const DEPT_MODAL_SECTION_ASSIGNED: CSSProperties = {
  borderRadius: 14,
  border: `1px solid rgba(5, 150, 105, 0.22)`,
  background: 'linear-gradient(165deg, rgba(5, 150, 105, 0.08) 0%, rgba(255, 255, 255, 0.97) 38%, #fff 100%)',
  padding: 16,
  boxShadow: '0 4px 24px rgba(5, 150, 105, 0.07)',
};

export const DEPT_LIST_SCROLL_BOX: CSSProperties = {
  borderRadius: 10,
  padding: 12,
  maxHeight: 320,
  overflow: 'auto',
  background: 'rgba(255, 255, 255, 0.85)',
  border: '1px solid rgba(0, 0, 0, 0.06)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9)',
};
