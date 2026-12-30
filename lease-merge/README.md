# Excel → original bilingual lease deed

Entry point: `/Bhachunda/lease-merge/index.html`. This is a separate application;
the existing consent form, database, calculator and older lease generator remain intact.

## Use

1. Select the XLSX workbook, keeping its numbered second row (including 8.1 and 13.1).
2. Select the Word lease file. Any draft with Word mail-merge fields works (`mail.js`). The exact original `LEASE DEED DRAFT_9620 for Bhachunda site 13-11-26.docx` is also still accepted and is checked by SHA-256.
   Optionally select the survey's rent and stamp duty schedule workbook. Its figures are then used for that survey; acreage, advance and folio pages must agree with the deed.
3. Choose worksheet and village/survey. Review all property fields and each farmer.
4. Add/remove farmers. Enter agreed rent shares (must total 100%; zero allowed).
5. Review actual payment recipients, gross, TDS, net, reference and bank. Shared merged payments appear once; recipients must be checked. A dash or blank TDS becomes zero only when gross and net agree.
6. Select full execution/effective dates. Excel's day-only dates are not guessed. Enter total advance and its English/Gujarati words.
7. Review source paragraphs. Edit static clauses, company/signatory text or witnesses if necessary. Corresponding English/Gujarati paragraphs must be edited separately. Dynamic owner/property fields and calculated tables use the form.
   **Check mail merge** lists every merge field and typed value in the Word file beside the Excel value.
8. Check details and download DOCX. Save edited drafts as local JSON to continue later.
9. PDF requires the authenticated converter below. No external conversion provider is used.

## Fidelity and deliberate changes

- The original DOCX is uploaded locally, not committed to this public repository.
- Source paragraph runs, fonts, styles, images, section/page settings, header, numbering and relationships are retained. Only mapped text, owner blocks, schedule cells and footer property fields change.
- Names as per Aadhaar are separate from revenue-record names in both languages.
- Owner identity blocks and final signature blocks repeat for each farmer. Payment rows repeat independently; rental recipient rows include only positive rent shares.
- Dates replace October literals. The malformed English effective-date fragment is replaced by the selected full date.
- Footer village cells contained inconsistent numeric markers; they now use property village EN/GU. Footer survey, khata, H.Are.Sqm and acreage repeat consistently.
- Chart's Area Sq. Mtr. cell is converted from valid H.Are.Sqm input; other H.Are.Sqm labels retain that format.
- Rate: ₹55,000/acre/year, compounded 5% every 3 years; final year is 11 months.
- Advance recovery uses the verified gross advance entered, beginning in year one. Imported payments are never replaced by a presumed two-year amount.
- Stamp duty follows the client's schedule workbook: average = total / 29.94; stamp = average × 4.2% + 300, or 28,300 when that is not above 28,000; registration = average × 2 × 1% + 100 + pages × 20; both rounded upward to ₹10. This is not independent legal verification.
- Area is written 1.53.42 in English and ૧-૫૩-૪૨ in Gujarati. The letters પ and ર typed in place of the digits ૫ and ૨ are corrected in number fields.
- Clauses are not legally rewritten. Source inconsistencies (including renewal wording and English/Gujarati party references) remain available for explicit editing and review.
- Adding farmers or longer addresses necessarily changes pagination. LibreOffice pagination may differ from Microsoft Word. Install the original fonts and check a converted sample before relying on page counts. Folio page count is a user input, not automatically inferred.

## Implementation

`core.js` parses XLSX cached values with JSZip and DOMParser; it does not execute formulas.
Explicit merged cells carry their source reference, preventing a shared gross payment
from being duplicated for every co-owner. Group key is property village + survey,
not the execution venue. Numbered column IDs disambiguate repeated headings.
Numeric decimals are normalized to Excel's 15 significant-digit precision. Text
identifiers retain leading zeroes; numeric identifiers whose zeroes were already lost
in Excel cannot be recovered. No general blank-row forward fill is used.

`template-map.json` stores reviewed source paragraph offsets and keys; it contains
no personal document text. `mergeDocx` uses DOM text nodes, not string interpolation,
so XML special characters cannot inject markup. Replacements work across split runs.
All other archive parts remain byte-identical except the property footer XML.

Edits are held in memory; there is no analytics, localStorage, third-party CDN or
automatic upload. Saved JSON includes personal data and should remain private.
The PDF access token is typed into the page and retained in memory only.

## PDF server deployment

Requires a Linux VPS/container host or a hosting plan that permits LibreOffice.
Shared cPanel support must be confirmed with the host; Docker cannot be assumed.

1. Copy `server/` to your VPS, install Docker/Compose, and create a private `.env`
   beside `compose.yaml` with `PDF_ACCESS_TOKEN=<random secret at least 32 characters>`.
   Generate it using `openssl rand -hex 32`; do not commit `.env`.
2. Run `docker compose up -d --build` from `server/`.
3. Put your existing HTTPS reverse proxy in front of `127.0.0.1:8080` on a chosen
   subdomain. Set body limit 20 MB and upstream timeout at least 100 seconds.
4. Point DNS to the server and install a valid TLS certificate.
5. Confirm `/health`, then enter `https://YOUR-SUBDOMAIN/convert` and the secret in
   the app. The CORS allowlist is `https://nakulkpadi.github.io`; update the environment
   only when the app origin changes.
6. Install properly licensed original fonts (the draft uses Shruti and Calibri,
   among others) in the container if needed for matching Word layout. Bundled Noto
   Gujarati and metric-compatible fonts are fallbacks, not exact-font guarantees.

The service enforces bearer authentication, exact origin checks, request/archive
limits, two conversion slots, 90-second timeout and per-request cleanup. Container
runs without root, with dropped capabilities, read-only root and bounded tmpfs.
Do not expose its plain HTTP port publicly. No documents are logged or retained.

## Tests

Install `jsdom@26` in a development-only directory. Set NODE_PATH to that directory's
node_modules. Supply private input file paths; never commit those input files or
rendered fixtures:

```sh
node tests/engine.cjs /private/workbook.xlsx /private/original.docx /tmp/test-lease.docx
node tests/ui.cjs /private/workbook.xlsx
python -m unittest discover -s tests -p 'test_*.py'
```

The tests cover all three provided worksheets, merged co-owner/payment handling,
validation, a three-owner DOCX, date and footer replacement, exact month divisor,
ZIP-part preservation, UI add/remove flows and PDF input validation.

The mail-merge tests use the current Master Sheet and are independent, so run them together:

```sh
node tests/mail.cjs data /private/master.xlsx /private/schedule.xlsx
node tests/mail.cjs merge /private/master.xlsx /private/mail-merge.docx 457 /private/out.docx
node tests/mail.cjs two /private/master.xlsx /private/mail-merge.docx 457
node tests/mail-ui.cjs /private/master.xlsx /private/mail-merge.docx /private/schedule.xlsx
```

`mail.js` finds text by its wording and refuses a draft when a required line is missing.
For new versions of the original fixed draft, review and regenerate the map deliberately; do not
relax the source hash guard or use global numeric search/replace.
