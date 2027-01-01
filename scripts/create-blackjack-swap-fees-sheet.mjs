// One-time setup script: creates the BlackjackSwapFees tab (a permanent,
// append-only log of every approved swap - one row per player swapped,
// used by the Money page to top up the Blackjack pot) if it doesn't
// already exist, with its header row. Safe to re-run. Run with:
//   node --env-file=.env.local scripts/create-blackjack-swap-fees-sheet.mjs

import { google } from "googleapis";

const SHEET_NAME = "BlackjackSwapFees";
const HEADER_ROW = ["entry_id", "player_out_id", "player_in_id", "approved_at"];

const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
const refreshToken = process.env.GOOGLE_OAUTH_REFRESH_TOKEN;
const spreadsheetId = process.env.SHEETS_SPREADSHEET_ID;

if (!clientId || !clientSecret || !refreshToken || !spreadsheetId) {
  console.error(
    "Missing one of GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET / GOOGLE_OAUTH_REFRESH_TOKEN / SHEETS_SPREADSHEET_ID in .env.local",
  );
  process.exit(1);
}

const auth = new google.auth.OAuth2(clientId, clientSecret);
auth.setCredentials({ refresh_token: refreshToken });
const sheets = google.sheets({ version: "v4", auth });

const spreadsheet = await sheets.spreadsheets.get({ spreadsheetId });
const alreadyExists = spreadsheet.data.sheets?.some(
  (s) => s.properties?.title === SHEET_NAME,
);

if (alreadyExists) {
  console.log(`"${SHEET_NAME}" already exists - nothing to do.`);
  process.exit(0);
}

await sheets.spreadsheets.batchUpdate({
  spreadsheetId,
  requestBody: {
    requests: [{ addSheet: { properties: { title: SHEET_NAME } } }],
  },
});

await sheets.spreadsheets.values.update({
  spreadsheetId,
  range: `${SHEET_NAME}!A1:D1`,
  valueInputOption: "RAW",
  requestBody: { values: [HEADER_ROW] },
});

console.log(`Created "${SHEET_NAME}" with its header row.`);
