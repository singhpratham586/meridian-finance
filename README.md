# Meridian

Meridian builds interactive financial dashboards from CSV, XLSX and XLS ledgers. React and TypeScript render the interface. A web worker runs the financial engine in CPython through Pyodide. A separate worker reads spreadsheets. The browser receives the Python runtime and all assets from the app origin.

## Open the app

On Windows, double-click **Start Meridian.cmd** in this directory. The launcher needs Node.js and npm. On first use from a source-only checkout it installs locked dependencies and builds the app. It listens on the local loopback interface. Close the terminal to stop the preview.

For development, use Node.js 22.16 or later. The test suite also needs Python 3.10 or later. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Use `npm test` for the importer, chart rendering, financial engine and full CSV-to-Python integration tests. Use `npm run build` after source edits. Run `npm run preview` to serve the compiled files. Static hosts should serve `dist/` at the root URL, including `runtime/` with WebAssembly support. Opening the HTML directly from disk will prevent worker loading.

## Explore a dataset

1. The globe starts with the **Demo data** badge and twelve months from a repeatable, synthetic three-year ledger. Use the calendar to expand the period.
2. Drag or use the arrow keys to rotate the globe. Scroll, pinch or use the zoom controls. Select a marker and open **View rows** to inspect its entries. The arcs are decorative links between locations. They do not encode actual transactions. City and region recognition uses the finite local gazetteer in `src/places.ts`. Up to 35 recognized places are displayed.
3. **Upload data** previews the workbook without modifying it. Select a sheet, review column mappings, currency, date order and duplicates, then generate the dashboard. For comparisons, import additional sheets or files and choose the other dataset in **Reports**.
4. Use the dataset menu and period controls to set the current selection. Click data marks to inspect source rows. Under **Customize**, show, move or resize widgets and choose metrics. The chart controls change the measure or visualization and save PNG files.
5. Ask **AI Copilot** questions such as “Compare quarters”, “Forecast revenue” or “Identify unusual transactions”. It can show matched calculations and tables. Use the visible filters to scope questions to particular categories and locations.
6. **Reports** exports the filtered rows, a performance workbook, an executive presentation and text findings. Print from a dashboard to save the visible widgets as a PDF using the browser print dialog.

## Calculation conventions

- Each import selects one sheet and currency. Confirm the suggested USD unit for unlabeled amounts. Mixed currencies are separated, with no exchange-rate conversion. The file limits are 10 MB, 50,000 data rows per sheet, 100 columns and one million cells across the workbook.
- Expenses and cost fields use positive magnitudes. Map refunds or signed movements carefully. An explicitly mapped profit takes precedence over derivation. When both revenue and expenses are available, derived net profit assumes expenses cover all costs. Rates use aggregate numerators and denominators. Undefined ratios are omitted.
- Confirm mappings for balance snapshots before aggregating. Receivable, payable and investment amounts are summed as entries. A series of balances from successive dates can overstate totals.
- Trends use chronological observations. Percentage changes compare adjacent periods in the selection. Forecasts require at least six consecutive periods. The model projects a least-squares line with uncertainty bands based on residual variation. These are estimates. Statistical flags and correlations are prompts for review.
- The question engine uses local intent matching. When the browser has an available on-device LanguageModel API, unrecognized questions can be routed to a fixed list of analytical operations. This optional step sees only the question. Python supplies the answers. A hosted general-purpose LLM is not configured.

## Privacy and scope

Imported rows, session names and the current chat are held in memory. Refreshing the app or clearing the session discards imported records. Theme and widget preferences use local storage. Avoid using a shared browser profile for private sessions. Exported files remain wherever you save them.

This is a single-user browser app. It has no remote ledger store, team permissions, or server-side user accounts. Private site access is managed by the host. The demo is fictional. Calculations depend on the supplied records and mapping choices.

## Credits

The globe uses Natural Earth coastline data from world-atlas, projected with d3-geo and topojson-client. Charts use Apache ECharts. Spreadsheet parsing uses SheetJS, slides use PptxGenJS, and icons use Lucide. Space Grotesk, Inter and IBM Plex Mono are bundled through Fontsource.
