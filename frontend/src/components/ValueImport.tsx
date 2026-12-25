import { useRef, useState, type ChangeEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { downloadWorkbook } from '../lib/projectTemplate';
import { formErrors, toInputs, type ValueForm } from '../lib/valueForm';
import { buildValueTemplate, chatGptPrompt, readValueFile, type NumberChange, type ParsedValueFile } from '../lib/valueTemplate';
import { SectionCard } from './SectionCard';

/** Template, ChatGPT text and upload. Shows what a file would change; `onUse` saves it. */
export function ValueImport({
  form,
  assessment,
  onUse,
  isSaving,
  saveError,
}: {
  form: ValueForm;
  assessment: string;
  onUse: (form: ValueForm, done: () => void) => void;
  isSaving: boolean;
  saveError: string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<{ name: string; file: ParsedValueFile } | null>(null);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  // The browser may refuse the clipboard; then the text is shown to copy by hand.
  const [showPrompt, setShowPrompt] = useState(false);
  const prompt = chatGptPrompt(assessment);

  const reset = () => {
    setParsed(null);
    if (inputRef.current) inputRef.current.value = '';
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setMessage({ text: 'Copied. Paste it into ChatGPT together with the template.', isError: false });
    } catch {
      setShowPrompt(true);
      setMessage({ text: 'Copying was not possible. Please select and copy the text below.', isError: true });
    }
  };
  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage(null);
    try {
      setParsed({ name: file.name, file: await readValueFile(file, form) });
    } catch (err) {
      reset();
      setMessage({ text: err instanceof Error && err.message.includes('5 MB') ? err.message : 'This file could not be read as an Excel file.', isError: true });
    }
  };

  return (
    <SectionCard centered title="Fill in the numbers with ChatGPT or Excel" collapsible={false}>
      {parsed ? (
        <Preview
          name={parsed.name}
          file={parsed.file}
          current={form}
          isSaving={isSaving}
          saveError={saveError}
          onCancel={reset}
          onUse={() =>
            onUse(parsed.file.form!, () => {
              reset();
              setMessage({ text: 'The numbers are saved. You can see and change them under Numbers.', isError: false });
            })
          }
        />
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(3, minmax(0, 1fr))' }, gap: 1.75 }}>
          <Step number={1} title="Get the template" text="An Excel file with your teams, costs and revenue rows.">
            <Button
              variant="outlined"
              fullWidth
              onClick={() =>
                void buildValueTemplate(form, assessment)
                  .then((workbook) => downloadWorkbook(workbook, 'value-numbers-template.xlsx'))
                  .catch(() => setMessage({ text: 'The template could not be created. Please try again.', isError: true }))
              }
            >
              Download template
            </Button>
          </Step>
          <Step
            number={2}
            title="Let ChatGPT fill it in"
            text="Add the template and this text in ChatGPT, then describe how the teams handle tickets. Or fill it in by hand."
          >
            <Button variant="outlined" fullWidth onClick={() => void copy()}>
              Copy text for ChatGPT
            </Button>
          </Step>
          <Step number={3} title="Upload the result" text="You see every change first. Nothing is saved until you confirm.">
            <Button variant="contained" fullWidth component="label">
              Upload file
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                hidden
                onChange={(e) => void read(e)}
              />
            </Button>
          </Step>
        </Box>
      )}
      {message && (
        <Alert severity={message.isError ? 'error' : 'success'} sx={{ mt: 2 }}>
          {message.text}
        </Alert>
      )}
      {!parsed && (
        <Box sx={{ textAlign: 'center', mt: 2 }}>
          <Typography variant="body2" color="text.secondary">
            Please don&apos;t put names of clients or people into ChatGPT, and check that client numbers are allowed there.
          </Typography>
          <Button onClick={() => setShowPrompt((o) => !o)} aria-expanded={showPrompt} sx={{ minHeight: 44 }}>
            {showPrompt ? 'Hide the text' : 'Show the text for ChatGPT'}
          </Button>
          {showPrompt && (
            <TextField
              multiline
              fullWidth
              value={prompt}
              slotProps={{ htmlInput: { readOnly: true, 'aria-label': 'Text for ChatGPT' } }}
              onFocus={(e) => e.target.select()}
            />
          )}
        </Box>
      )}
    </SectionCard>
  );
}

function Step({ number, title, text, children }: { number: number; title: string; text: string; children: React.ReactNode }) {
  return (
    <Box sx={{ bgcolor: '#faf6f8', borderRadius: 1.5, p: 2, textAlign: 'center', display: 'grid', gridRow: 'span 4', gridTemplateRows: 'subgrid', rowGap: 1 }}>
      <Typography variant="h4" component="div" color="primary">
        {number}
      </Typography>
      <Typography component="h3" variant="subtitle1">
        {title}
      </Typography>
      <Typography variant="body2">{text}</Typography>
      {children}
    </Box>
  );
}

