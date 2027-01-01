import { google } from "googleapis";

// The one authenticated (write-capable) path into the spreadsheet -
// everything else in this app reads via the public CSV export. Uses OAuth
// as the user's own account rather than a service account key, since
// Google's org policy on this Cloud project blocks service-account key
// creation by default. The refresh token was obtained once via
// scripts/get-google-refresh-token.mjs and never expires unless revoked.
export function getSheetsClient() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_OAUTH_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Missing GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET / GOOGLE_OAUTH_REFRESH_TOKEN",
    );
  }

  const auth = new google.auth.OAuth2(clientId, clientSecret);
  auth.setCredentials({ refresh_token: refreshToken });

  return google.sheets({ version: "v4", auth });
}

export function getSpreadsheetId(): string {
  const id = process.env.SHEETS_SPREADSHEET_ID;
  if (!id) throw new Error("SHEETS_SPREADSHEET_ID is not set");
  return id;
}

// Shared upsert-by-key pattern, extracted from what used to be inline in
// app/api/blackjack/picks/route.ts: one row per key, matched against
// column A - append if the key's never been seen, otherwise overwrite
// that exact row range in place. Used for both BlackjackPicks (the live,
// approved picks) and BlackjackPickRequests (the pending-approval queue
// in front of it) - same shape, same upsert semantics, just a different
// sheet/range/key.
export async function upsertRowByKey(
  sheetName: string,
  columnRange: string, // e.g. "A:F" - must start at column A, since the key is always read from row[0]
  keyValue: number,
  rowValues: (string | number)[],
): Promise<void> {
  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetName}!${columnRange}`,
  });
  const rows = existing.data.values ?? [];
  const rowIndex = rows.findIndex((row, i) => i > 0 && Number(row[0]) === keyValue);

  const lastColumn = columnRange.split(":")[1];

  if (rowIndex === -1) {
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${sheetName}!${columnRange}`,
      valueInputOption: "RAW",
      requestBody: { values: [rowValues] },
    });
  } else {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetName}!A${rowIndex + 1}:${lastColumn}${rowIndex + 1}`,
      valueInputOption: "RAW",
      requestBody: { values: [rowValues] },
    });
  }
}

// Plain append-only log, unlike upsertRowByKey above - for data that's a
// running history, not a one-row-per-key snapshot (e.g. BlackjackSwapFees:
// every approved swap gets its own permanent row, never overwritten, since
// the Money page needs the full season's count, not just the latest one).
export async function appendRow(
  sheetName: string,
  columnRange: string,
  rowValues: (string | number)[],
): Promise<void> {
  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${sheetName}!${columnRange}`,
    valueInputOption: "RAW",
    requestBody: { values: [rowValues] },
  });
}
