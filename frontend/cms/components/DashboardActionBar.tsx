 'use client';
 
 import type { CSSProperties, ReactNode } from 'react';
 import { Button, Space, Tooltip } from 'antd';
 
 type Tone = 'primary' | 'violet' | 'emerald' | 'danger' | 'neutral';
 
 const TONE: Record<Tone, { border: string; color: string; bg: string; shadow: string }> = {
   primary: {
     border: 'rgba(29, 143, 207, 0.65)',
     color: '#1d8fcf',
     bg: 'rgba(29, 143, 207, 0.10)',
     shadow: '0 6px 16px rgba(29, 143, 207, 0.14)',
   },
   violet: {
     border: 'rgba(124, 58, 237, 0.55)',
     color: '#7c3aed',
     bg: 'rgba(124, 58, 237, 0.10)',
     shadow: '0 6px 16px rgba(124, 58, 237, 0.12)',
   },
   emerald: {
     border: 'rgba(5, 150, 105, 0.55)',
     color: '#059669',
     bg: 'rgba(5, 150, 105, 0.10)',
     shadow: '0 6px 16px rgba(5, 150, 105, 0.12)',
   },
   danger: {
     border: 'rgba(255, 77, 79, 0.60)',
     color: 'rgba(255, 77, 79, 1)',
     bg: 'rgba(255, 77, 79, 0.08)',
     shadow: '0 6px 16px rgba(255, 77, 79, 0.14)',
   },
   neutral: {
     border: 'rgba(0, 0, 0, 0.18)',
     color: 'rgba(0, 0, 0, 0.78)',
     bg: 'rgba(0, 0, 0, 0.04)',
     shadow: '0 6px 16px rgba(0, 0, 0, 0.06)',
   },
 };
 
 const baseBtnStyle: CSSProperties = {
   width: 36,
   height: 36,
   paddingInline: 0,
   borderRadius: 10,
   display: 'inline-flex',
   alignItems: 'center',
   justifyContent: 'center',
 };
 
 export type ActionItem = {
   key: string;
   tooltip: string;
   icon: ReactNode;
   onClick?: () => void;
   disabled?: boolean;
   tone?: Tone;
   danger?: boolean;
   ariaLabel?: string;
 };
 
 export function DashboardActionBar({ items }: { items: ActionItem[] }) {
   const filtered = items.filter(Boolean);
   return (
     <Space size={8} wrap={false}>
       {filtered.map((it) => {
         const tone: Tone = it.tone ?? (it.danger ? 'danger' : 'neutral');
         const toneCfg = TONE[tone];
 
         const btn = (
           <Button
             variant="outlined"
             danger={it.danger}
             icon={it.icon}
             onClick={it.onClick}
             disabled={it.disabled}
             aria-label={it.ariaLabel || it.tooltip}
             style={{
               ...baseBtnStyle,
               borderColor: toneCfg.border,
               color: toneCfg.color,
               background: toneCfg.bg,
               boxShadow: toneCfg.shadow,
             }}
           />
         );
 
         // antd Tooltip won't show for disabled Button unless wrapped
         return (
           <Tooltip key={it.key} title={it.tooltip}>
             {it.disabled ? <span style={{ display: 'inline-flex' }}>{btn}</span> : btn}
           </Tooltip>
         );
       })}
     </Space>
   );
 }
 
