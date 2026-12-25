import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

/** How the two kinds of question differ; shown above each. */
const NOTES = {
  answers: {
    title: 'How do you work today?',
    text: 'These answers show how much of the work the system does by itself. They make up the main score.',
  },
  indicators: {
    title: 'What results do you get?',
    text: 'These are measured results, for example how fast a fault is repaired. They have a separate score, so the main score stays the same.',
  },
};

export function SectionNote({ kind }: { kind: keyof typeof NOTES }) {
  const note = NOTES[kind];
  return (
    <Box sx={{ bgcolor: '#fbeef5', borderRadius: 1.5, px: 2, py: 1.5, mb: 2, textAlign: 'center' }}>
      <Typography variant="subtitle1" sx={{ color: '#5c0030' }}>
        {note.title}
      </Typography>
      <Typography>{note.text}</Typography>
    </Box>
  );
}