function Preview({
  name,
  file,
  current,
  isSaving,
  saveError,
  onCancel,
  onUse,
}: {
  name: string;
  file: ParsedValueFile;
  current: ValueForm;
  isSaving: boolean;
  saveError: string | null;
  onCancel: () => void;
  onUse: () => void;
}) {
  const problems = [...file.errors, ...(file.form ? [...new Set(Object.values(formErrors(file.form)))] : [])];
  const newCurrency = file.form && file.form.currency !== current.currency ? file.form.currency : null;
  // Also a new type or vendor, which is no number.
  const lists = (f: ValueForm) => {
    const { costItems, revenueItems } = toInputs(f);
    return JSON.stringify([costItems, revenueItems]);
  };
  const listsChanged = !!file.form && lists(file.form) !== lists(current);
  const hasChanges = file.changes.length + file.addedTeams.length + file.removedTeams.length > 0 || !!newCurrency || listsChanged;
  const unitOf = (c: NumberChange) => (c.unit === 'currency' ? file.form!.currency : (c.unit ?? ''));
  const estimates = file.changes.filter((c) => c.estimate).length;
  return (
    <Box sx={{ maxWidth: 900, mx: 'auto' }}>
      <Typography sx={{ textAlign: 'center', mb: 2, overflowWrap: 'anywhere' }}>
        <strong>{name}</strong>
        {file.form &&
          `: ${file.changes.length} new or changed ${file.changes.length === 1 ? 'number' : 'numbers'}${estimates ? `, ${estimates} of them estimates` : ''}. ${file.stillEmpty} still empty.`}
      </Typography>
      {problems.map((p) => (
        <Alert key={p} severity="error" sx={{ mb: 1 }}>
          {p}
        </Alert>
      ))}
      {file.removedTeams.length > 0 && (
        <Alert severity="warning" sx={{ mb: 1 }}>
          Not in the file, so removed with their numbers: {file.removedTeams.join(', ')}
        </Alert>
      )}
      {file.addedTeams.length > 0 && (
        <Alert severity="info" sx={{ mb: 1 }}>
          New teams: {file.addedTeams.join(', ')}
        </Alert>
      )}
      {file.addedItems.length > 0 && (
        <Alert severity="info" sx={{ mb: 1 }}>
          New costs or revenue: {file.addedItems.join(', ')}
        </Alert>
      )}
      {newCurrency && (
        <Alert severity="info" sx={{ mb: 1 }}>
          Currency: {current.currency} becomes {newCurrency}
        </Alert>
      )}
      {file.skipped.length > 0 && (
        <Alert severity="warning" sx={{ mb: 1 }}>
          Not used:
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {file.skipped.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </Box>
        </Alert>
      )}
      {file.form && !hasChanges && <Typography sx={{ textAlign: 'center' }}>This file contains nothing new.</Typography>}
      {file.changes.length > 0 && (
        <Box role="table" aria-label="Numbers in the file" sx={{ my: 2 }}>
          {file.changes.map((c) => (
            <Box
              role="row"
              key={c.key}
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: 'minmax(0, 1fr) 220px 150px' },
                columnGap: 2,
                rowGap: 0.5,
                alignItems: 'center',
                py: 1,
                borderBottom: '1px solid #ebe4e8',
              }}
            >
              <Box role="cell">
                <Typography sx={{ fontWeight: 700 }}>{c.label}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {c.section}
                </Typography>
              </Box>
              <Typography role="cell" sx={{ textAlign: 'center' }}>
                {c.before != null && c.before !== c.after && `${Number(c.before).toLocaleString('en-GB')} → `}
                <strong>
                  {Number(c.after).toLocaleString('en-GB')} {unitOf(c)}
                </strong>
              </Typography>
              <Box role="cell" sx={{ textAlign: 'center', gridColumn: { xs: '1 / -1', sm: 'auto' } }}>
                <Chip size="small" label={c.estimate ? 'Estimate' : 'From the client'} variant={c.estimate ? 'outlined' : 'filled'} />
              </Box>
            </Box>
          ))}
        </Box>
      )}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 1.5, maxWidth: 480, mx: 'auto', mt: 2 }}>
        <Button onClick={onCancel} disabled={isSaving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={onUse} disabled={!file.form || !hasChanges || problems.length > 0 || isSaving}>
          {isSaving ? 'Saving…' : 'Use these numbers'}
        </Button>
      </Box>
      {saveError && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {saveError}
        </Alert>
      )}
    </Box>
  );
}
