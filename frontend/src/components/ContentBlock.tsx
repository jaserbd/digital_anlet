import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

/** A titled part of a card (chart, colour map): a line across the card, then title and content in
 * the middle, so every part starts the same way. */
export function ContentBlock({ title, maxWidth = 900, children }: { title: string; maxWidth?: number; children: ReactNode }) {
  return (
    <Box sx={{ borderTop: '1px solid #ebe4e8', pt: 3 }}>
      <Typography component="h3" variant="subtitle1" sx={{ textAlign: 'center', mb: 2 }}>
        {title}
      </Typography>
      <Box sx={{ maxWidth, mx: 'auto', width: '100%' }}>{children}</Box>
    </Box>
  );
}
