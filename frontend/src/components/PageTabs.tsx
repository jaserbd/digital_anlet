import { useRef, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { TAB_ICONS } from '../lib/tabIcons';
import { SingleSectionContext } from '../lib/singleSection';

export interface PageTab {
  key: string;
  label: string;
  content: ReactNode;
  /** Holds one section only, see SingleSectionContext. */
  single?: boolean;
}

/** Height of the sticky bar in px, so InnerTabs can stick right below it. */
const BAR_HEIGHT = 60;

/** Splits a long page into sub-pages. The bar stays in view while scrolling. A sub-page is built
 * when first opened and then kept, so its filters and typed text survive switching. */
export function PageTabs({ tabs, value, onChange }: { tabs: PageTab[]; value: string | null; onChange: (key: string) => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const active = tabs.find((t) => t.key === value) ?? tabs[0]!;
  const [visited, setVisited] = useState<string[]>([active.key]);
  if (!visited.includes(active.key)) setVisited([...visited, active.key]);

  return (
    <Box ref={rootRef}>
      <Box sx={{ position: 'sticky', top: 0, zIndex: 5, bgcolor: '#f7f5f6', mb: 3, py: 1, height: BAR_HEIGHT }}>
        <Tabs
          value={active.key}
          onChange={(_e, next: string) => {
            onChange(next);
            // Deep in a long sub-page: start the next one at its top.
            if ((rootRef.current?.getBoundingClientRect().top ?? 0) < 0) rootRef.current?.scrollIntoView();
          }}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="Sections"
          sx={{
            '& .MuiTabs-indicator': { display: 'none' },
            // Centred while they fit; auto margins still let them scroll on a phone.
            '& .MuiTab-root:first-of-type': { ml: 'auto' },
            '& .MuiTab-root:last-of-type': { mr: 'auto' },
          }}
        >
          {tabs.map((t) => (
            <Tab
              key={t.key}
              value={t.key}
              label={t.label}
              icon={TAB_ICONS[t.key]}
              iconPosition="start"
              id={`tab-${t.key}`}
              sx={{
                fontWeight: 700,
                textTransform: 'none',
                fontSize: '1rem',
                minWidth: 0,
                minHeight: 44,
                px: 2,
                mx: 0.5,
                borderRadius: 6,
                border: '1px solid #ebe4e8',
                bgcolor: 'background.paper',
                color: 'text.primary',
                '& .MuiSvgIcon-root': { fontSize: '1.2rem', color: 'primary.main' },
                '&:hover': { bgcolor: '#fbeef5' },
                '&.Mui-selected': { bgcolor: 'primary.main', borderColor: 'primary.main', color: '#fff' },
                '&.Mui-selected .MuiSvgIcon-root': { color: '#fff' },
              }}
            />
          ))}
        </Tabs>
      </Box>
      {tabs
        .filter((t) => t.key === active.key || visited.includes(t.key))
        .map((t) => (
          <div key={t.key} role="tabpanel" aria-labelledby={`tab-${t.key}`} hidden={t.key !== active.key}>
            <SingleSectionContext.Provider value={!!t.single}>{t.content}</SingleSectionContext.Provider>
          </div>
        ))}
    </Box>
  );
}

/** Sub-pages inside a sub-page: underlined, so they read as one level below PageTabs, and sticky
 * below its bar. All stay mounted, because they share unsaved input. */
export function InnerTabs({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { key: string; label: string; content: ReactNode }[];
  value: string | null;
  onChange: (key: string) => void;
  label: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const active = tabs.find((t) => t.key === value) ?? tabs[0]!;
  return (
    <Box ref={rootRef} sx={{ scrollMarginTop: BAR_HEIGHT }}>
      <Tabs
        value={active.key}
        onChange={(_e, next: string) => {
          onChange(next);
          // Deep in a long sub-page: start the next one at its top.
          if ((rootRef.current?.getBoundingClientRect().top ?? 0) < BAR_HEIGHT) rootRef.current?.scrollIntoView();
        }}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        aria-label={label}
        sx={{
          position: 'sticky',
          top: BAR_HEIGHT,
          zIndex: 4,
          bgcolor: '#f7f5f6',
          borderBottom: '1px solid #ebe4e8',
          mb: 2.5,
          '& .MuiTab-root': { fontWeight: 700, fontSize: '1rem', textTransform: 'none', minWidth: 0, minHeight: 44, px: 2, color: 'text.primary' },
          '& .MuiTab-root.Mui-selected': { color: 'primary.main' },
          '& .MuiTab-root:first-of-type': { ml: 'auto' },
          '& .MuiTab-root:last-of-type': { mr: 'auto' },
        }}
      >
        {tabs.map((t) => (
          <Tab key={t.key} value={t.key} label={t.label} id={`inner-tab-${t.key}`} />
        ))}
      </Tabs>
      {tabs.map((t) => (
        <div key={t.key} role="tabpanel" aria-labelledby={`inner-tab-${t.key}`} hidden={t.key !== active.key}>
          <SingleSectionContext.Provider value={true}>{t.content}</SingleSectionContext.Provider>
        </div>
      ))}
    </Box>
  );
}

/** Chooses one questionnaire of a pair (Core Fault Management + Stability). */
export function MemberPicker({
  members,
  value,
  onChange,
}: {
  members: { code: string; name: string }[];
  value: string;
  onChange: (code: string) => void;
}) {
  if (members.length < 2) return null;
  return (
    <ToggleButtonGroup
      exclusive
      value={value}
      onChange={(_e, next: string | null) => next && onChange(next)}
      aria-label="Questionnaire"
      sx={{
        display: 'flex',
        width: 'fit-content',
        mx: 'auto',
        mb: 2.5,
        bgcolor: 'background.paper',
        '& .MuiToggleButton-root': { minHeight: 44, px: 2, textTransform: 'none', fontWeight: 700, color: 'text.primary' },
        '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': { bgcolor: '#f8cde2', color: 'text.primary' },
      }}
    >
      {members.map((m) => (
        <ToggleButton key={m.code} value={m.code}>
          {m.name}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
