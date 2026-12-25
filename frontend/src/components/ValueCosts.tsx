import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import type { ValueCostKind } from '@anlet/shared';
import {
  COST_FIELDS,
  COST_KINDS,
  GENERAL_SECTIONS,
  MAX_COST_ITEMS,
  MAX_REVENUE_ITEMS,
  REVENUE_FIELDS,
  type CostItemInfo,
  type RevenueItemInfo,
} from '../lib/valueForm';
import { SectionCard } from './SectionCard';
import { SaveBar, ValueField, type ValueEditorProps } from './ValueField';

const GETTING_THERE = GENERAL_SECTIONS[3]!;

/** What changes besides working time: an open list of costs, possible new revenue, and the cost of
 * getting there. The rows are only placeholders, because every client has other tools. */
export function ValueCosts({
  form,
  onChange,
  errors,
  onSave,
  savedPerItem,
  revenuePerItem,
  money,
  ...save
}: ValueEditorProps & {
  savedPerItem: Record<string, number | null>;
  revenuePerItem: Record<string, number | null>;
  money: (value: number) => string;
}) {
  const setCost = (id: string, change: Partial<CostItemInfo>) =>
    onChange({ ...form, costItems: form.costItems.map((i) => (i.id === id ? { ...i, ...change } : i)) });
  const setRevenue = (id: string, change: Partial<RevenueItemInfo>) =>
    onChange({ ...form, revenueItems: form.revenueItems.map((i) => (i.id === id ? { ...i, ...change } : i)) });
  const field = { form, onChange, errors };
  return (
    <Box
      component="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (save.isDirty && !save.isSaving && Object.keys(errors).length === 0) onSave();
      }}
    >
      <SectionCard centered title="Which costs change?" collapsible={false}>
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', mb: 2 }}>
          These rows are only examples: rename, remove or add your own. At the target, enter 0 for what is switched off. Don&apos;t repeat
          vendor work that is already a team under Numbers.
        </Typography>
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          {form.costItems.map((item) => (
            <ItemRow
              key={item.id}
              label={item.name || 'New cost'}
              columns="minmax(0, 1.6fr) 125px minmax(0, 1fr) minmax(0, 1.1fr) minmax(0, 1.1fr) 120px 44px"
              result={savedPerItem[item.id]}
              resultLabel={(savedPerItem[item.id] ?? 0) < 0 ? 'more per year' : 'less per year'}
              money={money}
              onRemove={() => onChange({ ...form, costItems: form.costItems.filter((i) => i.id !== item.id) })}
            >
              <TextField
                label="Name"
                value={item.name}
                onChange={(e) => setCost(item.id, { name: e.target.value })}
                error={!!errors[`${item.id}.name`]}
                helperText={errors[`${item.id}.name`]}
              />
              <TextField select label="Type" value={item.kind} onChange={(e) => setCost(item.id, { kind: e.target.value as ValueCostKind })}>
                {Object.entries(COST_KINDS).map(([kind, name]) => (
                  <MenuItem key={kind} value={kind}>
                    {name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Vendor (optional)"
                value={item.vendor}
                onChange={(e) => setCost(item.id, { vendor: e.target.value })}
                error={!!errors[`${item.id}.vendor`]}
                helperText={errors[`${item.id}.vendor`]}
              />
              {COST_FIELDS.map((f, i) => (
                <ValueField key={f.key} {...field} id={`${item.id}.${f.key}`} field={f} label={i === 0 ? 'Per year today' : 'Per year at target'} />
              ))}
            </ItemRow>
          ))}
        </Box>
        <AddButton
          disabled={form.costItems.length >= MAX_COST_ITEMS}
          onClick={() => onChange({ ...form, costItems: [...form.costItems, { id: crypto.randomUUID(), name: '', kind: 'tool', vendor: '' }] })}
        >
          Add a cost
        </AddButton>
      </SectionCard>

      <SectionCard centered title="Which new revenue is possible?" collapsible={false}>
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', mb: 2 }}>
          New offers, or customers who stay. This is shown as potential and never added to the savings.
        </Typography>
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          {form.revenueItems.map((item) => (
            <ItemRow
              key={item.id}
              label={item.name || 'New revenue'}
              columns="minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1.2fr) 120px 44px"
              result={revenuePerItem[item.id]}
              resultLabel="more per year"
              money={money}
              onRemove={() => onChange({ ...form, revenueItems: form.revenueItems.filter((i) => i.id !== item.id) })}
            >
              <TextField
                label="Name"
                value={item.name}
                onChange={(e) => setRevenue(item.id, { name: e.target.value })}
                error={!!errors[`${item.id}.name`]}
                helperText={errors[`${item.id}.name`]}
              />
              {REVENUE_FIELDS.map((f) => (
                <ValueField key={f.key} {...field} id={`${item.id}.${f.key}`} field={f} />
              ))}
            </ItemRow>
          ))}
        </Box>
        <AddButton
          disabled={form.revenueItems.length >= MAX_REVENUE_ITEMS}
          onClick={() => onChange({ ...form, revenueItems: [...form.revenueItems, { id: crypto.randomUUID(), name: '' }] })}
        >
          Add new revenue
        </AddButton>
      </SectionCard>

      <SectionCard centered title="What does it cost to get there?" collapsible={false}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(3, minmax(0, 1fr))' }, gap: 1.75 }}>
          {GETTING_THERE.fields.map((f) => (
            <ValueField key={f.key} {...field} id={f.key} field={f} />
          ))}
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', mt: 1.5 }}>
          Freed hours lower the budget only if there is less overtime, outsourcing or hiring. Leave it empty if you don&apos;t know: then they
          count as capacity.
        </Typography>
        <SaveBar errors={errors} {...save} />
      </SectionCard>
    </Box>
  );
}

function AddButton({ disabled, onClick, children }: { disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Box sx={{ textAlign: 'center', mt: 1 }}>
      <Button disabled={disabled} onClick={onClick} sx={{ minHeight: 44 }}>
        {children}
      </Button>
    </Box>
  );
}

/** One line on a computer, a box on a phone. */
function ItemRow({
  label,
  columns,
  result,
  resultLabel,
  money,
  onRemove,
  children,
}: {
  label: string;
  columns: string;
  result: number | null | undefined;
  resultLabel: string;
  money: (value: number) => string;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <Box
      role="group"
      aria-label={label}
      sx={{
        border: '1px solid #ebe4e8',
        borderRadius: 1.5,
        p: 1.75,
        display: 'grid',
        gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: columns },
        '& > div:first-of-type': { gridColumn: { xs: '1 / -1', lg: 'auto' } },
        gap: 1.5,
        alignItems: 'start',
      }}
    >
      {children}
      <Box sx={{ minHeight: { lg: 56 }, display: 'grid', alignContent: 'center', textAlign: 'center', overflowWrap: 'anywhere' }} aria-live="polite">
        {result == null ? (
          <Typography variant="body2" color="text.secondary">
            Not counted yet
          </Typography>
        ) : (
          <>
            <Typography sx={{ fontWeight: 700 }}>{money(Math.abs(result))}</Typography>
            <Typography variant="body2" color="text.secondary">
              {resultLabel}
            </Typography>
          </>
        )}
      </Box>
      <IconButton aria-label={`Remove ${label}`} onClick={onRemove} sx={{ width: 44, height: 44, mx: 'auto', mt: { lg: 0.75 } }}>
        <DeleteOutlineIcon />
      </IconButton>
    </Box>
  );
}
