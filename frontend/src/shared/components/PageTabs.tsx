import { Tabs, Tab } from '@mui/material';
import type { SyntheticEvent } from 'react';

export interface PageTabItem {
  value: string;
  label: string;
}

interface PageTabsProps {
  items: PageTabItem[];
  value: string;
  onChange: (value: string) => void;
}

/**
 * Worksuite-style tab bar used by detail pages across the app.
 */
export default function PageTabs({ items, value, onChange }: PageTabsProps) {
  const handleChange = (_e: SyntheticEvent, next: string) => onChange(next);

  return (
    <div className="page-tabs ws-tabs">
      <Tabs
        value={value}
        onChange={handleChange}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        aria-label="Page sections"
        sx={{
          minHeight: 40,
          width: '100%',
          backgroundColor: 'transparent',
          '& .MuiTabs-flexContainer': {
            gap: 0,
          },
          '& .MuiTabs-indicator': {
            height: 3,
            borderRadius: 0,
            backgroundColor: 'var(--primary)',
          },
          '& .MuiTab-root': {
            textTransform: 'none',
            fontFamily: 'var(--font)',
            fontWeight: 500,
            fontSize: 13.5,
            minHeight: 40,
            minWidth: 88,
            padding: '0 18px',
            margin: 0,
            color: 'var(--text-muted)',
            backgroundColor: 'transparent',
            borderRadius: 0,
            borderRight: '1px solid var(--border)',
            transition: 'color .12s ease, background-color .12s ease',
          },
          '& .MuiTab-root:hover': {
            color: 'var(--text)',
            backgroundColor: 'rgba(255,255,255,0.55)',
          },
          '& .MuiTab-root.Mui-selected': {
            color: 'var(--text)',
            fontWeight: 600,
            backgroundColor: '#fff',
          },
          '& .MuiTabs-scrollButtons': {
            width: 28,
            color: 'var(--text-muted)',
          },
          '& .MuiTabs-scrollButtons.Mui-disabled': { opacity: 0.25 },
        }}
      >
        {items.map((item) => (
          <Tab key={item.value} value={item.value} label={item.label} disableRipple />
        ))}
      </Tabs>
    </div>
  );
}
