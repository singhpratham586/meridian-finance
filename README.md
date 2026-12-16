# <img src="public/meridian.svg" width="38" alt=""> Meridian Finance

Turn a CSV or Excel ledger into an interactive financial dashboard. Explore revenue on a pixel globe, trace a chart back to individual entries, and see how a different date range changes the forecast. **Your spreadsheet stays in your browser.**

[Open Meridian](https://meridian-finance-umber.vercel.app/) · [Run the live pipeline](https://meridian-finance-umber.vercel.app/pipeline/) · [Download the sample CSV](https://meridian-finance-umber.vercel.app/sample-ledger.csv) · [Run locally](#run-locally)

## How a spreadsheet becomes a dashboard

[![Five connected stages. Read the file, map columns, filter rows, calculate with Python, and explore charts and reports. Select the diagram to run the live example.](src/pipeline/flow.svg)](https://meridian-finance-umber.vercel.app/pipeline/)

**[Open the interactive diagram](https://meridian-finance-umber.vercel.app/pipeline/)** and select **Play steps** to follow six fictional entries through the same import and calculation workers the dashboard uses. Select any stage to inspect its input or output. Switch between **All rows**, **London** and **Mumbai** to recalculate the figures.

| Selection | Months in 2025 | Revenue | Expenses | Net profit | Net margin |
| --- | --- | ---: | ---: | ---: | ---: |
| All rows | Jan–Jun | $900 | $300 | $600 | 66.7% |
| London | Jan–Mar | $360 | $150 | $210 | 58.3% |
| Mumbai | Apr–Jun | $540 | $150 | $390 | 72.2% |

The full sample earns $600 on $900 of revenue, so its margin is **66.7%**. Revenue rises by $20 each month, and the fitted trend projects **$220 for July**. Select either city and the forecast disappears. Each city has only three months of data, and the model needs six consecutive months.

The values come from [sample-ledger.csv](public/sample-ledger.csv). The [pipeline test](tests/pipeline.test.ts) reads that same file and checks the calculated results.

## Try your own data

1. Open [Upload data](https://meridian-finance-umber.vercel.app/#upload) and drop in a `.csv`, `.xlsx` or `.xls` file. You can also use the sample CSV above.
2. Select the worksheet and header row. Check the preview, date order, currency and column mappings. Review missing cells and invalid values before deciding whether to remove exact duplicate rows.
3. Select **Generate dashboard**. Set the date range and use **Filters** to narrow the selection. Click a chart mark or a globe marker to inspect its source rows.
4. Open **AI Copilot** and ask “Compare quarters”. For the sample, Q1 revenue is $360 and Q2 revenue is $540, a 50% increase. Open **Calculation details** to inspect the totals.

If you open the app without a file, it starts on the globe with one year selected from a separate three-year synthetic dataset. Choose **All** in the calendar to see its full history.

## Features

| View | What you can do |
| --- | --- |
| **Globe** | Drag or use the arrow keys to rotate. Scroll, pinch or use the zoom buttons. Select a location and choose **View rows**. Markers cover up to 35 places recognized by the [local place list](src/places.ts). The animated arcs are decorative. |
| **Dashboard** | Track revenue, expenses, profit, margins and cash flow when the mapped fields support them. Use **Customize** to choose KPIs, show or hide widgets, change their order and adjust widths. |
| **Data explorer** | Search and sort the selected records. Check the original entries behind a total or an unusual value. |
| **Analytics** | Compare budget with actual expenses, inspect distributions and follow changes in a waterfall chart. Available fields determine which heatmaps, scatterplots, statistics and outlier checks appear. |
| **Forecast** | Compare recorded figures with three projected periods. Inspect the expected, downside and upside values in the scenario table. |
| **AI Copilot** | Ask about expense drivers, trends, quarter comparisons or unusual transactions. Supported questions can return a chart, a table and a calculation explanation. |
| **Reports** | Import a second dataset to compare it under the same filters. Differences appear only for matching currencies. Export data as CSV or XLSX, a performance workbook, a text summary or a PowerPoint presentation. |
| **Settings** | Rename the current dashboard, change the theme, reset saved layouts or clear imported datasets. |

Use the download control on an individual dashboard chart to save a **PNG**. To save a **PDF**, use the print control on a dashboard or report and choose **Save as PDF** in your browser.

## What the numbers mean

- **Profit and margin.** Reported profit takes precedence. When deriving net profit, Meridian subtracts reported expenses from revenue. Check that expenses include all relevant costs. Margin uses total profit divided by total revenue. Ratios with a zero denominator are omitted.
- **Cash and balances.** Expense, cost of goods, operating expense, inflow and outflow columns use positive magnitudes. Check refund and reversal mappings. Receivables, payables and investments are summed, so repeated balance snapshots can overstate totals.
- **Timing.** KPI changes compare the last two adjacent calendar periods in the selection. A partial period can distort a comparison. Outlier screening needs at least eight observed values for a measure.
- **Forecasts.** For each eligible series, the engine fits a straight line to at least six consecutive periods ending at the latest dated period. Ranges use ±2 prediction standard errors. The model makes no seasonal adjustment. Treat these figures as estimates.

## File limits and privacy

- Each import uses one worksheet and one currency. Import another sheet separately to compare them. Confirm the default USD setting for unlabeled amounts. Meridian does no currency conversion and excludes conflicting currencies and ambiguous unlabeled rows in mixed-currency data.
- The reader accepts up to **10 MiB** per file, **50,000 data rows** per sheet, **100 columns** and **1 million cells** across the workbook. Excel formulas use saved results. Recalculate and save the workbook first if those values are stale.
- The app runs in one browser tab. It reads files without changing them. Refreshing or clearing the session discards uploaded records. Theme and widget preferences stay in local browser storage. Exported files remain on your device.
- Copilot matches questions to supported operations locally. An available on-device browser model can classify unmatched questions. It receives the question alone. Python computes the answers. No cloud AI key, user account or database is required.

## Run locally

Use Node.js 22.16 or later and npm. Running the tests also requires Python 3.10 or later. On Windows, [Start Meridian.cmd](Start%20Meridian.cmd) installs missing dependencies, builds a missing preview and opens the app on the loopback interface.

```sh
git clone https://github.com/singhpratham586/meridian-finance.git
cd meridian-finance
npm ci
npm run dev
```

Open the address printed by Vite for the dashboard. Append `/pipeline/` for the interactive walkthrough.

| Command | Purpose |
| --- | --- |
| `npm test` | Run importer, chart, Python and end-to-end pipeline tests. |
| `npm run build` | Type-check and build both pages in `dist/`. Run again after source edits. |
| `npm run preview` | Serve the compiled app and walkthrough locally. |

For static hosting, serve `dist/` at the domain root over HTTPS. Include `runtime/` for WebAssembly and the Python standard library. The app uses web workers, so opening the HTML directly from disk will not work.

## Code map

| Stage | Implementation |
| --- | --- |
| Read and map | [Spreadsheet worker](src/importer/import.worker.ts), [file validation](src/importer/workbook.ts), [schema detection](src/importer/schema.ts) and [normalization](src/importer/normalize.ts) |
| Filter | [Date ranges and dimensions](src/filters.ts) |
| Calculate | [Pyodide worker](src/engine.worker.ts), [Python financial engine](engine/finance.py) and [location totals](engine/atlas.py) |
| Explore | [Pixel globe](src/globe/), [chart selection](src/analytics/model.ts), [Copilot](src/Copilot.tsx) and [exports](src/exports.ts) |
| Walkthrough | [Interactive diagram](src/pipeline/) and [sample regression test](tests/pipeline.test.ts) |

Built with React, TypeScript, Vite, Pyodide, SheetJS, Apache ECharts and PptxGenJS. The globe uses Natural Earth coastlines from world-atlas with d3-geo and topojson-client. Icons come from Lucide. Fontsource supplies Space Grotesk, Inter and IBM Plex Mono.
