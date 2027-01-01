import { withStaleFallback } from "./staleCache";

function sheetCsvUrl(sheetName: string) {
  const id = process.env.SHEETS_SPREADSHEET_ID;
  if (!id) throw new Error("SHEETS_SPREADSHEET_ID is not set");
  const params = new URLSearchParams({ tqx: "out:csv", sheet: sheetName });
  return `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?${params}`;
}

async function fetchSheetCsvRaw(
  sheetName: string,
  revalidateSeconds: number,
): Promise<string> {
  const res = await fetch(sheetCsvUrl(sheetName), {
    next: { revalidate: revalidateSeconds },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${sheetName} sheet: ${res.status}`);
  }
  return res.text();
}

// Every reader in this app (managers, standings, picks, etc.) goes through
// this one function - withStaleFallback means a transient Google Sheets
// hiccup serves the last successful read instead of taking every page down.
export const fetchSheetCsv = withStaleFallback("fetchSheetCsv", fetchSheetCsvRaw);
