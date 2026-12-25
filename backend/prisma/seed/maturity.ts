import type * as XLSX from 'xlsx';
import { cellText, readSheetRows } from './xlsxParseUtils';

/**
 * Whether a questionnaire is tagged "(R)": TM Forum's maturity on the workbook's title page
 * ("Maturity Level: Alpha"). Alpha may still change, so it is opt-in per project; Beta and
 * General Availability are not tagged. A file that states no maturity fails loudly.
 */
export function isAlphaMaturity(workbook: XLSX.WorkBook, fileLabel: string): boolean {
  for (const sheet of workbook.SheetNames) {
    for (const cell of readSheetRows(workbook, sheet, fileLabel).flat()) {
      const maturity = /^Maturity Level:\s*(Alpha|Beta|General Availability)\b/i.exec(cellText(cell) ?? '')?.[1];
      if (maturity) return maturity.toLowerCase() === 'alpha';
    }
  }
  throw new Error(`${fileLabel}: no "Maturity Level" (Alpha / Beta / General Availability) found`);
}
