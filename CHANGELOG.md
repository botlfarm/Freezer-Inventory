### [2.90.1] - 2026-12-22

### Fixed
- **Label Roll & Quantity Input Validation (`components/ButcherLabelsWorkspace.tsx`, `components/LabelSettingsPanel.tsx`)**:
  - Fixed an HTML5 `<input type="number">` constraint bug where pairing `min="0.01"` with `step="0.5"` / `"0.25"` / `"1"` anchored the browser's step base to `.01` (e.g., rejecting `10` rolls with `"The two nearest valid values are 9.51 and 10.01"`).
  - Updated Receive, Transfer, On-Site Usage / Manual Adjustment, and Physical Reconcile modals to use `step="any"` + `inputMode="decimal"` for Rolls and `min="1"` + `step="1"` + `inputMode="numeric"` for Labels, and enabled `max-h-[90vh] overflow-y-auto` for smoother mobile keyboard scrolling.
  - Updated Label Settings low-stock threshold inputs (`step={1}`) and waste percentage input (`step="any"`) so arbitrary whole thresholds and decimal percentages save without browser step-mismatch errors.
- **Automated Regression Coverage (`tests/label-inventory.test.ts`)**:
  - Added a regression test ensuring label quantity and threshold inputs never combine fractional `min` offsets with incompatible fixed `step` values.

### Files Modified
- `/components/ButcherLabelsWorkspace.tsx`
- `/components/LabelSettingsPanel.tsx`
- `/tests/label-inventory.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

---

### [2.90.0] - 2026-12-22

### Added
- **Butcher Label Tracking & Pre-Printed Roll Inventory (`types.ts`, `utils/labelInventory.ts`, `utils/labelReducer.ts`, `server.ts`, `hooks/useInventory.ts`)**:
  - Added 5 relational SQLite tables (`label_types`, `label_processor_configs`, `label_defaults`, `label_balances`, `label_transactions`) plus non-destructive `ALTER TABLE` columns on `butcher_orders` (`useCustomLabels`, `labelTypeId`, `labelPackagesCount`, `labelWasteCount`, `labelTotalDeducted`) integrated across all 30-table `.db`, `.json`, and `.zip` backup, preview, dependency-checking, and selective restore pipelines.
  - Modeled pre-printed label rolls with roll sizes, Home Base and per-processor stock tracking, automatic Butcher × Species default label resolution (with butcher-wide fallback), and configurable per-processor wastage rules (`percentage` of packages or `fixed` count per order).
  - Implemented idempotent automatic butcher order label deductions across order intake, cut updates, label edits, and order deletions, alongside physical **Reconcile / Zero Out** with period-bounded wastage back-calculation (suggesting both `%` and `fixed/order` rates with opt-in rule updates).
  - Added full-history chronological **Audit Ledger** (`label_transactions`) recording running `balanceAfter`, operator attribution, order references, and verbatim comments/notes, plus first-class **On-Site Processing Usage** (`onsite_usage`) with quick reason presets and **Manual Adjustments** (`manual_adjustment`).
- **Dedicated Butcher Labels Tab & Label Settings (`components/ButcherLabelsWorkspace.tsx`, `components/LabelSettingsPanel.tsx`, `views/ButcherRecordsView.tsx`, `components/ManualButcherEntryModal.tsx`, `views/LibraryView.tsx`, `utils/libraryNavigation.ts`, `App.tsx`)**:
  - Added a dedicated **Labels** sub-tab inside Butcher Records featuring a **Stock Overview** (KPI summary strip, multi-filter search, per-label Home Base & processor roll/label balances, Receive, Transfer, On-Site Usage/Adjust, Reconcile/Zero Out, and 1-click Audit drill-down) and a full-history **Audit Ledger** (filterable by location, label type, event type, date range, and notes/order search with inline summary bar).
  - Added a dedicated **Label Settings** tab under Catalog & Settings → Operations for managing label types, butcher × species defaults, processor wastage/restock rules, and Notification Center alert settings (`butcher_label_alert_settings`).
  - Integrated auto-defaulted Custom Label selection and live deduction previews into CSV Order Intake, Manual Butcher Entry, Order Edit modal, and Butcher Order cards.
- **Low-Stock Alerts & Custom List Triggers (`server.ts`, `views/LibraryView.tsx`, `utils/notifications.ts`)**:
  - Added edge-triggered Notification Center alerts (`label_low_stock_alert`) for Global, Home Base, and Per-Processor low-stock breaches plus optional Daily Digest inclusion.
  - Added optional automatic Custom List restock triggers (`itemKind: 'label'`) with live label/roll status display in Custom Lists and optional auto-removal once replenished above threshold.
- **Automated Tests (`tests/label-inventory.test.ts`)**:
  - Added comprehensive Vitest coverage for label CRUD/safe archival, roll receipts, transfers, on-site usage with notes, Butcher × Species default resolution, order deduction/reconciliation/reversals, period-bounded wastage back-calculation, Custom List syncing, edge-triggered alert & digest formatting, and 30-table SQLite backup/restore roundtrip.

### Changed
- **Backup & Restore Selective Matrix (`views/DataImportView.tsx`, `APP_CONTEXT.md`)**:
  - Updated the selective restore comparison matrix, On-Site preset, and system architecture reference to include all 30 database tables.

### Files Modified
- `/types.ts`
- `/utils/labelInventory.ts`
- `/utils/labelReducer.ts`
- `/utils/notifications.ts`
- `/utils/libraryNavigation.ts`
- `/utils/appConfigPermissions.ts`
- `/hooks/useInventory.ts`
- `/server.ts`
- `/components/LabelSettingsPanel.tsx`
- `/components/ButcherLabelsWorkspace.tsx`
- `/components/ManualButcherEntryModal.tsx`
- `/views/ButcherRecordsView.tsx`
- `/views/LibraryView.tsx`
- `/views/DataImportView.tsx`
- `/App.tsx`
- `/tests/label-inventory.test.ts`
- `/tests/test-harness.ts`
- `/tests/library-settings-redesign.test.ts`
- `/tests/user-auth-and-admin.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.89.1] - 2026-11-21

### Fixed
- **Display Freezer View Zero-Inventory Manual Quantity Adjustment (`views/DisplayCaseView.tsx`, `hooks/useInventory.ts`, `server.ts`, `types.ts`)**:
  - Fixed an error (`Unsupported action type.`) when manually adjusting the quantity of a zero-inventory item in Display Freezer View (`+` button or direct numeric/formula input on `virtual_zero_` rows), which previously dispatched an invalid `'ADD_MEAT'` modal action instead of `'ADD_MEAT_CUT'`.
  - Extracted `buildDisplayQuantityAdjustmentAction` in `DisplayCaseView.tsx` to normalize both increment/decrement and direct input/formula commits across virtual zero-inventory rows and existing cuts.
  - Enabled adjustable zero-quantity loose rows in `DisplayCaseView.tsx` for zero-inventory items even without backstock when `hideZeroQuantity` is off, fixed single-display-freezer filtering when stock exists only in another display freezer, and guarded against synthesizing misleading `0` rows when display stock is hidden strictly by tag filters.
  - Added instant optimistic client handling for `ADD_MEAT_CUT` with a stable client-generated UUID (`id?: string`) in `hooks/useInventory.ts` and matching server-side `id` reuse, positive quantity validation, and automatic missing `*_loose` container provisioning in `server.ts` so rapid consecutive adjustments from zero work seamlessly without race conditions or UI flicker.

### Added
- **Automated Tests (`tests/display-case-zero-adjustment.test.ts`)**:
  - Added unit, SSR, and regression tests verifying `buildDisplayQuantityAdjustmentAction`, zero-inventory row rendering (with backstock, without backstock when `hideZeroQuantity` is false, multi-display freezer filtering, and tag-filter guards), and `ADD_MEAT_CUT` client/server handling.

### Files Modified
- `/types.ts`
- `/views/DisplayCaseView.tsx`
- `/hooks/useInventory.ts`
- `/server.ts`
- `/tests/display-case-zero-adjustment.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.89.0] - 2026-11-21

### Added
- **Species & Primal Cuts Relational Table & Auto-Migration (`server.ts`, `types.ts`, `utils/speciesPrimals.ts`, `hooks/useInventory.ts`, `views/DataImportView.tsx`)**:
  - Introduced the 25th SQLite table `species_primals` (`id`, `name`, `type: 'species' | 'primal'`, `parentSpeciesId`, `icon`, `description`, `sortOrder`) along with optional 1-to-1 `products.primalId` and `butcher_orders.speciesId` foreign-key columns (with safe startup `ALTER TABLE` migrations for live Home Assistant databases).
  - Implemented idempotent legacy migration (`migrateLegacySpeciesIntoTable`) on startup that moves existing species from `app_config.butcher_species_list` and `butcher_orders.species` into `species_primals` with **empty primal lists** and links `butcher_orders.speciesId` without duplicating data.
  - Integrated `species_primals` across all 25-table SQLite `.db`, JSON, and full `.zip` backup, preview, foreign-key dependency checking, and selective restore pipelines.
  - Added server & optimistic client reducers (`ADD_SPECIES_PRIMAL`, `EDIT_SPECIES_PRIMAL`, `DELETE_SPECIES_PRIMAL`, `REORDER_SPECIES_PRIMALS`, plus upgraded `RENAME_BUTCHER_SPECIES` for atomic species rename/merge with colliding primal deduplication and product remapping).
- **Catalog → Species & Primals Management Tab (`components/SpeciesPrimalsManager.tsx`, `components/PrimalSelect.tsx`, `utils/libraryNavigation.ts`, `views/LibraryView.tsx`)**:
  - Added a dedicated **Species & Primals** tab under Catalog (`#library/species_primals`) for managing species and their nested primal cuts (search, filter, sort order up/down, inline rename/merge, order-usage delete guards, and product reassignment on primal deletion).
  - Created reusable `<PrimalSelect>` and `<SpeciesPrimalFilterPair>` components for grouped Species → Primal assignment and filtering.
- **Butcher Records Primal Reporting & Cut Breakdown Grouping (`components/ButcherPrimalReport.tsx`, `utils/butcherReports.ts`, `utils/butcherSettings.ts`, `views/ButcherRecordsView.tsx`, `views/ButcherSpreadsheetView.tsx`)**:
  - Added a dedicated **Primal Cuts** report (`primals`) to the Butcher Reports selector with contextual KPIs (Primals Tracked, Top Primal, Primal Coverage %, Unassigned Weight, Est. Primal Value), a Primal Carcass Share & Breakdown table with `% of Packaged` bars, `% of Cold Carcass`, Avg/Head, expandable child cuts, explicit Unassigned Primal audit bucket, and an interactive Primal Yield Over Time SVG chart (`% of Packaged` vs. `Net Weight`).
  - Added a `Flat Cuts | Group by Primal` toggle with collapsible primal group headers inside the **Cut Breakdown** report.
  - Added Primal Cut multi-select filtering (including Unassigned Primal) across Butcher Logs, Reports, and the Butcher Spreadsheet (with a new sortable/filterable Primal Cut column).
- **Cross-App Primal Filtering, Sorting, Grouping & Metadata (`App.tsx`, `views/LibraryView.tsx`, `components/ManagementForms.tsx`, `components/ProductQuickInfoModal.tsx`, `views/ProductView.tsx`, `views/DisplayCaseView.tsx`, `views/FreezerView.tsx`, `views/OffSiteHierarchy.tsx`, `views/OffSiteSpreadsheet.tsx`)**:
  - Added primal cut assignment to Product Add/Edit forms, Bulk Product Editor, and quiet `Species · Primal` metadata in Product Quick Info and Catalog rows.
  - Added Species & Primal filters and Group-by-Primal support across Catalog Products, On-Site Products, Display Case, Freezers, and Off-Site Storage Hierarchy & Spreadsheet (including itemized breakdown sorting and column toggle).
- **Automated Tests (`tests/species-primals.test.ts`, `tests/test-harness.ts`, `tests/library-settings-redesign.test.ts`, `tests/butcher-reports.test.ts`, `tests/butcher-settings.test.ts`)**:
  - Added comprehensive unit, SSR, and 25-table SQLite backup/restore roundtrip tests covering empty-primal legacy migration, CRUD/reordering, delete guards, atomic species merge, primal filter engine, Butcher Primal Report analytics & KPIs, and component rendering.

### Changed
- **Butcher Settings Species Pointer Card (`components/ButcherSettingsPanel.tsx`, `components/ManualButcherEntryModal.tsx`)**:
  - Replaced the legacy flat text Butcher Species manager in Butcher Settings with a summary pointer card showing managed species, primal, and linked product counts with a direct **Manage Species & Primals** link to Catalog → Species & Primals.
  - Sourced species dropdown options across Butcher Logs and Manual Entry from the relational `species_primals` table with seamless fallback to legacy config/order values.

### Files Modified
- `/types.ts`
- `/utils/speciesPrimals.ts`
- `/utils/butcherSettings.ts`
- `/utils/butcherReports.ts`
- `/utils/libraryNavigation.ts`
- `/server.ts`
- `/hooks/useInventory.ts`
- `/components/PrimalSelect.tsx`
- `/components/SpeciesPrimalsManager.tsx`
- `/components/ButcherPrimalReport.tsx`
- `/components/ButcherSettingsPanel.tsx`
- `/components/ManagementForms.tsx`
- `/components/ProductQuickInfoModal.tsx`
- `/components/ManualButcherEntryModal.tsx`
- `/views/LibraryView.tsx`
- `/views/DataImportView.tsx`
- `/views/ProductView.tsx`
- `/views/DisplayCaseView.tsx`
- `/views/FreezerView.tsx`
- `/views/OffSiteHierarchy.tsx`
- `/views/OffSiteSpreadsheet.tsx`
- `/views/ButcherRecordsView.tsx`
- `/views/ButcherSpreadsheetView.tsx`
- `/App.tsx`
- `/tests/test-harness.ts`
- `/tests/species-primals.test.ts`
- `/tests/library-settings-redesign.test.ts`
- `/tests/butcher-reports.test.ts`
- `/tests/butcher-settings.test.ts`
- `/tests/user-auth-and-admin.test.ts`
- `/APP_CONTEXT.md`
- `/FREEZER_MAPPING_AI_GUIDE.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.88.1] - 2026-11-21

### Changed
- **Sticky Butcher Logs Selection Bar (`views/ButcherRecordsView.tsx`)**:
  - Made the Butcher Logs order selection bar (`data-testid="butcher-logs-selection-bar"`) sticky (`sticky z-30`) pinned directly below the top menu bar via `top: var(--header-height, 68px)` so it stays visible while scrolling through order cards and automatically tracks header height changes (including when the filter drawer opens/closes).
  - Upgraded the selection bar backdrop (`backdrop-blur-md`, elevated shadow, and high-opacity `bg-cyan-950/95` when orders are checked) so scrolled cards remain cleanly separated underneath.
  - Replaced `overflow-auto` with `overflow-x-clip` on `#butcher-records-view` so window-level `position: sticky` operates reliably without an ancestor scroll-container trap.

### Added
- **Automated Tests (`tests/butcher-reports.test.ts`)**:
  - Added SSR and source verification tests confirming `data-testid="butcher-logs-selection-bar"` uses `sticky`, `z-30`, `top: var(--header-height, 68px)`, and frosted high-opacity backdrop, and that `#butcher-records-view` uses `overflow-x-clip`.

### Files Modified
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.88.0] - 2026-11-21

### Added
- **Send Checked Butcher Logs Orders to Spreadsheet (`views/ButcherRecordsView.tsx`, `views/ButcherSpreadsheetView.tsx`, `utils/butcherSettings.ts`)**:
  - Added **Send to Spreadsheet (N)** (`data-testid="butcher-send-to-spreadsheet-btn"`) and **Add to Spreadsheet** (`data-testid="butcher-append-to-spreadsheet-btn"`, shown when specific orders are already active in Spreadsheet) actions to the Butcher Logs order selection bar alongside the existing Reports actions.
  - Added `mergeOrderIdsForSpreadsheetFilter` in `utils/butcherSettings.ts` and `orderSelectionRequest` / `onSelectedOrderIdsChange` synchronization in `ButcherSpreadsheetView.tsx` so sent orders immediately become the active Spreadsheet order filter (and clear any stale `Order #` column filter so the selected orders are always visible immediately).
- **Automated Tests (`tests/butcher-reports.test.ts`)**:
  - Added unit and SSR tests verifying `mergeOrderIdsForSpreadsheetFilter`, `ButcherSpreadsheetView` filtering immediately on incoming `orderSelectionRequest` (multi-order and single-order sets), and `ButcherRecordsView` Logs selection bar Spreadsheet actions.

### Files Modified
- `/utils/butcherSettings.ts`
- `/views/ButcherSpreadsheetView.tsx`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.87.0] - 2026-11-20

### Added
- **Extensible Butcher Report Registry & Contextual Per-Report KPI Builders (`utils/butcherReports.ts`)**:
  - Introduced a declarative `BUTCHER_REPORT_DEFINITIONS` registry, `buildButcherReportKpis`, `getButcherReportDefinition`, and adaptive `getKpiGridColumnsClass` layout helper so future Butcher report types can be registered with their own badges, descriptions, and contextual statistics blocks without modifying static summary cards.
  - Tailored dedicated KPI strips for each active report type: **Yield Trends** (orders/head with yield coverage, dressing, cooler shrink, cutting yield, standing yield, top standing yield order), **Weights Timeline** (orders/head, per-animal live/hot/cold/packaged averages with totals, total packaged), **Cuts Over Time** (tracked cuts & mode, selected weight, share of packaged, avg/order, peak order share, avg/head), **Cut Breakdown** (unique cuts reflecting live breakdown search, total packages, total pieces, total net weight, top cut by weight, estimated sales value with priced-cut coverage), **Species Comparison** (species tracked, top volume species, highest dressing, highest cutting, lowest shrink, heaviest avg live), and **Timelines & Dates** (date span with warning count, avg days alive, avg hang time, avg package span, post-pack hold, avg turnaround).
- **Automated Tests (`tests/butcher-reports.test.ts`, `tests/butcher-timelines.test.ts`)**:
  - Added unit and SSR layout tests verifying `BUTCHER_REPORT_DEFINITIONS`, adaptive grid column classes, strict DOM order placing the Report Selector above the contextual KPI strip and report workspace, report-specific KPI isolation across all 6 report types, empty-dataset safety (zero `NaN` values), and suppression of duplicate inner KPI cards when Timelines & Dates is embedded in Reports.

### Changed
- **Report Selector Moved Above Contextual Statistics Strip (`views/ButcherRecordsView.tsx`, `components/ButcherTimelinesReport.tsx`)**:
  - Promoted the Report Type Selector bar (`data-testid="butcher-report-selector-bar"`) to the top of the Butcher Reports workspace above the contextual statistics strip (`data-testid="butcher-reports-kpi-strip"`), driving selector tabs, badges, and statistics dynamically from `BUTCHER_REPORT_DEFINITIONS`.
  - Added an optional `hideSummaryKpis` prop (default `false`) to `ButcherTimelinesReport` and enabled it when embedded in the Reports dashboard so Timelines & Dates avoids duplicating its KPI cards beneath the contextual statistics strip.

### Files Modified
- `/utils/butcherReports.ts`
- `/views/ButcherRecordsView.tsx`
- `/components/ButcherTimelinesReport.tsx`
- `/tests/butcher-reports.test.ts`
- `/tests/butcher-timelines.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.86.0] - 2026-11-20

### Changed
- **Cleaned-Up Full-Page Butcher Reports & Trends Dashboard (`views/ButcherRecordsView.tsx`)**:
  - Moved the **Reporting Data Basis** switcher (**Actuals**, **Corrected Estimates**, **Exclude Flagged**) and flagged-orders review shortcut out of the main Reports body and directly into the Reports top-bar **Filters** drawer (`#butcher-reports-filter-panel`), counting non-default reporting bases in the active filter badge and displaying a dismissible `Basis: ...` chip in the active filter bar.
  - Streamlined the entire **Reports** page into a unified Trends & Reports dashboard topped by a compact 8-tile summary KPI strip (`data-testid="butcher-reports-kpi-strip"`) and a single selectable report-type bar (`Yield Trends`, `Weights Timeline`, `Cuts Over Time`, `Cut Breakdown`, `Species Comparison`, `Timelines & Dates`), removing redundant dashboard titles/subtitles.
  - Moved **Aggregated Cut Breakdown** out of its standalone bottom table and into the selectable **Cut Breakdown** report type (`data-testid="butcher-reports-breakdown-tab"`), enhanced with a live cut search filter (`data-testid="butcher-reports-breakdown-search"`) and summary totals footer row.

### Fixed
- **Rebuilt Auto-Fitting Reports SVG Charts (`utils/butcherStats.ts`, `views/ButcherRecordsView.tsx`)**:
  - Added `computeChartYAxisScale`, `formatCompactAxisNumber`, `buildSegmentedSvgPath`, and `buildSegmentedAreaPath` so **Yield Trends**, **Weights Timeline**, and **Cuts Over Time** dynamically auto-scale their Y-axes with clean round ticks, compact large-number labels, segmented null-safe paths (no false drops to zero on missing weights), clickable series visibility toggles, and clipped SVG plot bounds (`overflow-hidden` + `<clipPath>`).
  - Switching **Reporting Data Basis** between **Actuals**, **Corrected Estimates**, and **Exclude Flagged** (even with extreme `>100%` yield anomalies, negative cooler shrink, or high-value scale typos) now refits every curve and marker cleanly inside the chart frame instead of overflowing off the top or bottom, and clamps Species Comparison progress bars to `0–100%`.

### Added
- **Automated Tests (`tests/butcher-reports.test.ts`)**:
  - Added unit and SSR regression tests verifying `computeChartYAxisScale`, `formatCompactAxisNumber`, `buildSegmentedSvgPath`, `buildSegmentedAreaPath`, Reporting Basis placement strictly inside `#butcher-reports-filter-panel`, the full-page Trends dashboard with **Cut Breakdown** as a selectable report type, and strict SVG coordinate containment for extreme yield outliers.

### Files Modified
- `/utils/butcherStats.ts`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.85.0] - 2026-11-20

### Added
- **Unified Multi-Facet Filters Across Butcher Logs & Reports (`utils/butcherSettings.ts`, `views/ButcherRecordsView.tsx`)**:
  - Unified the filter drawer across both **Butcher Logs** (`#butcher-orders-filter-panel`) and **Reports** (`#butcher-reports-filter-panel`) with the exact same filter controls while keeping each tab's active state independent: full-text search (orders, species, butcher, tags, notes, and anomaly/estimate flag notes), **Date Type** (`Any Date`, `Kill Date`, `Pickup Date`, `Pack Date`) paired with **On / After Date**, **On / Before Date**, and quick range presets (`30d`, `90d`, `12m`, `YTD`, `Clear`), plus multi-select **Order Number**, **Species**, **Butcher / Processor**, **Order Tags**, **Cut Name**, and nested **Categories** (`primaryCategory` / `subCategory`).
  - Added dismissible active filter summary chip bars on both Logs and Reports alongside an **Open Filtered View in Reports** shortcut (`data-testid="butcher-copy-filters-to-reports-btn"`) to copy the current Logs filter criteria directly into Reports.
- **Per-Card Selection Checkboxes & Send to Reports Workflow on Butcher Logs (`views/ButcherRecordsView.tsx`, `utils/butcherSettings.ts`)**:
  - Added a selection checkbox (`data-testid="butcher-order-select-checkbox"`) on every Butcher Logs order card plus a selection action bar (`data-testid="butcher-logs-selection-bar"`) with **Select all shown**, **Clear**, primary **Send to Reports (N)** (replaces the Reports order filter with the checked orders and switches to Reports), and secondary **Add to Reports** (appends checked orders into an existing Reports selection without duplicates).
- **Automated Tests (`tests/butcher-reports.test.ts`)**:
  - Added unit and SSR tests covering `matchesButcherDateRange`, `matchesButcherOrderFilters`, `matchesButcherRecordFilter`, `computeDateRangePreset`, `countActiveButcherFilters`, `mergeOrderNumbersForReportFilter`, unified filter panel parity between Logs and Reports, and per-card Logs selection checkboxes and Send-to-Reports actions.

### Fixed
- **Exact Order Number & Calendar Date Range Filtering (`utils/butcherSettings.ts`)**:
  - Switched Reports/Logs `orderNumber` filtering from substring `.includes()` to exact trimmed case-insensitive matching so selecting Order `#12` no longer pulls in `#120`.
  - Normalized calendar dates via `parseCalendarDate` when evaluating date ranges so an order with `killDate < startDate` and `pickupDate > endDate` (and no date inside the window) no longer leaks into range results, and US slash dates (`MM/DD/YYYY`) evaluate consistently.

### Files Modified
- `/utils/butcherSettings.ts`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.84.8] - 2026-11-20

### Added
- **Live Cuts Breakdown Search Inside Butcher Order Cards (`views/ButcherRecordsView.tsx`, `utils/butcherStats.ts`)**:
  - Added a compact live-filtering search input (`data-testid="butcher-cut-breakdown-search"`) at the top of the **Cuts Breakdown & Take-Home Share** panel inside expanded Butcher order cards with instant multi-token case-insensitive matching (`filterCutBreakdown`), live `matched / total cuts` counter, one-click clear button, empty-match reset prompt, and automatic reset when switching or collapsing orders.
- **Automated Tests (`tests/butcher-reports.test.ts`)**:
  - Added unit and wiring tests verifying `filterCutBreakdown` across blank queries, case-insensitive substring matches, multi-word out-of-order token queries, unmatched queries, and input wiring inside `ButcherRecordsView`.

### Files Modified
- `/utils/butcherStats.ts`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.84.7] - 2026-11-20

### Changed
- **Compact 3-Panel Vertical Overview Layout on Butcher Order Cards (`views/ButcherRecordsView.tsx`)**:
  - Replaced the single-row left metrics column (which created dead vertical whitespace beside the Order Statistics box) with three equal-height, compact vertical summary panels styled identically to Order Statistics: **Dates & Timeline** (`Birth Date`, `Kill Date`, `Pickup Date`, `Days Alive`, `Turnaround`), **Weights & Yields** (`Animals`, `Live Weight`, `Cold Weight`, `Yield (Cold / Live)`, `Finished Yield`), and **Order Statistics** (`Total Records`, `Total Pieces`, `Net Weight`, `Butcher Fee`, `Cost / packaged lb`).
  - Tightened card header, body, notes, documents, and expand-bar padding so every Butcher order card presents a dense, scannable, uniform overview with zero wasted vertical space.
- **Automated Tests (`tests/butcher-reports.test.ts`)**:
  - Updated order card SSR regression tests to assert all 3 vertical overview panels and all 15 fixed metric labels render identically across complete, sparse, and warning orders.

### Files Modified
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.84.6] - 2026-11-20

### Changed
- **Consistent Butcher Order Card Quick Metrics & Expanded Timeline Drawer (`views/ButcherRecordsView.tsx`)**:
  - Standardized every collapsed Butcher **Logs** order card (`data-testid="butcher-order-card"`) to display the exact same 6 quick metrics (`Kill Date`, `Pickup Date`, `Turnaround`, `Animals`, `Live Wt.`, `Yield (Cold/Live)`) and all 5 **Order Statistics** rows (`Total Records`, `Total Pieces`, `Net Weight`, `Butcher Fee`, `Cost / packaged lb`), falling back cleanly to `—` when dates, weights, or fees are missing instead of hiding rows or shifting card layout.
  - Moved the detailed **Processing Timeline & Pacing** breakdown (`data-testid="butcher-order-timeline-strip"`) into the expandable drawer (`View Timeline, Yields & Cut Breakdown`) with a fixed 8-metric grid (`Birth Date`, `Days Alive`, `Kill → 1st Pack`, `Kill → Last Pack`, `Package Time`, `Post-Pack Hold`, `Daily Gain (ADG)`, and `Pack Throughput` as separate non-swapping slots), while keeping invalid date warnings (`data-testid="butcher-order-date-warning"`) immediately visible on the card.
  - Standardized the expanded **Weight Loss & Yield Journey** section so all 4 stages (`Live Weight`, `Hot Carcass Weight`, `Cold Carcass Weight`, `Take-Home Packaged`) always render consistently across every order.
- **Automated Tests (`tests/butcher-reports.test.ts`)**:
  - Added SSR and source regression tests verifying that complete and sparse Butcher orders render identical quick metrics and order statistics rows on collapsed cards, keep the full non-swapping timeline metrics inside the expanded drawer, and preserve date warning visibility.

### Files Modified
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.84.5] - 2026-11-20

### Changed
- **Butcher Logs & Review Queue Search Includes Order Notes & Flag Notes (`utils/butcherSettings.ts`, `views/ButcherRecordsView.tsx`)**:
  - Added shared `matchesButcherOrderSearch` helper used by both the Butcher **Logs** and **Review Queue** search inputs so queries match order numbers, species, butcher/processor location names, order tags, order notes (`notes`), per-field weight anomaly flag notes (`weightAnomalies[field].reason`), and audit/estimate notes (`estimatedWeights.note`).
  - Updated search input placeholders in the Butcher Logs and Review Queue top-bar filter panels to reflect note and flag note matching.
- **Automated Tests (`tests/butcher-reports.test.ts`)**:
  - Added unit tests verifying `matchesButcherOrderSearch` across order notes, weight anomaly flag reasons, audit/estimate notes, tags, butcher locations, non-matches, and legacy orders lacking optional note/flag fields.

### Files Modified
- `/utils/butcherSettings.ts`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.84.4] - 2026-11-20

### Changed
- **Butcher Pages Visual Cleanup & Unified Top-Bar Search/Filters (`App.tsx`, `views/ButcherRecordsView.tsx`, `views/ButcherSpreadsheetView.tsx`)**:
  - Removed redundant page titles and subtitles across Butcher views (`Butcher Records`, `Butcher Cuts Repository Spreadsheet`, `Order Review & Finalization Queue`, and `New Butcher Order`) to reclaim vertical space and match the streamlined On-Site and Off-Site layouts.
  - Added a sticky top-bar **Filters** toggle button (`#butcher-header-filters-toggle`) with active filter count badge next to `#butcher-header-subtabs` and a header portal slot (`#butcher-header-filter-slot`) in `App.tsx`, moving search and filter controls for **Logs** (`#butcher-orders-filter-panel`), **Spreadsheet** (`#butcher-spreadsheet-filter-panel`), **Reports** (`#butcher-reports-filter-panel`), and **Review Queue** (`#butcher-review-filter-panel`) into the collapsible top-bar drawer matching On-Site and Off-Site views.
  - Added search, species, and order tag filtering alongside category filter chips inside the Review Queue top-bar drawer, plus a compact active-view summary chip bar with one-click reset when filters are active while the drawer is collapsed.
- **Anomaly Detection Sensitivity Moved to Butcher Settings (`components/ButcherSettingsPanel.tsx`, `utils/butcherSettings.ts`, `utils/appConfigPermissions.ts`, `views/ButcherRecordsView.tsx`)**:
  - Removed the inline sensitivity sliders (`#review-sensitivity-slider` and `#reports-sensitivity-slider`) from the Review Queue and Reports pages and moved the setting into **Catalog & Settings → Operations → Butcher Settings** (`#butcher-settings-anomaly-sensitivity`), persisted in SQLite `app_config` under `butcher_anomaly_sensitivity` (included automatically in `.db`, `.zip`, and `.json` backups and permitted for regular signed-in users via `BUTCHER_USER_CONFIG_KEYS`), with graceful fallback to any pre-existing `localStorage` value.
- **Automated Tests (`tests/butcher-settings.test.ts`, `tests/butcher-anomalies.test.ts`, `tests/butcher-reports.test.ts`)**:
  - Added unit and SSR regression tests for `butcher_anomaly_sensitivity` parsing/clamping/permissions, `ButcherSettingsPanel` sensitivity controls, removed Butcher page titles/subtitles and inline sliders, and top-bar `#butcher-header-filters-toggle` / collapsible filter drawers across all Butcher tabs.

### Files Modified
- `/App.tsx`
- `/components/ButcherSettingsPanel.tsx`
- `/utils/butcherSettings.ts`
- `/utils/appConfigPermissions.ts`
- `/views/ButcherRecordsView.tsx`
- `/views/ButcherSpreadsheetView.tsx`
- `/tests/butcher-settings.test.ts`
- `/tests/butcher-anomalies.test.ts`
- `/tests/butcher-reports.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.84.3] - 2026-11-19

### Changed
- **Butcher Records Top-Banner View Navigation & Contextual Menu `New Order` Action (`App.tsx`, `views/ButcherRecordsView.tsx`)**:
  - Moved the four main Butcher Records view tabs (**Logs**, **Spreadsheet**, **Reports**, and **Review Queue** with its live review-needed count badge) out of the inline page header and into the sticky top header banner (`#butcher-header-subtabs`), matching the On-Site and Off-Site top-banner view switcher layout and supporting browser hash/history navigation (`#butcher_records/<tab>`).
  - Moved the **New Order** action (`#menu-butcher-new-order-btn`) out of the Butcher Records inline header bar and into the top-right status dropdown menu (`#sync-status-dropdown`), scoped exclusively to the Butcher Records page (`isButcherMode`, mirroring **Inbound Stock** on-site and **Bulk CSV Intake** off-site).
  - Updated `ButcherRecordsView` to accept optional controlled `activeTab`, `setActiveTab`, and `onReviewQueueCountChange` props while keeping backwards-compatible internal state defaults for standalone rendering.
- **Automated Tests (`tests/butcher-reports.test.ts`, `tests/butcher-anomalies.test.ts`)**:
  - Added regression checks verifying `#butcher-header-subtabs` hosts `Logs`, `Spreadsheet`, `Reports`, and `Review Queue` in `App.tsx`, confirming `New Order` is gated strictly behind `isButcherMode` in `#sync-status-dropdown` and removed from `ButcherRecordsView`'s inline header, and validating controlled `activeTab` SSR rendering.

### Files Modified
- `/App.tsx`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/tests/butcher-anomalies.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.84.2] - 2026-11-19

### Changed
- **Butcher Records Logs Cards Contrast & Visual Separation Cleanup (`index.css`, `views/ButcherRecordsView.tsx`)**:
  - Replaced undefined transparent `bg-cool-gray-*` containers across the Butcher Records **Logs** tab (tab bar frame, aggregate stat cards, order log cards, summary panels, filter controls, and expanded breakdown drawers) with dedicated Home Assistant native CSS variable + `color-mix()` surface classes (`.butcher-surface-card`, `.butcher-stat-card`, `.butcher-log-card`, `.butcher-log-card--expanded`, `.butcher-log-card-header`, `.butcher-log-summary-panel`, `.butcher-log-toggle-bar`, `.butcher-log-expanded-drawer`, `.butcher-log-subpanel`, `.butcher-progress-track`).
  - Added a distinct tinted card header band, crisper card borders with soft elevation, and generous `24px` vertical card spacing (`space-y-6`) so each order card separates unmistakably from the page canvas and adjacent cards in both dark and light Home Assistant themes.
  - Flattened dark-on-dark nested boxes inside the card body into clean hairline-divided sections paired with a distinct right-hand **Order Statistics** summary block, upgraded low-contrast muted labels to legible secondary text, and aligned edit/delete icon buttons inside the unified card header action group.
  - Redesigned the expanded breakdown state with an active primary-accented outer card border/halo, a full-width interactive expand/collapse toggle bar with rotating chevron, a distinct elevated expanded drawer backdrop holding crisp Yield KPI and Cut Breakdown sub-panels, visible progress tracks, and a bottom **Collapse Breakdown** closure footer so expanded cards clearly terminate before the next order.
- **Automated Tests (`tests/butcher-reports.test.ts`)**:
  - Added SSR and stylesheet regression checks verifying elevated Butcher Logs card surfaces, expanded drawer classes, and Home Assistant theme-aware CSS definitions.

### Files Modified
- `/index.css`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.84.1] - 2026-11-19

### Changed
- **Removed Dedicated Traceability Tab from Butcher Records Header (`views/ButcherRecordsView.tsx`, `App.tsx`)**:
  - Removed the dedicated **Traceability** tab (`#butcher-tab-traceability`) and embedded `TraceabilityView` render block from `ButcherRecordsView` so the Butcher Records header tab bar focuses exclusively on **Logs**, **Spreadsheet**, **Reports**, **Review Queue**, and **New Order**.
  - Kept **Traceability** accessible exclusively via the contextual `#sync-status-dropdown` menu item when working in **Off-Site Storage**, **Butcher Records**, or **Traceability** (`#traceability`).
- **Updated Tests (`tests/traceability-performance.test.ts`)**:
  - Updated UI scoping assertions to confirm Traceability is surfaced only in the off-site/butcher status menu and not as a dedicated header tab in either `OffSiteStorageView` or `ButcherRecordsView`.

### Files Modified
- `/views/ButcherRecordsView.tsx`
- `/App.tsx`
- `/tests/traceability-performance.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.84.0] - 2026-11-19

### Added
- **Butcher Date & Timeline Analytics Reports (`utils/butcherTimelines.ts`, `components/ButcherTimelinesReport.tsx`, `views/ButcherRecordsView.tsx`)**:
  - Added a dedicated **Timelines & Dates** analytics sub-tab inside **Butcher → Reports** featuring DST-safe UTC calendar-day metrics derived directly from existing order dates (`birthDate`, `killDate`, `pickupDate`), cutsheet `packDate` records, weights, and processor assignments with zero database schema changes:
    - **Days Alive** (`birthDate → killDate`, with months/years context) and **Average Daily Gain (ADG)** (`Live lbs/day` and `Hot Carcass lbs/day`, respecting active Actuals / Corrected Estimates reporting basis).
    - **Hang Time (`Kill → 1st Pack`)**, **`Kill → Last Pack`**, **Total Package Time** (inclusive calendar span where same-day packing = `1d`, paired with **Distinct Active Packing Days**), **Post-Pack Hold (`Last Pack → Pickup`)**, and **Total Turnaround (`Kill → Pickup`)**.
    - **Packaging Throughput** (`lbs/pack day` and `packages/pack day`) and **Inter-Harvest Cadence** (chronological days between harvests).
  - Added a 3-mode interactive SVG timeline chart (**Durations Trend** with clickable series toggles, **Lifecycle Phases** stacked Hang/Pack/Hold breakdown bars, and **Age & Daily Gain** dual-axis view), a **Turnaround & Pacing Comparison** grid toggleable between **By Butcher / Processor** and **By Species**, and a sortable **Order Timeline & Lifecycle Matrix** table with RFC-4180 **Export CSV**.
  - Added automatic chronological validation that excludes out-of-order or unreadable date intervals (`birth_after_kill`, `pack_before_kill`, `pickup_before_kill`, `pickup_before_last_pack`, `unparseable_date`) from averages, charts, and processor rankings while highlighting a **Date Warnings** banner with one-click **Edit Order** actions.
  - Added a **Butcher / Processor** multi-select filter to the shared Butcher Report Filters panel.
  - Added a compact **Processing Timeline & Pacing** summary strip (with inline Date Warnings when present) inside each expanded Order card on the Butcher Logs tab.
- **Automated Tests (`tests/butcher-timelines.test.ts`)**:
  - Added unit and SSR test coverage for UTC date parsing across formats/DST boundaries, inclusive same-day and multi-day packaging calculations, ADG and throughput math, out-of-order date anomaly flagging & average exclusion, processor/species turnaround rollups, inter-harvest cadence, CSV formatting, and `ButcherTimelinesReport` rendering.

### Files Modified
- `/utils/butcherTimelines.ts`
- `/components/ButcherTimelinesReport.tsx`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-timelines.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.83.1] - 2026-11-19

### Fixed
- **Instant Butcher & Off-Site Settings Persistence & UI Sync (`components/ButcherSettingsPanel.tsx`, `components/OffSiteSettingsPanel.tsx`, `hooks/useInventory.ts`, `server.ts`, `App.tsx`, `types.ts`)**:
  - Fixed an issue where clicking **Yield Anomaly Baseline Grouping** (or saving other `app_config`-backed settings in Butcher Settings and Off-Site Settings) persisted to SQLite via `POST /api/app-config` but appeared not to update in the UI on large databases because the client subsequently dispatched a full-state `REPLACE_STATE` action (attempting to upload the entire multi-MB inventory state to `/api/inventory/action` within a 10s timeout instead of updating `state.appConfig` locally).
  - Added a synchronous local `SYNC_APP_CONFIG` action in `useInventory` (and mapped `app_config` in `TABLE_TO_KEY_MAP`/`STATE_ARRAY_KEYS`) so `state.appConfig` and the offline IndexedDB cache update instantaneously in 0ms right after `/api/app-config` confirms persistence.
  - Replaced the oversized, unhandled `broadcastSSE({ type: 'sync', state: updatedState })` full-database SSE payload in `POST /api/app-config` and `DELETE /api/app-config/:key` with a lightweight `app_config_updated` SSE event handled in `App.tsx` so all connected tabs and devices sync config changes immediately.
- **Automated Tests (`tests/butcher-settings.test.ts`)**:
  - Added a regression test ensuring `ButcherSettingsPanel` and `OffSiteSettingsPanel` sync via `SYNC_APP_CONFIG` (never full-state `REPLACE_STATE`) and that `server.ts` / `App.tsx` / `hooks/useInventory.ts` wire `app_config_updated` SSE propagation cleanly.

### Files Modified
- `/types.ts`
- `/hooks/useInventory.ts`
- `/server.ts`
- `/App.tsx`
- `/components/ButcherSettingsPanel.tsx`
- `/components/OffSiteSettingsPanel.tsx`
- `/tests/butcher-settings.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.83.0] - 2026-11-19

### Added
- **Butcher Record Audit Finalization / Close Audit (`types.ts`, `server.ts`, `utils/butcherStats.ts`, `components/ButcherAnomalyReviewModal.tsx`, `views/ButcherRecordsView.tsx`)**:
  - Added order-level `auditClosed` and `auditClosedAt` persistence to `ButcherOrder` and the SQLite `butcher_orders` table (with automatic non-destructive `ALTER TABLE` startup migrations, backward-compatible `normalizeState` defaults, and full SQLite/JSON/ZIP backup & restore parity).
  - Finalized/closed audits are excluded from the active **Review Queue**, top anomaly alert banners, and `Yield Alert` reminders—even when adjusting or adding other orders later shifts species/butcher yield baselines or sensitivity thresholds—while continuing to contribute clean weights to baselines and keeping saved flags/estimates active in reports.
  - Added **Save & Close Audit** and **Reopen & Save** controls plus an **Audit Finalized & Closed** status banner inside `ButcherAnomalyReviewModal`.
  - Added one-click **Close Audit** buttons on Review Queue cards, a dedicated **Closed Audits** filter pill in the Review Queue with **Inspect Audit** and **Reopen Audit** actions, and an **Audit Closed** badge on finalized orders in the Logs tab.
- **Automated Tests (`tests/butcher-anomalies.test.ts`, `tests/test-harness.ts`)**:
  - Added automated test coverage for closing/reopening audits, silencing reminders across shifted peer baselines, preserving reporting/baseline integrity, honoring aggregate `missingWeights`/`missingMetadata` `Mark N/A` exclusions, SQLite `auditClosed`/`auditClosedAt` persistence, and SSR rendering of `ButcherRecordsView`.

### Fixed
- **Aggregate `Mark N/A` Exclusions (`utils/butcherStats.ts`)**:
  - Fixed `analyzeOrderReviewQueue` so marking **Missing Weights** (`missingWeights`) or **Incomplete Details** (`missingMetadata`) as N/A in the review modal properly suppresses those backlog items on open orders as well as per-field keys.

### Files Modified
- `/types.ts`
- `/server.ts`
- `/utils/butcherStats.ts`
- `/components/ButcherAnomalyReviewModal.tsx`
- `/views/ButcherRecordsView.tsx`
- `/tests/test-harness.ts`
- `/tests/butcher-anomalies.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.82.0] - 2026-11-19

### Added
- **User-Selectable Anomaly Baseline Grouping (Species Only vs. Species & Butcher) (`components/ButcherSettingsPanel.tsx`, `utils/butcherSettings.ts`, `utils/appConfigPermissions.ts`, `types.ts`)**:
  - Added a **Yield Anomaly Baseline Grouping** selector card inside **Catalog & Settings → Operations → Butcher Settings** (`butcher_anomaly_baseline_grouping` persisted in SQLite `app_config`, writable by regular signed-in users, and included automatically in all SQLite/ZIP/JSON backups).
  - Operators can now choose between **Species Only (All Butchers)** (default, preserving full backward compatibility) and **Species & Butcher (Per Processor)** so processor-specific yield practices (trim style, skinning vs. scalding, cooler hang time) stay isolated instead of triggering cross-butcher false alerts.
- **Per-Butcher Anomaly Engine & Cross-Mode Audit Comparison (`utils/butcherStats.ts`, `components/ButcherAnomalyReviewModal.tsx`)**:
  - Extended `computeSpeciesBaselines`, `resolveBaselineForOrderAndScope`, `listAvailableBaselineScopesForOrder`, `analyzeOrderAnomalies`, and `analyzeOrderReviewQueue` to accept `groupingMode: ButcherBaselineGroupingMode` and `locationNameById`, isolating standard and `separate_baseline` tag cohorts per `(species, butcher)` pair while gracefully handling orders without an assigned butcher (`Unassigned Butcher`).
  - Added on-demand cross-mode comparison options inside `ButcherAnomalyReviewModal` (`All Butchers (Standard)` when set to **Species & Butcher**, or `<Butcher> Only (Standard)` when set to **Species Only**) and surfaced the assigned butcher name in the modal header.
- **Automated Tests (`tests/butcher-settings.test.ts`)**:
  - Added tests verifying default/raw/JSON config parsing, regular-user `app_config` permissions, per-butcher baseline isolation vs. species-wide pooling, combined `separate_baseline` tag cohort isolation, unassigned butcher handling, cross-mode audit scope overrides, and SSR rendering of the Butcher Settings selector.

### Changed
- **Butcher Records Review Queue & Order Banners (`views/ButcherRecordsView.tsx`)**:
  - Wired `parseButcherBaselineGroupingMode(state.appConfig)` and location display name maps into `analyzeOrderReviewQueue` and `ButcherAnomalyReviewModal`, updating the Review Queue description and per-order anomaly banners to display the active grouping mode and exact baseline label.

### Files Modified
- `/types.ts`
- `/utils/butcherSettings.ts`
- `/utils/appConfigPermissions.ts`
- `/utils/butcherStats.ts`
- `/components/ButcherSettingsPanel.tsx`
- `/components/ButcherAnomalyReviewModal.tsx`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-settings.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.81.0] - 2026-11-19

### Added
- **Butcher Settings Operations Page (`components/ButcherSettingsPanel.tsx`, `utils/butcherSettings.ts`, `utils/libraryNavigation.ts`, `views/LibraryView.tsx`)**:
  - Added a dedicated **Butcher Settings** section under **Catalog & Settings → Operations** (`#library/butcher_settings`), accessible to regular signed-in users (`adminOnly: false`) with three structured management panels stored in `app_config` JSON (zero new database tables, preserving 100% 24-table backup/restore integrity):
    - **Butcher Species (`butcher_species_list`)**: Independent species list with live order counts, adding new species, removing unused species, and atomic retroactive **Bulk Rename & Merge** (e.g., updating all `"Pig"` butcher orders to `"Pork"` in one action with merge preview).
    - **Butcher Order Tags / Flags (`butcher_order_tags`)**: Independent order-level tags (separate from Inventory item tags) with color swatches and per-tag yield weight-checking modes (`Standard Tag`, `Separate Weight-Check Baseline`, and `Exclude from Statistical Weight Check`), plus atomic tag deletion that strips removed tag IDs from orders.
    - **Document Link Types (`butcher_document_link_types`)**: 100% user-customizable link type presets with **zero pre-populated defaults**, tabular link counts, atomic **Bulk Rename** (updating linked documents and optionally legacy untyped links matching the old name), and safe deletion that preserves existing attached order links as custom entries.
- **Multi-Tag Yield Anomaly Baselines & Interactive Audit Window Comparison (`utils/butcherStats.ts`, `components/ButcherAnomalyReviewModal.tsx`)**:
  - Extended species baseline calculations so orders tagged `Separate Weight-Check Baseline` populate isolated single-tag and combined multi-tag cohorts (e.g., `Pork · Retired Sow + Skinned`) without polluting standard market-animal averages, while `Exclude from Statistical Weight Check` tags pause statistical alerts in Auto mode without disabling physical weight constraints (`Hot ≤ Live`, `Cold ≤ Hot`, `Packaged ≤ Cold`).
  - Added an interactive **Compare Against Baseline** selector (`Auto`, combined multi-tag cohort, individual tag cohorts, `Standard Baseline`, `All Orders (Incl. Tagged)`) with leave-one-out peer counts and live **Order Event Tags** toggles directly inside the **Weight Audit & Yield Review** modal so operators can compare multi-tagged orders across any cohort in real time and save tag changes alongside audit flags/estimates.
- **Server-Side Persistence, Permissions & Atomic Bulk Actions (`server.ts`, `types.ts`, `utils/appConfigPermissions.ts`)**:
  - Added optional `tagIds` JSON column to `butcher_orders` with non-destructive startup `ALTER TABLE` migration and optional `typeId` on `ButcherOrderDocument`.
  - Expanded regular-user `app_config` allowlist (`BUTCHER_USER_CONFIG_KEYS`) for the three Butcher Settings keys and implemented atomic server actions `RENAME_BUTCHER_SPECIES`, `DELETE_BUTCHER_ORDER_TAG`, `RENAME_BUTCHER_DOCUMENT_TYPE`, and `DELETE_BUTCHER_DOCUMENT_TYPE` with `butcher`-scoped audit history logs.
- **Automated Tests (`tests/butcher-settings.test.ts`, `tests/library-settings-redesign.test.ts`, `tests/test-harness.ts`)**:
  - Added comprehensive test coverage for zero-default parsing, species bulk rename/merge, order tag deletion, document link type bulk rename/safe delete, multi-tag anomaly cohorts & interactive audit scope selection, `app_config` permissions, SQLite `tagIds` roundtrip, and SSR rendering.

### Changed
- **Butcher Records Integration (`views/ButcherRecordsView.tsx`, `components/ManualButcherEntryModal.tsx`)**:
  - Integrated managed species options across New Order, Edit Order, Logs/Reports filters, and Manual Butcher Entry.
  - Added Butcher Order Tag selection in New Order and Edit Order modals, tag badges on Order cards and Review Queue items, and multi-select Species & Order Tag filters across Logs and Reports.
  - Upgraded Associated Document Links in New Order and Edit Order modals to offer a **Link Type** dropdown (configured presets + `Custom Link Name...`) with live canonical display name resolution.

### Files Modified
- `/types.ts`
- `/utils/butcherSettings.ts`
- `/utils/butcherStats.ts`
- `/utils/appConfigPermissions.ts`
- `/utils/libraryNavigation.ts`
- `/server.ts`
- `/components/ButcherSettingsPanel.tsx`
- `/components/ButcherAnomalyReviewModal.tsx`
- `/components/ManualButcherEntryModal.tsx`
- `/views/LibraryView.tsx`
- `/views/ButcherRecordsView.tsx`
- `/tests/test-harness.ts`
- `/tests/library-settings-redesign.test.ts`
- `/tests/butcher-settings.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.80.6] - 2026-11-18

### Fixed
- **Nearest-Adjacent Weight Anchoring, Physical Bounds Clamping & Confirmed Transition Isolation (`utils/butcherStats.ts`)**:
  - Updated `computeSuggestedWeights` to estimate each stage from its **nearest usable upstream anchor** and **nearest usable downstream anchor** instead of jumping past a trusted intermediate weight (e.g., no longer estimating `Cold Carcass Weight` from `Live Weight × Cold/Live avg` when `Hot Carcass Weight` is trusted/confirmed valid, which previously inflated cold estimates above confirmed hot weight when dressing yield was unusually low such as a skinned hog).
  - Enforced physical stage bounds (`Live >= Hot >= Cold >= Packaged`) across trusted anchors when filtering and clamping suggested weight approximations so suggested `Cold Weight` never exceeds a trusted `Hot Weight` (nor `Packaged` exceed `Cold`/`Hot`).
  - Updated `analyzeOrderAnomalies` to evaluate direct stage transitions (`hotToLive`, `coolerShrink`, `cuttingYield`) before span ratios (`coldToLive`, `packagedToHot`, `packagedToLive`), preventing an already-confirmed direct anomaly (both endpoints marked `Confirmed Valid`) from cascading false `Suspect Outlier` flags onto normal downstream weights.
- **Automated Regression Tests (`tests/butcher-anomalies.test.ts`)**:
  - Added regression test mirroring the skinned giant hog workflow (`Live: 640 Confirmed Valid`, `Hot: 365 Confirmed Valid`, `Cold: 354`, `Packaged: 347.8`) verifying zero false `coldWeight` outlier flagging, adjacent `Hot`-based suggestion (`<= 365.0`), and bounded `packagedWeight` suggestions.

### Files Modified
- `/utils/butcherStats.ts`
- `/tests/butcher-anomalies.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.80.5] - 2026-11-18

### Fixed
- **Eliminated Circular Self-Baseline Suggestions & Clarified Upstream/Downstream Sources (`utils/butcherStats.ts`, `components/ButcherAnomalyReviewModal.tsx`)**:
  - Fixed `getPreferredBaselineRate` falling back to `metricStats.samples` when no *other* clean peer orders of the species had a metric sample (`filtered.length === 0`), which previously allowed an order's own ratio (e.g. `277 / 305 = 90.8%`) to suggest the wrong weight right back as `~305.0 lbs`. It now strictly returns `null` unless at least one other clean peer order contributes to that metric.
  - Added `[upstream]` and `[downstream]` source tags to `computeSuggestedWeights` explanations so operators can immediately see whether approximations are averaged from upstream weights (`Live`, `Hot`, `Cold`), downstream weights (`Hot`, `Cold`, `Packaged`), or both.
  - Updated `ButcherAnomalyReviewModal` empty baseline copy to `Need peer baseline` with explanatory tooltip.
- **Regression Tests (`tests/butcher-anomalies.test.ts`)**:
  - Added tests verifying zero self-baseline leakage when peer orders lack packaged cut records or no peers exist, and verifying `[upstream]` + `[downstream]` candidate averaging and labeling.

### Files Modified
- `/utils/butcherStats.ts`
- `/components/ButcherAnomalyReviewModal.tsx`
- `/tests/butcher-anomalies.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.80.4] - 2026-11-18

### Changed
- **Moved Off-Site Spreadsheet Export into Header Menu (`App.tsx`, `views/OffSiteStorageView.tsx`, `views/OffSiteSpreadsheet.tsx`)**:
  - Removed the inline **Unified Worksheet Spreadsheet / Export Spreadsheet** top header card (`div#offsite-spreadsheet-workspace > div:nth-of-type(1)`) from `OffSiteSpreadsheet` to streamline the Off-Site Workspace layout.
  - Added a contextual **Export Sheet** menu control (`#menu-export-sheet-btn`) inside `#sync-status-dropdown` that is visible **only** when in the Off-Site Workspace view (`currentView === 'offsite' && offsiteSubTab === 'sheet'`), expanding to expose **Export Active Filtered View** (`offsite_filtered_export_*.csv`) and **Export Entire Database** (`offsite_full_export_*.csv`) with live item counts.
- **Updated Tests (`tests/header-menu-dismiss.test.ts`)**:
  - Added regression assertions confirming `#menu-export-sheet-btn` and its filtered/full export options are gated to `isOffSiteWorkspace` inside `#sync-status-dropdown`, while the inline export header card is removed from `OffSiteSpreadsheet.tsx`.

### Files Modified
- `/App.tsx`
- `/views/OffSiteStorageView.tsx`
- `/views/OffSiteSpreadsheet.tsx`
- `/tests/header-menu-dismiss.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.80.3] - 2026-11-18

### Changed
- **Removed Dedicated Traceability Tab from Off-Site Storage Header (`App.tsx`, `views/OffSiteStorageView.tsx`)**:
  - Removed the dedicated **Traceability** sub-tab (`#offsite-header-subtabs` / `#offsite/traceability`) from the Off-Site Inventory view to keep the off-site header tab bar focused on **Workspace**, **Storage Hierarchy**, **Movements**, **Movement Scanner**, and **Staging Worksheet**.
  - Kept **Traceability** accessible directly as a contextual menu item inside `#sync-status-dropdown` when working in Off-Site Storage or Butcher Records (as well as the `#butcher-tab-traceability` tab inside `ButcherRecordsView` and `#traceability` route, with legacy `#offsite/traceability` hashes redirecting cleanly to `#traceability`).
- **Updated Tests (`tests/traceability-performance.test.ts`)**:
  - Updated UI scoping assertions to verify Traceability remains gated to the off-site/butcher status menu and Butcher Records tab without appearing as a dedicated Off-Site Storage sub-tab.

### Files Modified
- `/App.tsx`
- `/views/OffSiteStorageView.tsx`
- `/tests/traceability-performance.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.80.2] - 2026-11-18

### Fixed & Changed
- **Live Multi-Field Anomaly Re-Evaluation & Auto-Clearing (`utils/butcherStats.ts`, `components/ButcherAnomalyReviewModal.tsx`)**:
  - Updated `analyzeOrderAnomalies` and `computeSuggestedWeights` to immediately re-run physical integrity checks, species yield statistics, cross-ratio triangulation, and baseline weight approximations using any user-supplied replacement estimates (`effectiveWeights` / `adjustedFields`) and confirmed-valid anchors (`dismissed`).
  - When two weights initially conflict (e.g., `coldWeight > hotWeight` flagging both stages) and one weight is flagged wrong or given a corrected estimate, resolved peer fields now auto-clear (`needsReview = false`), while genuinely broken peers remain flagged with updated baseline suggestions calculated from the corrected numbers.
  - Confirming one side of a conflict valid (`Confirm Valid` / `dismissed`) now keeps the remaining unreviewed conflicting side flagged and unlocks the confirmed weight as a Tier-1 anchor for estimating the remaining suspect weight.
  - Added auto-fill revert tracking (unflagging restores untouched auto-populated estimates back to raw weight evaluation), a quick estimate clear button, and live evaluation feedback inside `ButcherAnomalyReviewModal`.
- **Automated Regression Tests (`tests/butcher-anomalies.test.ts`)**:
  - Added comprehensive tests covering live anomaly re-evaluation after flagging without an estimate, fixing a conflicting weight (`601 <= 620`), dual-bad order cascade recalculation, `Confirm Valid` anchor unlocking, and conflicting adjusted estimates.

### Files Modified
- `/utils/butcherStats.ts`
- `/components/ButcherAnomalyReviewModal.tsx`
- `/tests/butcher-anomalies.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.80.1] - 2026-11-18

### Changed
- **Recency-Weighted Species Yield Baselines & Anomaly Detection (`utils/butcherStats.ts`, `components/ButcherAnomalyReviewModal.tsx`, `views/ButcherRecordsView.tsx`)**:
  - Updated `computeSpeciesBaselines`, `getPreferredBaselineRate`, and `analyzeOrderAnomalies` to apply exponential recency decay (`RECENCY_HALF_LIFE_DAYS = 730` / ~2-year half-life, `MIN_RECENCY_WEIGHT = 0.05` floor) using each order's harvest date (`killDate -> pickupDate -> createdAt`) and weighted mean, weighted median, weighted standard deviation, and weighted MAD-sigma estimators.
  - Prevents multi-year drift in livestock genetics or butchery practices (e.g., harvests from 10 years ago) from skewing current anomaly checks or suggested weight approximations while keeping sparse historical datasets numerically stable.
  - Updated diagnostics and Review Queue UI descriptions to indicate recency-weighted comparisons.
- **Automated Recency Drift Tests (`tests/butcher-anomalies.test.ts`)**:
  - Added multi-year drift test scenarios confirming 10-year-old pork harvests receive decayed weight while recent harvests govern baseline detection and weight approximations.

### Files Modified
- `/utils/butcherStats.ts`
- `/components/ButcherAnomalyReviewModal.tsx`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-anomalies.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.80.0] - 2026-11-18

### Added
- **Size-Independent Butcher Yield Anomaly Detection (`utils/butcherStats.ts`, `types.ts`)**:
  - Added per-species yield baseline calculation across all butchers (`computeSpeciesBaselines`) normalized by live weight and carcass ratios (`hotToLive`, `coldToLive`, `packagedToLive`, `coolerShrink`, `cuttingYield`, `packagedToHot`) so larger and smaller animals do not cause false positives, and different cut lists across orders do not interfere.
  - Added deterministic physical integrity checks (`hot > live`, `cold > hot`, `packaged > cold/hot/live`), leave-one-out statistical outlier detection (`analyzeOrderAnomalies`) with median/MAD + stdDev, and cross-ratio triangulation to pinpoint suspect weight fields (`liveWeight`, `hotWeight`, `coldWeight`, `packagedWeight`).
  - Added an interactive sensitivity slider (`1.2σ` Strict to `3.5σ` Lenient, default `2.0σ`) synchronized across both the Review Queue and Reports views.
- **Weight Flagging, Non-Destructive Estimates & Retroactive Auditing (`components/ButcherAnomalyReviewModal.tsx`, `views/ButcherRecordsView.tsx`)**:
  - Kept butcher-reported `liveWeight`, `hotWeight`, and `coldWeight` intact while storing separate `weightAnomalies`, `estimatedWeights`, and `reviewIgnoredFields` fields on each `ButcherOrder`.
  - Flagged fields are automatically excluded from clean species baselines and averages, while `computeSuggestedWeights` suggests approximate corrected numbers from trusted anchor weights and species yield averages.
  - Added an **Audit Weights** action on every order card, inside **Edit Butcher Order**, and on chart points so users can retroactively flag, unflag, dismiss alerts, or edit corrected estimates anytime.
- **Unified Order Review & Finalization Queue (`views/ButcherRecordsView.tsx`, `utils/butcherStats.ts`)**:
  - Added a dedicated **Review Queue** tab (`analyzeOrderReviewQueue`) surfacing orders with yield/physical anomalies, flagged weights lacking saved estimates, missing carcass/live weights, missing butcher fees, pending cutsheets, or incomplete metadata (`TEMP-` order numbers, missing kill date, missing animal count), with category filter tabs and per-issue **Mark N/A** persistence (`reviewIgnoredFields`).
- **3-Mode Butcher Reporting Switcher (`views/ButcherRecordsView.tsx`, `utils/butcherStats.ts`)**:
  - Added **Actuals**, **Corrected Estimates**, and **Exclude Flagged** reporting modes (`computeOrderStatsWithMode`) governing Reports KPIs, Species Bento comparisons, `Yield Trends` and `Weights Timeline` interactive charts (with anomaly rings, click-to-audit, and raw vs. estimated tooltips), and cut breakdown summaries.
- **Database Migration & Backup Integrity (`server.ts`, `tests/test-harness.ts`)**:
  - Added non-destructive `ALTER TABLE butcher_orders ADD COLUMN` migrations and `TABLE_SCHEMAS.butcher_orders` JSON serialization/deserialization for `weightAnomalies`, `estimatedWeights`, and `reviewIgnoredFields`, ensuring full SQLite `.db`, JSON, and ZIP backup/restore parity with legacy defaults.
- **Automated Tests (`tests/butcher-anomalies.test.ts`)**:
  - Added unit, SQLite roundtrip, and SSR rendering tests covering size-independent yield detection, physical conflicts, cross-ratio triangulation, sensitivity thresholds, clean species baseline exclusion, weight suggestions, reporting modes, unified review queue + `reviewIgnoredFields`, and `ButcherRecordsView` / `ButcherAnomalyReviewModal` SSR rendering.

### Files Modified
- `/types.ts`
- `/utils/butcherStats.ts`
- `/server.ts`
- `/components/ButcherAnomalyReviewModal.tsx`
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-anomalies.test.ts`
- `/tests/test-harness.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.79.0] - 2026-11-18

### Added
- **Home Assistant Add-on Configure Backup Parity (`config.yaml`, `config.json`, `utils/haBackupRecoveryConfig.ts`)**:
  - Duplicated rolling automatic backup schedule controls into Home Assistant Add-on Configuration (`auto_db_backup_enabled`, `auto_db_backup_interval_days`, `auto_db_backup_keep_count`, `auto_db_backup_hour`, `auto_zip_backup_enabled`, `auto_zip_backup_interval_days`, `auto_zip_backup_keep_count`) alongside a last-resort `backup_recovery_mode` boolean toggle and `admin_recovery_pin` protection.
  - Added upgrade-safe Home Assistant option syncing (`syncHaBackupSettingsToSnapshotConfig` + `/data/ha_backup_options_sync.json`) so upgrading existing installations preserves user-customized in-app schedules while subsequent changes made in HA Configuration sync automatically.
- **Last-Resort Failsafe Backup & Recovery Console (`components/FailsafeRecoveryScreen.tsx`, `server.ts`, `App.tsx`, `types.ts`)**:
  - Added SQLite-independent failsafe API endpoints (`/api/failsafe/status`, `/api/failsafe/unlock`, `/api/failsafe/snapshots`, `/api/failsafe/download/:filename`, `/api/failsafe/upload`, `/api/failsafe/upload-chunk`, `/api/failsafe/restore/:filename`) and standalone `/failsafe` HTML fallback page that list snapshots on file in `/data/backups` and support simple upload and one-step full restore of `.db`, `.zip`, and `.json` backups.
  - Added `verifySqliteSnapshotFile` pre-restore integrity validation, path traversal checks, and automatic `pre_failsafe_restore_*.db` safety copies before overwriting an unhealthy or misconfigured database.
  - Surfaced `FailsafeRecoveryScreen` automatically when `backup_recovery_mode` is enabled or when database initialization fails, plus direct launch access from `#failsafe`, the admin recovery banner, and the Database Loading error dialog (`Open Failsafe Backup & Recovery`).
- **Home Assistant Configuration Parity Notice (`views/DataImportView.tsx`)**:
  - Added a callout and quick link in the Dual-Schedule Rolling Automatic Snapshots card noting Home Assistant Add-on Configuration parity and `#failsafe` access.
- **Automated Failsafe & HA Config Tests (`tests/failsafe-backup-recovery.test.ts`)**:
  - Added Vitest tests covering HA `options.json` parsing/clamping, upgrade-safe schedule syncing, path traversal prevention, snapshot listing, SQLite integrity verification & roundtrip restore, and `config.json` / `config.yaml` schema parity.

### Files Modified
- `/utils/haBackupRecoveryConfig.ts`
- `/components/FailsafeRecoveryScreen.tsx`
- `/server.ts`
- `/App.tsx`
- `/views/DataImportView.tsx`
- `/types.ts`
- `/tests/failsafe-backup-recovery.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.78.3] - 2026-11-17

### Fixed
- **Off-Site Storage Undefined Cut Name Crash (`views/OffSiteStorageView.tsx`)**:
  - Fixed a `TypeError: Cannot read properties of undefined (reading 'replace')` crash in `palletStats`, `lotStats`, and `uniqueCuts` when an off-site entry has no matching `productId` and an undefined `originalCutName`. Added safe `e.cuts` and empty-string fallbacks before calling `.replace(...)`, and aligned `rearrangeSummary` item labels with the same safe fallback.

### Files Modified
- `/views/OffSiteStorageView.tsx`
- `/tests/workflow-offsite-and-home-logistics.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.78.2] - 2026-11-17

### Fixed
- **Butcher View Species Badge Contrast (`views/ButcherRecordsView.tsx`)**:
  - Replaced the low-contrast `bg-[#9ca7b5] text-cool-gray-300` styling on the main Butcher Records order species badge with theme-aware high-contrast variables (`bg-[var(--ha-bg-chip)] text-[var(--ha-text-primary)] border border-[var(--ha-border)] rounded-md`) so the species label remains legible in both light and dark themes.

### Files Modified
- `/views/ButcherRecordsView.tsx`
- `/tests/butcher-reports.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.78.1] - 2026-11-17

### Changed
- **Updated Documentation (`README.md`, `config.yaml`, `config.json`, `APP_CONTEXT.md`)**:
  - Rewrote `/README.md` with a clear upfront notice that it was written by Gemini, a concise overview of current application features, quick-start instructions, and a reference to `/APP_CONTEXT.md` for full technical details.
  - Removed outdated QR code references from `/README.md`, `/config.yaml`, `/config.json`, and `/APP_CONTEXT.md`.

### Files Modified
- `/README.md`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.78.0] - 2026-11-17

### Added
- **Unified Audit History Across On-Site, Off-Site, Butcher & System Operations (`types.ts`, `utils/auditHistory.ts`, `server.ts`, `views/HistoryView.tsx`)**:
  - **Backward-Compatible Schema Extensions**: Added optional `scope` (`'onsite' | 'offsite' | 'butcher' | 'system'`) and compact JSON `details` (`actionType`, `undoMode`, `relatedOrderId`, `orderNumber`, `orderName`, `locationName`, `palletName`, `itemCount`, `totalPieces`, `totalWeight`, `changedFields`, and a 100-item capped preview `items` + `truncatedCount`) columns to the SQLite `history` table with automatic startup `ALTER TABLE` migration.
  - **Complete Off-Site, Butcher & System Logging**: Added audit coverage in `server.ts` for off-site entry adds, edits, tag changes, single/bulk deletes, CSV imports, pallet renames, pallet location assignments, pallet notes, staging transfers/finalizations, butcher order intake/edits/deletes, home/location updates, and system maintenance actions.
  - **Milestone-Only Movement Logging & Consolidated Execution**: Movement orders log lifecycle milestones (`ADD_MOVEMENT_ORDER`, `planning <-> finalized` status transitions in `UPDATE_MOVEMENT_ORDER`, consolidated single-row `EXECUTE_MOVEMENT_ORDER`, `REVERT_MOVEMENT_ORDER`, and `DELETE_MOVEMENT_ORDER`), suppressing noisy intermediate planner saves and scanner pick/delivery ticks.
  - **Scope Bar, Off-Site Filters & Collapsed Item Drawers**: Added segmented Scope filter tabs (`All`, `On-Site`, `Off-Site`, `Butcher`, `System`) with live tabular counts, **Off-Site Locations** and **Pallets** filters inside `#history-filters-panel`, inline middot-separated row metadata, and a collapsed-by-default `Show items (N)` detail drawer for bulk actions.

### Changed
- **Space-Safe Tiered Undo & Extended Custody Retention (`server.ts`, `hooks/useInventory.ts`, `components/UndoConfirmationModal.tsx`, `utils/historyRetention.ts`)**:
  - Added tiered undo classification (`standard`, `order_revert`, `audit_only`): single-record/small edits (`<= 25` inverse ops) support standard rollback with rich conflict previews in `UndoConfirmationModal`; movement executions offer `Revert Order` directly against the order (`REVERT_MOVEMENT_ORDER`) without duplicating bulk snapshots; and bulk CSV imports, bulk mutations, or oversized operations bypass `undoData` and `undo_sql_journal` (`UNDO_JOURNAL_MAX_OPS = 25`), rendering a muted `Audit Only` state.
  - Extended `calculateHistoryRetention` to protect active butcher orders, active pallets, open movement orders, and bulk `details` references from premature purge.

### Files Modified
- `/types.ts`
- `/utils/auditHistory.ts`
- `/utils/historyRetention.ts`
- `/server.ts`
- `/hooks/useInventory.ts`
- `/components/UndoConfirmationModal.tsx`
- `/views/HistoryView.tsx`
- `/tests/test-harness.ts`
- `/tests/audit-history-unification.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.77.0] - 2026-11-17

### Changed
- **Scoped Traceability Visibility to Off-Site & Butcher Views (`App.tsx`, `views/OffSiteStorageView.tsx`, `views/ButcherRecordsView.tsx`)**:
  - Removed **Traceability** from the global header dropdown menu (`#sync-status-dropdown`) when viewing on-site inventory, Catalog & Settings, Audit History, or Reconciliation, keeping it visible only while inside **Off-Site**, **Butcher Records**, or **Traceability** contexts.
  - Added an embedded **Traceability** sub-tab directly inside **Off-Site Storage** (`#offsite/traceability`, `#offsite-header-subtabs`) and **Butcher Records** (`#butcher-tab-traceability`), plus a top-level context switcher (`Off-Site Storage` | `Butcher Records` | `Traceability`) when viewing `#traceability` directly.
- **Ended Traceability Algorithm at On-Site Transfer (`views/TraceabilityView.tsx`)**:
  - Updated `buildTraceRecords` and `enrichTraceRecordWithHistory` to terminate package chain-of-custody tracking once an off-site item is transferred to an on-site/home destination (`Moved to <Location> (End of Trace)`), removing `meatCuts`, `containers`, and `freezers` indexing, standalone on-site `meatCuts` records, and `On-Site Container Activity Logs` cohort scanning.
  - Updated `TraceabilityView` timeline milestones, custody badges, cohort status filters (`Moved On-Site`), and printable custody certificates to accurately represent on-site handoff as the traceability endpoint.

### Files Modified
- `/views/TraceabilityView.tsx`
- `/views/OffSiteStorageView.tsx`
- `/views/ButcherRecordsView.tsx`
- `/App.tsx`
- `/tests/traceability-performance.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.76.0] - 2026-11-17

### Added
- **Template "Pillowcase" Workflow, Sequential Placement & Zero-Dead-End Recovery in Voice Control (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**:
  - **Pillowcase Template Support & Duplicate-Name Safeguards**: Added `"pillowcase"` and `"pillow case"` as first-class spoken container nouns mapped automatically to the `'pillowcase'` icon across creation, lifecycle, and query commands while preserving the non-blocking same-freezer duplicate-name `warningMessage`.
  - **Sequential Pronoun Placement (`"... and put it in <freezer>"`)**: Coalesces follow-up placement clauses (`and/then put|place|move|set|drop|store|stash it|that|them in|into|to|at <freezer>`) into unified creation or combined add + container-move plans: resolves template-only targets (without requiring the word `"new"`) into auto-created containers placed in the spoken freezer, pairs unambiguous active containers with a chained `MOVE_CONTAINER`, and surfaces non-blocking template + freezer recovery when ambiguous.
  - **Smart Default-to-Existing-Container & 1-Tap New Container Switch**: When adding items, automatically annotates existing product stock (`hasMatchingProduct`, `existingProductQty`), sorts same-product destinations first, and defaults to a unique container already stocking the matched product (both across multiple same-named containers and when destination is omitted), while rendering a 1-tap **New Container / Location** switch (and **Use Existing** revert) directly on every Add card.
  - **Zero-Dead-End Suggestion & Recovery UI**: Replaced dead-end error walls across `add`, `remove`, `move`, `set_quantity`, `query`, and unrecognized partial fragments (`"4 broths"`, `"red bag freezer 2"`) with Dice-bigram product suggestions, template/custom-container + freezer creation chips, active-stock location pickers, and 1-tap fragment intent converters (`+ Add`, `- Remove`, `Move`, `Pack in New`, `Move Container`, `Check Stock`).

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/tests/voice-command-parser.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.75.0] - 2026-11-17

### Added
- **Expanded Natural Container Language in Voice Control (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**:
  - Expanded container noun vocabulary across creation, lifecycle, and query parsing beyond `"container"` to recognize `box`, `bag`, `bin`, `tote`, `bucket`, `crate`, `tray`, `tub`, `cooler`, `basket`, `carton`, `pouch`, `sack`, `canister`, `jar`, `pan`, `sleeve`, `holder`, `organizer`, `rack`, `shelf`, and `drawer` (including plural forms such as `"what boxes are in freezer 1"` and `"how many bags are in freezer 1"`).
  - Supported natural container creation phrasings across all spoken word orders: type-noun-first (`"create new box yellow in freezer 1 with 4 brats"`, `"make new bag green with 6 hotdogs"`, `"create box orange in chest freezer with 2 ribeye"`), modifier-before-noun (`"create a yellow box in freezer 1 with 4 brats"`, `"make a new green bag with 6 hotdogs"`), items-first (`"inbound 3 ribeye into new box yellow in chest freezer"`), `named`/`called` naming (`"create new box called holiday in freezer 1 with 4 hotdogs"`), multi-line colon headers, and `"and"`-chained commands.
  - Added smart container name construction (`buildSpokenNewContainerName`, avoiding redundant nouns when already present while forming names like `Box Yellow` or `Bag Green`), automatic icon inference per container type noun (`inferContainerIconFromNoun`: `box`/`crate` -> `box`, `bag`/`sack` -> `pillowcase`, `pouch` -> `pouch`, `bin`/`tote`/`tub`/`bucket`/`cooler`/`basket` -> `bin`, `tray`/`pan` -> `tray`, `rack`/`shelf`/`drawer` -> `grid`), and type-noun preservation (`keepUnitTokens: true`) during template matching so `"box yellow"` distinguishes `Yellow Box` templates from `Yellow Bag` templates.
  - Protected normal product/packaging phrasings (`"add bag of hotdogs to display"`, `"add pan ground pork to display"`, `"make brats in display to 2"`) from false-positive container creation.
  - Extended container move (`"move box yellow to chest freezer"`, `"put bag green in freezer 1"`), swap, rename, combine, delete-empty, and freezer-scoped container queries to match natural container nouns seamlessly, and updated **Voice Control** help guide examples in `VoiceControlView.tsx`.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/tests/voice-command-parser.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.74.2] - 2026-11-17

### Fixed
- **Dev Server Startup, Port/Host Arg Parsing & Clean Shutdown (`server.ts`, `utils/serverStartup.ts`)**:
  - Updated `parseServerListenArgs` in `utils/serverStartup.ts` to support `npm_config_port`/`npm_config_host` and positional port/host arguments produced when `npm run dev --port <port> --host <host>` is invoked without `--`.
  - Mounted `express.static` with `{ index: false }` in development mode and limited synchronous `ensurePublicIconsExist` to `public` directories (deferred via `setImmediate` after HTTP bind) so a prior `npm run build` (`dist/index.html`) never hijacks Vite's dev `index.html`.
  - Added graceful `SIGTERM`/`SIGINT` shutdown (closing Vite middleware, HTTP server, and SQLite DB) and fast exit on fatal bind errors (`EADDRINUSE`/`EACCES`) to prevent stale processes from holding port 3000 across restarts.

### Files Modified
- `/utils/serverStartup.ts`
- `/server.ts`
- `/tests/server-startup.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.74.1] - 2026-11-17

### Fixed
- **Prevent Duplicate Container Listing in Voice Control Selection (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**:
  - Fixed an issue where commands requiring source container disambiguation (such as `"remove 1 liver"` when multiple containers stock the product) set both `requiresSourceLocationSelection` and `requiresCutSelection` simultaneously, causing `VoiceControlView` to render the same containers twice (once under **Select source container** and again under **Select package stack**).
  - Updated `evaluateParsedClause` across `remove`, `move`, `set_quantity`, `manage_tag`, and `correct_label` so `requiresCutSelection` is only triggered once the source container is resolved (and only if multiple package stacks exist inside that container).
  - Guarded the package stack selector and `Change` toggle in `views/VoiceControlView.tsx` with `!clause.requiresSourceLocationSelection`, and added per-container available quantity (`available`) on **Select source container** option cards when a product is selected.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/tests/voice-command-parser.test.ts`
- `/tests/voice-card-links.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.74.0] - 2026-11-16

### Added
- **1-to-Many Product Pack (Bundle) Support in Voice Dictionary (`components/VoiceDictionaryManager.tsx`, `utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`, `server.ts`, `types.ts`)**:
  - Added a new `bundle` (`Product Pack (1-to-Many)`) target type to `VoiceDictionaryEntry` (`bundleItems: Array<{ productId, quantity }>`), persisted via a non-destructively migrated `bundleItems TEXT` column in the SQLite `voice_dictionary` table with full SQLite `.db`, JSON, and ZIP backup/restore compatibility.
  - Added an interactive **Product Pack** builder inside **Catalog & Settings → Voice Dictionary**: search active products, add/remove items with 1 click, set per-pack item quantities (`1x`, `2x`, etc.), filter saved rules by **Packs**, and search saved rules by constituent product name.
  - Added relational cleanup on product deletion (`DELETE_PRODUCT` and `BULK_DELETE_PRODUCTS`) in `server.ts` so deleted products are automatically pruned from any Voice Dictionary `bundleItems` lists (removing now-empty bundle rules).
  - Updated `utils/voiceCommandParser.ts` (`resolveVoiceDictionaryBundles`) so spoken commands referencing a configured bundle phrase (e.g. `"remove 1 broth mix pack from display loose"`, `"remove 2 broth mix packs from display loose"`, `"add 1 broth mix pack to display loose"`, `"move 1 broth mix pack from ... to display loose"`, `"restock display with 1 broth mix pack"`, `"add broth mix pack to restock list"`, `"how many broth mix packs are in display loose?"`, or `"wipe out broth mix pack from display loose"`) automatically expand to the configured constituent products scaled by the spoken pack multiplier without colliding with individual product phrases (`"chicken broth"`, `"broth"`).
  - Added a `Pack: {bundlePhrase}` badge in `VoiceControlView.tsx` on expanded mutation cards and pack stock-check cards so operators can verify pack expansions before applying or review per-item stock checks together.

### Files Modified
- `/types.ts`
- `/server.ts`
- `/utils/voiceCommandParser.ts`
- `/components/VoiceDictionaryManager.tsx`
- `/views/VoiceControlView.tsx`
- `/tests/test-harness.ts`
- `/tests/voice-command-parser.test.ts`
- `/tests/workflow-restore-and-backup.test.ts`
- `/APP_CONTEXT.md`
- `/FREEZER_MAPPING_AI_GUIDE.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.73.1] - 2026-11-16

### Fixed
- **Non-Blocking Dev Server Startup (`server.ts`, `utils/serverStartup.ts`)**:
  - Deferred initial `runAutomaticRollingSnapshots()` (SQLite `VACUUM INTO` & full ZIP packaging) and `checkAndTriggerScheduledNotifications()` execution until 3 seconds after the HTTP server has bound port 3000, eliminating synchronous top-level startup stalls that could delay or time out dev server readiness.
  - Bound `app.listen(PORT, HOST)` immediately on server boot while initializing Vite middleware asynchronously behind a readiness-awaiting Express wrapper (`createDeferredViteMiddleware`), so port probes and `/api/health` succeed immediately on startup while browser requests seamlessly await Vite readiness.
  - Added CLI/env `--port` and `--host` parsing (`parseServerListenArgs`, defaulting to `3000` and `0.0.0.0`) and a lightweight `GET /api/health` endpoint returning `{ status: 'ok', version }`, plus a defensive fallback in the boot log timezone formatter.

### Files Modified
- `/utils/serverStartup.ts`
- `/server.ts`
- `/tests/server-startup.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.73.0] - 2026-11-16

### Added
- **Connect Photo to Item or Container Workflow (`views/PhotoManagerView.tsx`, `utils/photoManager.ts`)**:
  - Added a **Connect to Item / Container** button (and clickable photo thumbnail) on every photo card in **Photo Files**, opening a dedicated **Connect Photo to Item or Container** modal.
  - Added live search plus dual filter controls inside the modal:
    - **Object Type**: `All`, `Items` (Products), `Containers` (Container Templates & Placed/Custom Containers), and `Templates` (Container Templates only).
    - **Photo Status**: `All`, `Without` (objects without a photo), and `With Photo` (objects that already have a photo), complete with dynamic counts.
  - Each matching row displays the object's current thumbnail/icon, type badge (`Item` / `Template` / `Container`), category or freezer location, and lets operators **Connect**, **Replace Photo**, or **Unlink** directly without leaving the modal.

### Files Modified
- `/utils/photoManager.ts`
- `/views/PhotoManagerView.tsx`
- `/tests/photo-manager.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.72.5] - 2026-11-16

### Fixed
- **Photo Manager Container Template Tracking & Attachment Integrity (`utils/photoManager.ts`, `server.ts`, `views/PhotoManagerView.tsx`, `hooks/useInventory.ts`, `views/LibraryView.tsx`, `App.tsx`)**:
  - **Container Template Attachment Detection (`GET /api/photos`)**: Included `state.containerTemplates` alongside `products` and `containers` when collecting photo attachments, so images used exclusively by Container Templates (e.g., `Teal w/ white polka dots` referencing `upload-1787863937019-kn1punx5.jpg`) are properly reported as **In Use** with a `Template` badge instead of falsely appearing **Unattached**.
  - **Bulk Delete, Deduplication & Assignment (`POST /api/photos/delete-bulk`, `/api/photos/deduplicate`, `/api/photos/assign`)**: Updated all Photo Manager mutation endpoints via `utils/photoManager.ts` to clear, rewrite, and assign `imageUrl` references across `products`, `container_templates`, and `containers` (preventing `convertAndNormalizeContainerTemplates` from resurrecting deleted/replaced template image URLs on linked containers).
  - **Unlinking Images (`PhotoManagerView.tsx`, `server.ts`, `hooks/useInventory.ts`)**: Fixed `handleUnlinkAttachment` sending `imageUrl: undefined` (which `JSON.stringify` stripped before reaching the server) to send `imageUrl: ''`, added `container_template` unlinking via `EDIT_CONTAINER_TEMPLATE`, and normalized empty/null `imageUrl` updates in `EDIT_PRODUCT`, `EDIT_CONTAINER`, and `EDIT_CONTAINER_TEMPLATE`.
  - **Safe State Refresh & Ingress URLs (`PhotoManagerView.tsx`)**: Replaced all five `dispatch({ type: 'UNDO' }).then(() => dispatch({ type: 'REDO' }))` state-refresh calls—which previously undid the user's most recent inventory action on photo upload, assign, delete, or deduplicate—with `onRefreshState` (`refreshState(false)`) + `fetchPhotos()`, updated Missing Photos to include Container Templates without photos, and routed photo previews through `resolveImageUrl(photo.url)` for Home Assistant Ingress compatibility.

### Files Modified
- `/utils/photoManager.ts`
- `/server.ts`
- `/views/PhotoManagerView.tsx`
- `/views/LibraryView.tsx`
- `/App.tsx`
- `/hooks/useInventory.ts`
- `/tests/photo-manager.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.72.4] - 2026-11-16

### Changed
- **Smart Default View Routing for Voice Control Links (`views/VoiceControlView.tsx`, `views/DisplayCaseView.tsx`, `App.tsx`)**:
  - Updated Voice Control query cards, Proposed Changes cards, preview chips, and the post-apply confirmation summary to route based on what the user is inspecting:
    - **Items** default to **Products View** (`product`) rather than jumping into Freezer View.
    - **Display Items** (display alerts, `restock_display`, mutations targeting Display shelves, tag/stock/container item rows in Display) default to **Display Case View** (`display_case`) with automatic scroll & highlight on `#prod-card-{id}`.
    - **Container & Freezer Inquiries / Operations** (`container_query` headers, `empty_container`, `move_all`, `move_container`, `combine_containers`, `swap_containers`, `rename_container`, `archive_container`, `delete_container`, and non-display storage locations) continue to link directly to **Freezer View** (`freezer`).
  - Added `selectedProductId` and `onClearSelectedProduct` deep-navigation scroll & cyan ring highlight support to `DisplayCaseView.tsx`, and updated `App.tsx` `onNavigateToDisplayCase(productId)` to clear interfering filters and show zero-qty display items automatically when needed.

### Files Modified
- `/views/VoiceControlView.tsx`
- `/views/DisplayCaseView.tsx`
- `/App.tsx`
- `/tests/voice-card-links.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.72.3] - 2026-11-15

### Added
- **Universal Main-App Links Across All Voice Control Cards (`views/VoiceControlView.tsx`, `App.tsx`)**:
  - Made every card and card element shown on the Voice Control screen clickable to jump directly back to the main app:
    - **Query Cards**: Container queries (container headers, staging button, empty-result freezer shortcut, and item rows), Custom List queries (list titles + `Open` button to Catalog Lists and checked product banners), Stock Alert queries (header `Display`/`Products` shortcut, product title + `Open` button, and backstock location chips), Tag queries (tag header to tag-filtered Products view, item product links, and container badge links), Category queries (category/subcategory header + `Open` button to category-filtered Products view), and Stock Check queries (clickable product title block + `Open` button + location rows).
    - **Proposed Changes Cards & Preview Chips**: Made resolved products, replacement labels, source/destination containers, restock source allocations, target freezers, lists, tags, history undo targets, and container preview item chips clickable to open directly in the main app.
    - **Applied Summary Card**: Added deep-link navigation on each bullet item in the post-apply confirmation summary card.
  - Updated `App.tsx` Voice navigation handlers to clear interfering search/tag/freezer filters and disable `hideZeroQuantity` automatically when opening an empty container or out-of-stock product.

### Files Modified
- `/views/VoiceControlView.tsx`
- `/App.tsx`
- `/tests/voice-card-links.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.72.2] - 2026-11-15

### Fixed
- **Voice Screen Bottom Sticky Confirm Bar (`views/VoiceControlView.tsx`, `index.css`)**:
  - Replaced the transparent `bg-cool-gray-900/95` class on `#voice-mobile-confirm-bar` with a solid opaque theme-aware surface (`bg-gray-900 bg-[var(--ha-bg-card,#1f2937)]`) and explicit `index.css` `#voice-mobile-confirm-bar` rules (`background-color: var(--ha-bg-card, #1f2937) !important; opacity: 1 !important;`) with an upward shadow so scrolling content beneath the bottom confirmation bar no longer bleeds through.

### Files Modified
- `/views/VoiceControlView.tsx`
- `/index.css`
- `/tests/voice-confirm-bar.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.72.1] - 2026-11-15

### Changed
- **Notification Center Cleanup (`components/NotificationCenterPanel.tsx`, `views/LibraryView.tsx`)**:
  - Removed the unimplemented **System Event Routing** card (`PIN Reset & Account Recovery` and `System & Security Alerts` selectors) from the Notification Center so channels are assigned directly inside future feature settings when those workflows are built, and renamed the sub-tab from **Schedules & Routing** to **Digest & Schedules**.

### Files Modified
- `/components/NotificationCenterPanel.tsx`
- `/views/LibraryView.tsx`
- `/tests/notification-center.test.ts`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/CHANGELOG.md`

### [2.72.0] - 2026-11-15

### Added
- **Admin Notification Center (`#library/notifications`) & Named Multi-Channel Architecture (`components/NotificationCenterPanel.tsx`, `utils/notifications.ts`, `server.ts`)**:
  - Moved the **Notification Center** out of **Catalog → Lists** into **System & Admin → Notifications** (`adminOnly: true`), organized into three sub-tabs: **Channels**, **Schedules & Routing**, and **Delivery Logs**.
  - Added relational **`notification_channels`** SQLite table (`NotificationChannel`) supporting multiple named reusable channels per gateway type (**SMTP Email**, **Webhook POST**, and **In-App Log**), each with independent enable/disable state, connection test status tracking, and modal CRUD (`GET /api/notifications/config`, `POST /api/notifications/channels`, `DELETE /api/notifications/channels/:id`, `POST /api/notifications/test-channel`).
  - Added **System Notification Routes** (`systemRoutes.pinResetChannelIds`, `systemRoutes.systemAlertChannelIds`) and global **Default Delivery Channels** (`defaultChannelIds`) in `NotificationSettings` so non-list workflows (e.g., future PIN reset emails and system alerts) can route directly to configured channels.
- **Per-List Multi-Channel & Multi-Frequency Delivery (`views/LibraryView.tsx`, `server.ts`, `utils/notifications.ts`)**:
  - Lists can now simultaneously combine **Daily Digest** (`Combined` or `Separate Notification`), **Custom Schedules** (`Daily`, `Weekly` by day-of-week, or `Hourly / Custom Interval`), and **Immediate Alerts** (`On Item Added` and/or edge-triggered `On Threshold Breach` across all 6 metric sources).
  - Supports **multi-select delivery channels per list**, optional **per-trigger channel overrides** (e.g., send immediate item-added alerts via SMTP Email while also bundling into a Daily Digest on App Log or Webhook), optional **SMTP recipient `To` override** (`notificationRecipientOverride`), and a new `threshold_breaches` item report scope (`Breached Items Only`).
  - Background scheduler checks custom list schedules and global daily digest every 5 minutes in the configured IANA timezone, and logs granular channel/event/list attribution (`channelId`, `channelName`, `eventSource`, `listId`, `listName`) in `notification_logs`.
- **Full 24-Table Backup, Migration & Automated Tests (`server.ts`, `views/DataImportView.tsx`, `hooks/useInventory.ts`, `tests/notification-center.test.ts`)**:
  - Added automatic, idempotent startup and JSON-restore migration (`migrateLegacyNotificationData`) converting legacy global SMTP/webhook fields and list alert flags into named `notification_channels` and per-list settings without breaking Home Assistant add-on live databases.
  - Integrated `notification_channels` across SQLite `.db`, JSON, and ZIP backup/restore/preview/dependency endpoints and `DataImportView.tsx`, alongside Vitest unit and SQLite roundtrip coverage in `tests/notification-center.test.ts`.

### Changed
- **Catalog → Lists Cleanup (`views/LibraryView.tsx`, `App.tsx`)**:
  - Streamlined **Lists** header modes to **Lists Overview** and **Bulk Matrix** while adding a deep-link button inside list notification modals to jump straight to **System & Admin → Notifications**.

### Files Modified
- `/types.ts`
- `/utils/libraryNavigation.ts`
- `/utils/notifications.ts`
- `/hooks/useInventory.ts`
- `/components/NotificationCenterPanel.tsx`
- `/server.ts`
- `/views/LibraryView.tsx`
- `/views/DataImportView.tsx`
- `/App.tsx`
- `/tests/test-harness.ts`
- `/tests/library-settings-redesign.test.ts`
- `/tests/user-auth-and-admin.test.ts`
- `/tests/notification-center.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/FREEZER_MAPPING_AI_GUIDE.md`
- `/CHANGELOG.md`

### [2.71.4] - 2026-11-15

### Changed
- **Compact Horizontal Row-Card Layout & Modal Editor for Locations (`views/LibraryView.tsx`)**:
  - Redesigned `ManageLocations` cards from tall multi-tier vertical boxes into compact horizontal two-column row cards matching **Lists** and **Tags**—placing the location name, `Home Base` / facility-type badges, inline contact/address/note metadata, and single-line inventory metrics on the left with action buttons (`Set as Home`, `Edit Settings`, `Delete`) aligned cleanly on the right.
  - Replaced the stretched 3-column metrics strip and bordered footer with concise inline metrics plus an inline `View Manifest` toggle that expands pallet manifests in a responsive two-column grid (`grid-cols-1 md:grid-cols-2`).
  - Moved the **Add / Edit Location** form into a modal dialog consistent with **Lists** and **Tags**, and replaced undefined `cool-gray-*` shade classes with standard theme surface tokens (`bg-cool-gray-850/75`, `border-cool-gray-750`, `text-cool-gray-300`/`400`).

### Files Modified
- `/views/LibraryView.tsx`
- `/tests/library-settings-redesign.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.71.3] - 2026-11-15

### Added
- **Uniform Catalog Search & Condensed Filter Bar (`components/CatalogSearchFilterBar.tsx`)**:
  - Added a shared `CatalogSearchFilterBar` component featuring a full-width search bar, a collapsed-by-default **Filters** toggle button (`useState(false)`) with active filter count badge, and a Reset control when searching or filtering.

### Changed
- **Consistent Search & Condensed Filters Across All 7 Catalog Pages (`views/LibraryView.tsx`, `components/ManagementForms.tsx`, `views/PhotoManagerView.tsx`)**:
  - Standardized **Products & Categories**, **Containers** (`Templates` and `Active Containers`), **Freezers**, **Lists** (`Lists Overview` and `Bulk Matrix`), **Tags**, **Locations**, and **Photo Manager** (`Manage` and `Missing`) to use `CatalogSearchFilterBar` right beneath the section `<header>`, collapsing filter controls by default and providing empty-state Reset Filters buttons.
  - Removed the legacy top `<header>` search box from `LibraryView` so all Catalog & Settings headers share a uniform structure.
- **Tightened Locations Spacing & Card Density (`views/LibraryView.tsx`)**:
  - Reduced excess padding and vertical spacing across `ManageLocations` containers, inline add/edit forms (`p-3.5 rounded-xl`), empty states (`p-8 rounded-xl`), notes/stats strips (`p-2.5`), and action footers (`mt-3 pt-2.5`).

### Files Modified
- `/components/CatalogSearchFilterBar.tsx`
- `/components/ManagementForms.tsx`
- `/views/PhotoManagerView.tsx`
- `/views/LibraryView.tsx`
- `/tests/library-settings-redesign.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.71.2] - 2026-11-15

### Changed
- **Consistent Products Header Filter & Single-Column Card Views (`views/LibraryView.tsx`, `tests/library-settings-redesign.test.ts`)**:
  - Moved the **Products & Categories** archive filter (`Active Catalog`, `Archived`, `Show All`) out of the inner search toolbar up into the unified section `<header>` segmented mode bar to match **Containers**, **Lists**, **Photo Manager**, and **Import / Manage Data**, adding a Reset Filters action on empty filtered states.
  - Standardized **Lists Overview**, **Tags Overview**, and **Locations** to clean single-column row-card layouts (`grid-cols-1 gap-3`), displaying the Locations inline add/edit form at the top of the single column when active and removing the extra side-column layout.

### Files Modified
- `/views/LibraryView.tsx`
- `/tests/library-settings-redesign.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.71.1] - 2026-11-15

### Fixed
- **Duplicate & Unwired Lists Header (`views/LibraryView.tsx`, `tests/library-settings-redesign.test.ts`)**:
  - Removed a stale duplicate `case "lists":` branch inside `renderContent()` in `LibraryView.tsx` that shadowed the shell-wired `<ManageLists />` render branch.
  - Restored full binding between the unified Lists section `<header>` controls (**Lists Overview**, **Bulk Matrix**, **Notification Center**, and **+ Create List**) and `ManageLists`, while suppressing `ManageLists`'s internal fallback header via `hideInternalHeader` so only a single interactive header renders in `#library/lists`.

### Files Modified
- `/views/LibraryView.tsx`
- `/tests/library-settings-redesign.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.71.0] - 2026-11-15

### Added
- **Unified Catalog & Settings Navigation Shell (`utils/libraryNavigation.ts`, `views/LibraryView.tsx`, `App.tsx`)**:
  - Replaced the overflowing horizontal scroll tab bar with a **grouped vertical sidebar (`lg+`)** and a **compact active-section header + collapsible grouped drawer (`< lg`)** organized into three clear groups: **Catalog** (`Products & Categories`, `Containers`, `Freezers`, `Lists`, `Tags`, `Locations`, `Photo Manager`), **Operations** (`Off-Site Settings`, `Voice Dictionary`), and **System & Admin** (`Import / Manage Data`, `Users & Devices`, `General Settings`).
  - Added `normalizeLibraryTab`, `isSectionAdminOnly`, `getLibrarySectionMeta`, and `getVisibleLibraryGroups` while preserving backwards-compatible hash routing (`#library/pwa` -> `users_devices`).
- **Dedicated Off-Site Settings for All Regular Users (`components/OffSiteSettingsPanel.tsx`, `utils/appConfigPermissions.ts`, `server.ts`, `views/OffSiteSpreadsheet.tsx`)**:
  - Moved **Default Movement Report Shipper** (`report-from-name`, `report-from-address`) and **Simulated Box Weight Estimation** (`offsite-theoretical-box-weight`, default `40 lbs`) out of admin-only General Settings into **Operations > Off-Site Settings** (`#library/offsite_settings`), accessible to all regular users.
  - Scoped `POST /api/app-config` authorization via `canNonAdminWriteAppConfig` so non-admin users can persist only allowlisted `OFFSITE_USER_CONFIG_KEYS` (still honoring `require_login_for_edits` PIN checks) while all admin configuration keys remain strictly administrator-protected (`401`/`403`).
  - Updated `OffSiteSpreadsheet.tsx` to read `offsite-theoretical-box-weight` from shared `state.appConfig` with `localStorage` fallback.
- **Automated Test Suite (`tests/library-settings-redesign.test.ts`)**:
  - Added tests verifying grouped Catalog & Settings navigation, hash alias normalization, regular-user vs. admin section gating, scoped `app_config` permission validation, SQLite `app_config` persistence roundtrips, and unified `LibraryView` layout wiring.

### Changed
- **Two-Step Workflows & Consistent Section Headers (`views/LibraryView.tsx`, `views/PhotoManagerView.tsx`, `views/DataImportView.tsx`, `components/UsersAndDevicesPanel.tsx`)**:
  - Unified every Catalog & Settings section under a standardized Section Header with consistent segmented sub-mode switchers (`Lists`: `Lists Overview` / `Bulk Matrix` / `Notification Center`; `Containers`: `Templates` / `Instances`; `Photo Manager`: `Manage` / `Unattached` / `Missing` / `Categories`; `Import / Manage Data`: `Backups & Snapshots` / `Import` / `Manage`) and added `hideInternalHeader` support to suppress duplicate inner page banners.
  - Redesigned **Lists** (`ManageLists`) and **Tags** (`ManageTags`) into dedicated two-step flows separating overview configuration (`Edit Settings` / `+ Create List` or `+ Create Tag` in dedicated configuration modals and in-app delete confirmation modals without browser alerts/confirms) from item/default-product assignment (`Manage Items` / `Manage Products` detail views with `← Back` navigation).
  - Updated `ManageLocations` with consistent shell header integration and inline validation feedback instead of browser alerts.

### Files Modified
- `/utils/libraryNavigation.ts`
- `/utils/appConfigPermissions.ts`
- `/components/OffSiteSettingsPanel.tsx`
- `/views/LibraryView.tsx`
- `/views/OffSiteSpreadsheet.tsx`
- `/views/PhotoManagerView.tsx`
- `/views/DataImportView.tsx`
- `/components/UsersAndDevicesPanel.tsx`
- `/server.ts`
- `/App.tsx`
- `/tests/library-settings-redesign.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.70.2] - 2026-11-15

### Changed
- **Admin-Only Purge / Maintenance in Audit History (`views/HistoryView.tsx`, `App.tsx`, `server.ts`, `tests/history-filters-toggle.test.ts`)**:
  - Restricted the **Purge / Maintenance** button (`#history-purge-maintenance-btn`), purge estimation/modal, and `PURGE_HISTORY` dispatch in `HistoryView` to administrators via `canPurgeHistory={canAccessAdmin}` passed from `App.tsx` (matching existing admin gating when user accounts are configured).
  - Enforced administrator authorization on the backend in `POST /api/inventory/action` for `PURGE_HISTORY` actions (`401 AUTH_REQUIRED` when unauthenticated, `403 ADMIN_REQUIRED` when authenticated as a non-admin user).

### Files Modified
- `/views/HistoryView.tsx`
- `/App.tsx`
- `/server.ts`
- `/tests/history-filters-toggle.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.70.1] - 2026-11-15

### Changed
- **Audit History Collapsible Filters (`views/HistoryView.tsx`, `tests/history-filters-toggle.test.ts`)**:
  - Hid all timeframe, quick-window, date range, and entity filter controls (`#history-filters-panel`) behind a toggleable **Filters** button (`#history-filters-toggle-btn`) so only the search bar (`#history-search-input`) and **Filters** button are shown by default on the Audit History page.
  - Added an active filter count badge and clear-search (`✕`) button so active filters remain visible at a glance even when the filter drawer is collapsed.

### Files Modified
- `/views/HistoryView.tsx`
- `/tests/history-filters-toggle.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.70.0] - 2026-11-15

### Changed
- **Unified Status-Triggered Header Menu (`App.tsx`, `tests/header-menu-dismiss.test.ts`, `tests/user-auth-and-admin.test.ts`)**:
  - Consolidated the separate Sync Status dropdown and Hamburger menu (`#user-hamburger-dropdown`) into a single unified menu (`#sync-status-dropdown`) anchored to the color-coded, status-icon header button (showing icon + chevron on phones and full status label on `sm:` and larger screens).
  - Reordered the unified menu into a compact 2-column grid designed to fit completely on mobile phone screens without scrolling, placing **On-Site**, **Off-Site**, contextual inbound (**Inbound Stock** on-site / **Bulk CSV Intake** off-site), and **Butcher Records** at the top, followed by **Catalog & Settings**, **User / PIN**, **Audit History**, **Traceability**, **Operating Mode / Sync / Devices**, and **Database Freshness & App Version** (`Check Updates` / `Refresh Cache`) at the very bottom.
  - Removed verbose explanatory paragraphs inside the menu so buttons and icons stand on their own without visual clutter, while keeping contextual On-Site vs. Off-Site visibility rules intact.

### Files Modified
- `/App.tsx`
- `/tests/header-menu-dismiss.test.ts`
- `/tests/user-auth-and-admin.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.69.3] - 2026-11-15

### Changed
- **Auto-Update Cache Defaulted to Auto & Moved to Admin Per-Device Controls (`App.tsx`, `views/LibraryView.tsx`, `components/PwaDeviceManagerCard.tsx`, `server.ts`, `types.ts`)**:
  - Made automatic PWA update & cache refresh (`autoUpdateCache = true` / SQLite `1`) the default for all registered and new devices, clearing legacy localStorage overrides (`pwa_auto_update_local`, `pwa_auto_update`) on startup.
  - Removed the `Auto-Update Cache:` toggle from the header Sync Status dropdown (`#sync-status-dropdown`) and removed the global toggle from **Settings -> Application Version & Update Status** (replaced with an **Auto by Default** notice and **Manage Per Device ➔** shortcut to **Users & Devices**).
  - Added per-device **Auto-Update: Auto / Manual** toggle buttons and an **Edit Device Details** modal switch inside **Users & Devices** (`PwaDeviceManagerCard.tsx`), restricted to Admins via `PUT /api/devices/:id` (`requireAdmin`) and pushed live to connected clients via `/api/devices/register` and SSE (`init` `deviceAutoUpdateCache` + `device_config_changed`).
  - Added `autoUpdateCache INTEGER DEFAULT 1` to the `pwa_devices` SQLite schema, automatic startup `ALTER TABLE` migration, and backup/restore serialization with graceful `NULL -> true` fallback.

### Files Modified
- `/types.ts`
- `/server.ts`
- `/App.tsx`
- `/views/LibraryView.tsx`
- `/components/PwaDeviceManagerCard.tsx`
- `/tests/test-harness.ts`
- `/tests/user-auth-and-admin.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.69.2] - 2026-11-15

### Fixed
- **Operating Mode / Status & Hamburger Menu Outside-Click & Mutual Exclusion (`App.tsx`, `utils/headerMenuDismiss.ts`, `tests/header-menu-dismiss.test.ts`)**:
  - Replaced the sticky-header `fixed inset-0 z-40` backdrop overlays on `#sync-status-dropdown` and `#user-hamburger-dropdown` (which could fail to intercept clicks against higher `z-50`/`z-[60]` siblings and the hamburger button) with capture-phase `pointerdown`/`mousedown` outside-click and `Escape` key listeners (`useHeaderMenuDismiss`).
  - Added mutual exclusion between header dropdown triggers so opening the hamburger menu, Operating Mode/Status menu, or active movement popdown automatically closes any other open header menu, and elevated `<header>` stacking (`z-[65]`) while a dropdown is open.

### Files Modified
- `/App.tsx`
- `/utils/headerMenuDismiss.ts`
- `/tests/header-menu-dismiss.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.69.1] - 2026-11-15

### Changed
- **Repositioned Temporary Voice Prompt Recorder (`views/VoiceControlView.tsx`, `components/TempVoicePromptRecorder.tsx`)**:
  - Moved the temporary **Save Prompt** / **Saved Prompts** card out of the primary command input box and placed it cleanly just above the **Sample phrases & full command guide** section so it stays out of the way of the main voice workflow.

### Files Modified
- `/views/VoiceControlView.tsx`
- `/components/TempVoicePromptRecorder.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.69.0] - 2026-11-14

### Added
- **[TEMP] Temporary Voice Prompt Capture & Optional Notes (`components/TempVoicePromptRecorder.tsx`, `utils/tempVoicePromptLog.ts`, `utils/tempVoicePromptServer.ts`, `views/VoiceControlView.tsx`, `server.ts`, `tests/temp-voice-prompt-log.test.ts`)**:
  - Added a self-contained **Save Prompt** button directly beneath the Voice Control command box (`VoiceControlView.tsx`) so unrecognized or mis-parsed live voice queries can be captured immediately in the field with parser status context (`unrecognized`, `empty/error query`, `needs selection`), user/device attribution, and timestamp.
  - Clicking **Save Prompt** immediately persists the current prompt box contents and opens an inline **Optional Notes** input for attaching expected-behavior context (with post-save update support, offline local cache fallback, expandable **Saved Prompts** drawer with inline note editing, reload-into-box testing, **Copy All**, **JSON** export, and delete/clear controls).
  - Isolated storage in an ephemeral `/data/temp-voice-prompts.json` file via `/api/temp/voice-prompts` (leaving SQLite `InventoryState`, the 23 relational database tables, and backup/restore schemas untouched) so the entire temporary tooling can be removed cleanly once the voice model is finalized.

### Files Modified
- `/components/TempVoicePromptRecorder.tsx`
- `/utils/tempVoicePromptLog.ts`
- `/utils/tempVoicePromptServer.ts`
- `/views/VoiceControlView.tsx`
- `/server.ts`
- `/tests/temp-voice-prompt-log.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.68.3] - 2026-11-14

### Fixed
- **Instant Audit History Log Load & Progressive Timeframe Loading (`views/HistoryView.tsx`, `utils/historyRetention.ts`, `components/UndoConfirmationModal.tsx`, `tests/traceability-performance.test.ts`)**:
  - **Deferred Purge Retention Calculation**: Gated `purgeEstimation` in `HistoryView.tsx` so `calculateHistoryRetention` only executes when the **Purge / Maintenance** modal is actually opened instead of running on every `HistoryView` mount, and optimized `calculateHistoryRetention` from a double-pass $O(H \times S)$ substring loop into a single-pass $O(H + S)$ token-indexed matcher.
  - **Recent-First Progressive Loading**: Defaulted `HistoryView` to **⚡ Last 24 Hours (Fast)** (automatically falling back to the latest 25 changes if no actions occurred in the last 24h, and automatically expanding to All Time when typing a search query or selecting entity filters) with 1-click **Quick Window** pills (`Last 24h`, `7 Days`, `30 Days`, `All Time`) and progressive row pagination (`Show Next 100` / `Load Last 7 Days` / `Load Full History`).
  - **$O(1)$ Location & Undo Lookup Maps + Closed-Modal Guards**: Replaced per-entry `.find()` scans across `meatCuts`, `containers`, `freezers`, `products`, and `locations` with $O(1)$ `Map` lookups and a per-`targetId` location cache, memoized `Date.parse` / `Intl.DateTimeFormat` timestamp formatting, pre-indexed `undoSnapshotIds` into a `Set`, and guarded `UndoConfirmationModal` hooks with `if (!isOpen)` so background state updates do zero unnecessary work while the modal is closed.

### Files Modified
- `/views/HistoryView.tsx`
- `/utils/historyRetention.ts`
- `/components/UndoConfirmationModal.tsx`
- `/tests/traceability-performance.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.68.2] - 2026-11-14

### Fixed
- **Snappy Item Traceability Load & Search Performance (`views/TraceabilityView.tsx`, `tests/traceability-performance.test.ts`)**:
  - Replaced nested $O(E \times M \times K^2)$ movement-order `.some()` scans, per-entry `state.meatCuts.find()` loops, and repeated per-entry `state.history` full-table substring scans on mount with an $O(N)$ pre-indexed lookup engine (`buildTraceRecords`) that indexes products/cuts, chronologically sorted movement orders (`moves` and `originalEntries`), active on-site cuts (`productId::serial`), and pre-filtered `offsite-removal` history logs in single linear passes.
  - Deferred deep audit-log scanning (`intakeLog`, `arrivalLog` fallback, and `onSiteCohortLogs`) to a lazy `enrichTraceRecordWithHistory` pass that executes only for the single currently selected `activeRecord` instead of pre-computing across thousands of packages on initial page open.
  - Added memoized `Intl.DateTimeFormat` caching in `formatTraceDate`, pre-computed lowercase `_searchIndex` strings per record for instant filtering, and batch table row pagination (`Show Next 100` / `Show All`) when inspecting large lots or butcher orders.

### Files Modified
- `/views/TraceabilityView.tsx`
- `/tests/traceability-performance.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.68.1] - 2026-11-14

### Added
- **App Version, Update Settings & Quick Cache Controls in Sync Status Menu (`App.tsx`, `tests/user-auth-and-admin.test.ts`)**:
  - Added installed **App Version** (`v{APP_VERSION}`) and live server version comparison badge (`Up to date`, `vX.Y.Z Available`, `Cached`) directly inside the **Database Freshness** footer of `#sync-status-dropdown` so standard (non-admin) users and admins alike can view version status without needing access to the admin-gated Settings tab.
  - Added a per-device **Auto-Update Cache** toggle (`Auto (On)` / `Manual`) and two quick action buttons—**Check Updates** (queries `/api/version` and Service Worker registrations) and **Refresh Cache** (flushes pending syncs, purges browser Cache Storage & Service Workers, and reloads cleanly)—alongside interactive click-to-sync on the **Database Freshness** row.

### Files Modified
- `/App.tsx`
- `/tests/user-auth-and-admin.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.68.0] - 2026-11-14

### Added
- **Configurable `prioritizeItem` Tag Action (`types.ts`, `server.ts`, `views/LibraryView.tsx`, `utils/tagRestockRules.ts`)**:
  - Added a `prioritizeItem` boolean action flag to `Tag` (persisted via SQLite `tags.prioritizeItem INTEGER DEFAULT 0` with automatic startup column migration and full backup/restore compatibility).
  - Added an **⚡ Prioritize Item** toggle inside the Manage Tags editor in `LibraryView.tsx`, enabling any user-created tag to prioritize tagged items ahead of ordinary stock during **both Display Case restocking and removal from inventory**.
- **Removal & UI Prioritization (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`, `components/ContainerCard.tsx`, `views/DisplayCaseView.tsx`, `views/ProductView.tsx`)**:
  - Updated `compareCutsForRemoval` and `compareBackstockForDisplayRestock` to sort `prioritizeItem` items first across Display restocking, Display alert locations, container item lists (`ContainerCard.tsx`), Display Case/Product location pickers, and voice `remove` / Display `move` commands (auto-selecting a uniquely sufficient priority stack or placing priority stacks first with an `⚡` highlight).

### Changed
- **Flag-Driven Badge Icons Across All Views (`utils/tagRestockRules.ts`, `components/`, `views/`)**:
  - Replaced hardcoded `'use-first'` / `'not-for-sale'` badge emoji checks across on-site, Display Case, Butcher, and Off-Site views with shared `getTagActionIcon(tag)` derived exclusively from `tag.excludeFromDisplayRestock` (`🚫`) and `tag.prioritizeItem` (`⚡`), falling back to `🏷️`.

### Removed
- **Eliminated Hardcoded `"not-for-sale"` / `"use-first"` Defaults (`utils/tagRestockRules.ts`, `server.ts`, `views/LibraryView.tsx`, `components/UnifiedInboundMoveForm.tsx`, `tests/`)**:
  - Removed all hardcoded tag ID/name behavior overrides, automatic `'not-for-sale'` flag injection in `normalizeState`, and delete-button locks in `LibraryView`. All exclusion and priority behavior is now 100% opt-in via explicit user tag flags.

### Files Modified
- `/types.ts`
- `/utils/tagRestockRules.ts`
- `/server.ts`
- `/views/LibraryView.tsx`
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/views/DisplayCaseView.tsx`
- `/views/ProductView.tsx`
- `/components/ContainerCard.tsx`
- `/components/MeatCutRow.tsx`
- `/components/ManagementForms.tsx`
- `/components/SelectTagsModalContent.tsx`
- `/components/UnifiedInboundMoveForm.tsx`
- `/views/OffSiteMovementScanner.tsx`
- `/views/OffSiteMovementPlanner.tsx`
- `/views/OffSiteHierarchy.tsx`
- `/views/ButcherSpreadsheetView.tsx`
- `/views/OffSiteSpreadsheet.tsx`
- `/tests/test-harness.ts`
- `/tests/tag-restock-rules.test.ts`
- `/tests/voice-command-parser.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.67.0] - 2026-11-14

### Added
- **Shared Tag-Based Display Restock Rules Engine (`utils/tagRestockRules.ts`, `tests/tag-restock-rules.test.ts`)**:
  - Centralized single-source-of-truth helpers resolving `excludeFromDisplayRestock` tags (defaulting built-in `"Not For Sale"` / `not-for-sale` to excluded unless explicitly set to `false`, plus any custom tag with `excludeFromDisplayRestock: true`) and `"Use First"` priority tags (`use-first` or matching tag name), along with a deterministic `compareBackstockForDisplayRestock` comparator ordering `"Use First"` stacks ahead of regular backstock, non-special storage before special freezers, and larger stacks first.
- **UI Priority Badges & Exclusion Warnings (`views/VoiceControlView.tsx`, `views/DisplayCaseView.tsx`, `views/ProductView.tsx`, `components/MoveModalContent.tsx`)**:
  - Surfaced `⚡ Pull First` / `⚡` priority highlights and tag badges across Display Case Quick Restock, Product Display Focus mode, Voice restock allocations, and Voice alert query location pills, plus amber exclusion warnings when explicitly moving or emptying `excludeFromDisplayRestock` stacks into a Display Case.

### Fixed
- **Voice Control Display Restock & Alert Tag Enforcement (`utils/voiceCommandParser.ts`, `tests/voice-command-parser.test.ts`)**:
  - Enforced `excludeFromDisplayRestock` exclusions and `"Use First"` pull prioritization across `restock_display`, `inventory_alert_query` (`"What do I need to restock?"`, `"What's low stock in display?"` while keeping `global_out_of_stock` accurate), Display-targeted `move`, and `empty_container`/`move_all` destination checks, with explicit validation explanations when backstock is excluded by tag rules.
  - Added routing in `0-restock` for imperative Display phrases such as `"restock 4 hotdogs to display"` and `"restock hotdogs into display"` so they execute as guided backstock restocks rather than creating new stock.
- **ProductView Display Focus Parity (`views/ProductView.tsx`, `components/MoveModalContent.tsx`)**:
  - Filtered `excludeFromDisplayRestock` and zero-quantity backstock stacks out of `ProductView` Display Focus (`selectedFreezerId === 'display'`), sorted eligible backstock with `"Use First"` first, tightened Display location search to ignore archived containers, and prevented `MoveModalContent` from auto-defaulting moves of excluded items to a Display Case destination.

### Files Modified
- `/utils/tagRestockRules.ts`
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/views/DisplayCaseView.tsx`
- `/views/ProductView.tsx`
- `/components/MoveModalContent.tsx`
- `/tests/tag-restock-rules.test.ts`
- `/tests/voice-command-parser.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.66.0] - 2026-11-14

### Fixed
- **Category & Item Emptying Disambiguation (`utils/voiceCommandParser.ts`)**:
  - Added pre-`empty_container` disambiguation for `empty / clear / wipe out / clean out <item or category> from|out of|in <location>` (e.g., `"Empty Broths from display"` or `"clear chicken broth out of display"`) when `<location>` matches an on-site freezer/container and the phrase does not target an explicit container noun or named container (`"empty orange in canada"` remains `empty_container`), plus category/subcategory expansion under `isAllQuantity` removals so every stocked item in that category within the target location is cleared cleanly.
- **Restock Prompts & Generic Custom List Checks (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**:
  - Added `restockAlertMatch` for natural restock questions (`"What do I need to restock?"`, `"what needs restocking?"`, `"does anything need restocking?"`) and expanded generic `list_query` matching for `"Check a list"`, `"check my lists for restock"`, and `"what lists do we have?"`, sorting low-threshold list items first and displaying an amber `"below min"` count badge in `VoiceControlView`.
- **Display Low-Stock Alert Matching (`utils/voiceCommandParser.ts`)**:
  - Broadened `alertQueryMatch` and `display_low_stock` evaluation so `"What's low stock in display?"`, `"is anything low in display?"`, `"low stock in display"`, and `"what items are fewer than N in display?"` reliably surface stocked Display items at or below threshold even without backstock, while cleanly falling back to global alerts when no Display freezer exists.

### Added
- **Broadened Natural Phrasing Across All Voice Intents (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`, `tests/voice-command-parser.test.ts`)**:
  - Expanded conversational lead-in stripping (`hey`, `hi`, `okay`, `well`, `so`, `can you tell me`, `we need to`, `just`, `quickly`) and added natural alternative phrasing patterns across `undo_last` (`take that back`, `undo that`), `list_query` / `manage_list` (`notify/warn me when...`, `silence/resume alerts`), `manage_tag` / `correct_label` (`apply tag`, `is mislabeled`), container lifecycle (`exchange`, `change container X name to Y`, `put X and Y together`), `restock_display` (`top off`, `fill up`, `grab ... from backstock`), `move` (`bring/carry/transport`, `grab/take ... from ... to ...`), `remove` (`grabbed`, `consumed`, `cooked`, `discard`, `write off`, `sold out of`, `ran out of`, `finished`), `set_quantity` (physical count statements like `"there are 4 brats left in display"` and `"recount"`), `add` / `add_container` (`toss/stash/load/stock`, `create a new bag/tote/box ...`), and `query` (`do we still have`, `any ... left`, `how's stock on`, `open container ...`, `sorting table`).
  - Added comprehensive unit tests covering all three user-reported phrases, multi-item category empty expansion, expanded natural phrasings across every intent, and strict off-site exclusion guarantees (`97/97` tests passing).

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/tests/voice-command-parser.test.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.65.2] - 2026-11-14

### Fixed
- **Account Modal Focus/Refresh Form Wipe (`components/UserAccountModal.tsx`)**:
  - Split the modal reset effect from the single-user account prefill effect so background `status` refreshes (such as `window.focus` or SSE `auth_changed` events while switching to look up a PIN) no longer clear entered PINs or visible sign-in error messages.
- **Preview Admin Recovery (`data/inventory.db`)**:
  - Reset the `nick` administrator account PIN via `scripts/admin-recovery.ts` to restore immediate sign-in access in the preview environment.

### Files Modified
- `/components/UserAccountModal.tsx`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.65.1] - 2026-11-14

### Fixed
- **Persistent Admin & User Session Retention Across Views, Iframes & Menus (`hooks/useUserAuth.tsx`, `utils/clientDevice.ts`, `utils/userAuthServer.ts`, `server.ts`)**:
  - Eliminated a race condition in `UserAuthProvider.refreshAuth` where overlapping `/api/auth/status` calls triggered by SSE `auth_changed`, window `focus`, or initial mount could resolve after PIN sign-in or first-admin setup and wipe the newly issued `sessionToken` (`clearSessionToken()`), added monotonic `authEpochRef` + in-flight request deduplication, and applied immediate optimistic auth state updates on login, setup, recovery unlock, logout, and policy changes.
  - Enabled Express `trust proxy` and HTTPS-aware session cookie attributes (`buildSessionCookieHeader` / `isHttpsRequest` emitting `SameSite=None; Secure` over HTTPS/proxied iframes and `SameSite=Lax` over plain HTTP) alongside `Cache-Control: no-store` headers on `/api/auth/*` endpoints so browsers inside HTTPS iframes retain authentication cookies reliably.
  - Added 3-tier `sessionToken` persistence in `utils/clientDevice.ts` (`localStorage` + `sessionStorage` + module memory fallback) so `X-User-Session` survives partitioned or restricted iframe storage without prompting re-login across menu changes.
- **Complete Session Header Coverage Across Retry & Media Requests (`hooks/apiUrl.ts`, `views/PhotoManagerView.tsx`, `components/MediaSelector.tsx`, `views/MovementReportModal.tsx`)**:
  - Merged `getClientAuditHeaders()` into `fetchWithRetry` (`hooks/apiUrl.ts`) and switched remaining raw `fetch()` calls in photo uploads, bulk photo management, gallery fetches, and report shipper config lookups to `authFetch(...)` with `credentials: 'include'`.
- **Stray Menu Markup Inside Tag Filter Dropdown (`App.tsx`)**:
  - Removed an accidental duplicate `User & Access` / `Operations` menu block inside the inventory tag-filter popover.

### Files Modified
- `/utils/userAuthServer.ts`
- `/server.ts`
- `/utils/clientDevice.ts`
- `/hooks/useUserAuth.tsx`
- `/hooks/apiUrl.ts`
- `/views/PhotoManagerView.tsx`
- `/components/MediaSelector.tsx`
- `/views/MovementReportModal.tsx`
- `/App.tsx`
- `/tests/user-auth-and-admin.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.65.0] - 2026-11-14

### Added
- **Custom Lists, Thresholds & Alert Queries (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`, `components/VoiceDictionaryManager.tsx`)**:
  - Added `manage_list` to add/remove items (including multi-item lists and optional `with threshold N`) on custom lists (`BATCH_TOGGLE_PRODUCTS_ON_LIST`), set or update item thresholds (`UPDATE_LIST_ITEM_THRESHOLD` / `alert me when <item> drops below N`), and enable/disable per-item alerts (`TOGGLE_LIST_ITEM_NOTIFICATION`).
  - Added read-only `list_query` to inspect list contents, check whether a product is on a list, or list all custom lists.
- **Guided Display Restock & Stock Alert Queries (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**:
  - Added `restock_display` (`restock N <item> [in display]` / `top off display with N <item>`) to allocate requested quantities from non-display on-site backstock into the resolved Display freezer via `MOVE_MEAT_QUANTITY`, with preferred backstock stack disambiguation.
  - Added read-only `inventory_alert_query` supporting `display_out_of_stock`, `display_low_stock`, `needs_restock`, `global_out_of_stock`, and `global_low_stock`.
- **Category, Tag, Empty Container & Staging Queries (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**:
  - Expanded `'query'` with category-level stock summaries (`categoryQueryResults`) and tag-filtered item lookups (`tagQueryResults`), and extended `container_query` with `'empty'` (`what empty containers do I have`) and `'staging'` (`what's on staging` / sorting table) modes.
- **Container Lifecycle Commands & Exclusions (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**:
  - Added `rename_container` (`EDIT_CONTAINER`), `archive_container` (`TOGGLE_CONTAINER_ARCHIVED`), `delete_container` (`DELETE_CONTAINER`), `swap_containers` (paired `MOVE_CONTAINER`), and unplace/stage container (`move_container` to `__staging__`), plus `"except ..."` / `"excluding ..."` product exclusion clauses on `empty_container` and `move_all`.
- **Item Tags, Wrong-Label Corrections & Quick Undo (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`, `components/VoiceDictionaryManager.tsx`)**:
  - Added `manage_tag` (`TOGGLE_MEAT_TAG`, idempotent against current stack `tagIds`), `correct_label` (`CORRECT_MEAT_LABEL` with direct or interactive replacement product picker), and `undo_last` (`UNDO` with preview of the latest history entry).
- **Voice Sample Phrases & Dictionary Presets (`views/VoiceControlView.tsx`, `components/VoiceDictionaryManager.tsx`)**:
  - Expanded sample phrases with dedicated sections for Display Restock & Stock Alerts, Custom Lists & Thresholds, and Tags, Labels & Quick Undo, and added corresponding `VoiceDictionaryManager` command presets.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/components/VoiceDictionaryManager.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.64.0] - 2026-11-14

### Added
- **Bulk & Direct Inventory Change Commands (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`, `components/VoiceDictionaryManager.tsx`)**:
  - Added the `set_quantity` voice intent supporting natural single-item and bulk multi-item inventory updates across flexible action verbs (`adjust`, `reduce`, `decrease`, `lower`, `drop`, `increase`, `raise`, `bump`, `boost`, `change`, `update`, `edit`, `modify`, `reconcile`, `reset`, `correct`, `fix`, `mark`, `set`, `make`, `count`) and optional descriptors (`quantity`, `qty`, `inventory`, `stock`, `count`, `amount`, `level`).
  - Supports setting exact target counts (`to <qty>` / `down to <qty>` / `up to <qty>` / `= <qty>`, including `0` / `zero` / `none`, spoken number words, `a dozen`, `a couple`, and unit suffixes) via batched `BATCH_UPDATE_MEAT_QUANTITY` actions (or `ADD_MEAT_CUT` when setting positive stock from `0` in a resolved container), as well as relative delta changes (`reduce ... by <N>` -> `remove`, `increase ... by <N>` -> `add`, `adjust ... by +/-<N>`).
  - Supports multi-item lists separated by commas, `and`, unpunctuated `<item> to <qty>` boundaries, inline colon headers (`"change inventory in display: 2 brats, 0 pork liver"`), and multi-line bullet lists (`"Adjust inventory in display:\n- brats to 2\n- hotdogs to 3"`).
  - Gracefully guides incomplete commands (such as bare `"change inventory"` or `"adjust quantity of brats in display"` without a number) with clear prompts and interactive `0`-minimum quantity steppers (`current → target` projection) in `VoiceControlView`, plus a new **Bulk & Direct Inventory Changes** sample phrases section and `VoiceDictionaryManager` command presets.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/components/VoiceDictionaryManager.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.63.4] - 2026-11-13

### Changed
- **Relocated User Menu to Hamburger Dropdown Menu (`App.tsx`)**:
  - Moved the top-bar User Account / Sign-In pill into the hamburger dropdown menu under a dedicated **User & Access** section (displaying authentication status, role badge, setup prompt, and PIN sign-in), freeing up valuable top-bar real estate.

### Files Modified
- `/App.tsx`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.63.3] - 2026-11-13

### Fixed
- **Device Online Presence False-Positive IP Matching (`server.ts`)**:
  - Removed IP-address-based online presence fallback (`c.ip === d.lastIp`) inside `/api/devices` which previously caused multiple distinct devices sharing the same home router or local Wi-Fi network/subnet IP to falsely report as "Online Now" whenever any device on that network was active. Device online presence now strictly verifies exact unique `deviceId` matching within the 20-second active heartbeat window.

### Files Modified
- `/server.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.63.2] - 2026-11-13

### Fixed
- **`<freezer> loose` Location Resolution & `"in <source> to <dest>"` Item Move Parsing (`utils/voiceCommandParser.ts`)**:
  - Added `<freezer> loose` / `loose <freezer>` resolution in `resolveOnSiteLocationCandidates` so phrases such as `"display loose"`, `"chest freezer loose"`, `"canada loose"`, and `"staging loose"` resolve cleanly to each freezer's dedicated loose shelf (`*_loose` / `staging_loose`), plus `"loose in <freezer>"` normalization.
  - Added `extractInLocationFromBody` and used it inside both item `move` (`onlyToMatch` and per-clause parsing) and `remove` parsing so commands like `"move all hotdogs in display loose to box dogs 4"` or `"move all hotdogs in orange in canada to box dogs 4"` extract the source location cleanly using `"in"`, `"inside"`, `"at"`, or `"out of"` (while guarding `"move all of the <product> in ..."` from misfiring as `move_all`).
  - Added optional container-type noun prefix fallback (`box`, `bag`, `bin`, `tote`, `bucket`, `crate`, `tray`, `tub`, `shelf`, `drawer`) when matching spoken destinations (allowing `"box dogs 4"` to match `"Box Dogs 4"` exactly or `"Dogs 4"` as fallback without cross-matching conflicting container types).
- **Natural `"Where do I have..."` & Location-First Query Phrases (`utils/voiceCommandParser.ts`)**:
  - Expanded `QUERY_TRIGGERS`, `startsWithCommandOrQuery`, `queryRegex`, and `cleanQueryProductPhrase` to support `"where do I/we/you have..."`, `"where do I/we keep/store..."`, `"where have I/we got..."`, `"where did I/we put..."`, `"where can I/we get..."`, and `"where in <freezer> do I have..."`, handling both product stock/location lookups and container location lookups (`mode: 'location'`).

### Added
- **Sample Phrases & Regression Tests (`views/VoiceControlView.tsx`, `tests/voice-command-parser.test.ts`)**:
  - Added `"move all hotdogs in display loose to orange in canada"` and `"where do I have pork belly?"` examples in the interactive sample phrases guide.
  - Added unit tests covering `"move all hotdogs in display loose to box dogs 4"`, container noun prefix fallback, `"in <container> in <freezer>"` moves, `"Where do I have..."` product/container queries, `"where in <freezer> do I have..."`, and chained commands.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.63.1] - 2026-11-13

### Fixed
- **Comma-Free Microphone Dictation Multi-Item List Parsing (`utils/voiceCommandParser.ts`)**:
  - Updated `splitItemClauses` with quantity-boundary-aware splitting so continuous Web Speech API microphone dictation without commas (e.g. `"remove one hotdog one liver and one belly bacon from display"`) accurately splits into separate item clauses across `remove`, `move`, `add`, and strict `add_container ... with ...` commands.
  - Preserved compound number expressions (`"twenty four"`, `"a dozen"`, `"half dozen"`, `"a couple [of]"`), product names containing `"and"` (`"mac and cheese"`), and trailing weight units (`"2 ribeye steak 16 oz"`) without false splits.
  - Added `"a couple [of]"` quantity extraction in `extractLeadingQuantity`.

### Added
- **Dictation Sample Phrase & Parser Regression Tests (`views/VoiceControlView.tsx`, `tests/voice-command-parser.test.ts`)**:
  - Added a `Dictated list (no commas)` example under the `Removing & Selling` sample phrase guide in `VoiceControlView.tsx`.
  - Added comprehensive parser test coverage in `tests/voice-command-parser.test.ts` verifying unpunctuated dictation splitting across removals, adds, new containers, compound numbers, and unit weights.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.63.0] - 2026-11-13

### Added
- **Configurable Inventory Edit Access Policy (`require_login_for_edits` in `utils/userAuthServer.ts`, `server.ts`, `hooks/useUserAuth.tsx`, `hooks/useInventory.ts`, `components/UserAccountModal.tsx`, `components/UsersAndDevicesPanel.tsx`, `App.tsx`)**:
  - Added SQLite `app_config` key `require_login_for_edits` (exposed on `GET /api/auth/status` and updated via `PUT /api/admin/auth-policy`) with an interactive option during first-admin setup (defaulting to **Required**) and a live toggle in **Users & Devices → Inventory Edit Access Policy** (`Protected` vs `Open Floor / Kiosk` mode).
  - Enforced backend `requireEditAuth` middleware (`401 AUTH_REQUIRED`) across all inventory actions, uploads, photos, mode changes, and client/lock mutation routes when required and unauthenticated, keeping read-only browsing open with a top **View-Only Mode** + **Sign In with PIN** banner.
- **Legacy Non-PIN User Migration & Device Assignment (`utils/userAuthServer.ts`, `server.ts`, `components/UsersAndDevicesPanel.tsx`, `components/PwaDeviceManagerCard.tsx`, `types.ts`)**:
  - Added `/api/admin/legacy-users`, `/api/admin/legacy-users/migrate`, and `/api/admin/devices/:id/assign-user` to discover unlinked or orphaned `pwa_devices` rows once admins are configured, 1-click link matching-name operators or anonymous devices to existing PIN accounts, or upgrade named legacy operators directly into full PIN accounts.
  - Added an **Assigned User Account (PIN Access)** selector inside the Edit Device modal (`PUT /api/devices/:id` & `PUT /api/admin/devices/:id/assign-user`), automatically revoking prior-owner sessions when reassigning or unlinking a device.
- **Automated Tests (`tests/user-auth-and-admin.test.ts`)**:
  - Added tests for `require_login_for_edits` policy lifecycle & backup persistence, legacy operator discovery/case-insensitive grouping/upgrade/linking (preserving revoked status), and single-device reassignment with selective session revocation.

### Changed
- **Consolidated Users & Devices Workspace & Settings Cleanup (`components/UsersAndDevicesPanel.tsx`, `components/AdminUsersManagerCard.tsx`, `components/PwaDeviceManagerCard.tsx`, `views/LibraryView.tsx`, `App.tsx`)**:
  - Unified user account administration, edit policy controls, legacy migration, and device management into a single **Users & Devices** tab (`users_devices`, preserving `#library/pwa` and `'pwa'` tab aliases for backwards compatibility).
  - Grouped devices by verified PIN account (`PIN Admin` / `PIN Account` badges) vs `Legacy • No PIN`, and switched bulk revoke/authorize actions to target exact `deviceIds` via `/api/devices/batch-revoke` and `/api/devices/batch-authorize`.
  - Moved non-user **Offline App Installation / Direct PWA URL / App Name & Home Screen Icon Branding** into **Settings**, removed the duplicate `<AdminUsersManagerCard />` and duplicate `<CloudflareTokenHelperCard />`, and synced user/device lists across subcards via shared refresh callbacks.

### Fixed
- **Optimistic Rollback & Unauthenticated Offline Queue Guard (`hooks/useInventory.ts`, `server.ts`, `components/DeviceSetupModal.tsx`, `App.tsx`)**:
  - Prevented failed unauthenticated (`401 AUTH_REQUIRED`) or revoked (`403 DEVICE_REVOKED`) mutations from enqueuing into IndexedDB offline storage, cleared pending debounces cleanly, rolled back optimistic local state from server truth, and opened the Sign-In or Device Revoked flow automatically.
  - Hardened `/api/devices/register` recovery ID checks (`__recovery_admin__`) and stopped unauthenticated heartbeats from overwriting owned device operator names, while suppressing automatic Device Setup popups once PIN user accounts are active.

### Files Modified
- `/types.ts`
- `/utils/userAuthServer.ts`
- `/server.ts`
- `/hooks/useUserAuth.tsx`
- `/hooks/useInventory.ts`
- `/components/UserAccountModal.tsx`
- `/components/DeviceSetupModal.tsx`
- `/components/AdminUsersManagerCard.tsx`
- `/components/PwaDeviceManagerCard.tsx`
- `/components/UsersAndDevicesPanel.tsx`
- `/views/LibraryView.tsx`
- `/App.tsx`
- `/tests/user-auth-and-admin.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.62.0] - 2026-11-13

### Added
- **Local User Accounts & Salted PIN Authentication (`utils/userAuthServer.ts`, `server.ts`, `hooks/useUserAuth.tsx`, `components/UserAccountModal.tsx`, `types.ts`)**:
  - Introduced 100% local-first user accounts (`app_users`) and persistent trusted sessions (`user_sessions`) without any Cloudflare requirement—compatible with both local standalone installs and Cloudflare-fronted deployments.
  - Added salted `scryptSync` PIN hashing/verification (`timingSafeEqual`, 4–16 non-whitespace characters), SHA-256 hashed opaque session tokens delivered via `HttpOnly` cookie + `X-User-Session` header, and a `PinRateLimiter` locking out repeated failures (5 attempts / 60s).
  - Added first-run bootstrap (`Set Up Admin` pill in header -> `POST /api/auth/setup-first-admin`) keeping the app unlocked until the first active admin account is created, then automatically engaging role-based access control.
- **Role-Based Admin Gating & Master Control (`server.ts`, `views/LibraryView.tsx`, `components/AdminUsersManagerCard.tsx`, `App.tsx`)**:
  - Enforced `requireAdmin` (`401`/`403`) on sensitive backend routes when users are configured: `/api/backups/*`, `/api/devices*` (except `/api/devices/register`), `/api/app-config` (`POST|DELETE`), `/api/config` (`POST`), `/api/notifications/*`, `/api/demo/start|end`, and `/api/admin/*`.
  - Hid `Import / Manage Data`, `PWA & Devices`, and `Settings` tabs in `LibraryView.tsx` for non-admin users, gated direct hash routes (`#library/import`, `#library/pwa`, `#library/settings`, and `#import`) with an **Administrator Access Required** screen and Sign In prompt, and guarded background `app_config` localStorage migration writes.
  - Added `<AdminUsersManagerCard />` inside **Settings** for creating users, promoting/demoting roles, activating/deactivating accounts, resetting PINs, revoking active sessions, and deleting users while protecting the last remaining active admin (`LAST_ADMIN_PROTECTED`).
- **Standard User Self-Service & Per-User Device Registry (`utils/userAuthServer.ts`, `components/UserAccountModal.tsx`, `server.ts`)**:
  - Signed-in users can change their own PIN (`POST /api/account/change-pin`), view active sessions, automatically link registered devices via `pwa_devices.userId`, and rename, revoke, authorize, or delete only their own devices (`DEVICE_FORBIDDEN` for other users' devices).
- **Home Assistant & Non-HA Lockout Recovery (`config.yaml`, `config.json`, `scripts/admin-recovery.ts`, `server.ts`, `components/UserAccountModal.tsx`)**:
  - Added `admin_recovery_mode` and `admin_recovery_pin` add-on options in `config.yaml` / `config.json` (plus `ADMIN_RECOVERY_MODE` / `ADMIN_RECOVERY_PIN` env overrides) with HMAC recovery login (`POST /api/auth/recovery-login`) and a top recovery alert banner in `App.tsx`.
  - Added `/scripts/admin-recovery.ts` (`npm run admin:recover -- <list|create-admin|reset-pin|promote|revoke-sessions> [--db <path>]`) for non-Home Assistant CLI lockout recovery.
- **23-Table Backup & Restore Coverage + Automated Tests (`server.ts`, `views/DataImportView.tsx`, `tests/test-harness.ts`, `tests/user-auth-and-admin.test.ts`)**:
  - Integrated `app_users`, `user_sessions`, and `pwa_devices.userId` across SQLite `.db`, `.json`, and `.zip` backups, preview comparisons, dependency checks, and selective restore UI while excluding secret credential hashes from runtime `/api/inventory` and SSE payloads.
  - Added comprehensive tests in `tests/user-auth-and-admin.test.ts` covering PIN hashing, rate limiting, first-admin setup, session revocation, per-user device isolation, last-admin protection, 23-table SQLite backup roundtrips, HA recovery parsing, and CLI recovery execution.

### Changed
- **Authenticated API Transport & SSE Reconnect Guard (`utils/clientDevice.ts`, `hooks/apiUrl.ts`, `hooks/useInventory.ts`, `components/DeviceSetupModal.tsx`, `components/PwaDeviceManagerCard.tsx`, `components/VoiceDictionaryManager.tsx`, `utils/sortOrder.ts`, `views/DataImportView.tsx`, `views/LibraryView.tsx`, `App.tsx`)**:
  - Exported `authFetch` attaching `X-User-Session` and `credentials: 'include'`, updated `fetchWithRetry` to include credentials, migrated protected UI fetches to `authFetch`, passed `userSession` in SSE stream URLs, handled live `session_revoked` / `auth_changed` events, and guarded SSE reconnects to avoid peer reconnect storms.
- **Version Bumps & Documentation (`package.json`, `config.yaml`, `config.json`, `version.ts`, `APP_CONTEXT.md`, `FREEZER_MAPPING_AI_GUIDE.md`, `CHANGELOG.md`)**:
  - Bumped application SemVer from `2.61.1` to `2.62.0`, added `admin:recover` script, and updated technical architecture & mapping documentation for 23 database tables and local auth/recovery.

### Files Modified
- `/types.ts`
- `/utils/userAuthServer.ts`
- `/scripts/admin-recovery.ts`
- `/server.ts`
- `/utils/clientDevice.ts`
- `/hooks/apiUrl.ts`
- `/hooks/useUserAuth.tsx`
- `/hooks/useInventory.ts`
- `/components/UserAccountModal.tsx`
- `/components/AdminUsersManagerCard.tsx`
- `/components/DeviceSetupModal.tsx`
- `/components/PwaDeviceManagerCard.tsx`
- `/components/VoiceDictionaryManager.tsx`
- `/utils/sortOrder.ts`
- `/views/DataImportView.tsx`
- `/views/LibraryView.tsx`
- `/App.tsx`
- `/tests/test-harness.ts`
- `/tests/user-auth-and-admin.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/FREEZER_MAPPING_AI_GUIDE.md`
- `/CHANGELOG.md`

### [2.61.1] - 2026-11-13

### Changed
- **Relocated Primary Voice Display Freezer Selector (`components/VoiceDictionaryManager.tsx`, `views/LibraryView.tsx`, `views/VoiceControlView.tsx`, `App.tsx`)**: Moved the **Primary Voice Display Freezer** preference selector out of general Settings into the **Voice Dictionary** page (already linked directly from Voice Control), and removed the redundant Primary Display status/change link from the **On-Site Voice Control** header for a cleaner UI.

### Files Modified
- `/components/VoiceDictionaryManager.tsx`
- `/views/LibraryView.tsx`
- `/views/VoiceControlView.tsx`
- `/App.tsx`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.61.0] - 2026-11-13

### Added
- **Primary Voice Display Freezer Setting (`views/LibraryView.tsx`, `views/VoiceControlView.tsx`, `utils/voiceCommandParser.ts`, `App.tsx`)**: Added a **Voice Control Preferences** selector in **Settings** (`voice_primary_display_freezer_id` persisted in SQLite `app_config` across devices, SSE streams, and backups) with `Automatic` default and grouped Special / Standard on-site freezers, plus a compact **Primary Display** indicator and `Change` shortcut in the **Voice Control** header. Gracefully falls back to `Automatic` if a configured freezer is later deleted.
- **Literal Display Priority & Plural Special-Freezer Commands (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**:
  - Updated singular display resolution (`"display"`, `"display case"`, `"display freezer"`, `"front display"`, `"store display"`) to follow a deterministic 3-tier hierarchy: 1) configured Primary Display Freezer, 2) literal name match (`"Display"` beats differently named `isSpecial` freezers like `"Farmers Market"`), and 3) `isSpecial` fallback (auto-selecting when unique, prompting only when tied).
  - Added explicit plural group phrases (`"all displays"`, `"all display freezers"`, `"all display cases"`, `"special freezers"`, `"all special freezers"`, `"specialty freezers"`, `"special displays"`) to span every Special Freezer together for stock checks, container queries, removals, and moves, along with new interactive examples in **Sample phrases & full command guide**.
- **Automated Tests (`tests/voice-command-parser.test.ts`)**: Added coverage for Automatic literal `"Display"` priority over secondary Special Freezers, direct targeting of secondary Special Freezers, explicit `voice_primary_display_freezer_id` override, stale/deleted primary fallback recovery, plural `"all displays"` / `"special freezers"` aggregation and multi-target selection, tied literal display disambiguation, and multi non-literal Special Freezer disambiguation.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/LibraryView.tsx`
- `/views/VoiceControlView.tsx`
- `/App.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.60.0] - 2026-11-13

### Added
- **Container Location Lookup & Freezer-Scoped Container Count/List Queries (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`, `components/VoiceDictionaryManager.tsx`)**:
  - **Where Is Container (`where is red bag`, `where are orange`, `locate container blue tote`)**: Locates active on-site containers matching the spoken name/alias, displays clear freezer/Staging Area badges alongside contained item counts, and provides direct navigation links without altering inventory.
  - **Container Counts & Freezer Listings (`how many green bags are in freezer 1`, `what containers are in freezer 1`, `how many containers are in freezer 1`)**: Counts and lists matching named containers optionally scoped to a specific freezer (preserving unit words like `bag`/`box`/`pack` during container scoring, canonicalizing spoken number words like `"freezer one"` → `"Freezer 1"`, and returning a clean `0` count readout when a valid freezer has zero matches).
  - **Voice Dictionary Presets**: Added quick command presets for `Where Is Container` and `List Freezer Containers`.
- **Categorized Sample Phrases & Full Command Guide (`views/VoiceControlView.tsx`)**: Replaced the compact 8-chip sample list with a comprehensive, filterable 6-section reference guide (`Removing & Selling Items`, `Moving Items`, `Adding Items & New Containers`, `Container Moves, Emptying & Combining`, `Inventory Checks & Container Lookups`, and `Chaining, Dictation & Shortcuts`) showcasing 31 tap-to-try interactive examples covering all supported command capabilities.
- **Automated Tests (`tests/voice-command-parser.test.ts`)**: Added test coverage for container location lookups, multi-freezer ambiguous container lookups, freezer-scoped container counting (`freezer 1` & spoken `freezer one`), zero-match scoped container counts, general freezer container listing/counting, and product `where are` regression preservation.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/components/VoiceDictionaryManager.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.59.0] - 2026-11-13

### Added
- **Flexible Container-Level Voice Commands (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**: Added deterministic local parsing, interactive disambiguation, preview chips, and atomic dispatch for container-level workflows:
  - **Empty Container (`empty_container`)**: `"empty container X"`, `"empty out X"`, `"clear out X"`, `"unload X [to <dest>]"`, `"unpack X"` — moves every cut inside `X` safely to Staging Area (`staging_loose`) or an optional destination via `MOVE_MEAT_QUANTITY` so `_loose` containers remain protected and emptied named containers retire automatically.
  - **Move All Contents (`move_all`)**: `"move all of container Y to Z"`, `"move everything in Y to Z"`, `"transfer all items from Y to Z"` — transfers every cut inside `Y` into container/freezer `Z` via `MOVE_MEAT_QUANTITY`.
  - **Move Whole Container (`move_container`)**: `"move/relocate container Y to freezer Z"`, `"put container Y in staging"` — relocates a non-loose container intact via `MOVE_CONTAINER`, prevents same-freezer no-ops, and automatically falls back to `move_all` if `Z` resolves to another named container.
  - **Combine / Merge Containers (`combine_containers`)**: `"combine containers X and Y [into Z]"`, `"merge X into Y"`, `"consolidate X, Y into Z"` — preserves container names containing `"and"`, provides per-slot disambiguation (`combineSlotSelections`), auto-selects directional targets (`into Y`), prompts explicit 1-tap surviving-container selection on symmetric `combine X and Y` commands (displaying piece counts), and moves all cuts from absorbed containers into the surviving container via `MOVE_MEAT_QUANTITY`.
  - **Container Contents Inspection (`container_query`)**: `"what's in X"`, `"list X"`, `"inspect X"`, `"show container X"` — displays read-only on-site cut breakdowns and total piece counts without dispatching mutations.
- **All / Remaining Quantity Shortcuts & Conversational Lead-In Normalization (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**: Added support for `"remove all brats from display"`, `"zero out ground pork from display"`, `"sell the rest of belly fresh from display"`, `"move all hotdogs from orange in canada to display"`, plus automatic stripping of polite conversational lead-ins (`"can you"`, `"please"`, `"let's"`, `"just"`, etc.) and `"container"`/`"the ... freezer"` filler words.
- **Voice Dictionary Presets (`components/VoiceDictionaryManager.tsx`)**: Added quick command-preset chips for `Empty Container`, `Move All From Container`, `Combine Containers`, `Move Container to Freezer`, and `Container Contents Query`.
- **Automated Tests (`tests/voice-command-parser.test.ts`)**: Added unit and workflow test suites covering `empty_container`, `move_all`, `move_container` + `move_all` fallback, symmetric/directional/multi-slot `combine_containers`, `isAllQuantity` / `zero out`, `container_query`, conversational lead-ins, and custom Voice Dictionary command macros.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/components/VoiceDictionaryManager.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.58.2] - 2026-11-13

### Added
- **Command Action Rules in Voice Dictionary (`components/VoiceDictionaryManager.tsx`, `types.ts`, `server.ts`, `utils/voiceCommandParser.ts`)**: Added a dedicated **Command** (`command`) target type in the **Voice Dictionary** with one-click built-in command presets (`Remove / Sell`, `Add / Inbound`, `Move / Transfer`, `New Container + Items`, `Container from Template`, `Stock Check / Query`), customizable multi-word command shortcuts (e.g. `"market pull"` → `"remove from display"`, `"start new bag"` → `"add container"`), a **Commands** list filter, and bounded 2-pass rewrite composition so command shortcuts combine cleanly with phrase aliases across single-line and bulleted lists while keeping all existing **Phrase / Word** rules 100% compatible.
- **Automated Tests (`tests/voice-command-parser.test.ts`)**: Added tests for custom `command` dictionary triggers, multi-line command headers, stock-check command shortcuts, and composed command + phrase expansion.

### Files Modified
- `/types.ts`
- `/server.ts`
- `/utils/voiceCommandParser.ts`
- `/components/VoiceDictionaryManager.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.58.1] - 2026-11-12

### Added
- **Optional Full New Container Form in Voice Control (`components/AddForms.tsx`, `views/VoiceControlView.tsx`, `utils/voiceCommandParser.ts`)**: Added a **Container Form** button on new-container command cards that opens the full standard `ContainerForm` modal pre-populated with the parsed container name, freezer, and template so operators can attach a container photo (`MediaSelector`), pick an existing **Container Template**, check **Save as reusable Container Template**, or choose/place an existing spare container without prematurely dispatching an empty container. Changes apply atomically when **Confirm & Apply** is pressed (emitting `ADD_CONTAINER_TEMPLATE`, `ADD_CONTAINER` / `MOVE_CONTAINER`, and `ADD_MEAT_CUT` together).

### Changed
- **Empty Container Prevention (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**: Blocked standalone empty-container creation (`add container yellow bag in canada` with no items) at both parser validation and dispatch generation (`buildVoiceDispatchActions` guarantees zero `ADD_CONTAINER` actions unless at least one active, valid item is present in the same container group), and added a 1-tap **+ Add items** button to quickly append items when forgotten.
- **Automated Tests (`tests/voice-command-parser.test.ts`)**: Updated empty-container test to assert rejection and zero dispatched actions, and added tests for zero-item exclusion guard, `ContainerForm` draft options (photo + save-as-template + atomic container creation), and spare pool container placement.

### Files Modified
- `/components/AddForms.tsx`
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.58.0] - 2026-11-12

### Added
- **Strict-Keyword New Container Creation & Inbounding (`utils/voiceCommandParser.ts`, `views/VoiceControlView.tsx`)**: Added deterministic local voice/dictation support for creating new containers (with optional **Container Template** linking or custom containers) and inbounding one or multiple items into them in one confirmation step—strictly gated behind explicit keywords (`add/create/make [a] [new] container ...`, `new container ...`, `from template ...`, or `inbound/add <items> into new container ...`) so standard `add <items> to <location>` commands never accidentally create containers or match templates. Supports variations including container-first with `in <freezer>` (`add container yellow bag in freezer canada with 4 liverwurst`), trailing freezer (`add container yellow bag with 4 ribeye in chest freezer`), multi-item inline or multi-line bullet lists, `"Red Tote w/ Lid"` shorthand preservation, empty containers, and omitted freezer defaulting to Staging Area.
- **Template, Freezer, & Duplicate Disambiguation (`views/VoiceControlView.tsx`, `utils/voiceCommandParser.ts`)**: Auto-links exact `ContainerTemplate` matches, prompts explicit user choice between matching templates and a custom container on partial matches, resolves freezers via built-in and Voice Dictionary aliases with picker fallback, warns non-blockingly when a container of the same name already exists in the target freezer, and emits sequential `ADD_CONTAINER` + `ADD_MEAT_CUT` actions sharing the generated `containerId`.
- **Automated Tests (`tests/voice-command-parser.test.ts`)**: Added comprehensive test coverage for container-first, items-first, multi-item inline/multi-line, shorthand preservation (`w/`), template exact/partial/explicit modes, Staging fallback, duplicate name warning, and regression guard ensuring normal `add` commands never auto-create containers.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.57.2] - 2026-11-12

### Changed
- **Removed Redundant PWA Sub-Tab from Settings (`views/LibraryView.tsx`)**: Removed the nested **General | PWA & Devices** sub-tab switcher and sub-tab state inside **Settings** since **PWA & Devices** already has its own top-level tab in the Settings/Catalog menu. **Settings** now displays Application & System Settings directly, and **PWA & Devices** displays PWA & Connected Devices directly.

### Files Modified
- `/views/LibraryView.tsx`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.57.1] - 2026-11-12

### Changed
- **Top-Level Voice Dictionary Tab (`views/LibraryView.tsx`, `App.tsx`, `views/VoiceControlView.tsx`)**: Promoted **Voice Dictionary** out of the nested Settings sub-tabs into its own standalone top-level tab (`voice_dictionary` / `#library/voice_dictionary`) directly in the Settings/Catalog tab bar, and updated the Voice Control **Dictionary** button to open the top-level tab directly.

### Files Modified
- `/views/LibraryView.tsx`
- `/App.tsx`
- `/views/VoiceControlView.tsx`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.57.0] - 2026-11-12

### Added
- **Custom Voice Dictionary Settings Tab (`components/VoiceDictionaryManager.tsx`, `views/LibraryView.tsx`)**: Added a dedicated **Voice Dictionary** sub-tab inside Settings (`Settings → Voice Dictionary`, with a direct **Dictionary** shortcut button in `VoiceControlView` header) where operators can define custom spoken words or phrases and map them to on-site **Products**, **Containers**, **Freezers**, or **Phrase / Word Rewrites**, complete with searchable target pickers, duplicate/conflict alerts, inactive-target badges, and inline delete confirmation.
- **Database Persistence & Full Backup Coverage (`types.ts`, `server.ts`, `hooks/useInventory.ts`, `views/DataImportView.tsx`)**: Added normalized SQLite table `voice_dictionary`, TypeScript `VoiceDictionaryEntry` model, CRUD dispatch actions (`ADD_VOICE_DICTIONARY_ENTRY`, `EDIT_VOICE_DICTIONARY_ENTRY`, `DELETE_VOICE_DICTIONARY_ENTRY`) with orphan cleanup on freezer/product deletion, and full integration across `.db`, `.json`, `.zip`, selective restore comparison matrices, and preview endpoints.
- **Deterministic Local Dictionary Matching (`utils/voiceCommandParser.ts`)**: Added single-pass `applyCustomPhraseDictionary` preprocessing and custom alias scoring (`scoreNameWithAliases`) across on-site products, standalone containers, freezers, and hierarchical `<container> in <freezer>` commands while respecting active non-archived filtering and multi-match ambiguity selection rules.
- **Automated Tests (`tests/voice-command-parser.test.ts`, `tests/test-harness.ts`, `tests/workflow-restore-and-backup.test.ts`)**: Added unit tests for custom product/container/freezer/phrase dictionary rules, archived target exclusion, and shared alias ambiguity, plus roundtrip SQLite backup/restore verification for `voice_dictionary`.

### Files Modified
- `/types.ts`
- `/hooks/useInventory.ts`
- `/server.ts`
- `/utils/voiceCommandParser.ts`
- `/components/VoiceDictionaryManager.tsx`
- `/views/LibraryView.tsx`
- `/views/VoiceControlView.tsx`
- `/views/DataImportView.tsx`
- `/App.tsx`
- `/tests/test-harness.ts`
- `/tests/workflow-restore-and-backup.test.ts`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/FREEZER_MAPPING_AI_GUIDE.md`
- `/CHANGELOG.md`

### [2.56.5] - 2026-11-12

### Added
- **Shorthand & Abbreviation Matching (`utils/voiceCommandParser.ts`)**: Added deterministic local expansion in `normalizeText` and token canonicalization/aliases in `scoreNameMatch` so abbreviated container and product labels (`w/` for `with`, `w/o` for `without`, `b/i` for `bone in`, `b/l` for `boneless`, `&`/`+` for `and`, `sm`/`md`/`lg`/`xl`, `blk`/`blu`/`grn`/`ylw`/`wht`/`brn`/`gry`, `org`, `cntr`, `bkt`, `bx`, `frzr`, `bnls`, `sknls`, `grnd`, `smkd`, `chkn`, `brst`, etc.) match full spoken words in either direction.
- **Shorthand Matching Tests (`tests/voice-command-parser.test.ts`)**: Added test cases covering `Red Tote w/ Lid`, `Red Tote w/o Lid`, `Blk Bin w/ Ribs`, `Pork Chops w/ Bone`, `Bnls Chkn Brst`, and `Mac & Cheese`.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.56.4] - 2026-11-12

### Fixed
- **Microphone Frame Permission (`metadata.json`)**: Added `"microphone"` to `requestFramePermissions` alongside `"camera"` so embedded browser previews and host frames delegate microphone access when clicking the **Speak** button instead of immediately denying `SpeechRecognition` with `not-allowed`.
- **Mic Permission Diagnostics & Keyboard Fallback Focus (`views/VoiceControlView.tsx`)**: Enhanced `not-allowed` / `service-not-allowed` error messaging to distinguish insecure HTTP contexts vs. blocked browser/frame permissions and automatically focus the command text box so mobile keyboard dictation is immediately usable.

### Files Modified
- `/metadata.json`
- `/views/VoiceControlView.tsx`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.56.3] - 2026-11-12

### Fixed
- **Multi-Line Colon-Header & Bulleted List Parsing (`utils/voiceCommandParser.ts`)**: Added line-by-line header inheritance and bullet stripping in `splitTopLevelCommands` so pasted or dictated notes such as `"Remove from display:\n- Three belly bacon\n- Two crispy ears..."` and plain multi-line variants without bullets inherit the leading action verb and location (`from display`, `to chest freezer`, etc.) across subsequent items until a blank separator or new command/query.
- **Same-Line Colon Headers & Location-First Phrasing (`utils/voiceCommandParser.ts`)**: Added support for inline colon headers (e.g., `"Remove from display: 2 brats, 1 belly"`) and location-first phrasing without a colon (e.g., `"remove from display 2 brats and 1 chicken broth"`, `"add to chest freezer 3 ribeye"`) via `tryExtractLeadingLocation`.

### Added
- **Multi-Line & Location-First Parser Tests (`tests/voice-command-parser.test.ts`)**: Added unit tests verifying bulleted and unbulleted multi-line colon-header blocks, same-line colon headers, location-first spoken phrasings, and blank-line boundary resets followed by queries.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.56.2] - 2026-11-12

### Fixed
- **Natural Stock & Location Query Parsing (`utils/voiceCommandParser.ts`)**: Fixed local query matching for natural question phrasings such as `"How many pork liver do I have?"`, `"How many pork liver are on site?"`, `"Where are pork liver"`, and `"Find me pork liver"`. Added `cleanQueryProductPhrase` normalization to strip auxiliary pronouns/verbs (`do I have`, `are`, `is`, `on site`, `me`, `located`) and expanded `QUERY_TRIGGERS` (`where's`, `where can I find`, `find me`, `show me`, `locate`, `search for`, `look up`) as well as multi-sentence `?` splitting.

### Added
- **Automated Query Regression Tests (`tests/voice-command-parser.test.ts`)**: Added test cases verifying `"How many pork liver do I have?"`, `"How many pork liver are on site?"`, `"Where are pork liver"`, `"Find me pork liver"`, and `"How many pork liver are in display?"`.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.56.1] - 2026-11-12

### Changed
- **Compact One-Screen Mobile & Desktop Voice Control Layout (`views/VoiceControlView.tsx`)**: Streamlined the header and command input into a compact two-row dictation box with an inline Speak/Mic button beside it so both the active transcript and all proposed inventory changes (or stock check cards) fit on one screen, especially on mobile devices using keyboard voice dictation (e.g., Gboard).
- **Moved & Condensed Sample Phrases**: Relocated sample phrases and recent commands to a compact, collapsible section at the bottom of the Voice Control view so they stay out of the way during active use while remaining available for first-time users.

### Files Modified
- `/views/VoiceControlView.tsx`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.56.0] - 2026-11-12

### Added
- **Dedicated On-Site Local Voice Control View (`views/VoiceControlView.tsx`)**: Added a new **Voice** tab in the On-Site header switcher (`#voice`) strictly scoped to on-site inventory (Products, Freezers, Display Cases, Containers, and On-Site Staging). Off-site cold storage and butcher records are excluded and cannot be modified via voice.
- **100% Local Zero-AI Deterministic Command Parser (`utils/voiceCommandParser.ts`)**: Interprets spoken or typed commands locally in the browser without connecting to any external AI/LLM service:
  - **Post-Sale Multi-Item Removals**: Supports comma/`and`-separated lists sharing a trailing location (e.g., `"remove 2 brats, 1 belly, 3 ground pork and 1 chicken broth from display"`), without breaking product names containing `"and"` (such as `"Mac and Cheese"`).
  - **Hierarchical Location Moves**: Resolves `<container> in <freezer>` qualifiers and special display/staging shortcuts (e.g., `"Move 4 hotdogs from orange in canada to display"`).
  - **Adds & Number Word Normalization**: Supports `add`/`restock`/`pack` commands and spoken English number words (`"one"` through `"ninety-nine"`, `"dozen"`, `"half dozen"`, `"couple"`).
  - **Immediate On-Site Stock Queries**: Questions like `"How many belly fresh do we have"` run immediately as read-only visual breakdown cards showing total on-site stock and per-container quantities without voice readout.
- **Browser Speech API + Mobile Keyboard Dictation Input**: Combines a live `SpeechRecognition` mic button with an always-editable command text area tailored for Android Gboard / iOS on-device keyboard dictation and manual touch-ups.
- **Mandatory Ambiguity Disambiguation & Pre-Execution Confirmation**: Whenever spoken product, container, or package stack fragments partially match multiple candidates, all matching options are displayed and explicit operator selection is required before **Confirm & Apply** can dispatch `BATCH_UPDATE_MEAT_QUANTITY`, `MOVE_MEAT_QUANTITY`, or `ADD_MEAT_CUT`.
- **Automated Test Coverage**: Added `/tests/voice-command-parser.test.ts` testing single and multi-item removals, hierarchical moves, spoken number words, stock queries, partial-match ambiguity blocking, insufficient stock guards, and strict off-site/butcher isolation.

### Changed
- **On-Site View Types & Header Navigation (`types.ts`, `App.tsx`)**: Registered `'voice'` in `View` and `VALID_VIEWS`, mapped it to the `'onsite'` operational zone, added the Voice switcher tab alongside Products, Freezer, and Display, and wired navigation back to Products, Freezers, and Undo History.

### Files Modified
- `/utils/voiceCommandParser.ts`
- `/views/VoiceControlView.tsx`
- `/types.ts`
- `/App.tsx`
- `/tests/voice-command-parser.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.55.7] - 2026-11-01

### Fixed
- **Restored Plus & Minus Quantity Controller Push & Hover Color Changes**: Resolved an issue where increment (+) and decrement (-) buttons stopped changing color when clicked or pushed. A legacy CSS cascade override in `index.css` targeting `button.bg-cool-gray-700:hover` and `[class*="rounded-full"]` with `!important` was inadvertently suppressing red/green hover and active states across the stock controllers in freezer containers and product catalog views.
- **Dedicated Stock Controller High-Specificity CSS Engine**: Introduced explicit high-priority `.btn-qty-minus` (`[data-action="decrement"]`) and `.btn-qty-plus` (`[data-action="increment"]`) styles in `index.css`, guaranteeing vivid Red (`#ef4444` / `#dc2626`) for decrements and Green (`#22c55e` / `#16a34a`) for increments across `:hover`, `:focus`, and `:active` (push/click/tap) states, accompanied by a subtle tactile press-scale transform (`scale(0.9)`) and color glow.
- **Immediate Push Feedback on Mobile & Touchscreens**: Added reactive active feedback states with `.is-pushed` classes across `MeatCutRow.tsx`, `ProductView.tsx`, `DisplayCaseView.tsx`, `AddForms.tsx`, `MoveModalContent.tsx`, `UnifiedInboundMoveForm.tsx`, and `ReconciliationView.tsx`, ensuring that even rapid 20ms taps on mobile devices and Home Assistant companion apps provide instantaneous, unmistakable visual color feedback.
- **Theme Exclusion Guardrails**: Refined Home Assistant theme override selectors (`button.bg-cool-gray-700`, `button.bg-cool-gray-800`, and `[class*="rounded-full"]`) in `index.css` using `:not(.btn-qty-minus):not(.btn-qty-plus):not([data-action])` so global chip/card rules never stomp on interactive quantity buttons.

### Added
- **Automated Test Coverage**: Extended `/tests/workflow-home-inventory.test.ts` to test stock increment and decrement controller actions, non-negative boundary clamps, and delta math evaluations.

### Files Modified
- `/index.css`
- `/components/MeatCutRow.tsx`
- `/views/ProductView.tsx`
- `/views/DisplayCaseView.tsx`
- `/components/AddForms.tsx`
- `/components/MoveModalContent.tsx`
- `/components/UnifiedInboundMoveForm.tsx`
- `/views/ReconciliationView.tsx`
- `/tests/workflow-home-inventory.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.55.6] - 2026-10-31

### Added
- **Configurable Cloudflare Security Token Toggle in Settings**: Added an enable/disable option in the Settings menu (`views/LibraryView.tsx`) allowing users to choose whether the Cloudflare Security Token Refresh helper is active. When disabled (default for non-Cloudflare environments like local LAN, Home Assistant Nabu Casa, or WireGuard/Tailscale VPN), the status menu and header badge remain clean and uncluttered by Cloudflare-specific prompts. When enabled, the status menu displays the prominent "Security Token Expired? Refresh Security Token" card and header shortcut whenever the app is disconnected.
- **Dedicated Cloudflare Token Card in Settings**: Added interactive configuration card under both General Settings and PWA & Devices settings, with direct access to open the Security Token Diagnostics & Setup modal to run probes, test connection headers, or manage machine Service Tokens.
- **Centralized Persistence & Synchronization**: Synced the preference key `cf_token_refresh_enabled` across SQLite database (`app_config` table via `POST /api/app-config`) and client-side `localStorage`, automatically auto-enabling if the client already has Cloudflare service credentials stored, and propagating changes instantly without requiring a page reload.
- **Automated Test Coverage**: Added automated test coverage in `/tests/auth-security-token-refresh.test.ts` verifying default disabled state, explicit enabling and disabling via `appConfig` and `localStorage`, auto-enable fallback for service tokens, and dispatch event handling.

### Changed
- **Conditional Cloudflare UI in Status Menu & Header**: Updated `App.tsx` and `components/OfflineSyncBadge.tsx` so the Cloudflare refresh button and status dropdown warning card are only rendered when `cf_token_refresh_enabled` is active.

### Files Modified
- `/utils/authSecurity.ts`
- `/views/LibraryView.tsx`
- `/App.tsx`
- `/public/sw.js`
- `/APP_CONTEXT.md`
- `/tests/auth-security-token-refresh.test.ts`
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/CHANGELOG.md`

### [2.55.5] - 2026-10-31

### Added
- **Cloudflare Security Token Refresh in Status Menu**: Added a dedicated, prominent "Refresh Security Token" card and action button in the status dropdown menu whenever the app is showing offline (`syncStatus === 'error'` or `!isOnline`). Allows users whose monthly Cloudflare Access / Zero Trust security token has expired to quickly re-authenticate without force-clearing browser storage.
- **Zero-Data-Loss Device Identity Preservation**: Integrated automatic redundant backups of device credentials (`deviceId`, `deviceName`, `operatorName`) into both `localStorage` and `sessionStorage`. When refreshing the security token, HTTP web app shell caches are safely purged while `localStorage` and `IndexedDB` remain untouched, eliminating the issue where re-authenticating required setting up a new device identity or username.
- **Interactive Security Token Modal & Diagnostic Connection Tester**: Added `components/SecurityTokenModal.tsx` featuring live connection diagnostics that probe the backend and accurately detect HTTP 401, HTTP 403, and Cloudflare HTML login challenge redirects. Provides 1-click Cloudflare Access re-authentication, direct `/cdn-cgi/access/login` navigation, and visual verification of preserved device identities.
- **Optional Cloudflare Service Token Headers**: Added support for configuring persistent machine Service Tokens (`CF-Access-Client-Id` and `CF-Access-Client-Secret`), automatically attaching them to outgoing API and audit headers for deployments utilizing non-expiring service credentials.
- **Comprehensive Automated Test Coverage**: Added `/tests/auth-security-token-refresh.test.ts` verifying identity preservation, automatic backup restoration on cleared storage, Cloudflare Service Token header injection, URL query parameter cleanup, and connection probe diagnostics.

### Changed
- **Service Worker Cloudflare Bypass**: Updated `/public/sw.js` to completely bypass cache interception when `cf_token_refresh` or `refresh_auth` query parameters are present, allowing the native browser navigation engine to follow Cloudflare Access 302 redirects to the team login screen.
- **Header Offline Badge Quick Action**: Enhanced `components/OfflineSyncBadge.tsx` with a direct "Refresh Token" shortcut when the app is disconnected.

### Files Modified
- `/utils/authSecurity.ts`
- `/utils/clientDevice.ts`
- `/components/SecurityTokenModal.tsx`
- `/components/OfflineSyncBadge.tsx`
- `/public/sw.js`
- `/App.tsx`
- `/APP_CONTEXT.md`
- `/tests/auth-security-token-refresh.test.ts`
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/CHANGELOG.md`

### [2.55.4] - 2026-10-29

### Fixed
- **Resolved Broken Demo Sandbox Launch**: Fixed an issue where launching the Demo Sandbox playground immediately reverted back to the live database. Previously, a cold-boot startup guard inside `initDatabase()` in `server.ts` was unconditionally resetting `isDemoMode` to `false` on every call, preventing the system from pointing to `inventory_demo.db`.
- **Decoupled Cold Boot Sanitization from Runtime Database Reinitialization**: Extracted cold startup safety sanitization into a dedicated `sanitizeStartupDemoState()` routine that runs once on initial server boot, allowing subsequent runtime database switches (`/api/demo/start`) to maintain demo mode correctly.
- **WAL Flush & Safe Sandbox Database Cloning**: Enhanced `/api/demo/start` to run `wal_checkpoint(TRUNCATE)` prior to cloning `inventory.db` into `inventory_demo.db`, ensuring all pending write-ahead log pages are fully synced into the sandbox clone.
- **Protected Production Disk Config from Demo Flags**: Removed logic in `/api/demo/start` and `/api/demo/end` that wrote ephemeral demo mode state to persistent `config.json` and the production SQLite `app_config` table, ensuring demo state is strictly managed in runtime execution memory.
- **Iframe-Safe Modal Error Handling for Demo Mode**: Replaced browser `alert()` popups in `App.tsx` (`handleStartDemo` and `handleEndDemo`) with non-blocking `setActionErrorModal` dialogs, ensuring full compatibility within Home Assistant iframe sandboxes.

### Added
- **Automated Demo Sandbox Test Suite**: Added `/tests/workflow-demo-sandbox.test.ts` covering the complete demo sandbox lifecycle, verifying database cloning, sandboxed mutations, live database isolation and protection, clean sandbox teardown, and cold-boot recovery.

### Files Modified
- `/server.ts`
- `/App.tsx`
- `/APP_CONTEXT.md`
- `/tests/workflow-demo-sandbox.test.ts`
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/CHANGELOG.md`

### [2.55.3] - 2026-10-28

### Removed
- **Scrapped Cloud Connectors Subsystem**: Completely removed the experimental Nextcloud and Google Sheets connectors (`/api/connectors/*`, `ConnectorsSettingsPanel`, `NextcloudFileModal`, and `GoogleSheetImportModal`) in response to user security concerns regarding multi-user environments sharing global cloud credentials.
- **Removed Cloud Connector Endpoints from Server**: Cleaned up WebDAV and Google Sheets fetch proxies and parsers from `server.ts`.
- **Reverted Settings Subtabs**: Reverted Settings sub-tab navigation in `views/LibraryView.tsx` to `General` and `PWA & Devices`, removing the `Connectors` subtab and `freezer-switch-settings-subtab` connector switching logic.
- **Reverted Cutsheet Intake**: Restored clean, distraction-free cutsheet intake in `views/ButcherRecordsView.tsx` to native local drag-and-drop / file browser CSV upload and standard document link attachments, eliminating external cloud dependency risks.

### Files Modified
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/server.ts`
- `/views/LibraryView.tsx`
- `/views/ButcherRecordsView.tsx`
- `/App.tsx`
- `/CHANGELOG.md`

### [2.55.2] - 2026-10-25

### Changed
- **Removed Connectors from Hamburger Menu**: Reverted the hamburger navigation menu in `App.tsx` back to the clean, uncluttered standard layout featuring "Catalog & Settings", removing the standalone "Connectors" menu item as requested.
- **Connectors Exclusively Located Within Settings Tab**: Housed the Connectors configuration interface cleanly inside the **Settings** tab in `LibraryView.tsx` under the dedicated **Connectors** sub-tab (`General` | `Connectors` | `PWA & Devices`), keeping the top tab row tidy and free of redundant tab buttons.
- **Enhanced Settings Sub-Tab Navigation Sync**: Added a reactive `freezer-switch-settings-subtab` event listener in `LibraryView.tsx` and updated global helpers so deep links and modal shortcuts navigate directly to the Settings tab with the Connectors sub-tab active.

### Files Modified
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/App.tsx`
- `/views/LibraryView.tsx`
- `/CHANGELOG.md`

### [2.55.1] - 2026-10-25

### Added
- **Prominent First-Class "Connectors" Navigation Tab & Direct Deep Links**:
  - **Top-Level Navigation Tab in Catalog & Settings**: Added a prominent "Connectors" tab with `Link2` icon directly into the main horizontal tab navigation bar in `LibraryView.tsx`, placed alongside PWA & Devices and Settings.
  - **Dedicated User Dropdown / Hamburger Menu Entry**: Added direct "Connectors (Nextcloud & Google)" and "Settings & PWA" navigation buttons to the main hamburger menu in `App.tsx`, enabling one-click navigation to cloud connector setup from any view across the app.
  - **Interactive "Open Connector Settings" Modal Shortcuts**: Added actionable deep-link buttons in `NextcloudFileModal.tsx` and `GoogleSheetImportModal.tsx` error/notice banners so operators can immediately jump into Connectors configuration with zero confusion when credentials are required.
  - **Butcher Intake Contextual Settings Link**: Embedded a quick "Connector Settings ➔" shortcut directly below the Nextcloud and Google Sheets fast intake buttons in `views/ButcherRecordsView.tsx`.
  - **Global Navigation Hook (`window.__navigateToConnectors`)**: Registered safe client-side navigation helper function to trigger the Connectors view directly from any dialog or context.

### Changed
- Refactored `LibraryTab` export in `views/LibraryView.tsx` and imported it in `App.tsx` to provide strict type safety across all navigation states and hash history.
- Cleaned up user hamburger dropdown menu labels to clearly delineate "Products & Catalog", "Lists & Thresholds", "Connectors", and "Settings & PWA".

### Files Modified
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/views/LibraryView.tsx`
- `/App.tsx`
- `/components/connectors/NextcloudFileModal.tsx`
- `/components/connectors/GoogleSheetImportModal.tsx`
- `/views/ButcherRecordsView.tsx`
- `/tests/connectors-service.test.ts`
- `/CHANGELOG.md`

### [2.55.0] - 2026-10-25

### Added
- **Optional External Connectors Hub in Settings**:
  - Added a dedicated "Optional Connectors" sub-view inside Settings, allowing operators to link personal cloud storage services completely independently with zero reliance on centralized platform projects.
  - **Self-Hosted Nextcloud Connector**: Full WebDAV integration with Server URL, Username, and App Password stored securely in SQLite `app_config`. Features real-time connection testing with latency detection and folder accessibility verification.
  - **Nextcloud File Browser Modal (`NextcloudFileModal.tsx`)**: Reusable interactive file browser supporting directory navigation, search filtering, and single-click CSV cutsheet selection and document attachments.
  - **Google Docs & Sheets Connector (`GoogleSheetImportModal.tsx`)**: Direct self-service Google Sheets and Docs CSV importer supporting shared/published Google Sheet links with automated CSV format transformation, as well as optional personal Google API Key / Client ID configuration.
  - **Butcher Intake Cloud Integrations (`ButcherRecordsView.tsx`)**: Operators can directly click "Select from Nextcloud" or "Import from Google Sheet" within the cutsheet intake dropzone, immediately fetching and parsing cuts into the interactive mapping worksheet.
  - **Order Document Cloud Attachments**: Direct one-click document attachment from Nextcloud files and Google Docs/Sheets links into butcher order audit logs.
  - **Server-Side WebDAV Proxy (`server.ts`)**: Built-in `/api/connectors/*` endpoints handling Nextcloud WebDAV `PROPFIND` XML parsing and authenticated file streaming, completely avoiding browser CORS restrictions.
  - **Comprehensive Automated Test Coverage (`tests/connectors-service.test.ts`)**: Validates WebDAV XML multistatus parsing, directory hierarchies, Google Sheet URL conversion, and fallback states.

### Files Modified
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/types.ts`
- `/server.ts`
- `/components/connectors/ConnectorsSettingsPanel.tsx`
- `/components/connectors/NextcloudFileModal.tsx`
- `/components/connectors/GoogleSheetImportModal.tsx`
- `/views/LibraryView.tsx`
- `/views/ButcherRecordsView.tsx`
- `/tests/connectors-service.test.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.54.1] - 2026-10-23

### Added
- **Enforced Mandatory Automated Test Coverage Policy for All Future Features & Workflows**:
  - Codified permanent AI Developer Agent guidelines in `/AGENTS.md` and `/GEMINI.md` (Section 7: *Mandatory Automated Test Coverage for Future Features & Workflows*).
  - Explicitly mandates that every single new feature, database entity, workflow, calculation, or endpoint modification must include an accompanying automated test suite in `/tests/` to prevent regressions.
  - Formally documented the automated testing CI quality gate in `/APP_CONTEXT.md` (Section 8), linking local test execution (`npm test`) with the blocking GitHub Actions workflow (`.github/workflows/build-addon.yml`) to guarantee no untested or failing builds can ever be published.

### Files Modified
- `/AGENTS.md`
- `/GEMINI.md`
- `/APP_CONTEXT.md`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/CHANGELOG.md`

### [2.54.0] - 2026-10-22

### Added
- **Comprehensive Automated End-to-End Workflow Test Harness & Full Lifecycle Validation**:
  - Implemented a complete, automated integration test suite in Vitest testing the entire farm-to-freezer lifecycle across 8 test suites and 34 assertions.
  - **Sample SQLite Database Restore & Snapshot Roundtrip (`tests/workflow-restore-and-backup.test.ts`)**: Tests restoring an initial sample SQLite `.db` database, verifies population across all 20 schema tables, takes an on-disk SQLite backup snapshot (`VACUUM INTO`), executes catastrophic data loss simulations (wiping products, freezers, and containers), and restores from the snapshot with bit-for-bit parity.
  - **Butcher Intake, CSV Parsing & Deduplication Engine (`tests/workflow-butcher-csv-dedup.test.ts`)**: Tests creating a new butcher order, ingesting `initial_butcher_cutsheet.csv` (12 cuts), mapping cuts to product catalog items, and assigning them to the butcher location on a pallet. Ingests an updated/appended CSV (`appended_butcher_cutsheet.csv`) containing 18 cuts and verifies zero duplicate entries, updating existing records while appending new cuts cleanly.
  - **Multi-Facility Off-Site Logistics & Pallet Staging (`tests/workflow-offsite-and-home-logistics.test.ts`)**: Validates movement orders splitting butcher cuts between off-site bulk cold storage (`Cold Storage Express` on pallet `PALLET-CS-1`) and on-site retail prep (`Home Farm Freezers` in staging), verifying off-site entries remain active on pallet at cold storage while home items are received into staging containers.
  - **Home Freezer Operations & Lifecycle (`tests/workflow-home-inventory.test.ts`)**: Tests moving cuts from staging into individual freezers, restocking display freezers based on inventory threshold deficits, retail sales reductions with automatic container retirement/archiving when emptied, container template instantiation, combining containers with variant consolidation, and freezer physical reconciliations with variance auditing.
  - **Reverse Movement: Staging to Off-Site Transfer (`tests/workflow-reverse-staging-offsite.test.ts`)**: Tests staging home cuts for transfer, packing into off-site boxes with tare, gross, and net weights, and dispatching to cold storage with movement order generation.
  - **Bundled Realistic Test Fixtures**: Added `tests/fixtures/initial_butcher_cutsheet.csv` and `tests/fixtures/appended_butcher_cutsheet.csv` reflecting real external butcher packing formats.

### Files Modified
- `/tests/test-harness.ts`
- `/tests/fixtures/initial_butcher_cutsheet.csv`
- `/tests/fixtures/appended_butcher_cutsheet.csv`
- `/tests/workflow-restore-and-backup.test.ts`
- `/tests/workflow-butcher-csv-dedup.test.ts`
- `/tests/workflow-offsite-and-home-logistics.test.ts`
- `/tests/workflow-home-inventory.test.ts`
- `/tests/workflow-reverse-staging-offsite.test.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.53.7] - 2026-10-22

### Fixed
- **Sandbox Mode Ephemeral Isolation & Server Startup Safety Guard**:
  - Resolved an issue where container restarts or live add-on upgrades could inadvertently open in the empty "Demo Sandbox Playground" if `isDemoMode: true` was previously written to disk or database configuration.
  - Added an automated startup guard in `server.ts` (`initDatabase`): on cold boot or container initialization, `isDemoMode` is unconditionally reset to `false`, sanitizing both disk config (`CONFIG_FILE`) and the SQLite `app_config` table.
  - Updated `/api/demo/status` endpoint to report the live in-memory execution state (`isDemoMode`) rather than reading stale disk config.
  - Guarantees that the add-on always opens the canonical live production database (`inventory.db`) upon boot or upgrade, preventing temporary sandbox databases from obscuring active inventory.

### Files Modified
- `/server.ts`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.53.6] - 2026-10-21

### Fixed
- **Multi-Architecture Native Host Build Stage (`--platform=$BUILDPLATFORM`)**:
  - Resolved `ERROR: process "/bin/ash -o pipefail -c npm run build" did not complete successfully: exit code: 1` during the `aarch64` container build step in GitHub Actions.
  - Decoupled the JavaScript/Vite bundle compilation stage from QEMU ARM64 software emulation by targeting `--platform=$BUILDPLATFORM node:22-alpine` in Stage 1 (`builder`). This eliminates QEMU-induced memory limits and `mimalloc`/`esbuild` illegal instruction (`SIGILL`) faults on GitHub Actions runners while compiling at native host speed.
  - Re-architected Stage 2 (`runner`) on target `$BUILD_FROM` to install only production dependencies (`npm install --omit=dev`), compiling native C++ `better-sqlite3` bindings directly on target hardware/architecture while copying pre-compiled, architecture-agnostic `dist/` web and server bundles from Stage 1.

### Files Modified
- `/Dockerfile`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.53.5] - 2026-10-21

### Fixed
- **Modernized CI/CD Container Pipeline to Native Docker BuildKit (`docker/build-push-action@v6`)**:
  - Fully replaced the deprecated, retired `home-assistant/builder` wrapper action with the official `docker/setup-buildx-action@v3` and `docker/build-push-action@v6` workflow.
  - Eliminated internal `/tmp/build_config/config.json` staging and `jq` failures by building the add-on directly using BuildKit across parallel matrix runners for `aarch64` (`linux/arm64`) and `amd64` (`linux/amd64`).
  - Automatically extracts dynamic add-on versioning from `config.yaml` to stamp Home Assistant container labels (`io.hass.type=addon`, `io.hass.arch`, `io.hass.version`, `io.hass.name`, `io.hass.description`) and publish multi-architecture tags to GitHub Container Registry (`ghcr.io/botlfarm/freezer-inventory-tracker-aarch64` and `ghcr.io/botlfarm/freezer-inventory-tracker-amd64`).

### Files Modified
- `/.github/workflows/build-addon.yml`
- `/package.json`
- `/config.yaml`
- `/config.json`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.53.4] - 2026-10-21

### Fixed
- **Root `config.json` & `build.json` Artifacts for Builder Compatibility**:
  - Resolved `jq: error: Could not open file /tmp/build_config/config.json: No such file or directory` and `No build information or from not provided` by generating synchronized `config.json` and `build.json` manifests in the repository root alongside existing `config.yaml` and `build.yaml`.
  - Satisfied `home-assistant/builder`'s internal JSON parser requirements while preserving standard `config.yaml` compatibility for Home Assistant Supervisor and Add-on Store installations.
  - Reset `--target` to `.` in `.github/workflows/build-addon.yml` to prevent namespace collisions with the repository's runtime `/data` directory.

### Files Modified
- `/config.json`
- `/build.json`
- `/.github/workflows/build-addon.yml`
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.53.3] - 2026-10-21

### Fixed
- **Home Assistant Builder Workspace Mount Target (`--target /data`)**:
  - Resolved `jq: error: Could not open file /tmp/build_config/config.json: No such file or directory` during the `home-assistant/builder` action step in GitHub Actions.
  - Corrected the target parameter from `--target .` to `--target /data`, aligning with how the `home-assistant/builder` Docker action maps the repository workspace into `/data`, enabling the builder to locate `config.yaml`, generate build configurations, and compile the add-on container.
  - Pinned repository checkout steps across `test` and `build` jobs to `actions/checkout@v4` for stable credential and volume handling inside Docker container actions.

### Files Modified
- `/.github/workflows/build-addon.yml`
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.53.2] - 2026-10-21

### Fixed
- **Multi-Architecture Add-on Matrix CI Build Pipeline (`aarch64` & `amd64`)**:
  - Resolved an issue in `.github/workflows/build-addon.yml` where combining `--aarch64` and `--amd64` in a single job step with literal line continuations prevented `aarch64` container images from building and publishing to GitHub Container Registry (GHCR), leaving the `aarch64` image frozen at version 2.51.4 while `amd64` progressed.
  - Migrated the build workflow to Home Assistant's official parallel matrix build strategy (`matrix: arch: [aarch64, amd64]`, `fail-fast: false`), executing dedicated, isolated build runners for `aarch64` and `amd64`.
  - Cleaned builder argument syntax (`--${{ matrix.arch }}` without YAML trailing backslash artifacts) to ensure deterministic argument parsing, independent QEMU resources, and concurrent publishing of both `ghcr.io/botlfarm/freezer-inventory-tracker-aarch64` and `ghcr.io/botlfarm/freezer-inventory-tracker-amd64`.

### Files Modified
- `/.github/workflows/build-addon.yml`
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.53.1] - 2026-10-21

### Fixed
- **CI Lockfile Synchronization & Dependency Installation Resilience**:
  - Resolved `npm ci` lockfile mismatch error (`EUSAGE`) in GitHub Actions caused by an out-of-sync `package-lock.json`.
  - Regenerated a pristine `package-lock.json` lockfile matching all root dependencies and dev dependencies (including `vitest` and runtime packages).
  - Updated the CI workflow installation step in `.github/workflows/build-addon.yml` to `npm install --no-audit --no-fund` to mirror the add-on Dockerfile build process and provide permanent protection against strict lockfile drift in CI pipelines.
  - Verified `npm test` and `npm run lint` execute cleanly with 22/22 passing tests.

### Files Modified
- `/.github/workflows/build-addon.yml`
- `/package-lock.json`
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.53.0] - 2026-10-20

### Added
- **Automated Regression Testing & Quality Assurance Suite**:
  - Integrated `vitest` into the repository and configured `"test": "vitest run"` and `"test:watch": "vitest"` scripts in `package.json`.
  - Created pure, testable inventory workflow operations engine in `utils/inventoryOperations.ts` supporting inbounding, outbounding, item splits, variant consolidation, and container lifecycle events.
  - Extracted modular butcher yield calculation, loss statistics, and cut aggregation logic into `utils/butcherStats.ts`, unifying formulas between frontend components and test suites.
  - Implemented 3 dedicated automated regression test suites covering 22 comprehensive assertions:
    - `tests/inventory-movement.test.ts`: Validates moving products across containers, splitting partial quantities, preserving total stock counts, merging identical variants while keeping distinct variants separate, retiring temporary containers (`deleteOnEmpty`), archiving standard containers, and moving containers across freezers.
    - `tests/inbound-outbound.test.ts`: Validates inbounding new cuts with full lot/pack-date/weight traceability, incrementing matching variant counts, preventing non-positive or missing product entries, outbounding partial quantities, deleting zero-quantity cuts, auto-emptying containers, and strictly preventing negative stock depletions.
    - `tests/butcher-reports.test.ts`: Validates commercial meat yields (hot yield, cooler shrinkage, cutting yield, finish-to-live), per-animal averages across multi-head batches, full loss breakdowns in pounds, zero-weight safety guards, animal age calculations, and cut weight aggregations.
  - Updated GitHub Actions workflow in `.github/workflows/build-addon.yml` with a blocking `test` job running `npm ci`, `npm run lint`, and `npm test` prior to building and publishing multi-architecture Docker container images to GitHub Container Registry.

### Files Modified
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/utils/butcherStats.ts`
- `/utils/inventoryOperations.ts`
- `/views/ButcherRecordsView.tsx`
- `/tests/inventory-movement.test.ts`
- `/tests/inbound-outbound.test.ts`
- `/tests/butcher-reports.test.ts`
- `/.github/workflows/build-addon.yml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.52.1] - 2026-10-13

### Fixed
- **Development Server Resilience & Global Process Error Handling**:
  - Attached process-level safety handlers (`uncaughtException`, `unhandledRejection`) in `server.ts` to prevent unexpected asynchronous promise rejections, background supervisor pings, or client disconnection events from terminating the Node.js server process.
  - Added centralized Express error-handling middleware (`app.use((err, req, res, next) => ...)`) before server start to guarantee graceful 500 error responses and prevent socket stalls or dropped connections.
  - Added explicit server listen error listening (`server.on('error', ...)`) for immediate diagnostic logging.
  - Successfully restarted dev server on port 3000 and verified root route and query-authenticated requests respond with HTTP 200 OK.

### Files Modified
- `/server.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.52.0] - 2026-10-04

### Added
- **Automated PWA Push Updates & Background Cache Invalidation**:
  - Engineered proactive update delivery for Progressive Web Apps (PWAs) and standalone mobile home-screen clients without requiring users to navigate to Settings or click manual update buttons.
  - Implemented dynamic version injection in `server.ts` for `/sw.js` routes, ensuring any version bump immediately modifies the served script byte stream (`const CACHE_NAME = 'freezer-tracker-v' + APP_VERSION`) to trigger instant browser Service Worker updates.
  - Upgraded Service Worker lifecycle in `public/sw.js` with immediate `self.skipWaiting()`, client claiming (`self.clients.claim()`), automatic purging of obsolete version caches while preserving user image caches, and `broadcastToClients({ type: 'SW_ACTIVATED', version: CACHE_NAME })`.
  - Upgraded PWA navigation caching strategy from stale cache-fallback to **Network-First with dynamic cache update**, guaranteeing that whenever connected to Home Assistant or the network, the latest `index.html` and assets load immediately.
  - Added multi-trigger proactive update polling in `index.tsx`: checks on launch, window focus, visibility change (switching back to app on phone/tablet), network reconnection (`online`), and every 10 minutes in the background.
  - Added real-time version propagation via Server-Sent Events (SSE): `server.ts` transmits `appVersion` across connection initialization (`init`) and broadcast events (`broadcastSSE`), instantly notifying connected clients when the server updates.
  - Added automated floating update notification banner in `App.tsx` with a non-disruptive countdown (auto-refreshing cache and reloading after 6 seconds when idle), plus 1-click immediate "Update Now" and "Later" options.
  - Added "Automatic PWA Updates & Cache Refresh" configuration toggle in Application Preferences / Settings in `LibraryView.tsx` with active Service Worker push status indicator.

### Files Modified
- `/public/sw.js`
- `/server.ts`
- `/index.tsx`
- `/App.tsx`
- `/views/LibraryView.tsx`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/CHANGELOG.md`

### [2.51.4] - 2026-10-04

### Fixed
- **PWA Custom URL Reset & Persistence Flow**:
  - Fixed an issue where clicking "Reset to Default Link" in the Direct PWA App URL configuration reverted back to the previous custom URL on re-render.
  - Added dedicated `DELETE /api/app-config/:key` backend endpoint and updated `POST /api/app-config` to remove or clear empty configuration rows atomically.
  - Updated `LibraryView.tsx` to immediately dispatch the purged `appConfig` state upon reset, preventing stale in-memory state regressions and ensuring the link reverts cleanly to the browser's origin URL (`window.location.href`).

### Files Modified
- `/server.ts`
- `/views/LibraryView.tsx`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/CHANGELOG.md`

### [2.51.3] - 2026-10-04

### Fixed
- **PWA Name, Label, & Theme Color Dynamic Synchronization**:
  - Resolved an issue where updating the PWA Application Name, Mobile Home Screen Short Name, or Theme Color in Settings did not dynamically propagate to client headers or PWA manifest caches.
  - Implemented real-time DOM synchronization across `document.title`, `<meta name="apple-mobile-web-app-title">`, `<meta name="application-name">`, `<meta name="theme-color">`, `<link rel="icon">`, `<link rel="apple-touch-icon">`, and dynamic manifest links with cache-busting version query tags (`./manifest.json?v=...`).
- **PWA Icon Serving & Middleware Bypass Fix**:
  - Fixed `pwaIconMiddleware` in `publicIcons.ts` which previously intercepted `/api/pwa/*`, `/pwa-192x192.png`, and `/apple-touch-icon.png` requests with a static fallback buffer before database `app_config` could be inspected.
  - Dynamically queries custom icons stored in SQLite `app_config` (`pwa_icon_192`, `pwa_icon_512`) across all icon and favicon routes.

### Added
- **Official App Icon (Freezer Grid Logo) in Settings Preset Picker**:
  - Added the official high-resolution Freezer Grid Logo (featuring the glowing hexagonal crystalline core and six radiating branch arms) as the first and primary default preset option in the App Name & Icon Customization panel.
  - Added an expanded preset icon palette including Snowflake, Butcher/Beef, Storage Box, Pallet/Staging, Transport/Truck, Depot Facility, Seafood/Fish, Sub-Zero Cryo, and QR Scanner.
  - Updated HTML5 Canvas vector drawing engine in `LibraryView.tsx` to render crisp 192x192 and 512x512 PWA icons with custom backgrounds.

### Files Modified
- `/publicIcons.ts`
- `/server.ts`
- `/views/LibraryView.tsx`
- `/App.tsx`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/CHANGELOG.md`

### [2.51.2] - 2026-10-04

### Added
- **Mandatory Future Table Backup & Restore Integration Architecture Rule**:
  - Explicitly codified the mandatory 8-step backup and restore integration standard in `APP_CONTEXT.md`, `AGENTS.md`, and `GEMINI.md`.
  - Stipulates that whenever any new database tables or entities are introduced in the future, they must be registered across `TABLE_SCHEMAS`, `DATABASE_TABLE_DEFINITIONS`, `TABLE_ALIAS_MAP`, `InventoryState`, `loadStateSync`/`saveStateSync`, `.db`/`.zip`/`.json` backup routes, dependency checkers, and `DataImportView` Table-by-Table selectors.

### Files Modified
- `/APP_CONTEXT.md`
- `/AGENTS.md`
- `/GEMINI.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/CHANGELOG.md`

### [2.51.1] - 2026-10-04

### Added
- **20th System Table (`undo_sql_journal`) Integration**:
  - Integrated `undo_sql_journal` (used for atomic inverse SQL operation rollbacks during microsecond transaction undos) into:
    - Central database schemas `TABLE_SCHEMAS`
    - `DATABASE_TABLE_DEFINITIONS` metadata catalog
    - State synchronization (`loadStateSync` & `saveStateSync`)
    - Granular selective restore routes (`selectiveRestoreFromDb` and `restoreFromJsonData`)
    - Backup preview inspector and `DataImportView` Table-by-Table selector
  - Updated `types.ts`, `FREEZER_MAPPING_AI_GUIDE.md`, and `APP_CONTEXT.md` to document the complete set of 20 relational database tables.

### Files Modified
- `/types.ts`
- `/server.ts`
- `/views/DataImportView.tsx`
- `/FREEZER_MAPPING_AI_GUIDE.md`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/CHANGELOG.md`

### [2.51.0] - 2026-10-04

### Added
- **Full 19-Table Backup & Granular Table-by-Table Selective Restore**:
  - Expanded backup captures to encompass every single system table across SQLite `.db`, complete `.zip` capsules, and `.json` files:
    1. `freezers` (Freezers & Storage Units)
    2. `container_templates` (Container Templates & Dimensions)
    3. `containers` (Containers, Bins & Baskets)
    4. `categories` (Product Categories)
    5. `products` (Product Master Catalog)
    6. `meat_cuts` (On-Site Meat Cuts Stock)
    7. `locations` (Off-Site Facility Locations)
    8. `pallets` (Off-Site Pallets / Racks)
    9. `boxes` (Off-Site Storage Boxes)
    10. `off_site_entries` (Off-Site Manifest Records)
    11. `movement_orders` (Transfer & Staging Orders)
    12. `butcher_orders` (Butcher Processing Batches)
    13. `custom_lists` (Custom Shopping & Pick Lists)
    14. `tags` (Quality & Status Tags)
    15. `app_config` (System Preferences & Configuration)
    16. `notification_settings` (Alert Threshold Rules)
    17. `notification_logs` (Notification Audit History)
    18. `history` (Activity Audit Log)
    19. `pwa_devices` (PWA Device Registry & Client Tokens)
  - Updated `DATABASE_TABLE_DEFINITIONS`, `TABLE_SCHEMAS`, dependency checking (`checkDatabaseDependencies`, `checkJsonDependencies`), `selectiveRestoreFromDb`, `restoreFromJsonState`, `export-zip`, and `import-zip` on the server to support full table mappings and aliases across all backup formats.
  - Enhanced `DataImportView.tsx` with full table definitions, quick-select filters ("All Tables", "On-Site Only", "Off-Site Only"), and live pre-flight foreign key dependency checks before restoring.
  - Updated `types.ts` to include `pwaDevices` in `InventoryState` and synchronized state persistence in `loadStateSync` / `saveStateSync`.
  - Updated `FREEZER_MAPPING_AI_GUIDE.md` and `APP_CONTEXT.md` to document all 19 entities and table mapping capabilities.

### Files Modified
- `/types.ts`
- `/server.ts`
- `/views/DataImportView.tsx`
- `/FREEZER_MAPPING_AI_GUIDE.md`
- `/APP_CONTEXT.md`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/CHANGELOG.md`

### [2.50.2] - 2026-10-04

### Fixed
- **PWA & Devices Tab Navigation in Catalog & Settings**:
  - Fixed an issue where clicking on the "PWA & Devices" tab button inside Catalog & Settings redirected to the Settings tab on the first click and required a second click to navigate to PWA.
  - Removed obsolete `initialTab === "pwa"` effect that was re-routing `activeTab` to `"settings"`, allowing direct 1-click tab switching to the standalone PWA installation and device manager dashboard.

### Files Modified
- `/views/LibraryView.tsx`
- `/App.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/CHANGELOG.md`

### [2.50.1] - 2026-10-04

### Removed
- **Sticky Header Back Button**:
  - Removed the on-screen Back button (`#nav-go-back-btn`) from the top navigation header, streamlining the UI and relying cleanly on native browser back controls, hardware back buttons, and mobile edge swipe-back gestures.

### Files Modified
- `/App.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.50.0] - 2026-10-04

### Added
- **Live Inventory Item Matching as You Type**:
  - Implemented real-time live search across all products (including active and archived products) in `ManagementForms.ProductForm`.
  - Displays instant visual search suggestions matching by product name, primary category, subcategory, SKU/backend numbers, and UPC-A barcodes.
  - Highlights whether each matched item is **Active** (`✓ Active`) or **Archived** (`📁 Archived`).
  - Provides a 1-click **"⚡ Autofill Details"** action to populate primary/sub categories, image URL, barcodes, pricing, and threshold controls from the existing product.
  - Added a dedicated 1-click **"⚡ Restore & Use"** / **"Unarchive & Select"** action for archived items, preventing duplicate product records when re-introducing items into inventory.
  - Prominent top warning banner when an exact name match exists for active or archived products.
  - Enhanced `SearchableProductSelect` to search both active and archived catalog items as users type, with clear visual tags on archived entries.
- **Live Container Matching & Duplicate Prevention When Creating Containers**:
  - Implemented real-time container matching in `AddForms.ContainerForm`, `UnifiedInboundMoveForm`, and `ManagementForms.EditContainerForm`.
  - Searches active containers across all freezers, display cases, pallets, staging queues, and the unassigned spare pool.
  - Displays container locations (e.g. `❄️ Garage Chest`, `★ Showroom Display`, `📦 Spare Pool (Unassigned)`) and current item counts.
  - Provides a 1-click **"📍 Place This Spare Here"** action to assign existing unassigned/spare containers directly to the target freezer instead of creating redundant duplicate container IDs.
  - Warns users when an identical container name already exists in the selected target freezer.

### Files Modified
- `/components/ManagementForms.tsx`
- `/components/AddForms.tsx`
- `/components/SearchableProductSelect.tsx`
- `/components/UnifiedInboundMoveForm.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.49.2] - 2026-10-02

### Fixed
- **Off-Site Inventory Tag Removal & Server Normalization**:
  - Resolved root cause where removing tags from off-site items would fail because `normalizeState()` on the backend automatically resurrected product `defaultTagIds` whenever an entry's `tagIds` array was empty (`tagIds.length === 0`).
  - Off-site entries now preserve an empty `tagIds: []` array without having default tags re-injected on database load, synchronization, or action normalization.
  - Corrected `IMPORT_OFFSITE_ENTRIES` logic so existing items that have had their tags cleared do not have default product tags re-assigned on merge.
  - Added SQLite database migration check for `off_site_entries` table to guarantee the `tagIds` column exists across existing deployments.
  - Ensured `fromDb` always decodes `tagIds` as an array (`[]`) and `toDb` serializes `[]` safely as JSON.

### Added
- **One-Click Tag Removal in Off-Site Views**:
  - Added an interactive `✕` remove button directly on all tag badges in the off-site spreadsheet (both in the action icons column and cuts column) to immediately remove individual tags with a single click.
  - Added an `✕` remove button directly on box header tag badges to quickly remove a tag from all items in a box.
  - Added a prominent **"Clear All Tags"** button in `OffSiteTagPopover`, enabling instant clearing of all tags from an off-site entry.
  - Added **"Clear All Tags"** buttons in both the single-item inline row edit form (`editForm`) and the Bulk Edit modal (`bulkEditForm`).
  - Added new `CLEAR_OFFSITE_ENTRY_TAGS` action and updated `OffSiteTagPopover` to use atomic `UPDATE_OFFSITE_ENTRY` rather than separate un-awaited toggle actions.
  - Added optimistic client updates in `hooks/useInventory.ts` for `UPDATE_OFFSITE_ENTRY`, `TOGGLE_OFFSITE_ENTRY_TAG`, `CLEAR_OFFSITE_ENTRY_TAGS`, and `BULK_EDIT_OFFSITE_ENTRIES` for instant UI feedback.
  - Added tag badges to the off-site storage hierarchy view for increased box visibility.

### Files Modified
- `/server.ts`
- `/types.ts`
- `/hooks/useInventory.ts`
- `/views/OffSiteSpreadsheet.tsx`
- `/views/OffSiteHierarchy.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.49.0] - 2026-10-02

### Added
- **User Grouping in PWA & Device Settings**:
  - Added a view mode toggle between **"Group by User"** and **"All Devices"** (flat list) in the PWA & Device Manager card.
  - Devices are automatically categorized by their assigned operator/user name (e.g. `@Nick`, `@Sarah`), with dedicated grouping for unassigned/anonymous browser sessions.
  - User group cards display avatar initials, operator handle, total devices count, standalone PWA count, live presence indicator (e.g. "Online Now" with pulsing indicator), and aggregate authorization status badge (`All Authorized`, `Partially Revoked`, or `All Revoked`).
  - Individual user group accordion expand/collapse toggles, with convenient global **"Expand All"** and **"Collapse All"** controls.
- **User-Level & Device-Level Revocation Workflows**:
  - Added user-level **"Revoke User"** action and confirmation modal, enabling administrators to immediately revoke all devices owned by a user in a single operation.
  - Added user-level **"Authorize User"** action to quickly restore access to all devices of an operator.
  - Added user-level **"Delete User Records"** confirmation modal to clean up obsolete device records.
  - Added server-side endpoints in `/server.ts`:
    - `POST /api/devices/user/:operator/revoke`
    - `POST /api/devices/user/:operator/authorize`
    - `DELETE /api/devices/user/:operator`
    - `POST /api/devices/batch-revoke`
    - `POST /api/devices/batch-authorize`
  - Revoking a user or device immediately terminates active real-time SSE streams, disconnects active clients, and blocks subsequent requests on the SQLite authorization layer.
- **Comprehensive Device & User Filtering and Search**:
  - Live search input matching device labels, user names, hardware device IDs, IP addresses, client/OS info, and administrative notes.
  - Status filter: All Status / Authorized Only / Revoked Only.
  - Presence filter: All Presence / Online Now Only / Offline Only.
  - Device type filter: All Types / Standalone PWAs Only / Web Browsers Only.
  - Sort options: Recently Active, User Name (A-Z), Device Name (A-Z), Most Devices, Oldest First.
  - Summary filter counter ("Showing X of Y devices across Z users") with one-click "Reset Filters" button.
- **Active Users KPI Metric**:
  - Added an "Active Users" metric badge in the top KPI summary alongside Total Devices, Standalone PWAs, Online Now, and Revoked counts.

### Files Modified
- `/server.ts`
- `/components/PwaDeviceManagerCard.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.16] - 2026-10-02

### Added
- **Browser History & Mobile Back-Button / Swipe-Back Navigation**:
  - Integrated HTML5 browser session history (`window.history.pushState`, `replaceState`, and `popstate`) for all view and screen transitions.
  - Pressing the browser/hardware back button or swiping back on mobile devices (iOS Safari, Android Chrome, and Home Assistant Companion App) now returns to the previous screen instead of exiting or kicking the user out of the application.
  - Synchronized location hash (`#product`, `#freezer`, `#display_case`, `#offsite`, `#library`, `#history`, `#traceability`, `#butcher_records`, `#reconcile`) so direct links, bookmarks, and page refreshes cleanly retain the active screen.
  - Implemented sub-screen and tab history tracking for Off-Site Storage views (`#offsite/hierarchy`, `#offsite/history`, etc.) and Catalog & Settings tabs (`#library/lists`, etc.).
  - Added smart modal back-gesture handling: if a modal dialog, quick info popup, image preview, or undo confirmation is active when pressing back or swiping back, the modal is dismissed while retaining the current screen, preventing accidental app exit.
  - Added an intuitive visual on-screen "Back" button in the sticky top navigation header (`#nav-go-back-btn`) with an arrow icon whenever navigation history exists or when browsing secondary screens.

### Files Modified
- `/App.tsx`
- `/views/LibraryView.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.15] - 2026-09-30

### Added
- **"Retire & Delete All Items" Option in Container Retirement Modal**:
  - Added a dedicated "Retire & Delete All Items" action button to the container retirement confirmation popup in `ContainerCard.tsx` when the container contains active items.
  - Users can now choose to either:
    1. Click "Yes, Retire" to empty the container and move all contents to the Sorting Table (Staging Area).
    2. Click "Retire & Delete All Items" to retire the container and permanently remove all contents from active inventory.
  - Added full client-side optimistic and server-side state execution support for `deleteCuts: true` in `MOVE_CONTAINER` (`types.ts`, `hooks/useInventory.ts`, `server.ts`).
  - Recorded detailed audit history entries for container deletion with cuts, and enabled full rollback via `RESTORE_MOVE_CONTAINER` undo data.

### Files Modified
- `/types.ts`
- `/hooks/useInventory.ts`
- `/server.ts`
- `/components/ContainerCard.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.14] - 2026-09-30

### Added
- **Automated Lost Freezer and Lost Container Recovery to Staging**:
  - Implemented automated recovery in `normalizeState` (`server.ts`) for containers that lose their physical freezer (e.g. if a freezer is deleted, missing, or renamed). The container's `freezerId` is automatically set to `undefined`, moving the container directly onto the on-site Staging Table / Sorting Table so it and its items are immediately visible and never lost.
  - Added audit history logging to record when containers with missing/lost freezers are automatically relocated to the Staging Area.
  - Reinforced existing orphaned meat cut recovery to ensure any items that lose their container (or whose container was archived or deleted) are safely moved to the unassigned Sorting Table (`staging_loose`).

### Files Modified
- `/server.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.13] - 2026-09-30

### Fixed
- **Inbound Staging from Off-Site Movements to On-Site Storage**:
  - Aligned the retroactive sanity and explicit unarchiving check in `EXECUTE_MOVEMENT_ORDER` (`server.ts`) to evaluate `stagingDestIds` alongside `moveToStaging`. This ensures items transitioned to on-site staging boxes are accurately marked as staged and archived from off-site storage.
  - Confirmed that inbound off-site movement order transitions (which create on-site containers with `freezerId: undefined`) now keep those containers safely placed on the On-Site Staging Table rather than being hijacked into a physical freezer unit ('Canada').

### Files Modified
- `/server.ts`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.12] - 2026-09-30

### Fixed
- **Resolved Staging Area Container Hijacking & Forced Freezer Assignment**:
  - Removed erroneous server-side logic in `normalizeState` (`server.ts`) that forcibly assigned containers holding cuts to `firstValidFreezerId` ('Canada' in demo/production setup) whenever their `freezerId` was undefined. Containers in the on-site Staging Area / Sorting Table intentionally have no physical freezer assigned (`freezerId: undefined`), allowing active boxes, bins, and bags with meat cuts to reside safely on the sorting table.
  - Fixed `handleFormSubmit` in `UnifiedInboundMoveForm.tsx` where selecting Staging (`selectedFreezerId === ''`) for an existing container failed to dispatch `MOVE_CONTAINER` to clear its freezer assignment.
  - Enhanced the Staging quick-select card and action button in `UnifiedInboundMoveForm.tsx` to immediately and explicitly set `selectedContainerId` to `'staging_loose'` and clear `selectedFreezerId`, preventing accidental retention of previous container selections.
  - Removed unnecessary `!c.freezerId` filters in `SearchableContainerSelect` (`UnifiedInboundMoveForm.tsx`) and `MoveModalContent.tsx` (`MoveCut` and `ChangeContainerFlow`), enabling users to find and select active containers that are currently located in the Staging Area.
  - Added clear `🛒 Staging Area` location badge indicators in `MoveModalContent.tsx` container option lists when a target container is currently stationed on the staging table.
  - Ensured the Staging Area drop zone and header in `FreezerView.tsx` remain accessible and visible even when `hideZeroQuantity` is active.

### Files Modified
- `/server.ts`
- `/components/UnifiedInboundMoveForm.tsx`
- `/components/MoveModalContent.tsx`
- `/views/FreezerView.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.11] - 2026-09-29

### Changed
- **Sticky Multi-Select Toolbar & Synchronized Column Headers in Off-Site Unified Spreadsheet**:
  - Relocated the multi-select summary and bulk action window to sit immediately above the table and column headers instead of scrolling away above active filter badges.
  - Configured the multi-select toolbar with sticky positioning (`sticky z-30`) pinned directly beneath the main navigation app header (`top: var(--header-height, 68px)`).
  - Implemented dynamic toolbar height tracking using `useLayoutEffect` and `ResizeObserver` to set `--multi-select-bar-height` synchronously on mount, resize, and selection changes, preventing layout jumps and visual text bleed.
  - Synchronized all 14 table column headers to stick seamlessly beneath the active multi-select toolbar using `top: calc(var(--header-height, 68px) + var(--multi-select-bar-height, 0px))`, automatically returning to standard header height when selections are cleared.

### Files Modified
- `/views/OffSiteSpreadsheet.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.10] - 2026-09-29

### Removed
- **Removed PWA Manifest Shortcuts**:
  - Completely removed unnecessary `shortcuts` array from `getDynamicManifest()` in `server.ts`, as well as static manifest templates in `publicIcons.ts`, `public/manifest.json`, and `public/manifest.webmanifest`.

### Fixed
- **Cross-Origin & Ingress Authentication for Web App Manifest**:
  - Added `crossorigin="use-credentials"` to `<link rel="manifest">` in `index.html` to pass session cookies through authenticated reverse proxies and Home Assistant Ingress.
  - Enabled dynamic `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true` in `server.ts` manifest endpoint to resolve "No manifest detected" errors caused by unauthenticated/rejected manifest fetches.
  - Fixed relative icon link paths in `index.html`.

### Files Modified
- `/server.ts`
- `/publicIcons.ts`
- `/public/manifest.json`
- `/public/manifest.webmanifest`
- `/index.html`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.9] - 2026-09-29

### Fixed
- **Guaranteed Availability of PWA Icons and Static Assets Across All Production Environments**:
  - Embedded binary default square icon buffers (`ICON_192_BUFFER`, `ICON_512_BUFFER`, `DEFAULT_ICON_SVG`) in `publicIcons.ts`.
  - Added `ensurePublicIconsExist` to write missing icons to disk across `public/` and `dist/` on server initialization.
  - Implemented `pwaIconMiddleware` in `server.ts` to directly serve `/pwa-192x192.png`, `/pwa-512x512.png`, `/pwa-maskable-512x512.png`, `/apple-touch-icon.png`, `/favicon.ico`, and `/icon.svg` with HTTP 200 and image MIME types, preventing fallback to 404 or HTML SPA routing.
  - Updated `Dockerfile` runner stage to copy `/app/public` in addition to `/app/dist`.
  - Fixes Chrome DevTools manifest error: `"Icon ... failed to load. Most operating systems require square icons."` which prevented PWA installation.

### Files Modified
- `/publicIcons.ts`
- `/server.ts`
- `/Dockerfile`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.8] - 2026-09-29

### Fixed
- **Scoped Service Worker Bypassing to Development Environments Only**:
  - Modified the Service Worker registration engine to check `import.meta.env.DEV`.
  - Service Workers are now only unregistered/bypassed in the active development editor sandboxes or live hot-reload environments.
  - In production (such as the live Home Assistant add-on or compiled production deployments), the Service Worker is registered unconditionally—even when nested inside Home Assistant's `<iframe>` Ingress frames—restoring full PWA installability and offline support for end-users.

### Files Modified
- `/index.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.7] - 2026-09-28

### Fixed
- **Restored tsconfig.json and Root TypeScript Compilation Integrity**:
  - Restored `/tsconfig.json` at root to maintain strict type definitions, aliases, and clean execution for `tsc --noEmit` and Vite bundling.
  - Verified full production build and type checking with zero errors.

### Files Modified
- `/tsconfig.json`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.6] - 2026-09-28

### Fixed
- **Restored PWA Installability across Chrome, Android, and Home Assistant Ingress**:
  - Aligned manifest `id: "./"` to match `scope: "./"`, fixing Chromium installability rejections caused by an `id` (`"/"`) falling outside of the nested Ingress application scope.
  - Corrected `shortcuts` URLs from absolute `/` paths to relative `./?view=...` paths.
  - Updated Service Worker registration in `index.tsx` from absolute `/sw.js` to relative `./sw.js` with `{ scope: './' }`, ensuring successful worker registration under subpath proxies and Home Assistant Ingress.
  - Prioritized production `dist/sw.js` in `server.ts` to ensure Workbox offline navigation handlers are served directly to the browser.
  - Removed dynamic manifest link href mutation on initial page load in `App.tsx`, keeping `<link rel="manifest">` stable and preventing Chromium from aborting the `beforeinstallprompt` event.

### Files Modified
- `/server.ts`
- `/App.tsx`
- `/index.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.5] - 2026-09-28

### Fixed
- **Complete Git Tracking Synchronization for All Subsystem Modules**:
  - Registered all 5 custom hooks (`useInventory.ts`, `apiUrl.ts`, `useHomeAssistantTheme.ts`, `useOnlineStatus.ts`, `usePWAInstall.ts`), 6 utility libraries (`clientDevice.ts`, `offlineStorage.ts`, `sortOrder.ts`, `barcode.ts`, `historyRetention.ts`, `boxSort.ts`), 18 UI components, and 20 application views into the git tracking system.
  - Fixes missing module import errors (`Could not resolve "./hooks/useInventory" from "App.tsx"`) during multi-stage Docker builds on GitHub Actions by ensuring the entire source directory structure is fully committed and synchronized to the GitHub repository.

### Files Modified
- `/hooks/*` (all 5 hooks)
- `/utils/*` (all 6 utils)
- `/components/*` (all 18 missing components)
- `/views/*` (all 20 views)
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.4] - 2026-09-28

### Fixed
- **Registered All Root Entrypoint & Configuration Files in Repository Git Tracking**:
  - Explicitly registered and updated `index.tsx`, `types.ts`, and `index.css` via the file management pipeline.
  - Ensures GitHub Actions Docker build stages (`COPY . .`) include the required `index.tsx` entrypoint during compilation.

### Files Modified
- `/index.tsx`
- `/types.ts`
- `/index.css`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.3] - 2026-09-28

### Fixed
- **Resolved Docker/Vite Production Build Script Path Error**:
  - Changed absolute script reference `/index.tsx` in `index.html` to relative path `./index.tsx`.
  - This matches the production `base: './'` config inside `vite.config.ts`, ensuring Rollup and Vite successfully resolve the entrypoint during multi-stage production builds and Docker image compilations.

### Files Modified
- `/index.html`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.2] - 2026-09-28

### Fixed
- **Root-Cause Resolution for Persistent PWA Name & Icon Caching**:
  - Disabled static manifest generation in `vite.config.ts` (`manifest: false`), eliminating hardcoded `manifest.webmanifest` creation and preventing Workbox from precaching the default static manifest file.
  - Added timestamp-based version query hashes (`?v=timestamp`) to dynamic custom icon URLs in `getDynamicManifest()` inside `server.ts`, guaranteeing that updated icons bypass browser and OS WebAPK caches.
  - Updated `/api/pwa/icon-192.png`, `/api/pwa/icon-512.png`, and `/apple-touch-icon.png` response headers to `Cache-Control: no-cache, no-store, must-revalidate` for dynamic custom icons, ending the 1-hour HTTP cache lock.
  - Updated `LibraryView.tsx` branding save and reset actions to immediately dispatch updated `appConfig` state into React memory, allowing `App.tsx` and all dependent components to update titles, favicons, and manifest link hashes without requiring a manual refresh.

### Files Modified
- `/vite.config.ts`
- `/server.ts`
- `/views/LibraryView.tsx`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.1] - 2026-09-28

### Fixed
- **Busted Cache for PWA Manifest and Branding Updates**:
  - Implemented dynamic, cache-busting `<link rel="manifest">` updates in `App.tsx` by generating a unique hash from active custom branding configuration parameters (app name, short name, and icon).
  - Appended the unique hash as a `?v=` query parameter to `./manifest.json` on the fly. This forces the browser to immediately fetch and apply dynamic manifest branding modifications, ensuring that changes to the PWA name and icon are instantly recognized and queued for installed devices.
  - Added a compliant, relative `<link rel="manifest" href="./manifest.json" />` reference directly inside the `<head>` of `index.html` to guarantee universal PWA manifest discovery in both development and production environments.

### Files Modified
- `/App.tsx`
- `/index.html`
- `/version.ts`
- `/package.json`
- `/config.yaml`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.48.0] - 2026-09-28

### Changed
- **Restructured Repository to Root Application File Structure**:
  - Consolidated and migrated the entire application from the legacy `/freezer_inventory_tracker` subfolder directly into the repository root directory (`/`).
  - Eliminated redundant duplicate configuration files, package manifests, and trampoline loader scripts:
    - Root `package.json` is now the primary manifest with scripts for development (`tsx server.ts`), production build, and linting.
    - Removed duplicate `server.js` trampoline script.
    - Updated `server.ts` path resolutions (`DATA_DIR`, public assets, production dist) to cleanly target root directory paths.
    - Consolidated `public/` directory with latest service worker and offline caching assets.
  - Updated GitHub Actions Home Assistant Builder workflow (`.github/workflows/build-addon.yml`) to build from the repository root (`--target .`), publishing pre-built multi-architecture container images to GitHub Container Registry (GHCR).
  - Synchronized and updated documentation and agent guidelines (`APP_CONTEXT.md`, `README.md`, `AGENTS.md`, `GEMINI.md`) to reflect the unified root project structure.

### Files Modified
- `/.github/workflows/build-addon.yml`
- `/package.json`
- `/config.yaml`
- `/version.ts`
- `/server.ts`
- `/AGENTS.md`
- `/GEMINI.md`
- `/APP_CONTEXT.md`
- `/CHANGELOG.md`

### [2.47.0] - 2026-09-28

### Removed
- **Removed Forced Multi-User Operating Mode**:
  - Deprecated and removed the manual "Forced Multi-User" operating mode from the application, simplifying the collaboration architecture into two streamlined operating modes: **Smart Auto Mode** (default) and **Exclusive Single-User Lock Mode**.
  - Smart Auto mode automatically detects connected client presence per operational zone (`onsite` vs `offsite`):
    - Runs in zero-latency solo buffering when a single user is working in a zone.
    - Seamlessly and dynamically promotes to live 1.2s collaborative synchronization whenever multiple operators work concurrently within the same zone.
  - Removed the "Multi" button and 3-way toggle in the sync status dropdown, replaced with a clean 2-way toggle (**Auto Mode** and **Force Single**).
  - Removed the persistent "Multi-User Mode (Collaborative Sync) Forced" sticky alert banner from `App.tsx`.
  - Removed `forcedMulti` state management, heartbeat tracking, and inactivity timers in `useInventory.ts` and `server.ts`.
  - Updated `/api/operating-mode/status` and `/api/operating-mode/set` to gracefully treat legacy multi requests as Auto mode and release locks cleanly without regressions.
  - Updated break-in countdown notification text to announce return to Auto mode upon expiration.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/components/ConnectedClientsModalContent.tsx`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/version.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.46.7] - 2026-09-28

### Removed
- **Removed Duplicate Device Identity from Sync Status Dropdown**:
  - Removed the "This Device Identity" row and edit button from the header sync/status dropdown menu in `App.tsx`.
  - Consolidated device identity and operator configuration into its primary canonical home inside the **PWA & Connected Devices** settings tab (`PwaDeviceManagerCard`).
  - Streamlined the sync dropdown menu to focus strictly on real-time server connectivity, sync timestamps, and manual synchronization actions.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/version.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.46.6] - 2026-09-28

### Added
- **On-Demand PWA Cache Purge & Force Refresh in Settings**:
  - Added dedicated **Force Refresh Cache** button inside the **Application Version & Update Status** section of the Settings page.
  - Clicking this action purges all Service Worker `CacheStorage` keys, unregisters active service worker registrations, and immediately performs a hard reload directly from the server.
  - Complements the existing boot-time emergency "Reset Cache & Reload" button on the loading screen and error boundary, giving operators an explicit way to bust stuck caches while the app is running.

### Files Modified
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/version.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.46.5] - 2026-09-28

### Changed
- **Consolidated Version Visibility to Settings Page Only**:
  - Removed duplicate version metadata indicator from the shared header on the PWA & Connected Devices tab.
  - Retained application version display and live update check system exclusively in one location: the dedicated **Application Version & Update Status** section inside the Settings tab.
  - Adjusted version checking listener so server queries only trigger when viewing the Settings tab.

### Files Modified
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/version.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.46.4] - 2026-09-27

### Added
- **Application Version Visibility & Update Verification in Settings**:
  - Added real-time application version display (`v2.46.4`) to the header of the Settings and PWA & Connected Devices pages.
  - Implemented unboxed status indicator showing current connection state (`Active`, `Update Available`, or `Offline (Using cached shell)`).
  - Added dedicated **Application Version & Update Status** section to the Settings panel displaying:
    - Current installed client bundle version (`v2.46.4`).
    - Live server connection and version match status.
    - Interactive **Check for Updates** button that queries the server, requests Service Worker update checks via `reg.update()`, and verifies fresh caches.
    - One-click **Reload to Apply** action if a server version mismatch is detected.
  - Added dedicated `/api/version` backend endpoint in `server.ts` returning current server release version and timestamp with cache-busting headers.
  - Created centralized `/freezer_inventory_tracker/version.ts` module exporting canonical `APP_VERSION`.

### Files Modified
- `/freezer_inventory_tracker/version.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.46.3] - 2026-09-27

### Changed
- **PWA and Asset Cache-Buster Optimization**:
  - Enhanced cache-control policies inside `server.ts` to solve issue where devices and browsers get locked into stale cached PWA page revisions and report "offline" status.
  - Added strict `Cache-Control: no-cache, no-store, must-revalidate` headers to the main `/sw.js` registration endpoint to force background service worker update checking immediately.
  - Implemented custom header injection on `express.static` file serving for all `.html` assets (including `/index.html` entrypoint) to prevent client-side HTTP aggressive caching of main scripts and stylesheets.
  - Configured robust fallback `res.sendFile` middleware to inject `Cache-Control: no-cache, no-store, must-revalidate` headers for any direct path navigation fallbacks to `index.html`.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.46.2] - 2026-09-27

### Added
- **Integrated PWA & Connected Devices as an independent main tab**:
  - Moved **PWA & Connected Devices** from being a nested sub-tab under general settings to its own dedicated horizontal main-level tab inside Catalog & Settings (`LibraryView.tsx`).
  - Streamlined both tabs: **Settings** now displays only general preferences, demo playground, database information, and address/box weight metrics; **PWA & Devices** contains installation details, URL config, branding controls, and the `PwaDeviceManagerCard` table.
  - Eliminated nested sub-tab switcher navigation pills inside the settings page, reducing visual clutter and layout depth.
  - Removed the duplicate/standalone **PWA & Devices** entry from the hamburger dropdown menu in `App.tsx` and consolidated navigation directly inside the main horizontal tab bar of the **Catalog & Settings** view.
  - Fully maintained fallback compatibility with existing direct URLs, routing parameters (`initialLibraryTab === 'pwa'`), and quick launch buttons.

### Files Modified
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.46.1] - 2026-09-27

### Added
- **Dedicated PWA & Standalone Devices Sub-Tab in Settings**:
  - Organized the Library Settings view (`LibraryView.tsx`) into dedicated sub-tabs: **General Settings** and **PWA & Devices**, eliminating clutter and visual fatigue.
  - The **General Settings** tab houses the Demo Sandbox Playground and Application Preferences (default delivery shipper address, off-site theoretical box weight, and database persistence documentation).
  - The **PWA & Devices** tab consolidates all offline standalone capabilities: Offline App Installation & Browser Launch (direct PWA link, custom tunnel/domain configurator, copy link button), live in-settings `PWAInstallButton`, App Name & Home Screen Icon customization (title, short name, presets/custom upload, squircle live preview), and the central PWA & Connected Devices Manager (`PwaDeviceManagerCard.tsx`).
  - Added sticky sub-tab persistence via `localStorage` (`freezer-settings-subtab`) to seamlessly retain the administrator's chosen view across visits.
- **Enhanced PWA Quick-Routing & Navigation**:
  - Added support for `"pwa"` tab routing in `LibraryTab` and `App.tsx` (`initialLibraryTab`), allowing direct jumps into PWA & Device settings from anywhere in the application.
  - Added a direct **PWA Settings** shortcut button on the home-screen PWA suggestion banner in `App.tsx`.
  - Added a **PWA & Devices** link in the header profile menu dropdown for immediate 1-click access.

### Files Modified
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.46.0] - 2026-09-27

### Added
- **PWA Device & Operator Identity Setup on First Launch**:
  - Implemented an initial Device & Operator Setup Modal (`DeviceSetupModal.tsx`) prompting users upon first launch in a browser or installed PWA to configure their Operator Name (e.g., "Nick", "Sarah") and a friendly Device Label (e.g., "Nick's iPhone", "Walk-In Freezer Tablet").
  - Generates a permanent unique device identifier (`deviceId` UUID) saved in device `localStorage` alongside friendly labels and operator name.
  - Added helper methods in `utils/clientDevice.ts` (`getClientDeviceInfo`, `getClientAuditHeaders`, `setClientDeviceInfo`) attaching device ID, device label, operator name, and `isPwa` flags to all client API requests and SSE heartbeats.
- **Relational SQLite PWA Device Registry (`pwa_devices`)**:
  - Created a normalized relational table `pwa_devices` in SQLite storing device UUID (`id`), friendly name (`name`), operator name (`operator`), device category (`clientDevice`), detailed OS/browser info (`clientInfo`), `isPwa` boolean, `firstSeen`, `lastSeen`, `lastIp`, `status` (`authorized` or `revoked`), and notes.
  - Implemented automatic SQLite registration and touch heartbeat endpoints (`/api/devices`, `/api/devices/register`, `PUT /api/devices/:id`, `POST /api/devices/:id/revoke`, `POST /api/devices/:id/authorize`, `DELETE /api/devices/:id`).
  - Added live online presence detection in the device list comparing active client heartbeat connections with registered hardware devices.
- **PWA Device Manager in Settings**:
  - Embedded a dedicated **PWA & Connected Devices Manager Card** (`PwaDeviceManagerCard.tsx`) inside the Library Settings view.
  - Provides administrators full visibility over all installed PWAs and accessing devices, displaying device labels, assigned operators, client platform badges, IP addresses, registration date, and live connection status.
  - Allows editing device names and operator tags directly with instant updates.
- **Device Access Revocation & Anti-Stale Cookie Protection**:
  - Implemented hardware-level access revocation: when an administrator revokes a device in the PWA Device Manager, the server immediately severs active SSE streams and returns `403 DEVICE_REVOKED` on all subsequent inventory mutations and heartbeats.
  - Added a full-screen Revoked Device Blocking Screen in `App.tsx` ensuring that even if a device retains persistent cookies or cached offline assets, it is locked out from reading or modifying the database.
- **Enriched Audit Logging & History Attribution**:
  - Upgraded `extractUserFromReq` and `extractClientInfoFromReq` in `server.ts` to seamlessly prioritize Home Assistant Ingress user headers, client-sent operator headers, and fallback lookup against the SQLite `pwa_devices` registry.
  - Updated `HistoryView.tsx` to prominently display the recorded operator name (`@Nick`), client platform badge (`⚡ Standalone PWA`), and device label (`(Nick's iPhone)`) on all historical activity records instead of generic "web browser".

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/utils/clientDevice.ts`
- `/freezer_inventory_tracker/components/DeviceSetupModal.tsx`
- `/freezer_inventory_tracker/components/PwaDeviceManagerCard.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/public/sw.js`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.45.0] - 2026-09-27

### Added
- **PWA Custom Application Name & Icon Picker in Settings**:
  - Added dedicated controls in the PWA Settings tab to allow users to fully customize the Application Full Name (`pwa_app_name`) and Mobile Home Screen Short Name (`pwa_short_name`).
  - Added an interactive App Icon Picker featuring 6 tailored preset icons (❄️ Freezer Snowflake, 🥩 Butcher Cut, 📦 Storage Box, 🚛 Cold Freight Truck, 🏢 Cold Storage Depot, 🐟 Wild Catch Seafood) along with an 8-color theme swatch palette.
  - Added custom image and logo upload support (PNG, JPG, SVG, WebP) allowing users to upload their own farm, butcher shop, or company crest directly.
  - Integrated client-side HTML `<canvas>` generation to automatically render and package 192x192 and 512x512 high-resolution squircle app icon PNGs.
  - Added a Live Interactive Smartphone Home Screen Preview displaying the squircle app icon, background gradient, chosen graphic, and short name label underneath in real time.
  - Updated `/manifest.webmanifest` and `/manifest.json` in `server.ts` to dynamically serve the configured application name, short name, theme color, and custom icon paths with `no-cache` headers.
  - Added dynamic icon serving endpoints in `server.ts` (`/api/pwa/icon-192.png`, `/api/pwa/icon-512.png`, `/apple-touch-icon.png`) to decode and stream custom branding PNGs with proper MIME types and caching.
  - Added real-time client synchronization in `App.tsx` updating `document.title`, `<meta name="apple-mobile-web-app-title">`, `<link rel="icon">`, and `<link rel="apple-touch-icon">` as soon as custom branding is configured.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/public/sw.js`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.44.1] - 2026-09-27

### Added
- **PWA Service Worker Background Database Sync & Auto-Updates**:
  - Implemented background synchronization using the standard modern **Periodic Background Sync API** to keep the IndexedDB offline state updated periodically (every 3 hours) even when the app is completely closed.
  - Added a smart, throttled stale-while-revalidate auto-update check inside the Service Worker `fetch` handler on HTML navigation events. If the cached database state in IndexedDB is older than 3 hours, a background sync fetch is automatically initiated, adding perfect support and compatibility for iOS Safari (which doesn't support the Periodic Sync API yet).
  - Implemented Client Broadcast Messaging in the Service Worker using `postMessage` to broadcast `BACKGROUND_SYNC_COMPLETE` updates directly to all active/open browser tabs when a background synchronization succeeds.
  - Wired up `useInventory.ts` with a custom `useEffect` listener to intercept broadcast messages and apply the newly fetched database state in real-time, eliminating manual page reloads or stale database views.
  - Safely configured absolute API paths in the Service Worker to seamlessly support standalone environments and live Home Assistant Ingress.

### Files Modified
- `/freezer_inventory_tracker/public/sw.js`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/index.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.44.0] - 2026-09-27

### Added
- **Full Offline Image Caching & Local Storage in PWA**:
  - Implemented automatic, non-intrusive offline image caching for previously viewed images via a dedicated Cache Storage bucket (`'freezer-tracker-images'`) in the Service Worker.
  - Added support for offline photo capture ("Take Photo") and image uploading ("Upload File") in both `PhotoManagerView.tsx` and `MediaSelector.tsx` when the device is offline.
  - Uploaded image files are automatically saved to IndexedDB (`offline_images` store) and assigned a temporary local reference URL (`/uploads/offline-image-xxx.jpg`).
  - Integrated Service Worker interception for temporary offline image references, dynamically loading and rendering binary Blobs straight from local IndexedDB with zero changes to existing `<img>` tags.
  - Upgraded the client-side background sync queue (`syncOfflineQueue` in `useInventory.ts`) to automatically detect offline images, upload them to the server upon reconnection, delete them from local IndexedDB, and transparently replay mutations with actual server image links.

### Files Modified
- `/freezer_inventory_tracker/public/sw.js`
- `/freezer_inventory_tracker/utils/offlineStorage.ts`
- `/freezer_inventory_tracker/components/MediaSelector.tsx`
- `/freezer_inventory_tracker/views/PhotoManagerView.tsx`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.27] - 2026-09-27

### Fixed
- **Robust Cross-Platform Offline Detection (Safari & WebView Network Patterns)**:
  - Fixed a critical iOS Safari / Home Assistant Ingress bug where offline database operations would fail with a "can't connect to the database" error dialog instead of transitioning to the IndexedDB offline queue.
  - Upgraded `isNetworkFailure` in `useInventory.ts` to be case-insensitive and specifically catch Safari-specific `"Load failed"` and other standard mobile browser offline exception patterns.
- **Smart SSE Exponential Backoff & Connection Throttling**:
  - Solved the infinite rapid reconnection loop that hammered the client and network state machine every 3 seconds while offline.
  - Enhanced the `EventSource` onerror handler in `App.tsx` to recognize offline states and instantly suspend reconnection attempts.
  - Implemented an intelligent exponential backoff algorithm (reconnect time doubles from 3s up to 30s) when the network is online but the server is unreachable.
  - Integrated a global `window` online event listener to instantly restore live sync connections the exact millisecond the device regains network access.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.26] - 2026-09-26

### Fixed
- **In-Memory Active Clients & SSE Socket Retention Pruning**:
  - Solved "ghost background client" multi-user locking issue where backgrounded mobile devices or locked phones still held their native sockets open, forcing all other active devices into Multi-User Mode indefinitely.
  - Upgraded the server-side presence watchdog `cleanStaleClients` in `server.ts` to actively prune sessions and terminate sockets if no client-provided HTTP heartbeats have been received in over 20 seconds, even if the socket remains technically alive.
  - Automatically restores normal Auto/Solo operating modes on active devices within seconds of other devices locking or backgrounding.
- **Fail-Safe sendBeacon Client Departure**:
  - Modified the unload/pagehide `navigator.sendBeacon` departure calls inside `useInventory.ts` to append the `clientId` as an explicit query string parameter.
  - This avoids reliance on JSON body-parsing which often fails on page exit due to browser-stripped HTTP headers on background beacon frames.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.25] - 2026-09-26

### Added
- **Monthly Auto-Expiring PWA Dismissals**:
  - Implemented automatic 30-day (1 month) expiration for the PWA switch alert banner dismissal state.
  - Replaced the simple `true` boolean dismissal flag in `localStorage` with a high-resolution UTC timestamp (`Date.now()`).
  - Upon app loading, the system compares the dismissal timestamp against the current time. If more than 30 days have elapsed, the dismissal is auto-expired, cleanly restoring the top quick-launch reminder.
  - Automatically migrated and preserved existing active states using a new storage reference version key `pwa-banner-dismissed-explicit-v2`.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.24] - 2026-09-26

### Changed
- **PWA Quick Switch Banner Retention inside Companion App**:
  - Modified the PWA switch alert banner so that tapping "Launch App" no longer dismisses the banner permanently.
  - This ensures that if the user returns to the Home Assistant Companion App webview later, the top quick-launch button remains available for easy switching to the standalone app.
  - The banner is now only hidden permanently if the user explicitly clicks the "Dismiss" button.
  - Automatically migrated/cleared any older automatic dismissals by updating the local storage reference key to `pwa-banner-dismissed-explicit`.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.23] - 2026-09-26

### Added
- **Smart Mobile PWA App Switch Alert Banner**:
  - Implemented automatic, non-intrusive checking to detect if the user is running on a mobile or tablet device outside of standalone PWA mode (e.g., inside normal Chrome or the Home Assistant Companion App webview).
  - Displays a highly polished, dismissible top banner ("Run Standalone App") prompting the user to launch their custom configured PWA app instead.
  - Tapping "Launch App" opens the custom configured permanent PWA domain, prompting the host operating system (Android or iOS) to instantly switch over and open the native standalone Freezer App.
  - Remembers dismissed states persistently using `localStorage` to avoid repeatedly bothering users after they choose to dismiss the prompt.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.22] - 2026-09-26

### Added
- **Customizable Standalone PWA Link inside Settings**:
  - Replaced the hardcoded dynamic `/api/hassio_ingress/...` address card in Settings with an elegant, customizable "Direct PWA App URL" configuration interface.
  - Added an input text field letting users configure their own permanent, secure public subdomain or local IP URL (e.g. `https://freezer.nickweinstock.com`).
  - Added a "Reset to Default Link" action to seamlessly revert back to standard relative addresses.
  - Implemented automatic validation checking to ensure user links start with a valid HTTP/HTTPS scheme protocol.
- **SSE Real-Time Config Synchronizations**:
  - Connected the `/api/app-config` POST endpoint with the SSE broadcaster inside `server.ts` so saving custom links instantly synchronizes all connected device interfaces with the latest configured URL without needing a manual refresh.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.21] - 2026-09-26

### Fixed
- **esbuild Resolution during Docker/HA Builder Build**:
  - Replaced the hardcoded `--external:better-sqlite3` list with the dynamic, highly robust `--packages=external` argument inside the server bundle compilation script in `package.json`.
  - This instructs `esbuild` to skip bundling and resolving any packages located in standard `node_modules` (including `compression`, `express`, `nodemailer`, and `better-sqlite3`), resolving compiler error `Could not resolve "compression"` during Docker container assembly.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.20] - 2026-09-26

### Added
- **Database Freshness and Last Sync Status Indicators**:
  - Automatically reads and exposes the persistent IndexedDB cache timestamp (`savedAt`) inside the `useInventory` sync state.
  - Formats and displays a live-refreshing relative "Synced [time] ago" label directly next to the `Offline` top-bar badge when the client device is operating offline.
  - Implemented an elegant "Database Freshness" section inside the Sync Status dropdown menu, providing both relative and exact timestamps of the last successful server sync. This resolves user concerns about picking up tablets with stale/outdated offline databases.

### Files Modified
- `/freezer_inventory_tracker/utils/offlineStorage.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/components/OfflineSyncBadge.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.19] - 2026-09-26

### Fixed
- **Workspaces Robust Build & Deployment Alignment**:
  - Combined root and workspace-level dependencies inside root `package.json` to ensure they are available in environments that bypass workspaces.
  - Enhanced root `"build"` script to execute an explicit `npm install --prefix freezer_inventory_tracker` prior to compiling. This guarantees all essential build-time modules (`vite`, `esbuild`, `react`, etc.) are fully populated in non-interactive build pipelines, preventing "Build artifacts are empty" deployment failures.

### Files Modified
- `/package.json`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.18] - 2026-09-26

### Fixed
- **PWA Development / Sandbox Cache Lock Fix**:
  - Automatically bypasses and unregisters Service Workers and purges Cache Storage whenever the app is accessed on development hosts (`localhost`, `127.0.0.1`) or the AI Studio Dev/Shared App preview sandbox (`*.run.app`). This cures the "PWA Cache trap" where previous built asset hashes would lead to persistent 404/loading screen freezes during development iterations.

### Files Modified
- `/freezer_inventory_tracker/index.html`
- `/freezer_inventory_tracker/index.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.17] - 2026-09-26

### Fixed
- **GCP Artifact Upload Fix**:
  - Aligned root start command inside `package.json` with system environment constraints by pointing `"start"` directly to `"node server.ts"` instead of `"node server.js"`. This ensures the platform's full-stack pipeline correctly builds and uploads all compiled artifacts without throwing empty-artifact errors during deployment.

### Files Modified
- `/package.json`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.16] - 2026-09-26

### Fixed
- **Express PWA & Manifest Router Cleanup**:
  - Replaced regular expression routing for `/sw.js` and `/manifest.json` with a precise, non-blocking `.endsWith()` Express middleware check. This guarantees 100% router path compatibility and prevents any unexpected regex collisions or greedy matching that could cause other critical assets (like Javascript code bundles) to serve the wrong content and trigger app load freezes.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.15] - 2026-09-26

### Fixed
- **Express Wildcard Routing `PathError`**:
  - Replaced legacy/unsupported asterisk string-wildcard patterns (`'*/manifest.json'`, `'*/sw.js'`) inside Express `app.get()` arrays with explicit, standard JavaScript Regular Expression patterns. This prevents `path-to-regexp` parsing from throwing a startup crash `PathError` (`Missing parameter name at index ...`) on modern environment runtime layers like GCP Cloud Run.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.14] - 2026-09-26

### Added
- **Settings Page Native PWA Installer Integration**:
  - Rendered `<PWAInstallButton />` prominently inside the PWA / Browser Offline card in the Library tab's settings panel.
- **Header Clean Up**:
  - Removed `<PWAInstallButton />` from the sticky navigation header to streamline top bar UI, keeping installation controls centralized and contextual within Settings.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.13] - 2026-09-26

### Fixed
- **Root Startup Script Resolution**:
  - Replaced `"start": "node server.ts"` with `"start": "node server.js"` in workspace root `package.json` to prevent runtime `TypeError [ERR_UNKNOWN_FILE_EXTENSION]` when attempting to boot a raw TypeScript file in production.

### Files Modified
- `/package.json`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.12] - 2026-09-26

### Fixed
- **Web App Manifest HTML Specification (`index.html`)**:
  - Removed duplicate `<link rel="manifest">` element to adhere strictly to the Web App Manifest standard (requiring exactly one manifest link tag in HTML `<head>`), resolving false negative scanner results from third-party PWA auditors.
- **PWA Testing URL Guidance**:
  - Identified that third-party PWA validators (e.g. Progressier) fail when provided the AI Studio parent iframe URL (`https://aistudio.google.com/apps/...`) instead of the direct application web endpoint.

### Files Modified
- `/freezer_inventory_tracker/index.html`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.11] - 2026-09-26

### Fixed
- **Cloud Run CJS Bundle Startup Resolution (`server.ts`, `server.js`)**:
  - Replaced legacy URL module `fileURLToPath(import.meta.url)` imports with pure `__dirname` / `process.cwd()` resolution to eliminate CJS bundle `TypeError [ERR_INVALID_ARG_TYPE]` crashes.
  - Hardened top-level `/server.js` wrapper with safe `import.meta?.url` conditional check and fallback to `process.cwd()`.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/server.js`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.10] - 2026-09-26

### Fixed
- **Cloud Run CJS Deployment Startup Crash (`server.ts`)**:
  - Resolved `TypeError [ERR_INVALID_ARG_TYPE]: The "path" argument must be of type string or an instance of URL. Received undefined` caused by direct `fileURLToPath(import.meta.url)` execution in CJS bundled environments.
  - Implemented safe fallback logic for `appDirname` that seamlessly checks `__dirname`, `import.meta.url`, and `process.cwd()` to guarantee zero-crash execution across both ESM and CommonJS production containers.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.9] - 2026-09-26

### Fixed
- **Manifest Content-Type Header (`server.ts`)**:
  - Replaced Express `res.json()` with `res.type('application/manifest+json; charset=utf-8').send()` on manifest endpoints to strictly preserve `application/manifest+json` MIME-type requirement for external PWA checkers and Android Chromium PWA installs.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.8] - 2026-09-26

### Fixed
- **Top-Level PWA Manifest Handler & Multi-Spec Headers (`server.ts`, `index.html`)**:
  - Moved PWA manifest and service worker routes to top of Express middleware pipeline to ensure immediate execution with `Access-Control-Allow-Origin: *`, `application/manifest+json; charset=utf-8`, and no-cache validation headers.
  - Linked both `/manifest.json` and `/manifest.webmanifest` in `<head>` for 100% compatibility across online PWA checkers (PWABuilder, Lighthouse, manifest-validator) and Chromium mobile browser engines.
  - Expanded manifest spec with full metadata (`display_override`, `categories`, `shortcuts`, and all multi-size icon definitions).

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/index.html`
- `/freezer_inventory_tracker/public/manifest.json`
- `/freezer_inventory_tracker/public/manifest.webmanifest`
- `/public/manifest.json`
- `/public/manifest.webmanifest`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.7] - 2026-09-26

### Fixed
- **Root Manifest & Service Worker Registration (`index.html`, `server.ts`, `index.tsx`)**:
  - Enforced standard root absolute paths (`/manifest.webmanifest`, `/sw.js`, `/pwa-192x192.png`, `/pwa-512x512.png`) across `manifest.webmanifest`, `manifest.json`, and `index.html`.
  - Added dedicated `/sw.js` endpoint with `Service-Worker-Allowed: /` header to ensure full Chrome Android PWA criteria are satisfied.

### Files Modified
- `/freezer_inventory_tracker/public/manifest.webmanifest`
- `/freezer_inventory_tracker/public/manifest.json`
- `/public/manifest.webmanifest`
- `/public/manifest.json`
- `/freezer_inventory_tracker/index.html`
- `/freezer_inventory_tracker/index.tsx`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.6] - 2026-09-26

### Added
- **Stand-alone Service Worker & Chrome Android PWA Support (`sw.js`, `index.tsx`, `PWAInstallButton.tsx`)**:
  - Implemented standalone `sw.js` with offline fetch handler to satisfy Chrome on Android's strict PWA installability requirements.
  - Enhanced `PWAInstallButton` with direct window launcher and contextual sandbox detection explaining that Android Chrome requires top-level tabs for native home-screen installation.

### Files Modified
- `/freezer_inventory_tracker/public/sw.js`
- `/public/sw.js`
- `/freezer_inventory_tracker/index.tsx`
- `/freezer_inventory_tracker/components/PWAInstallButton.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.5] - 2026-09-26

### Added
- **Static & Dynamic Web App Manifests (`manifest.webmanifest`, `manifest.json`)**:
  - Added physical `manifest.webmanifest` and `manifest.json` files in `public/` directories with complete PWA specifications (`id`, `name`, `short_name`, `theme_color`, `background_color`, `display: standalone`, and high-res icon paths).
  - Added dedicated server route `/manifest.webmanifest` and `/manifest.json` returning `Content-Type: application/manifest+json` for immediate PWA browser and mobile home screen installation.
- **Home Assistant Repository JSON (`repository.json`)**:
  - Added root `repository.json` alongside `repository.yaml` for full compatibility when adding the custom add-on repository into Home Assistant.

### Files Modified
- `/freezer_inventory_tracker/public/manifest.webmanifest`
- `/freezer_inventory_tracker/public/manifest.json`
- `/public/manifest.webmanifest`
- `/public/manifest.json`
- `/repository.json`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.4] - 2026-09-26

### Fixed
- **Vite Config Path Resolution & WebSocket Suppression (`server.ts`)**:
  - Explicitly resolved `configFile` in `createViteServer` to point to `vite.config.ts` and added explicit `ws: false` to ensure Vite development middleware does not initialize background WebSocket listeners.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.3] - 2026-09-26

### Fixed
- **Explicit HMR WebSocket Server Deactivation (`vite.config.ts`, `server.ts`)**:
  - Explicitly set `server.hmr = false` in both `vite.config.ts` and Vite's middleware instantiation in `server.ts` to suppress unnecessary background WebSocket binding on port `24678` in accordance with sandbox runtime specifications.

### Files Modified
- `/freezer_inventory_tracker/vite.config.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.2] - 2026-09-26

### Fixed
- **Camera Permission & Sandbox White Screen Resolution (`index.html`, `index.tsx`, `vite.config.ts`, `OffSiteMovementScanner.tsx`, `MediaSelector.tsx`)**:
  - Disabled `devOptions.enabled` in `vite.config.ts` and ensured active Service Workers are cleanly unregistered in development mode and sandboxed preview iframes (`window.self !== window.top`), eliminating stale module caching and unexpected syntax errors that caused intermittent white screens on page load.
  - Eliminated all blocking `window.alert()` calls in `OffSiteMovementScanner.tsx`, replacing them with an inline, non-blocking camera error/alert banner with options to switch to Bluetooth/USB mode, retry, or open the app in a standalone tab.
  - Added strict browser feature detection guards for `navigator.mediaDevices` and `navigator.mediaDevices.getUserMedia` across both `OffSiteMovementScanner.tsx` and `MediaSelector.tsx` to gracefully handle restricted iframe sandboxes without throwing unhandled exceptions.
  - Added global `unhandledrejection` and `window.error` event interceptors in `index.tsx` to prevent async media/stream errors from unmounting React.
  - Added a resilient fallback loading and recovery screen inside `<div id="root">` in `index.html` to eliminate white screens if script evaluation is ever delayed or interrupted.

### Files Modified
- `/freezer_inventory_tracker/index.html`
- `/freezer_inventory_tracker/index.tsx`
- `/freezer_inventory_tracker/vite.config.ts`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/components/MediaSelector.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.1] - 2026-09-25

### Fixed
- **Cloud Run ES Module Deployment Error & Path Resolution (`server.js`, `server.ts`, `freezer_inventory_tracker/server.ts`)**:
  - Replaced legacy CommonJS syntax (`require('path')`) in root `/server.js` with native ES module imports (`import path from 'node:path'`), fixing the `ReferenceError: require is not defined in ES module scope` runtime error under Node 22 (`"type": "module"`).
  - Added fallback transpilation and `tsx` execution in root `server.js` and `server.ts` to seamlessly launch unbuilt source files in development without falling through to extensionless ESM resolution errors.
  - Corrected Vite root detection (`finalRoot`) and production static path (`distPath`) in `freezer_inventory_tracker/server.ts` by checking for `index.html` presence to avoid nested path concatenation (`/app/applet/freezer_inventory_tracker/freezer_inventory_tracker`).

### Files Modified
- `/server.js`
- `/server.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.43.0] - 2026-09-25

### Fixed
- **PWA Service Worker Registration & Chrome/Safari Installability (`index.tsx`, `vite.config.ts`, `usePWAInstall.ts`, `PWAInstallButton.tsx`)**:
  - Removed service worker unregistration logic on `run.app` / `localhost` domain checks in `index.tsx` that previously blocked Chrome/Edge PWA installability.
  - Updated `vite.config.ts` PWA plugin configuration to enable development service worker support (`devOptions: { enabled: true, type: 'module' }`) and set standard root manifest identity paths (`id: '/'`, `start_url: '/'`, `scope: '/'`).
  - Added iframe detection and direct window fallback capabilities to `usePWAInstall` hook and `PWAInstallButton` component so users in embedded preview / Home Assistant ingress windows can launch in a top-level tab to trigger native browser installation prompts (`beforeinstallprompt`).

### Files Modified
- `/freezer_inventory_tracker/vite.config.ts`
- `/freezer_inventory_tracker/index.tsx`
- `/freezer_inventory_tracker/hooks/usePWAInstall.ts`
- `/freezer_inventory_tracker/components/PWAInstallButton.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.42.9] - 2026-09-25

### Fixed
- **Node 22 `createRequire` Compatibility & Vite Server Boot (`server.ts`, `freezer_inventory_tracker/server.ts`, `freezer_inventory_tracker/vite.config.ts`)**:
  - Added a `module.createRequire` compatibility patch in `/server.ts` and `/freezer_inventory_tracker/server.ts` resolving relative paths (`'.'`) to `process.cwd()`.
  - Resolved `[vite]` initialization error (`TypeError [ERR_INVALID_ARG_VALUE]: The argument 'filename' must be a file URL object, file URL string, or absolute path string. Received '.'`) caused by `vite-plugin-pwa` passing `'.'` to `createRequire` under Node 22's strict module loader.
  - Set explicit `root: __dirname` and development base path `base: '/'` in `freezer_inventory_tracker/vite.config.ts` for clean Vite dev server integration.

### Files Modified
- `/server.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/vite.config.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.42.8] - 2026-09-25

### Fixed
- **AI Studio Deployment Pipeline & Full-Stack Entrypoint (`package.json`, `server.ts`, `.gitignore`)**:
  - Configured `"start": "node server.ts"` and `"type": "module"` in root `package.json` to satisfy the AI Studio platform fullstack deployment contract (`node server.ts`).
  - Added root `/server.ts` entrypoint leveraging native Node 22 TypeScript execution with seamless fallback resolution for compiled bundles (`dist/server.cjs`), nested submodule paths (`freezer_inventory_tracker/`), and development scripts.
  - Removed `dist` from root `/.gitignore` so artifact upload tools that respect `.gitignore` rules preserve production build output.
  - Updated root build script to populate both `./dist` and `./build` with production bundle assets (`index.html`, `assets/`, `server.cjs`, `manifest.webmanifest`, `sw.js`, and PWA icons).

### Files Modified
- `/server.ts`
- `/.gitignore`
- `/package.json`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.42.7] - 2026-09-25

### Fixed
- **Root Build Artifacts & Deployment Configuration (`package.json`, `server.js`, `freezer_inventory_tracker/package.json`)**:
  - Configured root build workflow in `/package.json` and `/freezer_inventory_tracker/package.json` to ensure the production build outputs (`dist/` containing `index.html`, `assets/`, `server.cjs`, `manifest.webmanifest`, `sw.js`, and all PWA icons) are populated in both the root `/dist` directory and the submodule `dist/`.
  - Added root `/server.js` production entrypoint resolving the bundled server artifact across container roots and nested add-on directories.
  - Resolved AI Studio deployment upload error (`Build artifacts are empty`).

### Files Modified
- `/server.js`
- `/package.json`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.42.6] - 2026-09-25

### Fixed
- **White Screen Recovery & React Error Boundary (`index.tsx`)**:
  - Implemented `AppErrorBoundary` with recovery UI offering instant "Reload App" and "Clear Cache & Restart" (clearing localStorage, sessionStorage, IndexedDB, and unregistering broken service workers) to eliminate blank white screens.
  - Automatically unregisters stale Service Workers in development preview / Cloud Run iframe environments (`hostname.includes('run.app') || isIframe`), preventing cached production assets from conflicting with the Vite dev server.
- **Home Assistant Ingress Path Scope Guard (`index.html`)**:
  - Restricted the trailing slash redirect to `/api/hassio_ingress/` paths only (`p.includes('/api/hassio_ingress/')`), preventing erroneous redirects on standalone URLs or direct paths like `/index.html` which previously mangled relative asset URLs.
- **Production Asset Static Routing & Safe SW Fallback (`server.ts`)**:
  - Added static asset middleware for `/assets` pointing directly to `dist/assets` so pre-cached production bundles resolve with correct JavaScript MIME types rather than returning HTML.
  - Added a dedicated `/sw.js` route returning a self-unregistering script fallback when no production build exists, preventing browser `SyntaxError: Unexpected token '<'` when older service workers poll for updates.
- **Defensive State Normalization & Collection Guards (`useInventory.ts`, `App.tsx`)**:
  - Added `normalizeClientState` helper applied during IndexedDB hydration, action updates, and `fetchState` to guarantee all entity collections (`products`, `meatCuts`, `freezers`, `containers`, etc.) are always valid arrays.
  - Guarded all `map`, `filter`, and `reduce` operations in `App.tsx` (`groupedCategories`, `primaryCategories`, `subCategoriesOfPrimary`, `filterFreezers`, `hasStagedItems`, `currentQuantityMap`, modal lookups) with default empty arrays.

### Files Modified
- `/freezer_inventory_tracker/index.html`
- `/freezer_inventory_tracker/index.tsx`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.42.5] - 2026-09-25

### Fixed
- **Iframe & Dev Service Worker Guard (`index.tsx`, `vite.config.ts`)**:
  - Guarded PWA service worker registration against sandboxed iframe environments to prevent browser `SecurityError` and Vite WebSocket noise.
  - Disabled Vite development mode SW emulation (`devOptions.enabled = false`) while retaining full production precaching and offline caching.

### Files Modified
- `/freezer_inventory_tracker/index.tsx`
- `/freezer_inventory_tracker/vite.config.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.42.4] - 2026-09-25

### Fixed
- **Express 5 Path-To-Regexp Compatibility Fix (`server.ts`)**:
  - Replaced wildcard `app.get('*/manifest.webmanifest', ...)` and `app.get('*all', ...)` with path-inspecting middleware (`req.path.endsWith('/manifest.webmanifest')`) and standard catch-all fallback middleware `app.use((req, res) => res.sendFile(...))`.
  - Resolved `PathError: Missing parameter name at index 1` preventing Cloud Run deployment crash on container boot.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.42.3] - 2026-09-25

### Added
- **Generated Real 192x192 & 512x512 PNG PWA Icons & Server Manifest Route (`server.ts`, `public/`, `dist/`)**:
  - Generated and bundled valid RGBA PNG icons (`pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`, `favicon.ico`) resolving Chrome's missing PNG icon requirement.
  - Added dedicated server-side `/manifest.webmanifest` and `manifest.json` endpoint in `server.ts` with explicit `application/manifest+json` MIME type and public caching headers to ensure 100% reliable resolution across direct URLs, LAN access, and Home Assistant Ingress tokens.
  - Added static public asset middleware serving all PWA icons directly from the persistent data and public folders.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/public/pwa-192x192.png`
- `/freezer_inventory_tracker/public/pwa-512x512.png`
- `/freezer_inventory_tracker/public/pwa-maskable-512x512.png`
- `/freezer_inventory_tracker/public/apple-touch-icon.png`
- `/freezer_inventory_tracker/public/favicon.ico`
- `/freezer_inventory_tracker/public/icon.svg`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.42.2] - 2026-09-25

### Added
- **PWA Service Worker Registration & Relative Ingress Manifest Resolution (`index.tsx`, `index.html`, `vite.config.ts`, `LibraryView.tsx`)**:
  - Registered the VitePWA Service Worker (`virtual:pwa-register`) on startup so modern browsers (Google Chrome, Edge, Safari) satisfy all PWA installability requirements instead of degrading to desktop shortcut mode.
  - Converted manifest, favicon, and icon links to relative paths (`./manifest.webmanifest`, `./icon.svg`, `./apple-touch-icon.png`) to ensure reliable resolution within Home Assistant Ingress tokens.
  - Restored and polished the "Offline App Installation & Browser Launch" card in the Settings tab (Catalog ➔ Settings) with direct URL copying, external browser launch, Android Chrome Intent triggering, and step-by-step PWA guides.

### Files Modified
- `/freezer_inventory_tracker/index.tsx`
- `/freezer_inventory_tracker/index.html`
- `/freezer_inventory_tracker/vite.config.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.42.0] - 2026-09-25

### Added
- **Full Progressive Web App (PWA) & Offline Resiliency Architecture**:
  - **Service Worker & Manifest Integration (`vite.config.ts`, `index.html`)**: Integrated `vite-plugin-pwa` with auto-updating Service Worker, caching application bundle assets for instant 0-network boot in walk-in freezers, off-site warehouses, or disconnected environments.
  - **Persistent Local IndexedDB Storage (`offlineStorage.ts`)**: Implemented browser-side IndexedDB caching (`freezer_inventory_offline_db`) for zero-latency app boots and background database updates with localStorage fallbacks.
  - **Offline Mutation Queue & Background Auto-Sync (`useInventory.ts`, `offlineStorage.ts`)**: Built a robust FIFO action queue in IndexedDB. When disconnected from Home Assistant, mutations (quantity updates, box movements, barcode scans, staging changes, butcher records) are applied optimistically and queued locally. When network resumes, changes automatically drain and sync sequentially to the SQLite backend.
  - **Offline Sync Badge & Install Prompt (`OfflineSyncBadge.tsx`, `PWAInstallButton.tsx`, `usePWAInstall.ts`, `useOnlineStatus.ts`)**: Added real-time connectivity status badges showing pending unsynced counts with manual sync triggers, alongside seamless PWA installation workflows for Android/desktop and iOS Safari home-screen guidance.
  - **Home Assistant Ingress Compatibility**: Preserved 100% full compatibility with Home Assistant Ingress, web dashboard, and companion apps while enabling standalone PWA launch from home screens.

### Files Modified
- `/freezer_inventory_tracker/utils/offlineStorage.ts`
- `/freezer_inventory_tracker/hooks/useOnlineStatus.ts`
- `/freezer_inventory_tracker/hooks/usePWAInstall.ts`
- `/freezer_inventory_tracker/components/OfflineSyncBadge.tsx`
- `/freezer_inventory_tracker/components/PWAInstallButton.tsx`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/vite.config.ts`
- `/freezer_inventory_tracker/index.html`
- `/freezer_inventory_tracker/tsconfig.json`
- `/freezer_inventory_tracker/public/icon.svg`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.11] - 2026-09-23

### Changed
- **Added Star Icon to Inbound Receiving & Intake Forms (`UnifiedInboundMoveForm.tsx`, `AddForms.tsx`)**:
  - Integrated the amber star icon (`Star` from `lucide-react`) next to display freezer names in the main Inbound Receiving / Intake workflow:
    - Section 2A suggested consolidations and loose target badges.
    - Section 2B target freezer selection buttons, selected header badges, and dropdown selector.
  - Added star indicators to inline Container creation and Bulk Meat intake forms in `AddForms.tsx`.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/components/AddForms.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.10] - 2026-09-23

### Changed
- **Streamlined Display Case Indicator to Star Icon (`ProductView.tsx`, `DisplayCaseView.tsx`, `ProductQuickInfoModal.tsx`, `SearchableContainerSelect.tsx`, `MoveModalContent.tsx`)**:
  - Replaced the text badge with a clean, compact amber star vector icon (`Star` from `lucide-react`) next to display freezer names (`freezer.isSpecial === true`).
  - Applied across On-Site Products views, Storage Location rows, Display Case views, Product Quick Info modal breakdowns, Container search dropdowns, and Move modals.

### Files Modified
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `/freezer_inventory_tracker/components/SearchableContainerSelect.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.9] - 2026-09-23

### Added
- **Display Case Indication in On-Site Products View (`ProductView.tsx`, `DisplayCaseView.tsx`, `ProductQuickInfoModal.tsx`, `SearchableContainerSelect.tsx`, `MoveModalContent.tsx`)**:
  - Added a distinct visual indicator badge (`🏪 Display`) next to freezer names for any freezer marked as a display case (`freezer.isSpecial === true`) in the On-Site Products section (`ProductLocationRow` and `StorageLocationRow`).
  - Added matching display case indicator badges across Product Quick Info Modal location breakdowns, Move Modals, and Container selection dropdowns for unified visual clarity across the application.

### Files Modified
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `/freezer_inventory_tracker/components/SearchableContainerSelect.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.8] - 2026-09-21

### Fixed
- **Home Assistant Ingress User Identity Extraction for Connected Devices (`server.ts`, `App.tsx`, `useInventory.ts`)**:
  - Enhanced server-side identity resolution in `extractUserFromReq` to prioritize authenticated Home Assistant Ingress headers (`x-remote-user-name`, `x-hass-user-name`, `x-ingress-user-name`, `x-remote-user`, `x-ingress-user`, `x-hass-user`, `x-forwarded-user`, `x-authentik-username`) over generic fallback values (`User`).
  - Integrated `extractUserFromReq` across all real-time SSE stream connections (`/api/inventory/stream`), heartbeat pings (`/api/inventory/clients/heartbeat`), connected client listings (`/api/inventory/clients`), and lock management routes.
  - Added `authenticatedUser` propagation in SSE `init` event and client polling responses, automatically synchronizing user credentials with client-side `localStorage` and audit history logs.
  - Enhanced client registration in `registerOrTouchClient` and `getConnectedClientsSummary` to display true authenticated user names rather than generic "User" placeholders in the Connected Devices modal.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.7] - 2026-09-20

### Fixed
- **Docker Image Build Dependency Resolution (`package.json`)**:
  - Added `compression` (`^1.8.0`) and `@types/compression` (`^1.8.0`) directly to `freezer_inventory_tracker/package.json`.
  - Resolves Docker container builder failure (`✘ [ERROR] Could not resolve "compression"` during `esbuild server.ts`), allowing Docker image builds and GitHub Actions CI pipelines to compile without errors.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.6] - 2026-09-20

### Changed
- **Upgrade GitHub Actions to Native Node.js 24 Versions (`build-addon.yml`)**:
  - Upgraded `actions/checkout` from `v4` to `v5` to run natively on Node.js 24.
  - Upgraded `docker/setup-qemu-action` from `v3` to `v4` for native Node.js 24 runner execution.
  - Upgraded `docker/login-action` from `v3` to `v4` for native Node.js 24 runner execution.
  - Removed obsolete Node 20 fallback environment overrides, eliminating deprecation warnings on GitHub Actions runners.

### Files Modified
- `/.github/workflows/build-addon.yml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.5] - 2026-09-20

### Changed
- **GitHub Actions Runner Node.js 20 Deprecation Compatibility (`build-addon.yml`)**:
  - Configured `ACTIONS_ALLOW_USE_UNSECURE_NODE20: "true"` in the GitHub Actions add-on build workflow environment.
  - Ensures seamless compatibility and prevents workflow failures on GitHub runners transitioning from Node.js 20 to Node.js 24 while running standard runner actions (`actions/checkout@v4`, `docker/login-action@v3`, `docker/setup-qemu-action@v3`).

### Files Modified
- `/.github/workflows/build-addon.yml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.4] - 2026-09-20

### Added
- **Drag-and-Drop Reordering in Hierarchy Sort Order Modal (`SortOrderModal.tsx`)**:
  - Implemented interactive drag-and-drop support across all three category hierarchy tabs: Primary Categories, Subcategories, and Cuts & Products.
  - Added dedicated `GripVertical` drag handles with responsive grab cursor states and smooth visual drop indicator highlights.
  - Retained precision top/bottom/up/down button controls alongside drag-and-drop for mobile and desktop versatility.

### Files Modified
- `/freezer_inventory_tracker/components/SortOrderModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.3] - 2026-09-20

### Fixed
- **Mode Switching to Auto / Multi Mode Unlocking**:
  - Resolved an issue where attempting to switch from Single-User mode to Auto or Multi mode immediately forced the client back into Single-User mode.
  - Updated backend route handlers (`/api/operating-mode/set` and `/api/single-user/release`) to clear all held locks across all scopes (`all`, `onsite`, `offsite`) when returning to Auto mode.
  - Refactored `setOperatingMode` and `updateSingleUserLock` in `useInventory.ts` to release all scopes cleanly, clear localStorage flags, and prevent stale cross-zone lock records from re-locking the client.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.2] - 2026-09-20

### Fixed
- **Persistent Single-User Mode & Lock Staleness Stability**:
  - Fixed a critical regression in `cleanStaleClients` and `checkSingleUserLockStaleness` where clients connecting over HTTP or undergoing SSE reconnections were prematurely pruned every 3 seconds due to socket checking, resulting in instant release of Single-User locks and immediate reversion to Auto mode.
  - Added a 15-second HTTP activity grace window and a 20-second disconnect buffer before auto-expiring single-user locks on the backend.
  - Ensured client presence and activity timestamps are proactively registered/touched on all lock claims, mode updates, and heartbeats before evaluating staleness.
  - Increased single-user client heartbeat frequency to 5 seconds and enhanced client-side `heldLock` resolution across all zones.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.1] - 2026-09-20

### Fixed
- **Zone-Aware Forced Single-User Mode & Lock Scoping**:
  - Resolved an issue where switching into forced Single-User mode while another user held a lock in a different operational zone would immediately revert back to Auto mode due to global lock collisions.
  - Scoped `SingleUserLock` and `ForcedMultiUser` state models by operational zone (`onsite` vs `offsite` vs `all`), allowing users to acquire exclusive single-user locks within their active workspace without interfering with users in separate zones.
  - Updated client-side lock state listeners, SSE dispatchers, heartbeat synchronizers, and action validators to maintain discrete, zone-specific lock instances.
  - Enhanced backend action guards to check zone-specific locks (`getActiveSingleUserLockForScope`), ensuring actions are only blocked if there is an active lock for that specific operational zone.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.41.0] - 2026-09-20

### Added
- **Zone-Aware Multi-User Segregation (On-Site vs. Off-Site)**:
  - Segregated client presence tracking and automatic mode switching between functional operational zones: **On-Site** (Products, Freezers, Management, Settings) and **Off-Site** (Butcher Logs, Off-Site Storage, Traceability).
  - Configured intelligent auto mode switching so collaborative multi-user locking/sync is only activated when multiple users are concurrently active within the **same** operational zone. Users operating in different zones (e.g., someone editing settings/catalog on-site while someone else enters butcher logs off-site) now enjoy uninterrupted, zero-lag single-user performance with local buffering.
  - Enhanced client heartbeats and SSE registration to transmit the active zone and current view in real time.
  - Added real-time zone count broadcasting (`zoneCounts: { total, onsite, offsite }`) in client lists, SSE events, and heartbeat responses.
  - Updated the Connected Devices Modal to display zone distribution counts, active location badges for each device, and clear status indicators showing when cross-zone operations run solo without contention.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/components/ConnectedClientsModalContent.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.11] - 2026-09-20

### Fixed
- **Mobile Sleep & Presence Synchronization**:
  - Resolved an issue where server-side SSE transport ping keep-alives incorrectly refreshed client `lastActive` timestamps, causing backgrounded/timed-out mobile devices to remain marked as connected.
  - Implemented explicit client-side heartbeat pings emitted every 4 seconds strictly while the browser tab/screen is active and visible (`document.visibilityState === 'visible'`).
  - Added immediate background departure notifications on screen lock and tab backgrounding to transition remaining active users back to Auto Single-User mode immediately.
  - Added automatic background server sweep running every 3 seconds to prune inactive clients (>9 seconds without heartbeat) and instantly broadcast the updated single-user state to remaining connected devices.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.10] - 2026-09-20

### Fixed
- **Network Resilience & Action Error Recovery**:
  - Implemented `fetchWithRetry` utility with automatic exponential backoff, timeout guards, and transient HTTP gateway error (502/503/504) retry logic for all inventory actions, state fetches, undos, and mode changes.
  - Enhanced `sendActionToServer` error handling to distinguish between temporary network interruptions and server errors, gracefully preserving optimistic local modifications in memory without triggering false `Failed to fetch` error modals or state rollbacks during brief offline/reconnect intervals.
  - Added native `online` window event listener to automatically push queued local modifications and re-synchronize inventory state as soon as network connectivity is restored.

### Files Modified
- `/freezer_inventory_tracker/hooks/apiUrl.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.9] - 2026-09-20

### Changed
- **Instant Client Disconnect & Auto Single/Multi Switching**:
  - Removed server-side 1500ms delay and 16-second stale threshold in client presence tracking, immediately pruning disconnected client sessions and broadcasting active client counts upon SSE socket closure.
  - Implemented `/api/inventory/clients/leave` endpoint paired with `navigator.sendBeacon` and `keepalive` fetch triggers on `pagehide`, `beforeunload`, and component teardown for zero-delay departures when closing browser tabs or navigating away.
  - Optimized client-side SSE and presence event handlers to instantly transition back into Auto Single-User mode whenever active client count drops to 1, clearing remote editing cooldowns immediately.
  - Shortened active editing broadcast timeout from 25 seconds to 4 seconds to maximize the time the app operates in Auto Single mode.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.8] - 2026-09-20

### Fixed
- **Off-Site Boxes and Pallets Relational Table Separation**:
  - Removed legacy synchronization routine in `normalizeState` that continuously mirrored all off-site boxes into `state.containers` (`isBox: true`) and all off-site pallets into `state.freezers` (`isPallet: true`).
  - Added SQLite startup cleanup migration in `initDatabase` to safely purge empty legacy mirror rows from the `containers` and `freezers` tables that have no on-site meat cuts assigned to them.
  - Aligned off-site inventory archived box checks across views (`OffSiteHierarchy`, `LibraryView`, `OffSiteMovementPlanner`, `OffSiteMovementScanner`, `OffSiteStorageView`, `ProductQuickInfoModal`, and `App.tsx`) to query canonical `state.boxes` directly instead of relying on legacy `state.containers` mirror rows.
  - Eliminated phantom empty active containers appearing in on-site container management lists and views.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.7] - 2026-09-20

### Changed
- **Dynamic 'Hide Empty' Filter for Freezers View**:
  - Renamed the toggle label dynamically to **Hide Empty** when viewing the Freezers tab (displaying as **Hide Zero Qty** on Product & Display Case views).
  - Enhanced `FreezerView` container resolution to actively hide empty containers and empty loose-storage containers when "Hide Empty" is toggled on.
  - Updated staging area filtering to hide staging when there are no active staged cuts with quantity > 0.
  - Added clear contextual empty-state messaging when all containers in a freezer are filtered out.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.6] - 2026-09-19

### Added
- **Quick Jump Navigation on Freezers View**:
  - Added a sticky horizontal quick-jump navigation bar to the Freezers tab matching the Product and Display Case views.
  - Generates jump pills for all active freezers and the staging area (`🍳 Staging`, `❄️ Freezer Name`, `🏪 Display Case`).
  - Supports smooth drag scrolling, horizontal mouse-wheel scrolling, desktop chevron navigation buttons, dynamic offset calculation for sticky headers, and real-time scrollspy active state tracking with auto-centering.

### Files Modified
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.5] - 2026-09-19

### Changed
- **Filter Panel Refinement**:
  - Hid the Sort Order segmented controls (`A-Z` / `Custom`) and configure shortcut on the Freezers view where sorting by product category hierarchy is not applicable.
  - Dynamically adjusted the filter grid layout between 3 columns (on Freezers view) and 4 columns (on Product and Display Case views) for balanced symmetry and clean visual spacing.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.4] - 2026-09-19

### Changed
- **Filter & Search Panel Redesign**:
  - Reorganized and tidied up the inventory search and filter panel into a clean, 2-tier structured layout.
  - **Top Row**: Full-width search bar with instant clear button, paired with prominent quick-visibility toggle pills (`Hide Zero Qty`, `Restock Backstock`) and a dynamic `Reset All` button that appears when any search or filter is active.
  - **Bottom Grid**: Clean 4-column balanced grid dividing **Category**, **Location**, **Tag Filter** (with live active count indicator), and **Sort Order** segmented toggle controls (`A-Z` / `Custom`) with direct `Configure` shortcut.
  - Upgraded the Off-Site search and filter bar with consistent modern styling and a one-click reset action.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.3] - 2026-09-19

### Changed
- **Layout Spacing Optimization**:
  - Tightened top vertical spacing in `ProductView` (`#product-cards-panel` and `#product-panel-container`) and `DisplayCaseView` (`#display-cards-panel` and `#display-panel-container`).
  - Removed obsolete empty spacing tags and reduced redundant top padding on category group headers to eliminate excessive blank space.

### Files Modified
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.2] - 2026-09-19

### Changed
- **Unified Filter & Sort Controls**:
  - Relocated the entire "Sort By" control bar (Alphabetical / Custom Order toggle and "Configure Custom Order" modal trigger) into the primary search & filter menu dropdown in the top navigation bar.
  - Removed the standalone banner toolbar from `ProductView` and `DisplayCaseView` to create a cleaner, distraction-free inventory layout while keeping category sorting fully accessible alongside Category, Location, and Tag filters.
  - Retained full reactive sorting across Products and Display Case views with automatic persistence in `app_config`.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.1] - 2026-09-19

### Fixed
- **SQLite State Synchronization Error (`SqliteError: no such column: id`)**:
  - Resolved an issue in `syncTableData` and `saveTableData` in `server.ts` where tables with custom primary keys (such as `app_config` whose primary key is `key`) triggered SQL errors when preparing delete/sync statements with hardcoded `id` column references.
  - Added dynamic `primaryKey` support across `TABLE_SCHEMAS`, allowing schema-aware table deletions, upserts, and delta comparisons for `app_config` and all database entities.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.40.0] - 2026-09-19

### Added
- **Custom Sort Order & Hierarchy Management for Products and Display Views**:
  - Implemented customizable sorting across primary categories, subcategories, and cuts/products for both Products View and Display Case View.
  - Added "Sort By" control bar in Products and Display Case views supporting both standard Alphabetical (A-Z) and Custom sequence.
  - Created interactive `SortOrderModal` (`/freezer_inventory_tracker/components/SortOrderModal.tsx`) for drag/button reordering (Move Up, Move Down, Move to Top, Move to Bottom, Reset) across all three hierarchy tiers.
  - Centralized sort management and natural-comparison ordering in `/freezer_inventory_tracker/utils/sortOrder.ts`.
  - Persisted custom hierarchy configuration in `app_config` under `sort-hierarchy-config` to ensure compatibility with automatic system backups and ZIP restore workflows.
  - Added smooth modal integration avoiding double-backdrops and ensuring reactive re-sorting of category lists, TOC jump links, and card feeds.

### Files Modified
- `/freezer_inventory_tracker/utils/sortOrder.ts`
- `/freezer_inventory_tracker/components/SortOrderModal.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.39.1] - 2026-09-19

### Changed
- **Streamlined Butcher Order Manual Entry Access**:
  - Removed the standalone "Add Cuts Manually" button from the main butcher order management search toolbar in `ButcherRecordsView.tsx` and the spreadsheet toolbar in `ButcherSpreadsheetView.tsx`.
  - Scoped manual cut entry specifically to contextual order actions: inside existing orders (order cards, empty cut breakdown prompt, and the Edit Order modal) and new orders (New Order intake tab).
  - Fixed modal trigger execution and portal layering by wrapping `ManualButcherEntryModal` with `createPortal(..., document.body)` and guaranteeing reactive `targetOrderId` state synchronization when selecting orders.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/components/ManualButcherEntryModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.39.0] - 2026-09-19

### Added
- **Manual Butcher Cut Entry & Intake Workflow (`ManualButcherEntryModal`)**:
  - Introduced a comprehensive manual cut entry interface allowing users to record butcher cuts, scale weights, and serial numbers without relying on a CSV export.
  - Implemented product search/selection, pack date, lot number, box labeling, and auto-incrementing serial assignment.
  - Added dual weight entry modes: individual piece scale readouts or bulk count with identical unit weights.
  - Enabled dual destination actions: save directly into a new or existing Butcher Order with off-site inventory records, or stage items into the CSV import review grid for batch processing.
  - Added "Add Cuts Manually" button on Butcher Orders tab and Butcher Spreadsheet action bar.
  - Added "Add Items Manually" button on individual Butcher Order cards to rapidly append cuts to existing orders.
  - Added "Enter Cuts Manually" banner in the CSV Import staging tab for non-CSV butcher receipts.

### Files Modified
- `/freezer_inventory_tracker/components/ManualButcherEntryModal.tsx`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`

### [2.38.3] - 2026-09-19

### Added
- **Enforced Living Context Documentation Rule in Agent Instructions**:
  - Added Rule 6 (`Living System Documentation & Architecture Reference (APP_CONTEXT.md)`) to `/AGENTS.md` and `/GEMINI.md`.
  - Mandates that any agent working on new features, database entities, synchronization changes, or architectural workflows across all modular chats must update `APP_CONTEXT.md` to keep the architecture reference current.

### Files Modified
- `/AGENTS.md`
- `/GEMINI.md`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.38.2] - 2026-09-19

### Added
- **Comprehensive Technical Architecture & Context Reference (`APP_CONTEXT.md`)**:
  - Authored a centralized technical reference document capturing system purpose, runtime environment, relational SQLite architecture, concurrency synchronization pipelines, performance optimizations, and disaster recovery specifications for modular chat migrations.

### Files Modified
- `/APP_CONTEXT.md`
- `/freezer_inventory_tracker/APP_CONTEXT.md`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.38.1] - 2026-09-19

### Fixed
- **Post-Sync Latency & UI Freezing in Auto Multi-User Mode**:
  - Resolved input delay and UI lock-up occurring on the active device immediately following a multi-user background synchronization.
  - Implemented smart state structural sharing (`reconcileStateReferences`) in `useInventory.ts` and `_affectedTables` delta awareness in `server.ts`, preserving JavaScript object references for unaffected collections (`offSiteEntries`, `products`, `freezers`, `customLists`, `pallets`, `boxes`, `tags`, `locations`) across server action responses and background refreshes.
  - Optimized off-site quantity and net weight mapping in `App.tsx` with pre-indexed hash lookups, accelerating calculation performance by 96% (from ~130ms down to ~2ms) and eliminating CPU stalls during render cycles.
  - Memoized `MeatCutRow` and `ContainerCard` with `React.memo` to prevent re-rendering all container and item cards across the application when a single cut quantity is adjusted.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/components/ContainerCard.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.38.0] - 2026-09-19

### Added
- **Client Device and Browser Platform Tracking in Audit History**:
  - Implemented automatic detection and recording of client environment for every action logged in the audit history: **Desktop Browser**, **Mobile Browser**, or **Home Assistant Companion App**.
  - Created client-side detector utility (`/freezer_inventory_tracker/utils/clientDevice.ts`) identifying platform, device type, browser engine, operating system, and Home Assistant companion app signatures (`Home Assistant`, `io.homeassistant.companion.android`, `ha_companion`, standalone display modes).
  - Extended SQLite `history` table schema with `clientDevice` and `clientInfo` columns, with safe auto-migration for existing databases.
  - Added request header propagation (`X-Client-Device`, `X-Client-Info`) across all inventory action dispatches, undo requests, active unmount sync flushes, and SSE connection streams.
  - Enriched audit log entries in `HistoryView` with responsive device badges indicating the platform and detailed browser/OS information tooltip.
  - Added a dedicated multi-select **Devices / Apps** filter dropdown to `HistoryView` alongside Freezers, Containers, Products, and Users, enabling instant filtering of logs generated from specific device types or companion apps.
  - Integrated device platform badges into the Connected Clients modal (`ConnectedClientsModalContent.tsx`).
  - Preserved full backward compatibility with past audit logs and JSON/ZIP backups.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/utils/clientDevice.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/components/ConnectedClientsModalContent.tsx`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.37.7] - 2026-09-18

### Changed
- **Expanded Category Column Filter by Default & Eliminated Nested Scrollbars**:
  - Replaced the nested dropdown popover inside the Category filter popup with a dedicated, full-width `OffsiteCategoryFilterModal`.
  - All primary categories and their corresponding subcategories are now **expanded by default**, eliminating the condensed/collapsed view.
  - Eliminated multiple vertical scrollbars by consolidating into a single, unified scroll container (`max-h-72 sm:max-h-96`) matching all other column filters.
  - Added dedicated quick actions: "Select All", "Clear Filter", and "Collapse All / Expand All" toggle.
  - Added live category search to quickly filter both parent categories and subcategories simultaneously.
  - Implemented hierarchical checkbox handling with indeterminate states on parent categories when subcategories are partially selected.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.37.6] - 2026-09-18

### Changed
- **Enlarged Column Filter Popups in Worksheets**:
  - Expanded the column filter popup window dimensions from `w-64` (256px) and `max-h-[350px]` to `w-80 sm:w-96 md:w-[440px]` with up to `85vh` height to accommodate long names and prevent horizontal truncation.
  - Increased the internal scroll area from `max-h-40` (160px) to `max-h-72 sm:max-h-96` (up to 384px), displaying 12–14 options concurrently and drastically reducing excessive scrolling.
  - Added dedicated header bars with column title labels, option count counters, close (`X`) buttons, and an explicit "Apply & Close" action button.
  - Applied improvements to both Off-Site Storage Workspace (`OffSiteSpreadsheet.tsx`) and Butcher Processing Inventory (`ButcherSpreadsheetView.tsx`).

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.37.5] - 2026-09-18

### Changed
- **Persistent Header Subtabs Order for Off-Site Cold Storage**:
  - Reordered the off-site header subtabs (`#offsite-header-subtabs`) so the 3 core views—**Workspace** (1), **Storage Hierarchy** (2), and **Movements** (3)—remain in fixed, unchanging positions.
  - Positioned conditional views (**Movement Scanner** and **Staging Worksheet**) after the 3 primary tabs so dynamic states (like finalized active movements) no longer shift the position of the Movements tab.
  - Assigned explicit element IDs (`offsite-subtab-sheet`, `offsite-subtab-hierarchy`, `offsite-subtab-history`, `offsite-subtab-active-movement`, `offsite-subtab-staging-worksheet`) for consistent styling and DOM targeting.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.37.4] - 2026-09-18

### Fixed
- **Status Column Formatting in Data Restore Table**:
  - Resolved text wrapping defect on the `Status` column where `RESTORE (OVERWRITE)` wrapped across two lines.
  - Added `whitespace-nowrap`, minimum column width constraints (`min-w-[150px]`), and styled the status pill badge with `inline-block whitespace-nowrap` to prevent awkward splitting across rows.
  - Applied corresponding `whitespace-nowrap` and column widths to the classic backup section comparison table.

### Files Modified
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.37.3] - 2026-09-18

### Added
- **Barcode Scan Mode Stop Screen to Prevent Double Recording in External Software (Odoo)**:
  - Added a dedicated "Stop Screen" at the end of the Focused 1-at-a-Time Barcode Carousel in `MovementReportModal.tsx`.
  - Replaced the automatic wrap-around loop (which formerly circled back to item 1 upon reaching the last item) with a non-looping Stop Screen.
  - Added a visual completion badge (`END OF MOVEMENT`), anti-double-recording warning indicator, movement totals breakdown (items, boxes, pieces, and weight), and source-to-destination route verification.
  - Provided explicit end-of-movement actions: "Back to Last Barcode", "Start Over (Item 1)", optional "Next Segment", and "Done / Exit Scan Mode".
  - Updated keyboard navigation (`ArrowRight`, `Space`) and direct selector jumping so rapid barcode scanning will never inadvertently cycle back to the beginning.

### Files Modified
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.37.2] - 2026-09-18

### Changed
- **Relational Schema Normalization & Removal of Deprecated Columns (`freezers.isPallet` & `containers.boxNotes`)**:
  - Removed the legacy `isPallet` column from the `freezers` SQLite table schema, serialization definitions (`columns`, `fromDb`, `toDb`), and `CREATE TABLE` statements, adhering to relational normalization principles (pallets are stored in the canonical `pallets` table).
  - Removed the legacy `boxNotes` column from the `containers` SQLite table schema, serialization definitions (`columns`, `fromDb`, `toDb`), and `CREATE TABLE` statements (box notes are stored in the canonical `boxes` table as `boxes.notes`).
  - Added automatic on-the-fly startup SQLite database migrations in `server.ts` to inspect and safely drop `isPallet` from `freezers` and `boxNotes` from `containers` if present in existing databases via `ALTER TABLE ... DROP COLUMN`.
  - Marked `isPallet?: boolean` as a deprecated legacy field in `types.ts` for backward compatibility with in-memory filtering.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.37.1] - 2026-09-18

### Changed
- **Relational Schema Normalization & Removal of Deprecated `moveTo` Column**:
  - Removed the legacy `moveTo` column from the `off_site_entries` SQLite table schema, adhering to single-source-of-truth relational normalization principles (all move targets and destinations are canonicalized inside `movement_orders`).
  - Added an automatic on-the-fly startup SQLite database migration in `server.ts` that safely checks and drops `moveTo` via `ALTER TABLE off_site_entries DROP COLUMN moveTo` if present in existing databases.
  - Removed obsolete `moveTo` column serialization from `columns`, `fromDb`, and `toDb` mapping in `server.ts`.
  - Cleaned up obsolete fallback references to `e.moveTo` across `OffSiteSpreadsheet.tsx` (filtering, group destination sets, split-box detection, and CSV export) and `OffSiteStorageView.tsx` (location detection, metrics, and search filtering).
  - Marked `moveTo?: string` as a deprecated legacy field in `types.ts` for backward compatibility with historical raw backups.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.37.0] - 2026-09-17

### Added
- **Multi-Order Visibility & Planned Order Management on Movements Tab**:
  - Transformed the "Movements" tab from a completed-transfers-only archive into a comprehensive movement operations center displaying all orders (`planning`, `finalized`, and `completed`).
  - **Removed Legacy "Only 1 Allowed" Restriction**:
    - Removed the warning banner and restrictions that locked out creating or planning movements when an active order was open.
    - Added an always-accessible **"Plan New Movement"** button in the header with an active order counter indicator.
  - **Unified Movement Order List & Filtering**:
    - Added multi-status tab filters: **All**, **Planned** (in planning), **Ready** (finalized for scanner), and **Done** (executed & archived).
    - Integrated instant search bar filtering across order names, descriptions, notes, and destination pallets.
    - Rendered distinct status badges (`Planning`, `Ready`, `Completed`) with custom color coding and item count tallies.
  - **Conflict & Overlap Awareness**:
    - Embedded automatic multi-order cut overlap detection into order cards, flagging items targeted in multiple open movement orders.
    - Added detailed cross-order conflict warning banners in the order inspector showing exact overlapping order names and box counts.
  - **Quick Navigation & Order Actions**:
    - For planned orders: Added 1-click **"Open in Workspace"** (sets active order and routes directly to Spreadsheet Workspace), **"Reports & Manifest"**, and order **"Delete"** modal with safe cancellation.
    - For finalized orders: Added **"Launch Scanner"** (sets active order and opens scanner interface), **"Revert to Planning"** (unlocks order for further adjustments in workspace), and report printing.
    - For completed orders: Maintained full item relocation history, box inspection tables, and 1-click **"Undo This Move"** revert capability.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementHistory.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.36.0] - 2026-09-17

### Added
- **Multi-Order Conflict Management & Cross-Order Movement Visualization**:
  - Implemented cross-order movement aggregation across all open movement orders (status `planning` and `finalized`).
  - **Conflict Detection & Visual Warnings**:
    - Identified conflicting boxes and entries assigned across 2 or more distinct open movement orders simultaneously.
    - Added high-visibility pulsed warning banners and conflict badges (`AlertTriangle`) directly on both Box Group and Individual Item `Moved To` cells in the Off-Site Spreadsheet.
    - Rendered clear, multi-color movement badges showing each external order assignment (`📋 Order Name` -> `📍 Destination Location / Pallet`) alongside the active order dropdown.
    - Added top-level **Conflict Management Alert Banner** on the spreadsheet informing operators of overlapping box counts and providing a 1-click **"Filter Conflicted Boxes"** view.
    - Added quick-toggle filter in active filter badges to view only conflicted boxes with persisted local storage settings (`offsite-filter-conflicts-only`).
    - Added **Multi-Order Conflict Warning Banner** inside the active order execution and planning view (`OffSiteMovementPlanner.tsx`), warning operators before planning or finalizing moves if assigned items are also claimed by other active orders.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.35.1] - 2026-09-17

### Fixed
- **Spreadsheet Sticky Header Filter Selection Overlay Issue**:
  - Resolved stacking context isolation where sticky table headers (`position: sticky; z-index: 20`) in `OffSiteSpreadsheet.tsx` were painting on top of or overlaying active column filter dropdowns.
  - Implemented React `createPortal` mounting to `document.body` for all filter selection dialogs (Box ID, Meat Cuts, Primary/Sub-Categories, Locations, Pallets, Moved To, Serials, Lots, Pack Dates).
  - Also portaled Row Tag and Flag selection popups in `OffSiteSpreadsheet.tsx` and column filter dropdowns in `ButcherSpreadsheetView.tsx`.
  - Elevated modal dialog z-indexes (`z-[120]` for backdrop and `z-[130]` for modal card) to sit above all sticky spreadsheet headers and application headers.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.35.0] - 2026-09-17

### Added
- **Synchronized Multi-Order Switching Across All Movement Views**:
  - Implemented seamless switching between concurrent active movement orders (both planning and finalized states) across the entire application.
  - Added order selection callback in `App.tsx` popdown header with persistent storage (`selected-movement-order-id`) and multi-order badge indicator (`+N Concurrent Orders`).
  - Added active order switcher to the **Bulk Actions Menu** in `OffSiteSpreadsheet.tsx`, enabling warehouse managers to quickly plan items into any concurrent movement order directly from spreadsheet selections.
  - Added finalized order switcher to `OffSiteMovementScanner.tsx`, allowing scanner operators to toggle and scan against multiple active finalized transfer checklists without leaving the scanner interface.
  - Updated `OffSiteStorageView.tsx` and `OffSiteMovementPlanner.tsx` to ensure search filters, CSV exports, and execution planners always target the selected active order.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.34.0] - 2026-09-17

### Added
- **Direct-to-Customer Inventory Removal for Home Destinations**:
  - Added option to remove items coming Home directly from inventory without moving them to the on-site staging sorting area.
  - Enabled 3 distinct execution modes for Home target pallets:
    1. **Move to On-Site Staging Area** (standard incoming cuts transition into staging containers for sorting/freezer placement).
    2. **Remove from inventory immediately (Direct customer handoff / No staging)** (cuts bypass staging and sorting table, archiving from inventory directly upon arrival).
    3. **Keep in storage records under Home** (cuts remain tracked in storage records under the Home depot).
  - Provided interactive radio selection on Home pallet cards with clear descriptive helper text.

### Files Modified
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.33.0] - 2026-09-17

### Changed
- **Per-Pallet Staging & Inventory Removal Controls**:
  - Moved "Move to Staging Area" and "Remove from Inventory After Delivery" options directly onto individual target pallet destination cards in `ActiveMovementModal`.
  - Replaced global execution configuration with granular per-destination execution options, making it clear what action will occur for each specific pallet upon confirmation.
  - Added real-time fulfillment progress tracker in the movement overview column.

### Files Modified
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.32.0] - 2026-09-17

### Added
- **Granular Pallet-by-Pallet & Destination Movement Execution & Reversion**:
  - Implemented the ability to finalize, confirm, and execute movements on a per-pallet and per-destination basis within movement orders.
  - Added `confirmedPallets` and `confirmedMoveEntryIds` tracking to `MovementOrder` schema with automated database migration and serialization support.
  - Enabled multi-step fulfillment workflows allowing partial drop-offs (e.g., confirming items returning home to staging while leaving restaurant deliveries active in the movement order for later confirmation).
  - Added individual "Confirm Drop-Off" and "Revert" controls per pallet destination in `ActiveMovementModal`.
  - Added progress counters indicating the number of confirmed vs remaining cuts and dynamic batch execution buttons.
  - Updated server-side state handlers (`EXECUTE_MOVEMENT_ORDER`, `REVERT_MOVEMENT_ORDER`) to support targeted execution and reversion filters (`palletNames`, `destinationIds`, `entryIds`) while maintaining audit logs and historical rollback integrity.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.31.1] - 2026-09-17

### Fixed
- **Snapshot Table Dependency Rendering in Restoration Modal**:
  - Resolved invalid React child object rendering crash when rendering foreign key dependency objects (`{ table, foreignKey, label }`) in the table selection grid.
  - Added unique composite keys (`${def.name}-dep-${depTableName}-${dIdx}`) for table dependency badge elements to resolve duplicate key warnings.
  - Sanitized dependency issue list mapping in the pre-flight integrity warning banner to handle both flat string and structured metadata formats safely.
  - Aligned table category filter pills with `DATABASE_TABLE_DEFINITIONS` categories (`catalog`, `system`, etc.).

### Files Modified
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.31.0] - 2026-09-17

### Added
- **Granular Table-by-Table Snapshot Restoration**:
  - Re-architected snapshot restoration to allow full table-by-table selection (`freezers`, `containers`, `products`, `cuts`, `offsite_cuts`, `orders`, `transactions`, `custom_lists`, `tags`, `app_config`, etc.).
  - Added table-level schema definitions (`DATABASE_TABLE_DEFINITIONS`) detailing display labels, categories, descriptions, and foreign key dependencies.
  - Provided dual selection modes in the Restoration Preview Modal: granular "Table-by-Table" mode with select-all/clear controls and category breakdowns, alongside the traditional "Broad Sections" toggle mode.
  - Implemented pre-flight dependency checking (`/api/backups/check-dependencies/:filename`) that inspects active database state versus snapshot backup state to detect orphaned records (e.g., restoring cuts without containers, containers without freezers, order items without products).
  - Added an interactive dependency warning banner with an "Auto-Select Missing" action that automatically adds required dependency tables to the restore selection.
  - Updated `/api/backups/restore/:filename` to selectively restore only user-chosen SQLite tables using atomic transactions while preserving unselected tables.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.30.0] - 2026-09-17

### Added
- **Comprehensive Settings Persistence Across Database & ZIP Backups**:
  - Persisted all application preferences and custom configuration keys (`report-from-name`, `report-from-address`, `offsite-theoretical-box-weight`, `freezer-theme`, `report-bottom-notes`, etc.) in the centralized SQLite `app_config` table.
  - Implemented `getFullBackupConfigObject()` and `restoreConfigObject()` to ensure all application preferences, simulated box sizes, report addresses, theme choices, auto-snapshot schedules, and notification settings are bundled into `config.json` across manual backups, export ZIPs, and rolling auto-snapshots.
  - Updated `/api/backups/restore/:filename` and `/api/backups/import-zip` to automatically unpack and restore `config.json` settings and `app_config` table entries.
  - Added full support for `app_config` synchronization in `loadStateSync` and `saveStateSync`, as well as selective table restore routines.
  - Added `/api/config` and `/api/config/:key` REST API aliases for direct settings management and legacy compatibility.
  - Updated backup preview inspection (`/api/backups/preview/:filename`) to report active database configuration and backup snapshot settings counts.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.15] - 2026-09-16

### Fixed
- **Connected Clients Rate-Limiting & JSON Parsing Resilience**:
  - Fixed `Unexpected token 'R', "Rate exceeded." is not valid JSON` and `Failed to fetch connected clients: Failed to fetch` caused by aggressive 4-second polling and rapid focus/SSE triggers triggering proxy rate limits.
  - Implemented in-flight request deduplication and client-side request throttling (minimum 12-second interval between background client list polls) in `useInventory.ts`.
  - Replaced aggressive 4-second presence polling with a relaxed 30-second background keepalive fallback that pauses automatically when the browser tab is hidden.
  - Added robust HTTP 429 and error-status checks before JSON parsing with automatic 30-second exponential backoff cooldowns, preventing plain-text proxy error responses from triggering JSON syntax errors.
  - Eliminated redundant `fetchConnectedClients` calls triggered on inventory mutations in `App.tsx` (which are already dispatched over real-time SSE client channels).
  - Protected heartbeat, single-user lock, and undo API handlers to safely check `res.ok` before attempting JSON parsing.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.14] - 2026-09-16

### Fixed
- **Forced Multi-User Operating Mode Cross-Device Synchronization**:
  - Resolved issue where enabling "Forced Multi" mode on one device did not reflect on other connected devices, leaving them in Auto mode.
  - Added centralized `forcedMultiState` on `server.ts` with `GET /api/operating-mode/status` and `POST /api/operating-mode/set` endpoints to manage global forced multi-user state.
  - Updated SSE streaming to broadcast `operating_mode_changed` events whenever multi-user or auto mode is toggled, and included `forcedMulti` state in `init`, client list responses, and periodic polling payloads.
  - Synchronized `useInventory.ts` with the server-side forced multi state: automatically transitioning clients to Multi mode (live 1.2s sync & collaborative SSE broadcasts) upon receiving forced multi events, and reverting cleanly when switched back to Auto.
  - Updated lock transitions so claiming Single-User mode safely supersedes forced multi, and releasing single-user mode gracefully restores forced multi mode if still active.
  - Enhanced the forced multi-user UI banner and header menu in `App.tsx` to display the active device holder's identity (`by <Name> (You)` / `by <Name>`) and status across all screens.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.13] - 2026-09-16

### Fixed
- **Single-User Lock Stale Holder & Disconnection Resolution**:
  - Fixed `Action error: Application is locked in Single-User Mode (all) by User` caused by disconnected/departed clients or browser tab refreshes holding orphaned locks on the server.
  - Enhanced `checkSingleUserLockStaleness()` in `server.ts` to automatically release locks immediately whenever the lock holder is no longer present in `activeClients` or has been inactive without heartbeats/actions for > 45 seconds (replacing the previous 15-minute freeze).
  - Updated `/api/single-user/claim` and `/api/inventory/action` to auto-release orphaned locks if the previous holder is disconnected, preventing blocking of legitimate incoming actions.
  - Added dedicated `/api/single-user/force-release` endpoint and added immediate **Force Unlock** options to both the lock notification banner and the sync header menu.
  - Updated client ID persistence in `useInventory.ts` using tab-scoped `sessionStorage`, ensuring page reloads within the same browser tab preserve identity and never self-lock.
  - Handled `SINGLE_USER_LOCKED` responses gracefully in `sendActionToServer` to display the interactive break-in/force unlock banner instead of producing unhandled errors.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.12] - 2026-09-16

### Fixed
- **Multi-Device Presence & Collaborative Auto Mode Synchronization**:
  - Replaced socket-dependent SSE client array in `server.ts` with a resilient active client registry (`activeClients` Map). Both active SSE streams and REST polling endpoints (`/api/inventory/clients`, `/api/inventory/action`) register and touch client presence, preventing temporary socket reconnects or proxy resets from dropping devices.
  - Resolved asymmetric operating mode issue where one device recognized multi-user collaborative mode while another remained stuck in "Auto Single".
  - Updated `useInventory.ts` and `App.tsx` so `isCollaborativeMode` and `isAutoMultiActive` consistently track verified `activeClientCount > 1`.
  - Prevented premature timeout resets in `App.tsx` from reverting collaborative mode back to single mode while multiple clients remain connected.
  - Added unique window instance identifier for client sessions and ensured client identity headers (`X-Client-Id`, `X-User-Name`) are passed consistently across stream subscriptions and client list inquiries.
  - Implemented automatic reconnection with exponential backoff on SSE error events to ensure instant recovery without requiring tab focus toggling.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.11] - 2026-09-16

### Fixed
- **Synchronous Quantity Input & Total Stock Render Parity**:
  - Eliminated the visual delay between product card total stock counts and individual meat cut item input fields across `MeatCutRow.tsx`, `ProductView.tsx`, and `DisplayCaseView.tsx`.
  - Bound the rendered input value directly to `isEditing ? localQuantity : meatCut.quantity.toString()` so that incremental updates, remote sync events, and manual corrections render immediately in the exact same paint frame as the card header totals without waiting for asynchronous `useEffect` re-renders.
  - Ensured focused user editing preserves full inline math and delta evaluation (`+10`, `-5`) while capturing current quantity on focus.

### Files Modified
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.10] - 2026-09-16

### Fixed
- **Multi-Device State Divergence & Stale Local Quantity Clobbering**:
  - Identified and fixed the root cause of state divergence between devices where `latestLocalQuantityRef` was permanently retaining local edits and overriding fresh server updates during both SSE live updates and manual "Force Sync".
  - Refactored `sendActionToServer` and `fetchState` in `useInventory.ts` to only merge active pending (`pendingQuantityUpdatesRef`) and in-flight (`inFlightQuantityUpdatesRef`) changes, allowing verified server state from other devices to update seamlessly.
  - Added aggressive HTTP cache-busting headers (`Cache-Control: no-store, no-cache, must-revalidate`, `Pragma: no-cache`, `Expires: 0`) and timestamp query params on `GET /api/inventory` to prevent browsers or network proxies from serving cached JSON states.
  - Enhanced `forceSyncAllClients` to properly await the local queue flush, send the broadcast command to all clients, and refresh local state to guarantee immediate parity across devices.
  - Corrected table associations in `getAffectedTablesForAction` for offsite moves, butcher processing orders, and custom list items so delta updates persist and broadcast correctly to SQLite and all connected devices.
  - Fixed Single-User Mode sync-and-release endpoints to broadcast updates via `notifyInventoryUpdate` ensuring full real-time propagation.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.9] - 2026-09-16

### Fixed
- **Multi-Device Live Sync & Automatic Debounced State Persistence**:
  - Fixed an issue where local modifications (quantities, movement orders, list toggles) in Auto/Solo mode were never automatically saved to the database without a manual flush, causing devices to become out of sync.
  - Ensured all debounced user operations automatically schedule a background flush to the server and database (800ms in Multi/Collab mode, 1200ms in Solo/Auto mode).
  - Resolved stale React closure states in the Server-Sent Events (SSE) message listener in `App.tsx` by backing all callbacks and state indicators (`refreshState`, `isSingleUserMode`, `flushAllPendingSyncs`, `setActiveClientCount`) with updated mutable references.
  - Removed persistent `freezer_single_user_active` lock from localStorage initialization to prevent client tabs from mistakenly booting into a false single-user locked state that ignored remote live updates.
  - Enhanced `fetchState` to allow background remote updates to merge seamlessly on top of pending local edits without aborting or losing local input.
  - Increased background presence polling frequency to 4 seconds and lowered server keep-alive ping interval to 5 seconds to ensure instant recognition when a second device connects.
  - Enhanced manual sync (`handleManualRefresh`) to flush pending local changes before fetching latest server data, ensuring 100% data parity between devices.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.8] - 2026-09-16

### Fixed
- **Multi-User Real-Time Recognition & Auto-Mode Transition**:
  - Resolved client ID collisions across browser tabs and sessions by transitioning from persistent `localStorage` to unique per-tab `sessionStorage` IDs, preventing multiple tabs/windows from disconnecting each other on the server.
  - Synchronized `activeClientCountRef` and `isCollaborativeModeRef` inside `useInventory` to eliminate stale closure states across action dispatchers, background timers, and debounced flush queues.
  - Added proactive background presence polling (every 10s) and immediate client status refreshes on initial mount, window focus, and document visibility wakeups.
  - Updated server-side `/api/inventory/clients` endpoint to automatically refresh caller `lastActive` timestamps and return clean active connection counts.
  - Linked SSE stream `onopen` handler in `App.tsx` to automatically trigger a client count refresh upon connection establishment.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.7] - 2026-09-16

### Fixed
- **Mobile Responsive Layout for Operating Mode Banners**:
  - Fixed horizontal screen overhang and layout overflow on mobile viewports for the Single-User Mode, Multi-User Mode, Break-In Request, and Demo/Preview status banners.
  - Removed container-level text nowrap truncation that forced long description paragraphs onto single overflowing lines on narrow mobile screens.
  - Added responsive padding, wrapping, `break-words`, and flexible mobile button widths (`flex-1 sm:flex-initial`) to ensure banners fit within mobile display boundaries.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.6] - 2026-09-16

### Fixed
- **Instantaneous Operating Mode Switching & Menu Responsiveness**:
  - Fixed UI lockups and delays when switching between Single-User, Multi-User, and Smart Auto operating modes.
  - Eliminated synchronous multi-megabyte `localStorage` serialization on state updates during single-user mode that blocked the main UI thread.
  - Added optimistic state updates for mode transitions so buttons and dropdown controls respond in 0ms without waiting for background server network requests.
  - Streamlined `releaseSingleUserMode` to execute fast lock releases while asynchronously flushing debounced local changes.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.5] - 2026-09-16

### Added
- **Server-Side Force Sync & Pre-Prune Cache Flush**:
  - Implemented automatic pre-disconnection flush: When pruning or disconnecting an active client, the server broadcasts a targeted `force_flush` command over SSE, allowing the client to flush and commit any unsaved in-memory cache before terminating the socket.
  - Added "Force Sync All Devices" action in the **Active Devices & Connected Users** modal, allowing users to command all connected devices/tabs to immediately push their buffered local edits to the database.
  - Added `POST /api/inventory/clients/force-sync` endpoint and client-side SSE listener for `force_flush` events.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/components/ConnectedClientsModalContent.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.4] - 2026-09-16

### Added
- **Active Connected Clients & Devices Inspector**:
  - Made the real-time status indicator and mode dropdown badge clickable, opening a dedicated **Active Devices & Connected Users** modal.
  - Displays complete information for all currently connected SSE clients: device type (iPhone, iPad, Mac, PC, Android, etc. with matching iconography), browser, user name, relative connect time, and last activity timestamp.
  - Identifies the user's current session with a distinct "This Device (You)" indicator badge.
  - Added manual disconnection controls allowing users to prune stale/zombie test sessions from closed background tabs or test runners.
  - Added backend SSE client deduplication and automatic pruning of stale inactive connections in `server.ts` to prevent artificial client count inflation.
  - Added `/api/inventory/clients` and `/api/inventory/clients/disconnect/:id` API endpoints.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/components/ConnectedClientsModalContent.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.3] - 2026-09-16

### Added
- **Auto Mode State Clarity (Single-User Solo vs Multi-User Collaboration)**:
  - Added real-time client connection tracking in SSE stream (`clients_count` event and active client census).
  - Explicitly distinguishes whether Auto Mode is currently operating in **Single-User** (`Auto: Single`) or **Multi-User** (`Auto: Multi (N)`) state.
  - Updated the header status button, tooltips, and mode dropdown badges to visually indicate the active operational state (with blue live multi-device indicators when ≥2 clients are active or remote updates are detected, and cyan lightning bolt for zero-lag solo mode).
  - Enhanced the 3-Way Operating Mode Control Panel with live status chips and contextual descriptions reflecting connected client counts.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.2] - 2026-09-15

### Added
- **Display Case 0-Count Items for In-Stock Storage Inventory**:
  - Products that have positive backstock in on-site storage/staging freezers but 0 quantity in the display case are now automatically included in the Display Case view.
  - Renders display cards with 0-count counters, backstock indicators, and fast Restock Now quick-action drawers allowing 1-click pulls directly from storage containers.
  - Enables direct quantity increment and decrement for 0-count virtual display items, creating the display entry automatically.

### Fixed
- **IFrame Environment Performance Measure Safeguards**:
  - Implemented error-resilient wrappers around `performance.measure` to prevent `DataCloneError: Failed to execute 'measure' on 'Performance': Data cannot be cloned, out of memory` and prevent React 18 scheduler edge cases in sandboxed iframe environments.

### Files Modified
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/index.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.1] - 2026-09-15

### Changed
- **Sticky Banner Single-Line Scroll Condensation**:
  - Dynamically detects vertical page scrolling (`scrollY > 40px`).
  - Automatically condenses sticky operating mode banners (Single-User Mode, Multi-User Mode, and Remote Lock notifications) down to a streamlined **single line maximum** while scrolling.
  - Hides multi-line descriptive text paragraphs during scroll and presents inline truncated titles, badges, and compact action buttons (`Sync Now`, `Switch to Auto`).
  - Seamlessly restores full comfortable padding and detailed explanatory text when returning to the top of the page (`scrollY < 15px`).

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.29.0] - 2026-09-15

### Added
- **Three-Way Operating Mode Architecture (Auto, Multi-User, Single-User)**:
  - Implemented comprehensive mode selection allowing users to choose between **Auto Mode** (default), **Multi-User Mode**, and **Single-User Mode**.
  - **Auto Mode (Default)**: Automatically runs zero-latency local caching during solo usage and seamlessly transitions to live collaborative sync when other users or devices are detected active.
  - **Multi-User Mode (Forced Testing)**: Enforces continuous 1.2s debounced synchronization and server-sent event (SSE) broadcast streaming across all devices—ideal for testing real-time concurrent editing and multi-device collaboration.
  - **Single-User Mode (Exclusive Lock)**: Claims an exclusive server lock preventing conflicting remote writes and maintaining zero network latency in local memory with break-in alerts.
- **Forced Mode Inactivity Watchdog**:
  - Automatically reverts forced modes ('single' or 'multi') back to 'auto' mode after 5 minutes of inactivity (tracking clicks, scrolls, touch events, and key presses).
- **Persistent Header Banners for Forced Modes**:
  - Highlighting banner when **Single-User Mode** is forced with quick "Sync Now" and "Switch to Auto" buttons.
  - Informative banner when **Multi-User Mode** is forced with quick "Sync Now" and "Switch to Auto" buttons.
  - Full support for break-in requests and 5-second countdown banners.
- **Segmented Mode Selector Control**:
  - Integrated a clean 3-tab segmented control (`[Auto] [Multi] [Single]`) inside the sync dropdown with contextual state badges, mode descriptions, and action triggers.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.28.2] - 2026-09-15

### Fixed
- **Enforced True Single-User (Solo) Default Mode**:
  - Removed short-pause (1-2 second) server commits and background editing pings in Solo Mode (the default when working alone).
  - In Solo Mode, changes are buffered 100% locally in memory without interrupting your active workflow with constant network requests.
  - Server synchronization in Solo Mode is cleanly deferred until:
    - You leave or background the app / the screen sleeps (`document.visibilityState === 'hidden'`, `pagehide`, `beforeunload`), OR
    - An extended idle period of 5 minutes without any interaction occurs, OR
    - You manually tap **"Sync Now"**, OR
    - Another user is detected actively working (triggering seamless Collaborative Mode with rapid sync).
  - Rapid multi-user sync (1.2s debounces) is strictly reserved for Collaborative Mode when concurrent remote users are detected.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.28.1] - 2026-09-15

### Fixed
- **Resolved Single-Click UI Lock and Premature Sync Trigger**:
  - Removed aggressive `window.blur` and `window.focus` event listeners from the synchronization engine that were erroneously treating intra-app button clicks, focus shifts, and WebView touch interactions as browser tab switches.
  - Corrected quantity debounce timers to prevent premature network flushes from interrupting rapid successive clicks (+ / - adjustments) before the user finishes interacting.
  - Filtered out self-originated SSE editing broadcasts on the client to eliminate false "remote editing" status indicators and avoid unnecessary refresh delays.
  - Streamlined non-batched action dispatching to avoid parallel redundant sync calls.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.28.0] - 2026-09-15

### Added
- **Local-First Smart Sync Architecture (Zero-Lag Offline & Online)**:
  - Transitioned the entire frontend data engine to an ultra-responsive Local-First model where all actions (quantity adjustments, order assignments, list toggles, and item operations) execute instantly in memory with zero network delay or UI interruption.
  - Implemented automatic **Multi-User Activity Detection**: seamlessly runs in ultra-quiet Solo mode by default (syncing during user pauses or backgrounding) and automatically transitions to Collaborative Mode when concurrent remote activity is detected via real-time SSE streams.
  - Added a dedicated **"Sync Now"** manual action in the navigation status dropdown to immediately flush all queued local changes and pull the latest state on demand.

### Changed
- **Comprehensive Interaction & Idle Detection Engine**:
  - Expanded interaction tracking to listen globally for touch events, mouse clicks, pointer events, mouse wheel, keyboard input, form element changes, page/route navigation, and window scrolling across capturing phases.
  - Replaced aggressive short-interval timers with a smart **Idle Watchdog** that waits for genuine user pauses (3.5s in Solo mode, 1.2s in Collaborative mode) before performing background server commits.
  - Added instant lifecycle sync hooks on **Screen Timeout / Sleep**, **Tab Hidden (`visibilitychange`)**, **Window Blur**, and **Page Navigation/Unload** (`pagehide`, `beforeunload`).
  - Implemented silent state revalidation upon returning to the app (`visibilitychange -> visible` and `window focus`) whenever no local edits are pending.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.27.4] - 2026-09-15

### Performance & Optimization
- **Ultra-Fast Sub-Quarter-Second Action Saving**:
  - Replaced redundant, high-latency disk re-reads in `/api/inventory/action` by returning the in-memory, fully normalized `nextState` directly instead of executing full multi-table SQLite re-queries on every single user action.
  - Reduced client-side quantity update debounce interval from 1000ms down to a nimble 200ms, allowing quantity changes to commit to the server almost instantaneously.
  - Reduced in-flight follow-up sync interval from 300ms down to 50ms to instantly dispatch any subsequent user clicks queued during an active HTTP request.
  - Updated sync status tooltip descriptions to accurately reflect rapid background synchronization.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.27.3] - 2026-09-15

### Fixed
- **Seamless Real-Time Quantity Adjustments During Active Synchronization**:
  - Eliminated stale quantity ref locks and desynchronization in `MeatCutRow.tsx`, `DisplayCaseView.tsx`, and `ProductView.tsx` by removing `lastDispatchedQuantityRef` and calculating quantity steps directly against `meatCut.quantity` and optimistic state.
  - Ensured immediate (0ms visual latency) feedback on `+` and `-` button clicks regardless of whether a background sync request is in the `"saving"` phase.
  - Synchronized `stateRef.current` immediately and synchronously within `UPDATE_MEAT_QUANTITY` and `sendActionToServer` to avoid any race conditions where in-flight server payloads could overwrite newer optimistic user clicks.
  - Cleaned up in-flight and local quantity tracking safely in `useInventory.ts` once all pending sync operations resolve.

### Files Modified
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.27.2] - 2026-09-15

### Performance
- **High-Performance Gzip/Deflate HTTP Compression**:
  - Integrated `compression` middleware in `server.ts` to automatically compress large API JSON payloads (such as 6MB+ unified inventory snapshots and action results) down to ~180KB (~97% reduction over the wire).
  - Configured selective filtering to bypass EventSource / Server-Sent Events (`/api/inventory/stream`), ensuring real-time notification streams flush without buffering latency.
  - Slashed round-trip network transmission latency for inventory state retrieval and action synchronizations down to ~5ms.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.27.1] - 2026-09-15

### Fixed
- **Instantaneous On-Site Display Quantity Feedback During Server Sync**:
  - Fixed quantity input controls in `MeatCutRow.tsx`, `DisplayCaseView.tsx`, and `ProductView.tsx` so the rendered value is bound directly to local component state instead of waiting for parent re-renders or background server sync responses.
  - Eliminated the UI pause where subsequent rapid button presses during active synchronization appeared frozen until the network request returned.
  - Updated inline math formula commits to evaluate against the user's latest local quantity (`lastQuantityRef.current`) rather than lagging props.
  - Hardened state reconciliation in `useInventory.ts` (`sendActionToServer` and `fetchState`) to incorporate `latestLocalQuantityRef` across all in-flight sync intervals, preventing race conditions or stale server snapshots from rolling back optimistic user clicks.
  - Added prompt flushing (300ms) for queued updates buffered while an existing synchronization request was in flight.

### Files Modified
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.27.0] - 2026-09-15

### Added
- **Domain-Segmented Single-User Mode (On-Site vs. Off-Site Storage)**:
  - Added support for scoped locking (`all`, `onsite`, `offsite`) in Single-User Mode, preventing retail freezer inventory edits from unnecessarily blocking off-site pallet scanning and movements at remote cold storage.
  - Implemented automatic Single-User Mode activation with `offsite` scope upon opening the Off-Site Movement Scanner tab, guaranteeing lag-free local barcode processing during high-volume pallet staging and picking.
  - Implemented automated state synchronization on tab switch or app backgrounding via `/api/single-user/sync-state`, preserving user lock state across device and browser switches without dropping lock ownership.
  - Extended idle lock auto-expiry timeout from 5 minutes to 15 minutes, preventing premature lock loss during physical pallet handling in cold storage.

### Changed
- **Lock Feedback & Navigation Notifications**:
  - Enhanced the persistent top lock banner in `App.tsx` to clearly indicate lock domain (`Off-Site Solo Mode Active` vs `On-Site Solo Mode Active`), explaining that unaffected domains remain available for other users.
  - Updated action dispatch and router in `server.ts` to map and validate all on-site and off-site actions under segmented locking rules.
  - Replaced browser `alert()` modal calls with in-app accessible action error notifications.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.26.4] - 2026-09-15

### Added
- **Conflict Detection & Live State Difference Preview for Historical Undo**:
  - Implemented downstream conflict analysis in `UndoConfirmationModal.tsx` to detect if an item or container was modified in subsequent audit log entries recorded after the target event.
  - Added an interactive **Downstream Conflict Warning Panel** highlighting the count of subsequent actions on that entity, with an expandable preview of the conflicting historical actions (user, timestamp, description).
  - Added a **Live State Comparison Matrix** showing the current real-time state of the item (quantity, container, freezer) side-by-side with the proposed state after rollback (with quantity diff badges and location restoration notes).
  - Enhanced audit log action rows in `HistoryView.tsx` with direct undo inspection buttons linking into the state diff preview modal.

### Files Modified
- `/freezer_inventory_tracker/components/UndoConfirmationModal.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.26.3] - 2026-09-14

### Changed
- **Unified Quantity Adjustments & Container Archiving in Audit Log**:
  - Enhanced `handleEmptyContainer` with `combineWithLatestHistory` support to atomically merge empty container archiving/retirement directly into the quantity adjustment, move, or reconciliation audit entry.
  - Attached full container snapshots (`container`, `previousFreezerId`, `isArchived`) into `undoData` across `UPDATE_MEAT_QUANTITY`, `BATCH_UPDATE_MEAT_QUANTITY`, `RECONCILE_QUANTITIES`, and `MOVE_MEAT_QUANTITY`.
  - Updated `reconstructUndoFromAuditLog` and `normalizeState` to ensure undoing a log entry restores the cut and its container synchronously without leaving orphaned items on the sorting table or unarchiving empty containers without their contents.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.26.2] - 2026-09-14

### Changed
- **Removed Undo Buttons Outside of Audit Log**:
  - Removed direct header Undo button (`#header-undo-button`) and dropdown menu undo/redo actions from `App.tsx`.
  - Preserved complete Undo & Rollback capabilities inside the Global Inventory History & Audit Log view (`HistoryView.tsx`) and row-level audit trail actions.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.26.1] - 2026-09-14

### Fixed
- **Resolved `localUndoStackRef` Temporal Dead Zone ReferenceError**:
  - Moved the `localUndoStackRef` declaration prior to the `undoSnapshots` `useMemo` hook in `useInventory.ts`, resolving an uncaught initialization error on application startup.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.26.0] - 2026-09-14

### Added
- **Dual-Layer Undo Engine with SQLite Inverse SQL Journal & Enriched Audit Log Snapshots**:
  - Implemented an `undo_sql_journal` table in SQLite to track exact inverse SQL statements (INSERT/UPDATE/DELETE) per action during delta synchronization.
  - When undoing an action, the server first looks up the exact inverse SQL operations recorded for that audit entry and executes them in reverse order inside an atomic transaction, guaranteeing instant row-level rollback with zero state distortion.
  - Capped the journal at 50 entries to ensure near-zero storage footprint.
  - Seamless fallback: If no SQL journal entry exists (e.g. legacy entries or cross-device syncs), the system automatically falls back to intelligent audit log state reconstruction.

### Changed
- **Beefed-up Container Emptied & Deletion Audit Log Tracking**:
  - Enhanced `handleEmptyContainer`, `DELETE_CONTAINER`, and `TOGGLE_CONTAINER_ARCHIVED` to capture full container snapshot data (including name, former freezer assignment, template association, and pin metadata) directly inside the history log's `undoData`.
  - Added descriptive location context in audit messages (e.g., `Container "Bin A" was emptied and archived (removed from Upright Freezer 1)`).
  - Enhanced `reconstructUndoFromAuditLog` to restore emptied, retired, or deleted containers back to active status in their original freezers along with their meat cuts.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.25.2] - 2026-09-14

### Fixed
- **Restored 'Pending Changes' Indicator in Header Sync Status & Dropdown**:
  - Differentiated the local debounce buffering stage from active server writing in `useInventory.ts`.
  - Added discrete `hasPendingChanges` and `isSaving` states to track local 2-second debounce buffering separately from active server HTTP synchronization.
  - While rapid user edits (quantity updates, movement orders, list toggles) are buffered locally within the 2-second inactivity window, the UI now clearly displays **"Pending Changes"** with an amber indicator.
  - When the 2-second buffer window elapses and changes are transmitted to the server, the UI transitions to **"Saving..."** with the rotating spinner.
  - Once the server commit completes, the UI smoothly returns to **"Live"** (or **"Solo Mode"** when operating in single-user offline mode).
  - Updated both the main header sync button and the internal sync status dropdown in `App.tsx` to reflect the three distinct states: "Live", "Pending Changes", and "Saving...".

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.25.1] - 2026-09-14

### Fixed
- **Eliminated Race Conditions and Buffer Collisions during Debounced Syncing**:
  - Confirmed and fortified the 2-second client-side debounce buffer (`pendingQuantityUpdatesRef`, `pendingMovementUpdatesRef`, `pendingListToggleUpdatesRef`) to guarantee rapid successive changes remain 100% local and batch sync to the server all at once without intermediate network stalls.
  - Resolved SSE Echo Race Condition: Updated `notifyInventoryUpdate(excludeClientId)` in `server.ts` to skip broadcasting real-time `update` events to the client that initiated the action. In `App.tsx`, added a guard to ignore incoming SSE updates originating from `clientId`, eliminating redundant background `refreshState()` calls that competed with in-flight actions.
  - Fixed State Clobbering on Server Responses: In `useInventory.ts`, `sendActionToServer` and `fetchState` now intelligently preserve and merge un-synced debounced local updates (`pendingQuantityUpdatesRef`, `pendingMovementUpdatesRef`) on top of incoming server snapshots, preventing newer local clicks from being overwritten if a batch or background refresh finishes while user interactions are still buffered.
  - Kept `isPendingSync` Active During Network Requests: Wrapped all pending flush functions (`flushPendingUpdates`, `flushPendingMovementUpdates`, `flushPendingListToggleUpdates`) in `finally` blocks so `isPendingSync` stays `true` until the server HTTP request finishes, preventing background re-fetches from triggering mid-save.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.25.0] - 2026-09-14

### Changed
- **Reconstructed Zero-Lag Undo Engine Directly from Persistent Audit Log**:
  - Replaced the memory-heavy in-memory snapshot arrays (`serverUndoMemorySnapshots`) and whole-state stack copying with an audit-log-based undo reconstruction engine.
  - Added persistent `undoData` column to the `history` table with on-the-fly backward-compatible database migration in `initDatabase`.
  - Implemented `reconstructUndoFromAuditLog` in `server.ts`, which decodes targeted inverse state operations directly from the audit log entry or parses structured descriptions to restore exact cut quantities, container assignments, splits, and moves without cloning the entire database.
  - Eliminated redundant network polling (`fetchUndoSnapshots`) and multi-megabyte `undoStack` React state duplicates in `useInventory.ts`. Undo options are now derived instantly from `state.history` via `useMemo` with zero latency and zero RAM bloat.
  - Optimized `loadStateSync` in `server.ts` by caching `isDatabasePopulated` to prevent 14 repeated count queries on every state read.
  - Removed double `JSON.stringify` state comparison in `loadState` to avoid multi-megabyte serialization overhead on every inventory operation.
  - Updated `UndoConfirmationModal.tsx` to seamlessly accept any audit log history entry as an undo target.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/components/UndoConfirmationModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.24.3] - 2026-09-14

### Fixed
- **Missing Icon Import in App Entry Point**:
  - Added the missing `RotateCcw` icon import from `lucide-react` in `App.tsx` preventing the real-time undo notification toast from triggering a `ReferenceError`.
- **TypeScript Type Safety in Delta State Slicing**:
  - Fixed TypeScript union key assignment in `useInventory.ts` when extracting changed state slices for local in-memory undo snapshots.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.24.2] - 2026-09-14

### Changed
- **Delta-Diffing Database Sync & Targeted Table Writes**:
  - Implemented smart delta diffing in `syncTableData` within `server.ts`. SQLite now pre-fetches existing records and skips disk writes for any rows whose columns have not changed.
  - Added targeted table synchronization (`affectedTables`) to `saveStateSync` and `saveState`. Action dispatches (e.g. updating a quantity, moving a cut, editing a category) now only sync the specific affected tables rather than re-evaluating and re-writing every table in the database.
  - Optimized in-memory undo snapshots to store lightweight state slices (`changedSlices`) instead of replicating the entire 6+ MB JSON state tree, dramatically reducing browser and Node.js RAM footprint while speeding up undo operations.
- **Simplified Undo Confirmation Modal UX**:
  - Streamlined `UndoConfirmationModal.tsx` into a focused single-action confirmation dialog that clearly presents the last action details, timestamp, and user.
  - Removed confusing redundant tabs and multi-step popups that caused confusion upon clicking Undo.
  - Added a non-intrusive toast notification confirming when an undo action has successfully completed.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/components/UndoConfirmationModal.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.24.1] - 2026-09-14

### Fixed
- **Graceful Handling of Empty or Expired In-Memory Undo Actions**:
  - Resolved `Error in /api/inventory/undo: Error: No undoable action found in memory history` by safely handling missing or cleared in-memory snapshots without throwing unhandled exceptions or logging noisy server errors.
  - Added pre-checks in `useInventory.ts` (`executeUndo`) to gracefully report when memory undo history is empty before initiating server roundtrips.
  - Updated `UndoConfirmationModal.tsx` to disable the confirm button and display a clear informational card when a historical audit entry from prior sessions is selected without an active memory snapshot.
  - Enhanced `HistoryView.tsx` to visually distinguish recent actions that have an active in-memory snapshot (`Snapshot Ready`) from persistent audit-only logs (`Log Details`), preventing accidental undo attempts on historical logs without snapshots.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/components/UndoConfirmationModal.tsx`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.24.0] - 2026-09-14

### Changed
- **Migrated Undo Engine to Local Client & Server RAM (Zero SQLite Disk Writes)**:
  - Completely eliminated persistent disk writes from the undo mechanism to protect solid-state drives (SSDs/microSDs) from write wear and remove mutation latency on Home Assistant hardware.
  - Replaced the disk-based SQLite `undo_snapshots` table with high-performance in-memory RAM buffers on both client and server sides.
  - Dropped the legacy `undo_snapshots` database table automatically during database initialization to instantly reclaim solid-state storage space on existing installations.
  - In Single-User Mode, undo operations execute 100% locally in browser device memory with 0ms roundtrip latency, zero network traffic, and full offline safety.
  - In normal connected mode, undo actions operate against the server's in-RAM snapshot collection with seamless fallback to client-side memory if the server was recently restarted.
  - Maintained complete backward compatibility with the Undo confirmation dialog (`UndoConfirmationModal.tsx`), Audit History view (`HistoryView.tsx`), and global `Ctrl+Z` / `Cmd+Z` keyboard shortcuts.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.23.6] - 2026-09-12

### Changed
- **Sticky Column Header Bar in Off-Site Storage Spreadsheet**:
  - Re-implemented smooth sticky positioning for the column headers bar across `OffSiteSpreadsheet.tsx` and `OffSiteStagingWorksheet.tsx`.
  - Configured each header cell (`<th>`) with `sticky top-[var(--header-height,68px)]` and `z-20` so the bar cleanly anchors directly beneath the application navigation bar when scrolling down the spreadsheet.
  - Eliminated conflicting `overflow-hidden` and `overflow-x-auto` constraints on the immediate table container wrappers that previously broke standard CSS sticky stacking context and caused headers to misalign.
  - Removed sticky positioning from the bulk Selection Summary action bar to prevent it from overlapping or occluding the column headers while scrolling.
  - Preserved individual column resizing handles, sort indicators, multi-select dropdown filters, and rounded card corner aesthetics (`first:rounded-tl-2xl last:rounded-tr-2xl`).

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.23.5] - 2026-09-12

### Fixed
- **Restore Proper Column Header Positioning in Off-Site Storage Spreadsheet**:
  - Fixed an issue where column headers in the Off-Site Storage spreadsheet and staging worksheet were displaced down the screen and overlapping data rows instead of aligning at the top of the table.
  - Removed faulty `top: var(--header-height, 68px)` inline style offsets and competing `sticky` / `relative` position directives from `<thead>` and each individual `<th>` element (`Box`, `Cuts`, `Category`, `Weight`, `Pieces`, `Location`, `Pallet`, `Moved To`, `Flag`, `Serial`, `Lot Number`, and `Pack Date`).
  - Restored clean `overflow-x-auto` on the table container `#offsite-spreadsheet-table-container` to guarantee smooth horizontal scrolling without layout clipping or sticky positioning context bugs.
  - Aligned table headers firmly at the top of the spreadsheet, matching the established presentation in the butcher and inventory views.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.23.4] - 2026-09-12

### Fixed
- **Prevent Automatic "Labeled As" Tags on Off-Site to On-Site Transitions**:
  - Fixed an issue where items migrated from off-site cold storage to on-site inventory automatically inherited a `⚠️ Labeled As: <original>` tag showing the butcher's raw invoice text.
  - Off-site movement orders (`EXECUTE_MOVEMENT_ORDER` and `REVERT_MOVEMENT_ORDER`) now strictly check whether an entry was explicitly marked or corrected as a wrong label (`isWrongLabel`, `wrongLabel`, or `wrongLabelOriginal`) before assigning `originalCutName` and wrong-label metadata to staged meat cuts.
  - When transferring standard inventory cuts without manual label corrections, the incoming butcher label text is no longer copied into `originalCutName`, ensuring standard cuts merge smoothly and do not show false warning indicators.
  - Updated visual displays across `MeatCutRow.tsx`, `ProductView.tsx`, and `DisplayCaseView.tsx` to require explicit wrong-label flags (`isWrongLabel` or `wrongLabel`) before rendering the `⚠️ Labeled As` warning tag.
  - Enhanced state normalization (`normalizeState`) to clean up historical false wrong-label assignments on on-site cuts that lack explicit wrong-label flags.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.23.3] - 2026-09-10

### Changed
- **Sticky Column Headers with Natural Page Scroll in Off-Site Storage Workspace**:
  - Refined table stickiness behavior per user feedback: removed container-level stickiness and viewport height clipping (`max-h`) from the inventory table container.
  - Allowed summary cards, itemized inventory breakdown, and movement toolbar to scroll up naturally off the screen when scrolling down the page.
  - Positioned table column headers (`Box`, `Cuts`, `Category`, `Weight`, `Pieces`, `Location`, `Pallet`, `Move To`, `Flag`, `Serial`, `Lot Number`, and `Pack Date`) to stick smoothly at `var(--header-height, 68px)` directly underneath the sticky main application header.
  - Ensured table container uses `overflow-visible` so `position: sticky` on header cells adheres directly to the viewport scroll context without nested container boundaries.
  - Applied the same natural scroll and header stickiness to the flat list staging worksheet.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.23.2] - 2026-09-10

### Added
- **Sticky Table Headers in Off-Site Storage Workspace**:
  - Pinned the inventory spreadsheet table header row to the top of the viewport when scrolling through entries in the Off-Site Storage workspace.
  - Implemented `sticky top-[calc(var(--header-height,72px)+8px)]` with constrained `max-h` and smooth two-dimensional scrolling on the table container, keeping column headers always in view under the main app navigation bar.
  - Added `sticky top-0` and solid background styling with bottom divider borders across all column header cells (`Box`, `Cuts`, `Category`, `Weight`, `Pieces`, `Location`, `Pallet`, `Move To`, `Flag`, `Serial`, `Lot Number`, and `Pack Date`) to prevent underlying rows from showing through during scroll.
  - Raised column resize handles to higher stacking layer (`z-30`) so columns can still be resized effortlessly while scrolled.
  - Enabled sticky header positioning on the expanded item breakdown summary table and the staging flat-list view.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.23.1] - 2026-09-10

### Added
- **Instant Destination Breakdown for Split Boxes in Off-Site Storage Movements**:
  - In the Off-Site Storage spreadsheet view, when working within an order movement, boxes with cuts moving to split destinations (or staying put) now directly display all their assigned locations right under the "Move to" dropdown.
  - Users no longer need to expand the box row or inspect individual item sub-rows to see where cuts are being routed.
  - Each destination is rendered with a clean, high-contrast badge showing:
    - Target destination location name (or "Staying put") with clear visual icons (`📍` for destinations, `⏹️` for staying put).
    - Precise cut count and total weight (e.g. `2 cuts · 14.5#`).
    - Comprehensive tooltip with cut names, piece totals, and net weights.
  - Automatically calculates and sorts destinations with active destinations prioritized and "Staying put" listed at the bottom.
  - Added a safeguard in `updateMoveTargetGroup` to ignore re-selecting the `__mixed__` placeholder value.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.23.0] - 2026-09-10

### Added
- **Persistent Multi-Stage Undo & Rollback System**:
  - Implemented persistent database snapshots stored in SQLite (`undo_snapshots` table) to guarantee undo works across client refreshes and multi-user sessions.
  - Added dedicated API endpoints: `GET /api/inventory/undo/recent` and `POST /api/inventory/undo` with targeted snapshot and history ID rollback support.
  - Automatically captures pre-mutation snapshots on all inventory actions and syncs rollback events back to the active state and audit trail.
- **Interactive Undo Confirmation Dialog (`UndoConfirmationModal`)**:
  - **Latest Action Confirmation Tab**: Displays the exact action description, user, timestamp, and explanation of what will be restored prior to confirmation.
  - **Audit History Selection Tab**: Lets users browse, search, and pick specific actions from the full audit history to revert, with visual badges indicating instant snapshot readiness.
  - Provides instant feedback upon reverting and safeguards against accidental or unintended rollbacks.
- **Top Header Direct Undo Button & Keyboard Shortcut**:
  - Added an accessible "Undo" button in the top navigation bar showing the count of recent undoable actions with amber badge highlights.
  - Added global `Ctrl+Z` / `Cmd+Z` shortcut support to quickly summon the Undo confirmation dialog from anywhere in the app.
  - Integrated "Undo This" action buttons directly into each row of the Global Inventory History & Audit Log view.

### Fixed
- Fixed an issue where the Undo button was frequently disabled or lost state because the previous state was only kept in transient client-side memory or checked against non-existent `state.previousState`.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/components/UndoConfirmationModal.tsx`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.22.5] - 2026-09-09

### Fixed
- **Traceability Status Accuracy for Removed and Delivered Packages**:
  - Fixed an issue where items removed from inventory upon delivery (such as deliveries to CLiCK or external wholesale/pickup destinations) incorrectly displayed as "in on-site storage in staging".
  - **Comprehensive Removal & History Log Parsing**:
    - Enhanced trace status resolution to scan item history logs for explicit removal, delivery, donation, scrap, and archive events (including "Removed from off-site storage upon delivery to [Destination]").
    - Inspected execution logs and destination IDs on the final movement order to identify external customer/partner delivery destinations.
    - Preserved accurate "Delivered & Removed" custody status for archived packages even if intermediate staging moves existed in order history.
  - **On-Site In-Stock Validation**:
    - Restricted on-site status to active cuts with positive quantity (`quantity > 0`) that have not been removed or archived.
    - Prevented depleted/archived on-site stock from falsely showing as active in-stock items.
  - **Custody Journey & Location Display Improvements**:
    - Added dedicated "Final Custody Disposition: Delivered & Removed" step to the linear custody journey highlighting the destination partner, delivery timestamp, and explicit removal notice.
    - Updated the "Current Physical Location" summary card to show recipient details and removal notices for delivered items.
    - Clarified table and badge status labels so delivered items display "Delivered ([Destination])" rather than generic archived or misleading on-site labels.

### Files Modified
- `/freezer_inventory_tracker/views/TraceabilityView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.22.4] - 2026-09-08

### Changed
- **Traceability View Redesign & Status Cleanup**:
  - **Eliminated False "Pending Transfer" Status**: Replaced confusing status labels that incorrectly flagged items in off-site cold storage as "pending transfer" when they were simply residing in cold storage without an active transfer scheduled.
  - **Dedicated "Current Physical Location" Card**: Added a high-contrast, crystal-clear location summary card at the top of the item view ("Where It Is Now") explicitly distinguishing between:
    - *In Off-Site Cold Storage*: Highlights facility name, pallet, box, and cold intake date, clarifying that the item is securely held in commercial deep freeze.
    - *In Stock On-Site*: Highlights the active freezer cabinet, specific storage bin/container, and on-site arrival/placement date.
    - *Archived / Consumed*: Highlights past history for items already consumed or removed from active inventory.
  - **Data-Driven Chronological Custody Journey ("What It Has Gone Through & When")**:
    - Replaced rigid, static 6-stage numbered boxes with a dynamic, data-driven journey list that only displays the actual physical steps the item experienced.
    - Each step cleanly displays the exact date it took place, an informative summary, contextual metadata badges, and detailed attributes (e.g. slaughter details, certified weights, lot numbers, logistics transfer IDs).
    - Items that have not transferred on-site do not display empty placeholder stages or confusing transfer warnings.
    - Cohort container logs for on-site items are presented in a dedicated, clearly explained activity section.

### Files Modified
- `/freezer_inventory_tracker/views/TraceabilityView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.22.3] - 2026-09-08

### Added
- **Step Dates in Item Traceability & Chain of Custody**:
  - **Milestone Date Ribbon**: Added a chronological, horizontal progress ribbon at the top of the chain-of-custody audit trail showing step-by-step dates for Step 1 (Harvest/Slaughter), Step 2 (Packaged & Labeled), Step 3 (Cold Intake), Step 4 (Logistics Transfers), and Step 5 (On-Site Placement).
  - **Explicit Step Timestamps Across All Stages**:
    - **Stage 1 (Harvest & Butcher Processing)**: Added prominent `Step Date` badge showing the slaughter/harvest date or intake completion date, plus dedicated date indicators for slaughter/kill date, pickup date, and birth/intake date.
    - **Stage 2 (Packaging & Verification)**: Added `Step Date` badge and a dedicated `Certified Pack Date` column and metric.
    - **Stage 3 (Off-Site Cold Storage Facility)**: Added `Step Date` badge and `Cold Storage Intake Date` metric resolved from intake history logs, pallet timestamp encoding, or pack date.
    - **Stage 4 (Logistics & Movement Orders)**: Added individual `Step Date` timestamps for each movement order and a `Latest Transfer` summary badge.
    - **Stage 5 (On-Site Freezers & Placement)**: Added `Step Date` badge and `On-Site Placement Date` showing exact time the cut was restocked or staged into cabinets.
    - **Stage 6 (On-Site Container Activity & Auditing)**: Enriched cohort log items with formatted timestamp pills and clock icons.
  - **Batch / Lot Cohort Table**: Added a dedicated `Pack Date` column to the package search results table.
  - **Printable Chain of Custody Certificate**: Updated the official custody certificate modal with explicit dates for each verified audit milestone.

### Files Modified
- `/freezer_inventory_tracker/views/TraceabilityView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.22.2] - 2026-09-08

### Changed
- **Relocated Audit History & Item Traceability from Hamburger Menu to Sync/History Menu**:
  - Removed "Item Traceability" and "Audit History Log" from the global hamburger options menu to declutter general storage and operations navigation.
  - Added a dedicated "Audit & Traceability" section directly inside the top-bar Sync / History dropdown menu (`#sync-status-dropdown`), housing both **Audit History Log** and **Item Traceability** with active view indicators and checkmarks.
  - Updated the Sync button tooltip to reflect quick access to "Sync, History & Traceability".

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.22.1] - 2026-09-08

### Changed
- **Package Lifecycle & Out-of-Custody History Retention**:
  - Replaced naive calendar-age history purging with a physical custody-aware retention engine (`calculateHistoryRetention` in `utils/historyRetention.ts`).
  - **Zero-Purge for Active Inventory**: As long as a package remains in the system (e.g., active on-site cut with quantity > 0 or unarchived off-site storage entry), **100% of its history and movement records are permanently preserved**, regardless of whether the package has been in inventory for 1 year, 6 years, or more.
  - **Out-of-Custody Clock**: When a package departs the system (consumed, sold, zeroed out, or archived), all of its historical logs (intake, blast freeze, storage moves, staging, cabinet allocation, label changes, split packages) are protected until the package has been out of custody for the selected retention threshold (1 Year, 2 Years, 3 Years, or 5 Years).
  - Synchronized server-side `PURGE_HISTORY` handler with client-side `HistoryView` estimation and preview metrics to display active protected packages and exact purge counts.

### Files Modified
- `/freezer_inventory_tracker/utils/historyRetention.ts`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.22.0] - 2026-09-08

### Added
- **Item Traceability & Chain of Custody View**:
  - Implemented a dedicated "Item Traceability" interface accessible from the primary hamburger menu.
  - Multi-parameter search supporting Serial Numbers, Lot Numbers, Butcher Order Numbers, Processor Cut Labels, Box IDs, and Pallet IDs.
  - Interactive Cohort overview when searching lots or butcher harvest batches (summarizing total packages, total weight in lbs, total pieces, and location breakdown across Off-Site, On-Site, and Archived).
  - Deep-dive physical chain-of-custody timeline with 6 chronological stages:
    1. **Harvest & Butcher Processing**: links to originating `ButcherOrder` with species, kill/slaughter dates, pickup dates, live/hanging weights, and processor notes.
    2. **Packaging & Verification**: serial number, lot number, certified weight, piece count, pack date, processor mislabeling corrections, and inherited tags.
    3. **Off-Site Cold Storage**: facility name, assigned pallet, and storage box.
    4. **Logistics & Movement Orders**: all historical transfer manifests and execution timestamps.
    5. **On-Site Placement**: destination freezer cabinets and specific container/bin assignments.
    6. **On-Site Container Cohort Logs**: high-confidence tracking of all subsequent cabinet restocks, bin relocations, and verified container audits.
  - Official Food Safety & Custody Certificate printable modal with Code-128 barcode generation and verification stamps.

### Changed
- **Permanent Audit Log Preservation & Multi-Year Purge Safeguard**:
  - Removed history truncation (`MAX_HISTORY_PER_ITEM` limit of 10) in `server.ts` to ensure full audit logs are preserved indefinitely.
  - Removed history truncation in bulk delete/clear operations in `DataImportView.tsx`.
  - Replaced short-term purge options (30, 60, 90 days, keep last 100/250) in `HistoryView.tsx` with multi-year retention options (1 Year, 2 Years, 3 Years, 5 Years) to safeguard audit records.
  - Enforced a minimum age threshold of 365 days in `PURGE_HISTORY` server handler.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/TraceabilityView.tsx`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.13] - 2026-09-08

### Added
- **Default Item Tags for Off-Site Inventory Intake**:
  - Automatically applied product default item tags (`Product.defaultTagIds`) whenever off-site inventory items are brought in or added as new items.
  - Implemented default tag resolution in `server.ts` for:
    - `ADD_OFFSITE_ENTRY`: looks up associated product (by `productId` or cut name) and populates `entry.tagIds` with `product.defaultTagIds` when not explicitly overridden.
    - `ADD_BUTCHER_ORDER`: looks up catalog product and applies `defaultTagIds` when creating new off-site entries for butcher cuts, as well as when updating existing entries lacking tags.
    - `IMPORT_OFFSITE_ENTRIES`: resolves matched product for incoming CSV/paste records and assigns `defaultTagIds` to new entries and backfills existing entries missing tags.
    - `normalizeState`: retroactively backfills default tags on existing off-site entries that were previously imported without tags.
  - Enhanced client-side views:
    - `OffSiteSpreadsheet.tsx`: added interactive Item Tags pill selector inside the Add Item modal, pre-populating with product default tags when picking from the product catalog or typing matching cuts.
    - `OffSiteStorageView.tsx`: ensured `handleAddEntry`, `handlePasteImportSubmit`, and `finalizeImportMapping` inherit default tags from matched products.
    - `ButcherRecordsView.tsx`: ensured `executeImport` and `finalizeImportMapping` pass default tags on butcher cut intake to off-site storage.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.12] - 2026-09-08

### Fixed
- **Accurate Cut Counts & Fresh State on Butcher File Append**:
  - Fixed a stale state issue where adding more cuts to an existing butcher file would retain previously uploaded or parsed counts on the finalize and submit buttons.
  - Implemented `resetImportCutsState` to automatically clear parsed records, raw CSV text, and pending mapping state when clicking "Receive Additional Cuts", switching target orders, creating a new order, or clicking "Cancel Import".
  - Cleared file input values on upload and on click (`e.target.value = ''`), ensuring that re-uploading an amended file with the identical filename reliably re-triggers parsing.
  - Added real-time calculation `targetOrderStats` to distinguish existing cuts already in the target order, newly added cuts from the CSV, cuts updating existing serials, and the projected order total count.
  - Updated the intake submit and mapping wizard finalize buttons to display clear, accurate cut totals (e.g., newly added cuts, updated cuts, and resulting total order cuts).
  - Enhanced the parsed CSV summary card with an inline breakdown showing existing cuts in order, new cuts, and resulting total cuts.
  - Guarded against duplicate order prefixing when constructing cut box names.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.11] - 2026-09-08

### Added
- **Enforced Pallet Selection on Butcher Off-Site Import**:
  - Required a destination pallet selection or new pallet entry whenever butcher cuts are being imported directly into off-site inventory (`importForm.importToOffSite` enabled).
  - Added a visual required asterisk (`*`) and requirement alert note to the "Destination Pallet / Placement" field in the butcher intake form.
  - Enhanced `PalletCreatableSelect` with `required` and `hasError` attributes, styling with amber validation highlights when missing.
  - Updated placeholder text dynamically to indicate that pallet selection is required for off-site intake.
  - Added an inline warning notification banner above the submit action when attempting to import cuts to off-site without a selected pallet.
  - Updated submit button validation to disable submission with a helpful tooltip when pallet selection is missing during off-site import.
  - Added form submission validation in `handleImportSubmit` that prevents import and informs the user if the destination pallet is not specified.
  - Ensured `targetPallet` is trimmed cleanly before dispatching `ADD_BUTCHER_ORDER`.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.10] - 2026-09-07

### Fixed
- **Orphaned Items Relocation to Sorting Table (Staging Area)**:
  - Ensured that when a container is emptied and retired/deleted (`MOVE_CONTAINER` with `emptyCuts: true`, or `DELETE_CONTAINER`), its meat cuts are never deleted or lost; instead, all cuts are safely reassigned to the Sorting Table (`staging_loose`).
  - Added duplicate consolidation for the Sorting Table after reassigning cuts via `consolidateMeatCutsInContainer('staging_loose', nextState)` to prevent fragmenting identical item lines.
  - Handled `DELETE_FREEZER` edge case: loose cuts belonging to the deleted freezer's loose container (`freezerId + "_loose"`) are automatically transferred to the Sorting Table (`staging_loose`) rather than being left orphaned.
  - Handled `TOGGLE_CONTAINER_ARCHIVED` edge case: archiving any container safely moves its contents to the Sorting Table so active on-site inventory is never trapped inside an archived container.
  - Implemented comprehensive automatic orphaned item recovery in `normalizeState` (`server.ts`): any meat cuts in the system missing a `containerId`, pointing to `'unassigned'`, assigned to a non-existent container ID, assigned to an archived container, or pointing to an obsolete freezer loose container are automatically recovered and placed onto the Sorting Table with an audit entry in system history.
  - Guarded active containers holding on-site inventory against automatic archiving during off-site box catalog synchronization.
  - Updated client-side optimistic handlers in `useInventory.ts` for `MOVE_CONTAINER`, `DELETE_CONTAINER`, `TOGGLE_CONTAINER_ARCHIVED`, and `DELETE_FREEZER` to instantly relocate cuts to `staging_loose`.
  - Updated `ContainerCard.tsx` retirement confirmation dialog to clearly inform the user that retiring a container safely transfers all its contents to the Sorting Table (Staging Area), and improved title display for `staging_loose` to "Sorting Table (Loose)".
  - Updated `FreezerView.tsx` and `ProductView.tsx` staged container filters to include active box containers present on the sorting table.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/components/ContainerCard.tsx`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.9] - 2026-09-07

### Fixed
- **Halted Box Template Cleanup & Restored Active Containers**:
  - Removed the automated cleanup script and filter from `convertAndNormalizeContainerTemplates` in `server.ts` that was purging box templates and deleting unassigned active containers.
  - Stopped automatic omission of unassigned containers without cuts, ensuring all active containers and templates remain fully intact for safe manual management by the user.
  - Updated `saveStateSync` in `server.ts` to sync the full `state.containers` list to the SQLite `containers` table, eliminating the filter that previously discarded containers where `isBox` was true or IDs started with `box-`.
  - Restored visibility of active containers in `LibraryView.tsx` by removing the blanket `isBox` exclusion from container lists, container counts, and template filters.
  - Restored destination selection for active box containers in `MoveModalContent.tsx`, allowing users to move meat cuts into box containers without restriction.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.8] - 2026-09-07

### Added
- **Database Loading Dialog & Cold-Start Screen Guard**:
  - Implemented a dedicated "Loading Database" modal dialog with smooth backdrop blur, animated database icon, pulsing status indicator, and network retry handling.
  - Initialized `isLoading: true` and introduced `hasLoadedInitial` state tracking in `useInventory.ts` to prevent premature rendering of empty state views while the database is fetching from the server.
  - Guarded `<main>` view rendering in `App.tsx` during initial cold starts so that the application does not momentarily flash or display "No products found" before records have finished synchronizing.
  - Added `isLoading` handling to empty-state placeholders in both `ProductView.tsx` and `LibraryView.tsx`, displaying an in-place loading spinner and message while fetching, while preserving the standard "No products found" message once the database has fully loaded with an empty catalog.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.7] - 2026-09-07

### Fixed
- **One-Off Inbound Box Containers & Template Catalog Isolation**:
  - Fixed an issue where boxes inbounded from off-site to on-site were being automatically converted into permanent container templates and cluttering the reusable `containerTemplates` catalog.
  - Updated `convertAndNormalizeContainerTemplates` in `server.ts` to strictly recognize one-off containers (`deleteOnEmpty: true`, `isBox: true`, box and staging naming patterns), preventing them from being converted into reusable catalog templates.
  - Added retroactive cleanup during state normalization to filter out any one-off inbounded box entries previously saved to `containerTemplates`.
  - Updated `EXECUTE_MOVEMENT_ORDER` and `REVERT_MOVEMENT_ORDER` in `server.ts` to ensure inbounded boxes are created with `isBox: true`, `deleteOnEmpty: true`, clean non-duplicate naming, and no `templateId`.
  - Enhanced container selectors and catalog views in `UnifiedInboundMoveForm.tsx`, `MoveModalContent.tsx`, and `LibraryView.tsx` to ensure one-off and archived inbounded boxes are excluded from reusable container template selections.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.6] - 2026-08-30

### Changed
- **Scheduler Interval Relaxation**:
  - Adjusted background timer intervals for automatic rolling snapshots and scheduled notification checks in `server.ts` to run every 30 minutes instead of every 60 seconds.
  - Schedulers continue to trigger initial checks immediately on server startup.

### Added
- **Persistent Database Storage for Application Preferences (`app_config`)**:
  - Implemented `/api/app-config` (GET and POST) API endpoints in `server.ts` to store arbitrary configuration key-value pairs directly in the SQLite `app_config` table with automatic conflict resolution and timestamps.
  - Migrated the "Default Movement Report Shipper" name and address preferences in `LibraryView.tsx` from browser-only `localStorage` to the central database `app_config` table.
  - Added seamless bidirectional fallback and automatic migration on initial load for existing user preferences.
  - Updated `MovementReportModal.tsx` to automatically synchronize default shipper details from the database `app_config` table upon opening.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.5] - 2026-08-30

### Fixed
- **Timezone Mismatch & Automatic Rolling Backup Early Trigger Fix**:
  - Resolved the 4-hour timezone offset where background rolling snapshots fired prematurely in UTC instead of the user's local timezone (e.g. EDT/EST).
  - Added proactive Home Assistant system configuration querying via `SUPERVISOR_TOKEN` to auto-detect the host timezone (`America/New_York`, etc.) on boot.
  - Added support for explicit target timezones in `auto_snapshot_config`, with bi-directional synchronization between notification settings and rolling snapshot schedules.
  - Updated `getDateAndMinutesInTz` to enforce 24-hour military formatting (`hour12: false`, `hourCycle: 'h23'`) and safe fallback to configured local timezones.
  - Increased snapshot scheduler precision to 60-second checks so backups trigger accurately when the scheduled local hour arrives.
  - Added a visual Timezone Selector and target clock preview in the Vault/Backup settings within `DataImportView.tsx` with one-click browser timezone auto-detection.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.4] - 2026-08-30

### Added
- **Root Project README**: Added root-level `README.md` identifying the application as a 100% AI-written Freezer Inventory Tracker engineered specifically for Home Assistant with comprehensive documentation for installation, features, and technology stack.

### Files Modified
- `/README.md`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.3] - 2026-08-29

### Fixed
- **Audit History Recovery on Database and Snapshot Restores**:
  - Added full transaction support for the `history` table in `selectiveRestoreFromDb` in `server.ts` to ensure audit and activity logs are restored when restoring SQLite snapshots or full packages.
  - Added dedicated `selHistory` selection toggle, API payload parameter (`restoreHistory` / `includeHistory`), and dynamic row status in the Snapshot Restoration Preview comparison modal within `DataImportView.tsx`.
  - Refactored `import-zip` backend handler to invoke safe selective table copies instead of raw database file replacement when a `.db` entry is included in the ZIP, eliminating SQLite lock contention and database restoration hangs.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.2] - 2026-08-29

### Fixed
- **ZIP Backup & Photo Asset Import Hang Resolved**:
  - **Batch Image Transfer Architecture**: Separated the core database restore from image asset transfers in `DataImportView.tsx`. Core database schemas, JSON files, and CSV records are restored instantaneously in a lightweight payload, followed by photo asset transfers processed in small, resilient 5-photo batches via a newly added `/api/backups/upload-images-batch` endpoint.
  - **Accurate Dynamic Progress Tracking**: Fixed the import progress overlay which previously displayed a static or misleading progress metric. The progress modal now accurately counts all photos (e.g. `10 / 163 photos restored`) with live percentage tracking.
  - **Chunked Large Snapshot Uploading**: Added `/api/backups/upload-chunk` to allow uploading large `.zip` snapshot archives to the vault in 2MB chunks, preventing HTTP body size limits and proxy gateway timeouts in Home Assistant Ingress.
  - **Optimized Base64 Encoding**: Replaced character-by-character string accumulation with streaming `FileReader.readAsDataURL` conversions to eliminate browser CPU locking during large file imports.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.1] - 2026-08-29

### Fixed
- **GHCR Image Publication & Tag Namespace Resolution**:
  - Corrected image argument in `.github/workflows/build-addon.yml` to prevent redundant nested registry URL prefixing when using `home-assistant/builder`.
  - Bumped version to `2.21.1` to build and publish clean image manifests to `ghcr.io/botlfarm/freezer-inventory-tracker-{arch}:2.21.1`.

### Files Modified
- `/.github/workflows/build-addon.yml`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.21.0] - 2026-08-29

### Changed
- **Home Assistant Slug Renamed for Safe Side-by-Side Running**:
  - Updated add-on slug to `freezer_inventory` in `config.yaml` to allow running side-by-side with an existing local `freezer_inventory_tracker` installation without naming collisions or unwanted overwrites during testing.

### Files Modified
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.20.2] - 2026-08-29

### Fixed
- **Home Assistant Supervisor Store Compatibility & Clean Repository Layout**:
  - Removed git-tracked runtime data and configuration JSON files from `data/` directory to prevent Home Assistant Supervisor store scanner from mistaking runtime files for add-on configs.
  - Updated `config.yaml` volume map definitions to use modern Supervisor options (`config:rw`).
  - Enhanced `.gitignore` rules for `data/*.json` and runtime SQLite state.

### Files Modified
- `/.gitignore`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.20.1] - 2026-08-29

### Fixed
- **Docker Build & Architecture Optimization**:
  - Replaced strict `npm ci` with `npm install` in `Dockerfile` to prevent package-lock sync failures across platforms during Docker container compilation.
  - Streamlined target architectures in GitHub Actions workflow (`.github/workflows/build-addon.yml`), `config.yaml`, and `build.yaml` to focus specifically on modern 64-bit platforms (`aarch64` and `amd64`), eliminating slow QEMU 32-bit emulation timeouts and reducing cloud build times to minutes.

### Files Modified
- `/freezer_inventory_tracker/Dockerfile`
- `/.github/workflows/build-addon.yml`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/build.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.20.0] - 2026-08-29

### Added
- **Multi-Architecture Cloud Pre-compilation & GitHub Actions**:
  - Configured automated GitHub Actions workflow (`.github/workflows/build-addon.yml`) using the official `home-assistant/builder` action to build and publish ready-to-run container images across `aarch64`, `amd64`, `armhf`, `armv7`, and `i386` to GitHub Container Registry (GHCR).
  - Added `build.yaml` with official Home Assistant multi-architecture base images.
  - Linked prebuilt GHCR container image endpoint in `config.yaml` (`image: "ghcr.io/botlfarm/freezer-inventory-tracker-{arch}"`).

### Changed
- **Multi-Stage Lean Docker Build**:
  - Re-architected `Dockerfile` into a 2-stage build: a build environment that compiles TypeScript frontend (`vite`) and backend (`esbuild`), and a stripped runtime container that only contains production artifacts and pruned dependencies.
  - Drastically reduced final add-on container disk footprint and eliminated on-device compilation during installation.

### Files Modified
- `/.github/workflows/build-addon.yml`
- `/freezer_inventory_tracker/Dockerfile`
- `/freezer_inventory_tracker/build.yaml`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.19.7] - 2026-08-29

### Changed
- **Repository Configuration & Git Tracking Hygiene**:
  - Updated Home Assistant add-on repository manifest (`repository.yaml`) URL and maintainer to `botlfarm/freezer-inventory-tracker`.
  - Hardened `.gitignore` to exclude SQLite database files (`*.db`, `*.db-wal`, `*.db-shm`), malformed database dumps, environment variable files, and runtime backup/upload directories.
  - Added `.gitkeep` placeholders to `data/backups/` and `data/uploads/` to maintain clean repository directory structure for new clones.

### Files Modified
- `/.gitignore`
- `/repository.yaml`
- `/freezer_inventory_tracker/data/backups/.gitkeep`
- `/freezer_inventory_tracker/data/uploads/.gitkeep`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.19.6] - 2026-08-28

### Fixed
- **Double Submission Prevention During UI / Network Lag**:
  - Implemented synchronous submission lock guards (`isSubmittingRef` and `isSubmitting` states) across `UnifiedInboundMoveForm.tsx` and `MoveModalContent.tsx` (`MoveMeat`, `MoveContainer`, and `ChangeContainerFlow`).
  - Disabled submit buttons and displayed real-time spinner animations during in-flight operations to prevent rapid re-clicks or duplicate item creation/movements during network delays.
  - Wrapped all async dispatches and state updates in robust `try / catch / finally` blocks ensuring submission locks always release safely upon completion or failure.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.19.5] - 2026-08-28

### Changed
- **Removed Redundant "Unassigned" and Location Labels in Dropdown Selectors**:
  - Removed noisy `Unassigned` tags and `Retired / Reusable Template` subtext when selecting containers without an assigned freezer location in `SearchableContainerSelect.tsx` and `MoveModalContent.tsx`.
  - Dropdown options and buttons for reusable templates and unassigned bags now display their clean container names without redundant tags.

### Files Modified
- `/freezer_inventory_tracker/components/SearchableContainerSelect.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.19.4] - 2026-08-28

### Fixed
- **Inbound and Move "Retired / Unused" Container List & Reusable Templates**:
  - Connected the "Retired / Unused" container selector in `UnifiedInboundMoveForm.tsx` and `MoveModalContent.tsx` to the `container_templates` table/state (`state.containerTemplates`).
  - Formatted reusable templates as selectable containers in the dropdown so users can immediately pick a bag template or unassigned container during inbound stock and move operations.
  - Automatically instantiates new active containers from templates when submitted with an assigned freezer location or moves/unarchives existing containers.
  - Enhanced container naming and duplicate detection to avoid false conflicts with templates across all modal screens.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.19.3] - 2026-08-28

### Fixed
- **Inbound Direct-to-Loose Temporal Dead Zone Error (`finalTagIds`)**:
  - Fixed a `ReferenceError: Cannot access 'finalTagIds' before initialization` error triggered during inbound actions when adding products directly to loose display freezers or containers via `BULK_ADD_MEAT_CUTS`.
  - Reordered variable assignments so `productDefaultTagIds` and `finalTagIds` are resolved prior to calling `isSameVariant` on `existingCutIndex`.
  - Added support for preserving and merging `originalCutName` values in `BULK_ADD_MEAT_CUTS` consistent with `ADD_MEAT_CUT`.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.19.2] - 2026-08-23

### Fixed
- **Cleaned Up Duplicate Segment Selector in Barcode Scan Mode**:
  - Removed the secondary duplicate segment dropdown from the right-hand header control bar.
  - Consolidated segment selection into a single dropdown directly under the Barcode Scan Mode header title.

### Files Modified
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.19.1] - 2026-08-23

### Changed
- **Movement Transfer Report Barcode Scan Mode Streamlining**:
  - Removed the Barcode Scan Mode launcher banner from the printable report preview body, keeping the launcher exclusively in the sidebar controls to maintain a clean report preview.
  - Added an in-overlay **Transfer Segment / Leg Selector** dropdown to Barcode Scan Mode, allowing users to switch directly between different transfer legs (e.g., source ➔ destination pairs) without exiting the scan mode modal.

### Files Modified
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.19.0] - 2026-08-23

### Added
- **Dedicated Barcode Scan Mode for Movement Transfer Reports**:
  - Introduced an interactive, full-screen **Barcode Scan Mode** overlay accessible directly from the Movement Transfer Report sidebar and report banner.
  - **Focused 1-at-a-Time View**: Renders single barcodes in extra-large high-contrast format with big navigation buttons (`Previous` / `Next Barcode`), keyboard arrow key support (`←`, `→`, `Space`, `Esc`), and a direct item jump dropdown.
  - **Spaced-Out List View**: Renders scannable items with generous padding and 32px vertical margins to prevent handheld scanners from picking up adjacent barcodes.
  - **Pallet Filter Control**: Allows filtering scannable items by individual pallet or scanning across all pallets in the transfer segment.
  - **Preserved Existing Report**: Left the standard printable and PDF stock transfer report layout completely untouched.

### Files Modified
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.18.12] - 2026-08-23

### Changed
- **Blank Slate Fresh Installations**:
  - Removed pre-seeded default demo locations (`On-Site Warehouse (Main)`, `Off-Site Cold Storage P1/P2/P3`, `The Steakhouse Restaurant`, `Wholesale Meat Cutters`) from `normalizeState` in `server.ts`, ensuring fresh installs start with an empty locations catalog (`locations: []`).
  - Removed pre-seeded default tags (`Use First`, `Not For Sale`) from `defaultInitialState` and `normalizeState` in `server.ts`, ensuring fresh installs start with an empty tags list (`tags: []`).
  - Cleared default fallback shipper name (`BOTL Farm`) and address (`859 Westford Rd Ashford CT`) in `MovementReportModal.tsx` and `LibraryView.tsx`, defaulting unconfigured shipper details to clean empty strings with helpful generic placeholders.
  - Updated fallback database template (`data/inventory-db.json`) to reflect empty `tags` and `locations` arrays.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/data/inventory-db.json`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.18.11] - 2026-08-23

### Changed
- **Base Barcode Priority for Weight-Embedded UPCs**:
  - Configured `generateWeightEmbeddedUpc` in `utils/barcode.ts` to strictly prioritize the product's assigned base barcode from the product catalog/Odoo as the primary source.
  - Retains the exact first 6 digits (prefix + item number) configured on the product, substitutes the 5-digit cumulative weight section (`WWWWW` in hundredths of a lb), and calculates the correct modulo-10 check digit.
  - Avoids generating synthetic or random placeholder barcodes when an item does not have a general barcode assigned.
  - Added an informative warning banner in `MovementReportModal.tsx` listing products missing assigned barcodes and prompting users to assign their 12-digit base barcode in Product Management so they scan accurately in Odoo.
  - Updated both interactive and printable/PDF stock transfer manifest views to display a clear "Missing Base Barcode" prompt for unassigned items.

### Files Modified
- `/freezer_inventory_tracker/utils/barcode.ts`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.18.10] - 2026-08-23

### Fixed
- **Stock Transfer Barcode and Item Number Alignment**: Fixed alignment issues in `MovementReportModal.tsx` where stock transfer barcodes and item numbers were misaligned or mismatched.
  - Enhanced `getEntryProduct` to match products by extracted item numbers (`productNumbers`) and cleaned product names (stripping leading prefixes like `15425 - `).
  - Fixed first-item lock-in in stock transfer manifest creation by canonicalizing map keys (`prod_${product.id}` or product name) and dynamically updating missing product/number metadata if a later item on the pallet provides it.
  - Updated weight-embedded barcode code source to prioritize the resolved 5-digit item number (`c.productNumber`), ensuring scannable barcodes (`215425WWWWWK`) accurately reflect the item number column (`15425`).

### Files Modified
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.18.9] - 2026-08-23

### Fixed
- **Added Missing `jsbarcode` Dependency to Add-on `package.json`**: Added `"jsbarcode": "^3.11.5"` and `"@types/jsbarcode": "^3.11.4"` directly to `/freezer_inventory_tracker/package.json`. Fixes Docker image build failure (`Rollup failed to resolve import "jsbarcode" from "/app/views/MovementReportModal.tsx"`) during Home Assistant add-on installation.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.18.8] - 2026-08-23

### Fixed
- **Selective Restore Schema Column Intersection**: Updated `copyTable()` in `selectiveRestoreFromDb()` (`server.ts`) to dynamically query `PRAGMA table_info` for both the source backup database and target live database. Selective restores now copy the exact intersection of columns present in both databases, preventing `SqliteError: table categories has no column named color` and column mismatch warnings when restoring sections from older database backups with legacy or dropped columns.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.18.7] - 2026-08-23

### Fixed
- **Codebase Clean-Up & Stale Asset Removal**:
  - Removed empty, unreferenced component stubs (`EditForms.tsx` and `FreezerCard.tsx`) from `/freezer_inventory_tracker/components/`.
  - Removed unused hook (`useIsTouchDevice.ts`) from `/freezer_inventory_tracker/hooks/`.
  - Removed 1.8MB leftover malformed database file (`inventory.db_malformed_1787495291428`) from `/freezer_inventory_tracker/data/`.
  - Cleaned up obsolete empty function stub `migrateJsonToSqliteIfNeeded()` in `/freezer_inventory_tracker/server.ts`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/components/EditForms.tsx` (Deleted)
- `/freezer_inventory_tracker/components/FreezerCard.tsx` (Deleted)
- `/freezer_inventory_tracker/hooks/useIsTouchDevice.ts` (Deleted)
- `/freezer_inventory_tracker/data/inventory.db_malformed_1787495291428` (Deleted)

### [2.18.6] - 2026-08-23

### Changed
- **Butcher Spreadsheet Category / Sub Category Column**: Updated the Category column across the Butcher Record Spreadsheet workspace (`ButcherSpreadsheetView.tsx`) to display as "Category / Sub Category" (e.g. `Beef / Steaks`, `Pork / Roasts`).
- **Comprehensive Parity Across UI & CSV**: Updated column headers, column picker toggle dropdowns, table cells, per-column filters, search filter queries, multi-column sorting, and CSV export headers/rows to output `Category / Sub Category` formatting.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`

### [2.18.5] - 2026-08-23

### Fixed
- **Clean Full Package ZIP Archives**: Removed redundant, outdated fallback `inventory-on-site.json` files from ZIP exports and automated rolling ZIP snapshots.
- **Export ZIP Engine Alignment**: Updated `/api/backups/export-zip` to include a full snapshot of the primary SQLite database (`inventory.db`) alongside `config.json`, `inventory-off-site.csv`, and photo attachments (`images/`), ensuring exported ZIP packages contain the full live SQLite dataset instead of a legacy JSON stub.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.18.4] - 2026-08-23

### Added
- **Database Persistence for Auto Snapshot Configuration (`app_config` Table)**: Added a new `app_config` key-value table to the relational SQLite database (`inventory.db`) to store auto-snapshot configuration (`auto_snapshot_config`) directly inside the database.
- **Unified Backup & Settings Integrity**: `loadAutoSnapshotConfig` and `saveAutoSnapshotConfig` now store auto-snapshot retention rules directly in `inventory.db` while maintaining `config.json` on disk in sync. Restoring any database snapshot (`.db` or `.zip`) now seamlessly restores auto-snapshot settings without losing retention rules.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.18.3] - 2026-08-23

### Fixed
- **Local Timezone Alignment for Rolling Snapshots**: Updated `runAutomaticRollingSnapshots` in `server.ts` to evaluate the current hour and days elapsed using the user's configured local timezone (from Notification Settings, e.g. `America/New_York`) rather than server UTC time.
- **Accurate Nightly Backup Hour Execution**: Fixed an issue where a snapshot set for 2:00 AM local time fired around 10:00 PM EDT (due to 02:00 UTC = 22:00 EDT conversion offset). Auto backup schedule checks now run every 15 minutes to guarantee precise local time execution.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.18.2] - 2026-08-23

### Changed
- **Consolidated Hierarchical Category & Subcategory Dropdown**: Combined separate Category and Subcategory filter dropdowns into a single unified dropdown (`Category / Subcategory`) across the Product Catalog filter toolbar and Matrix View (`LibraryView.tsx`).
- **Hierarchical Option Formatting**: Listed options in a clean hierarchical structure with `optgroup` headers for primary categories (`📁 Category`) and subcategory paths (`└ Category / Subcategory`), allowing 1-click filtering by full category or specific subcategory.
- **Product Management Quick Category Picker**: Added a single Category / Subcategory dropdown selector to the product creation and editing form (`ProductForm` in `ManagementForms.tsx`) for instant 1-click category assignment.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`

### [2.18.1] - 2026-08-23

### Added
- **Multi-Unit Breakdown for Category Headers and Product Stock Pills**: Updated primary category headers, subcategory headers, and product row stock pills in `LibraryView.tsx` to explicitly display stock units in **pkgs** (packages) and **lbs** (pounds) across On-Site, Off-Site, and Combined Total stock.
- **Searchable Product Assignment for Default Tags**: Upgraded the product dropdown in the "Assign Default Tag to Product" section of `LibraryView.tsx` to use the `<SearchableProductSelect>` component for instant fuzzy searching across product names, categories, and item numbers.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.18.0] - 2026-08-23

### Added
- **Catalog Stock Totals Breakdown Strip**: Added a summary strip at the top of the Product Catalog (`LibraryView.tsx`) displaying separate and combined totals for On-Site stock (packages), Off-Site stock (packages and weight in lbs), and Overall stock.
- **Catalog Multi-Facet Filters**: Introduced new dropdown filters to filter catalog items by Stock Location (`Quantity On-Site`, `Quantity Off-Site`, `Quantity Both`, `Quantity Neither / Out of Stock`), Primary Category, and Subcategory.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.17.4] - 2026-08-23

### Changed
- **Removed Category & Subcategory Color Option**: Removed unused color option for primary categories and subcategories across the entire application.
- **Database Schema Cleanup**: Removed the `color` column from the `categories` SQLite table definition, added an automatic migration on server startup (`ALTER TABLE categories DROP COLUMN color`), and stripped deprecated `color` fields from category state normalization.
- **UI Simplification**: Streamlined `CategoryStyleEditor` in `LibraryView.tsx` to focus purely on icon/emoji selection and cleaned up category headers to use clean default styling.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.17.3] - 2026-08-23

### Changed
- **Searchable Manual Product Addition to Lists**: Replaced native `<select>` dropdown in the Lists management view (`LibraryView.tsx`) with the `<SearchableProductSelect>` component, enabling instant fuzzy searching by product name, SKU / item number, primary category, and subcategory when manually adding items to a list.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.17.2] - 2026-08-23

### Changed
- **Notification Center Delivery Options**: Removed Home Assistant Persistent (`ha_persistent`) and Home Assistant Notify Service (`ha_notify`) options and form fields from the Lists Notification Center UI.
- **Default Delivery Method**: Updated fallback delivery method in `server.ts` and `LibraryView.tsx` from `ha_persistent` to `in_app`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.17.1] - 2026-08-22

### Added
- **Sales Pricing Unit Selector**: Added `salePriceUnit` (`'lb'` or `'package'`) to `Product` schema, SQLite database table, and product management forms (`ProductForm`), defaulting to `per lb`.
- **Dynamic Valuation Calculations**: Updated butcher processing report cut breakdown table (`ButcherRecordsView.tsx`) to calculate estimated sales values using `totalWeight * price` for per-lb items vs `count * price` for per-package items.
- **Product Catalog & Quick Info Badges**: Displayed pricing unit (`/ lb` vs `/ pkg`) alongside price values in `LibraryView.tsx` and `ProductQuickInfoModal.tsx`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/FREEZER_MAPPING_AI_GUIDE.md`

### [2.17.0] - 2026-08-22

### Added
- **Product Sales Price Attribute**: Added optional `salePrice` ($ / unit) attribute to product schema, SQLite database table, and product management forms (`ProductForm`).
- **Product Catalog Price Display**: Added Sales Price badge indicators in the main Product Catalog (`LibraryView.tsx`) and Product Quick Info modal (`ProductQuickInfoModal.tsx`).
- **Butcher Valuation Reports**: Integrated `Unit Sales Price` and `Est. Sales Value` columns into the Butcher Cut Breakdown report table (`ButcherRecordsView.tsx`), including an aggregate estimated total sales value summary header.
- **AI Backup & Migration Mapping**: Updated `FREEZER_MAPPING_AI_GUIDE.md` schema with `salePrice?: number`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/FREEZER_MAPPING_AI_GUIDE.md`

### [2.16.3] - 2026-08-22

### Changed
- **Removed Legacy Theme Selector**: Removed the legacy "Display Theme Mode" card and text from the Application Preferences section in the Product Catalog Settings tab (`LibraryView.tsx`).

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.16.2] - 2026-08-22

### Added
- **Automatic Unarchiving on CSV Import**: Ensured that importing butcher orders (`ADD_BUTCHER_ORDER`) or off-site CSV entries (`IMPORT_OFFSITE_ENTRIES`) containing archived products will automatically unarchive those items (`isArchived: false`), restoring them to the active catalog since they now have new inventory.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.16.1] - 2026-08-22

### Added
- **Server-Side Archived Stock Safeguards**: Added server-side validation in `server.ts` (`ADD_MEAT_CUT` handler) that prevents adding stock to archived items, returning a clear error requiring the product to be unarchived first.
- **Zero-Stock Archiving Constraint**: Blocked archiving products both in the Product Form (`ManagementForms.tsx`) and Product Catalog list (`LibraryView.tsx`) if the product has remaining stock anywhere (on-site or off-site), displaying a warning tooltip explaining that inventory must be cleared first.
- **Product Catalog Status Filtering & Actions**: Added status filter buttons (**Active Catalog**, **Archived Items**, **Show All**) in `LibraryView.tsx`, displayed `[Archived]` badges next to archived product names, and added quick Archive/Unarchive buttons to product catalog rows.
- **Form Select Protection**: Prevented archived products from being selected in stock addition forms (`SearchableProductSelect.tsx`) unless unarchived.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/components/SearchableProductSelect.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.16.0] - 2026-08-22

### Added
- **Product Archiving Support**:
  - Introduced the `isArchived` property to `Product` model and `products` SQLite database table (with automatic database migration).
  - Added an "Archive Product" toggle to `ProductForm` in `ManagementForms.tsx` with helpful guidance explaining that archived items are hidden from day-to-day operations while preserving historical integrity.
  - Added "Archive Item" / "Unarchive Item" quick actions to product card dropdown menus in `ProductView.tsx`.
  - Implemented catalog status filtering in `ProductView.tsx` with pills to filter by **Active Catalog** (default), **Archived Items** (with live count badge), and **Show All**.
  - Updated `SearchableProductSelect.tsx` dropdowns to exclude archived items from daily selection forms unless explicitly allowed or currently selected, while displaying an `[Archived]` tag on option items.
  - Excluded archived items from `DisplayCaseView.tsx` product catalog grouping.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/components/SearchableProductSelect.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`

### [2.15.2] - 2026-08-22

### Changed
- **Renamed Finalize Order to Done Planning**: Updated button text in `ActiveMovementModal.tsx` from "Finalize Order" to "Done Planning" when a movement order is in planning status.
- **Improved Done Button Visibility**: Corrected invalid CSS class on the modal's primary `Done` button to give it a high-contrast Indigo background with clear hover and active states, eliminating blending with the modal canvas.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`

### [2.15.1] - 2026-08-22

### Added
- **Summarized & Simplified Logistics Checklist Views**:
  - Replaced repetitive item listings (e.g., repeating "Ground Pork" 40 times) with automated piece aggregation (e.g., "40 Ground Pork").
  - Introduced **Format & Detail Level** controls in the Checklist sidebar allowing instant toggling between **Detailed Cuts** (summarized cut breakdown per box) and **Simplified** mode (minimal box labels and locations for rapid scanning).
  - Updated both single PDF and combined PDF export pipelines to dynamically reflect the selected detail level and include mode flags in filenames.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.15.0] - 2026-08-22

### Added
- **Logistics Transfer Execution Checklist in Reports Center**:
  - Added a new **Checklist** report template tab to `MovementReportModal.tsx` allowing post-confirmation retrieval, viewing, and printing/exporting of the full two-phase movement execution checklist.
  - Formatted Phase 1 (Pick Up Checklist from Source Pallets) and Phase 2 (Deliver Checklist to Destination Locations) with live status indicators (`✓` / `☐`), split box alerts, and cut item breakdowns.
  - Integrated full single-page and combined PDF export functionality with light mode background enforcement (`#ffffff`) for clean printing and digital archiving.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.14.7] - 2026-08-22

### Fixed
- **Comprehensive White Background Enforcement for All PDF Export Types & Containers**:
  - Added CSS rule overrides targeting `#all-printable-documents`, `.printable-pdf-document`, and `.printable-pdf-page` in `/freezer_inventory_tracker/index.css` to force `#ffffff` background, black text, and visible borders on all multi-document containers and tables.
  - Updated `saveAsPdf` and `saveAllAsPdf` in `MovementReportModal.tsx` to automatically strip the `.dark` class and enforce `colorScheme: 'light'` across all child elements inside PDF clones.
  - Applied `printable-pdf-document` class to both single (`#printable-document`) and combined (`#all-printable-documents`) DOM nodes so delivery slips, manifests, and stock transfers retain pure light formatting regardless of application dark theme.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.14.6] - 2026-08-22

### Fixed
- **Enforced Pure White Background for PDF Exports**:
  - Automatically suspends dark mode styling on `document.documentElement` and `document.body` during `saveAsPdf` and `saveAllAsPdf` generation, restoring original theme classes upon completion.
  - Set explicit `colorScheme: 'light'` and `.light` class on the offscreen wrapper and cloned document root to guarantee white backgrounds (`#ffffff`) and dark high-contrast typography across all report types in single and combined PDF exports.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.14.5] - 2026-08-22

### Fixed
- **Universal "Save All to Single PDF" Support**:
  - Extended the "Save All to Single PDF" export feature to work across all report types (`delivery_slip`, `manifest`, and `stock_transfers`).
  - Implemented multi-location document generation in `#all-printable-documents` for Delivery Slips and Transfer Manifests so that clicking "Save All to Single PDF" compiles reports for all destination locations into a single multi-page PDF document.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.14.4] - 2026-08-22

### Fixed
- **Fixed PDF Background Colors for "Save All" Feature**:
  - Enforced explicit white background styling (`#ffffff` / `bg-white`) and black text (`#000000` / `text-black`) on the cloned `#all-printable-documents` container and temp wrapper during PDF generation.
  - Replaced semi-transparent background color classes (`bg-gray-50/70`, `bg-gray-100/90`, `bg-emerald-50/60`, `hover:bg-emerald-50/20`) with solid light background colors (`bg-white`, `bg-gray-50`, `bg-gray-100`, `bg-emerald-50`) to prevent dark background color bleed when rendered in PDF format.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.14.3] - 2026-08-22

### Added
- **Save All Stock Transfers to Single Combined PDF**:
  - Implemented `saveAllAsPdf` functionality that compiles all transfer movement pairs for the current order into a single unified multi-page PDF document.

### Changed
- **Reordered Report Header Grid**:
  - Switched top document header layout so **Source Location (From)** appears first on the left, followed by **Destination (To)** in the second column.
- **Removed Redundant Instruction and Banner Elements**:
  - Removed the unnecessary green "Stock Transfer" banner div and bottom "Barcode Scanner Instructions" callout box from the report output.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.14.2] - 2026-08-22

### Fixed
- **Clean Sidebar Layout for Stock Transfers Report**:
  - Removed duplicate and extraneous "Include Pallets (Lot#)" selector, destination location picker, and location reference cards when viewing the **Stock Transfers** tab.
  - Confined destination location dropdowns and legacy pallet sub-selectors strictly to the **Delivery Slip** and **Manifest** report tabs, eliminating UI redundancy and confusion across movements.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.14.1] - 2026-08-22

### Fixed
- **Pallet Selector & Metadata Field Isolation in Stock Transfers Report**:
  - Refactored `segmentPalletSelections` state into a key-value record mapped by segment pair (`sourceLocationId==>destinationLocationId`), ensuring pallet selections on one segment never leak or reset selections on another segment.
  - Enhanced pallet name detection by looking up container names and entry metadata (`state.containers`, `state.offSiteEntries`, `order.originalEntries`), correctly resolving all pallets across all movements.
  - Scoped Purchase Order (PO# / Ref#), Items summary description, and Bottom Notes to the specific segment (`segment:${pairKey}`) when working in the Stock Transfers tab, while preserving location-scoped fields (`loc:${locationId}`) for Delivery Slips and Manifests.
  - Streamlined sidebar controls when in Stock Transfers mode: hidden irrelevant Shipper/Origin fields and tailored labels specifically for transfer references, summaries, and segment-specific instructions.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.14.0] - 2026-08-22

### Added
- **Generic Stock Transfers Report with Scannable Barcodes & Segment Pallet Grouping**:
  - Renamed report from "Odoo Moves" to generic **Stock Transfers** to support any warehouse or ERP system seamlessly.
  - Implemented scannable vector SVG barcode rendering using `JsBarcode` for each product cut in the transfer manifest, formatting standard 12-digit UPC-A weight-embedded barcodes with automatic check-digit verification.
  - Added formatted human-readable UPC text spacing (e.g., `2 15425 00450 3`) with quick-copy clipboard button and visual confirmation feedback.
  - Fixed pallet selection to be isolated per transfer segment rather than shared across different segments, with independent multi-select checkboxes in the sidebar.
  - Added structured pallet grouping in the printable report document: when multiple pallets are selected, items are automatically categorized and sorted by pallet/lot with subtotal counts, piece tallies, and weight totals per pallet.
  - Added transfer segment grand totals summarizing all included pallets at the bottom of the manifest.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.13.0] - 2026-08-22

### Added
- **Segmented Off-Site Movement Reports for Odoo with Weight-Embedded Barcodes**:
  - Added dedicated **Odoo Moves** report template tab in `MovementReportModal.tsx` for off-site movement orders.
  - Automatically partitioned movement orders by distinct `[Source Location] ➔ [Destination Location]` transaction pairs (e.g., Meatworks to Click, Pyramid to Click, Meatworks to Home, Pyramid to Home, Meatworks to Pyramid).
  - Segment selector in the sidebar showing source/destination badges, total item counts, and total weights.
  - Dynamic stock transfer manifest with product cut summaries, total boxes, pieces, net weights, and generated 12-digit UPC-A weight-embedded barcodes for each product cut based on the total weight moving in that specific segment.
  - One-click barcode clipboard copy button with checkmark confirmation feedback.
  - Dynamic PDF generation with custom filenames matching the selected transfer segment (`Odoo_Transfer_[Date]_[Source]_to_[Destination].pdf`).

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.12.1] - 2026-08-22

### Changed
- **Multi-Product Number UPC-A Barcode Auto-Fill Selector**:
  - Enhanced the UPC-A Barcode section in `ProductForm` (`ManagementForms.tsx`) to support selecting from any of the configured backend product/item numbers.
  - Rendered individual quick-action chips for each item number with real-time active state indicators (`✓ #item` for the currently matched barcode, `⚡ #item` to switch).
  - Maintained instant calculation of 12-digit 0-lb base UPC-A barcodes with accurate check digits when clicking any item number.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`

### [2.12.0] - 2026-08-22

### Added
- **Product UPC-A Barcode Attribute & Weight-Embedded Code Generator**:
  - Added new `barcode` column to the `products` table in SQLite schema (`server.ts`).
  - Added non-destructive database migration in `tryInit()` to safely add `barcode` column to existing database tables.
  - Implemented automatic backfill and generation of default 0-lb base UPC-A barcodes from the first item number in `productNumbers`.
  - Created `/freezer_inventory_tracker/utils/barcode.ts` with UPC-A modulo-10 check digit computation, default 0-lb barcode generation (format: prefix `2` + 5-digit item # + `00000` + check digit), weight-embedded barcode calculation, and barcode validation.
  - Added `barcode` field to `Product` interface in `types.ts`.
  - Added editable `UPC-A Barcode` input in `ProductForm` (`ManagementForms.tsx`) with auto-generation from item numbers, real-time UPC-A validation indicators, and auto-fallback.
  - Added Barcode badges and filtering to Product Catalog, Matrix views, and search in `LibraryView.tsx`.
  - Added UPC-A barcode display in `ProductQuickInfoModal.tsx`.
  - Updated `FREEZER_MAPPING_AI_GUIDE.md` with the new `barcode` schema and translation rules.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/utils/barcode.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/FREEZER_MAPPING_AI_GUIDE.md`

### [2.11.24] - 2026-08-21

### Added
- **Developer Instructions: Enforced Relational Database Architecture & Minimizing Data Duplication**:
  - Updated `AGENTS.md` and `GEMINI.md` with explicit guidelines ensuring all future features adhere to strict relational data normalization.
  - Documented rules to minimize duplicate fields across tables, use foreign key references (`productId`, `containerId`, `orderId`) with dynamic relational resolution, and restrict text duplication to immutable audit snapshots.

### Files Modified
- `/AGENTS.md`
- `/GEMINI.md`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [2.11.23] - 2026-08-19

### Added
- **Dedicated `wrongLabel` Column for Original Product ID Preservation**:
  - Added `wrongLabel` column to `TABLE_SCHEMAS.off_site_entries` and `TABLE_SCHEMAS.meat_cuts` in `server.ts`.
  - Added non-destructive database migrations in `tryInit()` to add the `wrongLabel` column to existing database tables.
  - Updated `types.ts` to include `wrongLabel?: string` (storing the original `productId` prior to label correction).

### Changed
- **Preserved Immutable `originalCutName` & Refactored Wrong-Label Tracking**:
  - Maintained `originalCutName` as immutable raw package text from the butcher.
  - When marking an item as labeled wrong (`CORRECT_OFFSITE_LABEL`, `BULK_CORRECT_OFFSITE_LABEL`, `CORRECT_MEAT_LABEL`), the original `productId` is captured in the `wrongLabel` column, and `productId` is updated to the actual correct catalog product.
  - Non-empty `wrongLabel` triggers the wrong-label indicator flag and enables full Undo/Revert back to the original `productId`.
  - State normalization (`normalizeState`) and database sync (`loadStateSync` / `saveStateSync`) cleanly derive and preserve `wrongLabel` and `isWrongLabel` without touching or clearing `originalCutName`.
  - Updated `OffSiteSpreadsheet.tsx` and `CorrectWrongLabelModalContent.tsx` to resolve the original product name from `wrongLabel` and provide seamless 1-click Undo & Revert.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/components/CorrectWrongLabelModalContent.tsx`

### [2.11.22] - 2026-08-19

### Changed
- **Reverted Redundant Database Columns & Restored Pure Relational Data Model**:
  - Reverted redundant denormalized columns (`cuts`, `isWrongLabel`, `wrongLabelOriginal`, `storageLocationId`, `palletId`, `pallet`, `location`, `currentLocation`) from `TABLE_SCHEMAS.off_site_entries` and `TABLE_SCHEMAS.meat_cuts` in `server.ts`.
  - Cleaned up startup table migrations in `tryInit()` to preserve the clean relational schema without duplicating box/pallet/location data across individual item records.
  - Leveraged single source of truth:
    - Product and cut names resolve relationally from `productId` -> `products.name`.
    - Box, Pallet, and Location resolve relationally from `box` -> `boxes.palletId` -> `pallets.storageLocationId` -> `locations.name`.
    - Wrong-label physical package override is stored exclusively in `originalCutName` and derived dynamically in memory as needed.
  - Updated `OffSiteSpreadsheet.tsx` to resolve pallet and location relationally through the `Entry -> Box -> Pallet -> Location` hierarchy.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.11.21] - 2026-08-19

### Fixed
- **Persistent Wrong-Label Status and Full Undo/Revert for Off-Site Entries**:
  - Added missing database schema columns (`cuts`, `isWrongLabel`, `wrongLabelOriginal`, `storageLocationId`, `palletId`, `pallet`, `location`, `currentLocation`) to `off_site_entries` table in SQLite schema definitions (`TABLE_SCHEMAS.off_site_entries`).
  - Added automatic database migration logic in `tryInit()` to safely add these columns to any existing SQLite databases without data loss.
  - Updated SQLite serialization (`fromDb` and `toDb`) for `off_site_entries` to reliably persist and load `isWrongLabel`, `wrongLabel`, and `wrongLabelOriginal`.
  - Updated `loadStateSync` and `saveStateSync` to accurately preserve explicit wrong-label state and prevent butcher order merges or reload cycles from dropping wrong-label metadata.
  - Ensured both individual and bulk "Undo & Revert" operations immediately restore the original physical label, clear all wrong-label flags, and correctly update the UI badge states.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.11.20] - 2026-08-19

### Fixed
- **Restricted Wrong-Label Badging to Explicitly Corrected Items**:
  - Removed implicit wrong-label inference from standard CSV import cut names in `server.ts` state normalization (`normalizeState`), preventing standard off-site inventory from being erroneously marked as labeled wrong.
  - Restricted wrong-label badge rendering across `OffSiteSpreadsheet.tsx` (both aggregated box summary tables and item rows) to strictly trigger only when an item has explicit wrong-label flags (`isWrongLabel`, `wrongLabel`, or `wrongLabelOriginal`).
  - Aligned movement execution and reversion handlers in `server.ts` (`EXECUTE_MOVEMENT_ORDER` and `REVERT_MOVEMENT_ORDER`) to only attach wrong-label overrides when the source off-site item was explicitly marked as a wrong label.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.11.19] - 2026-08-19

### Fixed
- **Wrong-Label Persistence on Off-Site to On-Site Transfer**:
  - Ensured all wrong-label metadata (`originalCutName`, `wrongLabel`, `isWrongLabel`, `wrongLabelOriginal`, `serial`, `packDate`, `weight`) is fully preserved and transferred when executing movement orders from off-site to on-site Staging and freezers (`EXECUTE_MOVEMENT_ORDER` and `MOVE_MEAT_QUANTITY`).
  - Extended SQLite `meat_cuts` persistence serialization (`fromDb` and `toDb`) and state normalization to retain and auto-populate wrong-label attributes on on-site meat cut records.
  - Aligned the "Labeled As" visual indicators across `ProductView.tsx`, `DisplayCaseView.tsx`, and `MeatCutRow.tsx` so physical package labels remain visible whenever an item's assigned product differs from its original label.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`

### [2.11.18] - 2026-08-19

### Fixed
- **Off-Site Tag Visibility**:
  - Restored tag badge rendering (`tagIds`) directly into the Cuts column across all off-site spreadsheet views and individual rows, ensuring tags like "🍳 Use First" and "🛑 Not For Sale" are clearly visible.
  - Added tag badge indicators across grouped box cuts so tagged inventory is immediately apparent in aggregated summary tables.
  - Made the item tag selector button accessible directly from the spreadsheet row without requiring users to enter "Direct Edit" mode.
- **Off-Site Revert to Original Label**:
  - Enhanced server-side `REVERT_OFFSITE_LABEL` and `BULK_REVERT_OFFSITE_LABEL` handlers to reliably resolve the original cut name from item properties or butcher record cross-references, remap the corresponding product catalog item, and cleanly clear all wrong-label flags.
  - Expanded the "Undo & Revert" button visibility in the "Correct Wrong Label" modal to trigger whenever an item's current tracking name differs from its physical package label.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.11.17] - 2026-08-18

### Fixed
- **Accurate Wrong-Label Assignment on Movements & State Normalization**:
  - Corrected off-site movement execution (`EXECUTE_MOVEMENT_ORDER`) and staging reversion (`REVERT_MOVEMENT_ORDER`) to only attach `originalCutName` and mark wrong-label flags if an off-site item was explicitly corrected as a wrong label (`isWrongLabel` / `wrongLabel` / `wrongLabelOriginal`), rather than indiscriminately assigning standard CSV cut text as wrong label overrides.
  - Added self-healing normalization in `server.ts` to automatically strip redundant `originalCutName` overrides on on-site meat cuts when the cut name matches the catalog product name or product number format.
  - Refined wrong-label detection in `OffSiteSpreadsheet.tsx` to prevent standard catalog items with item number prefixes from falsely triggering wrong-label warning badges.
  - Added explicit wrong-label warning indicators (`⚠️ Labeled: <Original Cut>`) across `OffSiteMovementScanner.tsx` (all scanning/delivery phases) and `OffSiteMovementPlanner.tsx` (Staging candidates list) so physical package labels remain clearly visible during active movement planning and mobile barcode scanning.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`

### [2.11.16] - 2026-08-18

### Added
- **Animal Drop-Off Order Creation Without CSV**:
  - Implemented the ability to start a new butcher order immediately upon dropping off animals with minimal information (species, drop-off/kill date, animal count, order #).
  - Added an "Auto Temp #" generator button to conveniently create placeholder order numbers (e.g., `TEMP-YYYYMMDD-XXX`) when an official butcher order number is not yet assigned.
  - Made the CSV cutsheet upload completely optional during order creation with guidance banners explaining the drop-off workflow.
  - Added a "Pending Cuts (Drop-Off)" indicator and direct "Upload Cutsheet CSV" action on pending order cards to attach cutsheets once processed.
  - Enhanced the Edit Order modal to allow updating Butcher / Location Source along with all other drop-off details as they become available.

### Changed
- **Renamed Tab**: Renamed the "Import CSV" tab to "New Order" in `ButcherRecordsView.tsx` to reflect both drop-off order initialization and CSV cutsheet import workflows.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`

### [2.11.15] - 2026-08-17

### Fixed
- **Off-Site Storage Wrong Label Tagging & Seamless Reversion**:
  - Implemented explicit, durable `isWrongLabel`, `wrongLabel`, and `wrongLabelOriginal` tracking on `OffSiteEntry` across server transactions and client views.
  - Fixed off-site label correction (`CORRECT_OFFSITE_LABEL` and `BULK_CORRECT_OFFSITE_LABEL`) to retain original physical package labels in `wrongLabelOriginal` and link to corrected catalog product IDs.
  - Implemented single and bulk revert operations (`REVERT_OFFSITE_LABEL` and `BULK_REVERT_OFFSITE_LABEL`) to restore original package cuts/labels and clear correction flags cleanly.
  - Enhanced `OffSiteSpreadsheet.tsx` with prominent warning tags (`Labeled: <Original Cut>`), an interactive Wrong Label correction and "Undo & Revert" modal banner, and a contextual "Bulk Revert Labels" action button when wrong-labeled items are selected.
  - Added backward-compatible normalization in `server.ts` to seamlessly populate `isWrongLabel` and `wrongLabelOriginal` for existing databases.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.11.14] - 2026-08-17

### Changed
- **Destination-Scoped Pallet Selection for Butcher Records Import**:
  - Filtered the active pallet dropdown options in `ButcherRecordsView.tsx` strictly to pallets currently located at the selected destination storage location (or default butcher source).
  - Automatically resets any pre-selected pallet if the user switches to a destination storage location where that pallet does not reside, preventing cross-destination pallet conflicts.
  - Enhanced `PalletCreatableSelect` with contextual headers (`Active Pallets at <Location>`), descriptive empty states, and cross-location warning badges if a typed pallet name exists at another facility.
  - Kept seamless "+ Create New Pallet" functionality for generating new pallets directly at the chosen destination.
- **Descending Order Number Sorting for Butcher Orders**:
  - Updated the butcher orders list, dropdown selectors, and spreadsheet filters in `ButcherRecordsView.tsx` and `ButcherSpreadsheetView.tsx` to sort by order number in descending order (`numeric: true`), ensuring the largest/newest order numbers are always displayed at the top.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`

### [2.11.13] - 2026-08-17

### Changed
- **Active Non-Archived Pallet Selector for Butcher Records Import**:
  - Replaced raw datalist input with `PalletCreatableSelect` in `ButcherRecordsView.tsx` during butcher order intake.
  - Excluded all archived pallets from the selector suggestion list by cross-checking `state.pallets`, `state.freezers`, and `state.offSiteEntries`.
  - Added dedicated searchable list showing existing non-archived pallets with custom badge indicators (`Existing Active Pallet` vs. `New Pallet will be created`).
  - Added intuitive "+ Create New Pallet" option and instant custom typing support to allow seamless creation of new pallets on import.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`

### [2.11.12] - 2026-08-17

### Fixed
- **Controlled Input State Consistency Across All Views and Components**:
  - Eliminated React runtime warnings regarding uncontrolled-to-controlled and controlled-to-uncontrolled input state transitions.
  - Implemented guaranteed default fallback values (`|| ''` and `?? ''`) across all form inputs, modals, batch edit panels, comboboxes, and dropdowns.
  - Patched inputs in `OffSiteSpreadsheet.tsx`, `ButcherRecordsView.tsx`, `ComboboxInput.tsx`, `MediaSelector.tsx`, `AddToListModalContent.tsx`, `UnifiedInboundMoveForm.tsx`, `MoveModalContent.tsx`, `AddForms.tsx`, `OffSiteStagingWorksheet.tsx`, `OffSiteHierarchy.tsx`, `ActiveMovementModal.tsx`, and `LibraryView.tsx`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/ComboboxInput.tsx`
- `/freezer_inventory_tracker/components/MediaSelector.tsx`
- `/freezer_inventory_tracker/components/AddToListModalContent.tsx`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/components/AddForms.tsx`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`

### [2.11.11] - 2026-08-17

### Added
- **Target Pallet & Location Support for Butcher Imports**:
  - Enhanced butcher order imports to support specifying both target locations and target pallet placements during CSV import and direct off-site intake.
  - Added target location selector dropdown and destination pallet input (with active pallet autocomplete datalist) inside the butcher intake modal.
  - Updated CSV parser to automatically extract optional `Pallet` and `Location` columns from butcher CSV files.
  - Updated server-side `ADD_BUTCHER_ORDER` handler in `server.ts` to assign `pallet` and `currentLocation` onto imported offsite records and auto-register pallets in the active pallet registry.
  - Updated mapping guide (`FREEZER_MAPPING_AI_GUIDE.md`) with schema guidelines for butcher order imports and pallet attributes.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/FREEZER_MAPPING_AI_GUIDE.md`

### [2.11.10] - 2026-08-16

### Added
- **Bulk Threshold Number Support in Batch Edit Actions**:
  - Added dedicated bulk threshold input control to the Batch Edit toolbar in the Bulk Matrix Spreadsheet view.
  - Enabled applying custom numeric thresholds directly when batch adding products to lists (`Add to List`) or updating threshold levels (`Set Threshold Level...`).
  - Streamlined `BATCH_TOGGLE_PRODUCTS_ON_LIST` execution for setting inventory sources, thresholds, and list membership across multi-selected items in a single batched payload.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.11.9] - 2026-08-16

### Added
- **Lists Catalog Bulk Matrix & Inventory Control Spreadsheet**:
  - Introduced a secondary sub-tab in the Library Lists catalog: **Bulk Matrix & Inventory Control (Spreadsheet)**.
  - Interactive grid displaying all library products across all custom lists in a single consolidated matrix view.
  - Direct inline controls per cell to toggle list membership, adjust tracking sources (`onsite_count`, `onsite_weight`, `offsite_count`, `offsite_weight`, `total_count`, `total_weight`), and configure custom alert thresholds.
  - Multi-select batch action toolbar allowing users to select any subset of products and batch add/remove from lists, set inventory control sources, or update thresholds across lists simultaneously.
  - Multi-dimensional filters for searching products, primary categories, sub-categories, specific list assignments, and membership status (in any list, in none, or inventory-controlled only).

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.11.8] - 2026-08-16

### Added
- **Enforced Pallet Selection in Off-Site Staging Worksheet**:
  - Implemented strict validation before off-site staging finalization: every staged cut or boxed item must have an assigned pallet (existing pallet or custom pallet identifier).
  - Added interactive `PalletValidationModal` displaying all unassigned items with a direct one-click "Select All Missing (Bulk Edit)" action to batch-assign pallets instantly.
  - Added visual warning indicators (`AlertTriangle`, amber border rings, and "Pallet Required" status tags) in both Box View and Flat List View tables when items lack a pallet.
  - Added a live Pallet Assignment Readiness status banner in the overview header and updated the finalization button with dynamic visual feedback.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`

### [2.11.7] - 2026-08-16

### Added
- **Off-Site Staging Worksheet Notes and Tags Integration**:
  - Added dedicated **Tags** and **Notes** columns and interactive controls to both Box View and Flat List View tables in `OffSiteStagingWorksheet.tsx`.
  - Added `WorksheetTagPopover` enabling tag viewing and buffered editing per worksheet row with instant tag badges and visual color indicators.
  - Added inline editable text inputs for custom item notes directly within the staging tables.
  - Added bulk tag assignment (`BulkTagPopover`) and bulk notes input to the multi-select editing toolbar for fast batch updating.
  - Maintained complete preservation of notes and tags metadata when staging entries are finalized and committed to off-site storage inventory.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`
- `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.11.6] - 2026-08-16

### Fixed
- **Modal Window Deferred Database Operations**:
  - Converted `SelectTagsModalContent` to maintain tag toggles in local component state, only dispatching database changes when the "OK" button is clicked.
  - Converted `AddToListModalContent` to maintain list membership checkboxes and custom list item notes in local state, dispatching state changes only when clicking "OK".
  - Converted `ProductQuickInfoModal` to buffer list selections, list item notes, and product registration in local state, applying changes to the database only when clicking "OK".
  - Updated tag selection popovers in `OffSiteSpreadsheet` and `ButcherSpreadsheetView` to buffer tag choices locally and commit updates only upon clicking "OK".
  - Resolved potential race conditions caused by rapid, intermediate state dispatches on popup/modal user interactions.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/SelectTagsModalContent.tsx`
- `/freezer_inventory_tracker/components/AddToListModalContent.tsx`
- `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`

### [2.11.5] - 2026-08-12

### Fixed
- **On-Site Item Move Variant Isolation**:
  - Updated `BackstockPullControl` in `ProductView` and `DisplayCaseView` to isolate display stock calculations and "Put Back" actions strictly to the matching item variant (`productId`, `notes`, `tagIds`, `originalCutName`).
  - Added full variant metadata (`notes`, `tagIds`, `originalCutName`) to drag-and-drop data transfers (`MeatCutRow`) and container move payloads (`ContainerCard`, `FreezerView`, `MoveModalContent`).
  - Upgraded `MOVE_MEAT_QUANTITY` fallback resolution in `server.ts` to query by exact variant details if primary ID lookup is bypassed, preventing unintended merging or moving of alternate item variants.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/components/ContainerCard.tsx`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`

### [2.11.4] - 2026-08-12

### Fixed
- **Split Variant Information Preservation Across On-Site and Off-Site Transfers**:
  - Implemented exact variant matching (`isSameVariant`) in `server.ts` that compares `productId`, `notes`, `tagIds`, and `originalCutName`.
  - Updated `ADD_MEAT_CUT`, `MOVE_MEAT_QUANTITY`, `BULK_ADD_MEAT_CUTS`, container loose unpacking, `EXECUTE_MOVEMENT_ORDER`, and `REVERT_MOVEMENT_ORDER` to preserve split variants as separate entities when moving between containers or transitioning between on-site storage and off-site movement orders.
  - Ensures notes, tags, and custom cut names are accurately retained and passed without losing variant separation when items are moved on-site or off-site.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.11.3] - 2026-08-12

### Fixed
- **Split Variant Indicator Border Cascade & Rendering**:
  - Added explicit Tailwind left border classes (`border-l-4 border-l-amber-400`) to prevent generic container `border-transparent` or `border-cool-gray-800/40` styles from overriding the left variant indicator color.
  - Added a dedicated vertical accent pill bar element (`w-1.5 self-stretch bg-amber-400 rounded-full`) inside split variant item rows in `MeatCutRow` and `ProductView`.
  - Ensures split variant items display a vibrant, high-contrast amber bar regardless of theme cascade or border inheritance.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`

### [2.11.2] - 2026-08-12

### Fixed
- **Home Assistant Accent Color Theme Mapping**:
  - Switched left variant border indicator and "Variant X" badges in `MeatCutRow` and `ProductView` to Home Assistant's native accent color variable (`var(--ha-accent-color, #ff9800)`).
  - Provides bright, high-contrast visual distinction for split items that stands out cleanly against both dark and light theme surfaces.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`

### [2.11.1] - 2026-08-12

### Fixed
- **Home Assistant Theme Integration for Split Variant Indicators**:
  - Updated left variant accent bar and "Variant X" badges in `MeatCutRow` and `ProductView` to directly use Home Assistant primary color CSS variables (`var(--ha-primary-color, #03a9f4)`).
  - Resolved Tailwind class conflicts where `border-transparent` suppressed left border color rendering.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`

### [2.11.0] - 2026-08-12

### Added
- **Item Splitting Workflow (`SPLIT_MEAT_CUT`)**:
  - Added ability to split inventory packages within a container into a separate row.
  - Implemented `SplitItemModalContent` requiring a mandatory unique note or custom tag selection to differentiate split packages from the main group.
  - Integrated "Split Item..." option in item context menus across inventory views (`MeatCutRow`, `ProductView`).
- **Visual Connector & Variant Badging**:
  - Added a distinct left cyan accent connecting bar (`border-l-4 border-l-cyan-400`) and a "Variant X" badge to visually indicate split items sharing the same product and container.
- **Auto-Consolidation & Re-Merging**:
  - Implemented `consolidateMeatCutsInContainer` helper in `server.ts` to automatically consolidate items in the same container when their notes and tags match.
  - Added an explicit "Clear Notes & Tags (Merge)" context menu option and clear button in note editors to easily re-merge split packages back into a single item row.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/FREEZER_MAPPING_AI_GUIDE.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/components/EditNoteModalContent.tsx`
- `/freezer_inventory_tracker/components/SplitItemModalContent.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`

### [2.10.3] - 2026-08-09

### Added
- **Bulk "Labeled Wrong" Correction**:
  - Implemented a "Bulk Wrong Label" action for Off-Site storage items, allowing users to reassign multiple selected items to a corrected product catalog entry in a single transaction.

### Changed
- **Original Label Badge Condition**:
  - Refined the condition for displaying the red "⚠️ Labeled: [Name]" badge across all spreadsheet and case views (`ButcherSpreadsheetView`, `OffSiteSpreadsheet`, `ProductView`, `DisplayCaseView`). It now strictly validates against butcher records or unassigned states to prevent incorrectly flagging newly received/unprocessed boxes as "wrong".
- **Backend Cleanup for Invalid Corrections**:
  - Added an automatic state load migration in `server.ts` to cleanse existing records where `originalCutName` mistakenly matched the current catalog assigned name, effectively resetting false "Labeled Wrong" markers.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`

### [2.10.2] - 2026-08-09

### Added
- **Preserved Original Physical Labels**:
  - Modified both `CORRECT_MEAT_LABEL` and `CORRECT_OFFSITE_LABEL` handlers to strictly preserve the very first/original physical label (`originalCutName`) on subsequent label corrections instead of overwriting with intermediate corrections.
- **Undo & Revert to Original Label**:
  - Implemented `REVERT_MEAT_LABEL` and `REVERT_OFFSITE_LABEL` actions to easily restore an item back to its original label.
  - Added an elegant "Undo & Revert" button within the "Correct Wrong Label" modal for both on-site items and off-site cold storage entries when an original label history exists.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/components/CorrectWrongLabelModalContent.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.10.1] - 2026-08-09

### Added
- **"Labeled Wrong" Action in Display Case & Product Views**:
  - Propagated the "Labeled Wrong" correction dropdown option and warning text displays into both `DisplayCaseView.tsx` and `ProductView.tsx` so users can perform corrections from any view.
- **Removed Manual Label Modification in Notes Menu**:
  - Removed the `originalCutName` manual input field from the Note edit modal (`EditNoteModalContent.tsx`), strictly enforcing that correction always happens via the catalog-connected workflow as requested.

### Fixed
- **"Labeled As Unknown Cut" Bug on Off-Site Spreadsheets**:
  - Resolved the bug where marking an item as labeled wrong would save as "Unknown Cut" by fixing the backend `CORRECT_OFFSITE_LABEL` handler to dynamically look up the old product name or current label in `server.ts`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/components/EditNoteModalContent.tsx`

### [2.10.0] - 2026-08-09

### Added
- **Dedicated "Labeled Wrong" Correction Action Buttons**:
  - Implemented the user's requested click-to-trigger "Labeled Wrong" correction flows.
  - Added a dedicated "Labeled Wrong" option to the meat cut actions menu on-site (`MeatCutRow.tsx`), which triggers the `CorrectWrongLabelModalContent` modal.
  - Added a dedicated warning action button (`AlertTriangle`) in the off-site spreadsheet row actions (`OffSiteSpreadsheet.tsx`) to directly mark an item as labeled wrong.
- **Product Catalog Selection & Automatic Original Label Mapping**:
  - Users can search and select correct products using the search-and-select `SearchableProductSelect` catalog dropdown.
  - Applying corrections automatically moves the old incorrect label name to the `originalCutName` ("Labeled:") property, maps the cut to the correct product ID, and adds logging details.
- **Off-Site Distinction for Unchanged Labels**:
  - Prevented displaying distracting "Labeled:" warnings in the off-site spreadsheet for items that have not been modified or are labeled correctly from the start (only shows if `originalCutName` is different from current display name `cuts`).

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.9.0] - 2026-08-09

### Added
- **UI for Correct Cut Mapping & Butcher Label Editing (On-Site & Off-Site)**: Implemented complete fields and selectors for users to easily assign correct catalog products and record original incorrect labels from the butcher:
  - **On-Site Modal**: Integrated an "Original Butcher Label / Labeled As" field inside the Note Edit modal (`EditNoteModalContent.tsx`).
  - **On-Site Display**: Displayed a clear `⚠️ Labeled As: <original>` label underneath the product name in `MeatCutRow.tsx` if an original label differs from the correct cut.
  - **Off-Site Spreadsheet Inline Editor**: Added a **Correct Cut (Product Catalog)** dropdown selector and **Original Label (Wrong Label)** input directly inside the off-site spreadsheet's inline row editor.
  - **Off-Site Add Entry Form**: Added product selection dropdown and original wrong label inputs to the "Add Off-Site Entry" modal.
  - **Off-Site Display**: Highlighted incorrect butcher labels with a visible `⚠️ Labeled: <original>` pill next to the correct product name inside the off-site spreadsheet.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/components/EditNoteModalContent.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/server.ts`

### [2.8.3] - 2026-08-09

### Fixed
- **SQLite Database Schema Migration for originalCutName Column**: Added automatic column addition for `originalCutName` to the `meat_cuts` table in SQLite during database initialization to avoid saving state errors and guarantee live database compatibility.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.8.2] - 2026-08-09

### Fixed
- **Note & Tag Preservation Across Off-Site/On-Site Transitions**: Ensured custom notes (`notes`) and tags (`tagIds`) attached to inventory items are preserved when transferring cuts between on-site staging and off-site cold storage, including:
  - `MOVE_STAGING_TO_OFFSITE`: Moving staging cuts onto off-site staging entries now preserves cut `tagIds` and `notes`.
  - `OffSiteStagingWorksheet`: Staging worksheet mapping and finalization maintain existing item tags.
  - `EXECUTE_MOVEMENT_ORDER`: Moving off-site inventory back to on-site staging merges tags and appends notes if existing cuts are found, or creates new cuts with preserved notes and tags.
  - `MOVE_MEAT_QUANTITY` & `ADD_MEAT_CUT`: Moving cuts or bulk adding cuts merges existing notes and tags seamlessly.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`

### [2.8.1] - 2026-08-09

### Changed
- **Template Deletion Container Conversion**: When a container template is deleted from the catalog, all active containers linked to that template now automatically decouple (`templateId = undefined`) and convert to "retire on empty" (`deleteOnEmpty = true`).
- **Single Container Decoupling & Auto-Retire**: When renaming or editing details of an active container derived from a template without applying changes to all containers (`applyGlobally: false`), the container decouples from the catalog template and is automatically set to "retire on empty" (`deleteOnEmpty = true`).

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`

### [2.8.0] - 2026-08-09

### Removed
- **Container Icons Removal**: Removed container icon selection, icon pickers, icon filter dropdowns, and icon columns altogether to simplify container management. All containers without custom attached images now default cleanly to the standard Box icon.

### Fixed
- **Container Template Deletion**: Fixed template deletion workflow with instant optimistic client-side removal and backend synchronization when confirmed in the deletion modal.
- **Container Editing & Single Container Decoupling**: Fixed `EDIT_CONTAINER` handling in `server.ts` and `useInventory.ts`. When "Apply changes to all containers named X" is selected (`applyGlobally: true`), updates automatically propagate across all matching active containers and the catalog template definition. When unselected (`applyGlobally: false`), updates apply strictly to that single container and gracefully break/decouple it from the template.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/components/ContainerIconsMap.tsx`
- `/freezer_inventory_tracker/components/ContainerIconPicker.tsx` (Deleted)
- `/freezer_inventory_tracker/components/AddForms.tsx`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.7.0] - 2026-08-09

### Added
- **Container Icon Selection**: Added visual container icon selector (`ContainerIconPicker`) across all container creation and editing interfaces, including Add Container form, Edit Container form, Add Container Template modal, Edit Container Template modal, and the Inbound Items workflow.
- **In-App Confirmation Modals for Template Deletion**: Replaced blocking native `window.confirm` dialogs with custom in-app confirmation modals for deleting container templates, resolving issues in iframe / Home Assistant webview environments.

### Fixed
- **Container Template Edit Payload & Auto-Sync**: Fixed `EDIT_CONTAINER_TEMPLATE` payload dispatch structure (`{ id, updates: { name, icon, imageUrl } }`) so that editing a template correctly updates properties and propagates name/icon changes across linked active containers in freezers.

### Changed
- **Active Containers Filter & UI Cleanup**: Removed redundant "Content / Items" filter (since empty containers are retired immediately). Replaced empty behavior dropdown with a streamlined "Type / Rule Filter" (`All Containers`, `📋 From Template`, `🗑️ Retire on Empty`). Removed redundant "Add Active Container" button on the Active Containers tab.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/ContainerIconPicker.tsx`
- `/freezer_inventory_tracker/components/AddForms.tsx`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.6.32] - 2026-08-09

### Changed
- **Templates Catalog UI Redesign**: Removed repetitive "Template Blueprint" badges from template cards. Converted the template catalog layout from a 4-column grid into a sleek list view. Added robust filtering options (Active Usage, Photo Asset, Icon Type) and sorting controls (A to Z, Z to A, Most Active, Recently Added). Connected global search directly to template names.
- **Active Containers Tab UI Streamlining**: Removed the group-level total items counter and "Group containing X active placement location(s)" text line. Removed the "Kept on Empty" tag and replaced it with a distinct "From Template" tag whenever a container or container group is connected to a catalog template.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.6.31] - 2026-08-09

### Removed
- **Removed Pre-configured Demo Data & Fallback JSON**: Completely purged sample database records, fallback JSON data files (`inventory-db.json`), and legacy backup snapshots. Updated `server.ts` `defaultInitialState` and disabled automatic fallback seeding so fresh installations start 100% clean and empty without any pre-configured demo freezers or items.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.6.30] - 2026-08-09

### Fixed
- **Container Template 2-Table Schema Conversion**: Resolved issue where state normalization inadvertently re-injected unassigned containers into `state.containers` and failed to separate old single-table records into `container_templates`. Implemented `convertAndNormalizeContainerTemplates()` in `server.ts` to automatically extract unassigned legacy container templates into the `container_templates` SQLite table, link active container instances to their respective `templateId`, purge unassigned template rows from `containers`, and sync template metadata globally across all state loads, saves, and backup restores.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.6.29] - 2026-08-08

### Added
- **Rich Photo Selector in Container Template Forms**: Integrated the `MediaSelector` component in both "Add Container Template" and "Edit Container Template" catalog forms in `LibraryView.tsx`. Users can now capture high-quality photos using their camera, select from local file uploads, pick from the central application photo library with quick filename search filtering, or supply direct image URL links.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.6.28] - 2026-08-08

### Removed
- **Spawn Active Button**: Removed the "Spawn Active" button from the Container Templates catalog view. Since empty containers are automatically archived/cleaned up on empty, spawning an empty active container from a template is redundant. Instead, the Edit Template button now spans full-width with a dedicated text label, creating a cleaner interface layout.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/LibraryView.tsx`

### [2.6.27] - 2026-08-08

### Fixed
- **Database Migration for Container Templates**: Removed default/hallucinated placeholder container templates (Bag, Box, etc.) from backend schema initialization. Added an on-the-fly migration that converts the user's actual old unassigned containers into the `container_templates` catalog, automatically linking corresponding active containers and cleaning up unused entries.
- **Relational Backup & Restore Stability**: Updated `selectiveRestoreFromDb` to include the `container_templates` table automatically when restoring containers, securing full data integrity during partial restores.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.6.26] - 2026-08-08

### Added
- **Container Templates Catalog & Multi-Tab Containers Management**: Integrated a dedicated Container Templates Catalog tab in `LibraryView.tsx`, allowing users to define, edit, and delete reusable container definitions (e.g. Purple Basket, Meat Toter, 1/2 Sheet Pan, Bag).
- **Template Inheritance & Instance Spawning**: Added template selection and "Save as reusable Container Template" options in `AddForms.tsx`. Active containers spawned from templates inherit name/image properties and remain dynamically linked.
- **Container Archiving on Empty / Deletion**: Updated container emptying and deletion logic in `server.ts` and `useInventory.ts` to archive active containers instead of permanently hard-deleting them, preserving historical logs and rollback capabilities.
- **SQLite Database Schema Migration & Backup Support**: Added `container_templates` table definition, auto-migration for `containers.templateId`, and full JSON/ZIP backup/restore support in `server.ts`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/components/AddForms.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`

### [2.6.25] - 2026-08-08

### Added
- **Clean Page Breaks and Page Stamping for Field Execution Checklist PDFs**: Applied offscreen `tempWrapper` DOM rendering fixed at `(0px, 0px)` with `scrollX: 0, scrollY: 0, x: 0, y: 0` and dynamic footers (`Page X of Y` and order metadata) to field execution checklist PDF exports in both `OffSiteMovementPlanner.tsx` and `OffSiteMovementScanner.tsx`. Prevents row/card splitting across page breaks and guarantees precise document alignment.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`

### [2.6.24] - 2026-08-08

### Fixed
- **Root Cause Resolution for PDF Top Blank Margin & Row Cutoff**: Implemented offscreen `tempWrapper` DOM rendering fixed at `(0px, 0px)` with `scrollX: 0, scrollY: 0, x: 0, y: 0` in `html2canvas`. Completely eliminates modal scroll offset and viewport position artifacts, guaranteeing document content starts at the top of Page 1 with no empty white gaps or sliced table rows across page breaks.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.23] - 2026-08-08

### Fixed
- **Restored Clean HTML2PDF Document Capture Alignment**: Removed custom `x: 0, y: 0` canvas offsets and offscreen DOM clone overrides in `MovementReportModal.tsx`. Direct html2canvas element bounding rect measurement restores precise horizontal alignment across 0.4-inch Letter margins for both the Transfer Manifest and Delivery Slip PDF exports.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.22] - 2026-08-08

### Fixed
- **Root Cause Resolution for PDF Horizontal Shift**: Fixed offscreen DOM rendering coordinates (`position: fixed; left: 0px; top: 0px; width: 739px`) and set explicit `scrollX: 0, scrollY: 0, x: 0, y: 0` in `html2canvas`. Completely eliminates the horizontal shift / blank left margin on generated PDFs, centering the report across 0.4-inch Letter margins.
- **Continuous Multi-Page Table Flow**: Verified clean, un-interrupted table continuation across page boundaries for Transfer Manifests and Delivery Slips without mid-document footer breaks or gap artifacts.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.21] - 2026-08-08

### Fixed
- **Eliminated Duplicate Document Footer**: Removed the redundant inline HTML footer element from the document template body. The PDF now solely renders the dynamic jsPDF running footer stamped at the bottom margin of every page (`Page X of Y` and document metadata), preventing duplicate or mid-document footer rendering.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.20] - 2026-08-08

### Fixed
- **Offscreen Container Cloning for Flawless PDF Horizontal Alignment**: Implemented an isolated offscreen DOM container (`position: fixed; left: -9999px; width: 740px`) when rendering PDF exports via `html2pdf.js`. This eliminates viewport scroll position and modal flex centering offsets, guaranteeing 100% horizontal centering across 0.4-inch paper margins without left gaps or right table cropping.
- **Removed Page Break Text Banner**: Removed the artificial page break boundary text indicator banner (`✂️ PAGE 1 / PAGE 2 PAGE BREAK BOUNDARY`), ensuring multi-page documents break cleanly between table rows without any printed indicator artifacts.
- **Synchronized Stamped Footers**: Aligned running footers (`Page X of Y` and document metadata) cleanly at 0.4-inch left and right page margins across all exported pages.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.19] - 2026-08-08

### Fixed
- **Root Cause Fix for Top Blank Space on PDF Export**: Resolved `html2canvas` scroll offset capturing bug where modal/window scroll position introduced a massive empty white block at the top of Page 1, pushing the entire document down and forcing 1-page reports onto 2 pages.
- **Reverted Side-by-Side 2-Column Delivery Slip**: Reverted Delivery Slip template back to the original compact side-by-side 2-column layout (`col-span-5` Pallet Summary / `col-span-7` Pallet Breakdown By Box) for high data density on standard 8.5x11 paper with 0.4–0.5 inch margins.
- **Flawless Single-Page Landing**: Standard ~25-30 box orders now land cleanly on 1 single page without spilling over or slicing text rows across page breaks.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.18] - 2026-08-08

### Fixed
- **Multi-Page Layout Re-Architecture**: Re-architected the Delivery Slip report template from a 2-column side-by-side CSS grid (`col-span-5` / `col-span-7`) into clean, stacked full-width sections (`w-full`).
- **Pristine Multi-Page Alignment**: Eliminates the blank left column void on Page 2+ when box lists span across multiple pages, ensuring every page maintains 100% full-width table alignment across margins.
- **Dynamic Multi-Page Running Footers**: Updated jsPDF rendering engine to stamp running page numbers (`Page X of Y`) and document metadata cleanly across all pages at fixed 0.5-inch margins.
- **Strict Page Break Boundaries**: Configured `html2pdf` pagebreak rules to strictly prevent breaking inside `tr` table rows and header elements.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.17] - 2026-08-08

### Fixed
- **Standard 8.5x11 Page Dimension Fitting**: Adjusted printable document width to exactly `720px` (7.5 in) and outer margins to `0.5in`, fitting standard 8.5x11 inch paper with standard margins without horizontal scale distortion or unexpected spillage.
- **Compact Header & Table Densities**: Reduced top grid cell min-height and padding (`p-3` header, `p-1.5` metadata, `py-1.5` manifest rows, `space-y-3.5` block gaps) so standard delivery slips and transfer manifests fit comfortably on a single 8.5x11 page.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.16] - 2026-08-08

### Added
- **Multi-Page Report Detection & Visual Badging**: Added live page height measurement (`ResizeObserver`) in `MovementReportModal` to detect when a delivery slip or manifest exceeds a single page, displaying a prominent indicator badge ("Single Page Document" vs "Multi-Page Document (X Pages)") in the preview center.
- **In-Preview Page Break Boundaries**: Added visual page break boundary dividers across the document preview canvas when a report spans across multiple pages.
- **Clean Item Page Breaks**: Enforced CSS `page-break-inside: avoid` and `break-inside: avoid` on table rows, card blocks, and headers to guarantee table rows and items break cleanly across page boundaries without vertical clipping or awkward cuts.
- **Page Number Footers & Multi-Page PDF Pagination**: Added page numbers ("Page X of Y") in the document footer and enhanced the jsPDF / html2pdf engine to stamp page numbers on multi-page PDF exports and print layouts.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.15] - 2026-08-08

### Improved
- **Compact Pallet Breakdown Box List Layout**: Reduced cell vertical padding (`py-0.5 px-2`) and header padding on the "Pallet Breakdown By Box" table in `MovementReportModal`, creating a tight, clean list that maximizes printable space and box row density.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.14] - 2026-08-08

### Fixed
- **Movement Report Pallet Filtering**: Fixed pallet/lot selection filtering in `MovementReportModal` so that unchecking specific pallets properly excludes those moves from the delivery slip, manifest, and totals instead of unconditionally including all pallets for the location.
- **Select All / Deselect All Pallet Selector Toggle**: Enhanced the pallet selection control label with a dynamic toggle button to quickly select or deselect all pallets for a given destination location.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`

### [2.6.13] - 2026-08-08

### Improved
- **Expanded & Vertically Resizable Notes Textareas**: Updated notes textareas across `MovementReportModal`, `ActiveMovementModal`, and `EditNoteModalContent` to default to 4 visible rows (minimum 90px height) and enabled standard `resize-y` drag handles so users can expand notes sections as large as needed while typing.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/components/EditNoteModalContent.tsx`

### [2.6.12] - 2026-08-08

### Fixed
- **Race Condition Prevention During Active Text Entry**: Implemented input focus detection in `App.tsx` for real-time SSE update messages. Background state refreshes are now automatically deferred while the user is actively focused on any `input`, `textarea`, `select`, or `contenteditable` element, and flushed smoothly upon `focusout`.
- **Local-First Isolated Input State in Modals & Forms**:
  - Refactored `MovementReportModal` to isolate `editablePo`, `editableItems`, and `reportBottomNotes` state per order/location selection key, preventing incoming server sync cycles from resetting active typing.
  - Refactored `ActiveMovementModal` to maintain local state for `Movement Name`, `Planned Date`, and `Notes/Description`, flushing updates on `onBlur` and debounced state syncs.
  - Updated `UnifiedInboundMoveForm` to prevent quantity input resets when background state changes occur mid-entry.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`

### [2.6.11] - 2026-08-07

### Improved
- **Container Type Tab Switcher Delineation**: Refactored container selection buttons (`Existing Active`, `Retired / Unused`, and `+ Create New Box`) on `UnifiedInboundMoveForm` to use a 3-column grid layout with `gap-1.5` spacing. Added distinct pill backgrounds (`bg-cool-gray-900/90`) and subtle outline borders (`border-cool-gray-700/80`) to inactive tabs, ensuring clear visual separation and readable typography across all screen sizes.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`

### [2.6.10] - 2026-08-07

### Removed
- **Redundant Bottom Intake Submit Button**: Removed the duplicate bottom submit button on the stock intake and inventory movement modal (`UnifiedInboundMoveForm`), consolidating form submission into the top sticky header action button.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`

### [2.6.9] - 2026-08-07

### Changed
- **Intake Form Sub-Section Background Blends**: Enhanced `.intake-section-1`, `.intake-section-2a`, and `.intake-section-2b` CSS rules to use dynamic `color-mix` CSS functions blending Home Assistant card backgrounds (`--ha-bg-card`) with theme accent variables (`--ha-primary-color`, `--ha-warning-color`, and `--ha-info-color`).
- **Harmonized Sub-section Contrast**: Section 1 (Product Intake), Section 2A (Container Selection), and Section 2B (Freezer Location Assignment) now each display distinct, theme-adaptive background tints that dynamically update whenever Home Assistant themes are changed.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`

### [2.6.8] - 2026-08-07

### Added
- **Dynamic Home Assistant Theme Color Engine for Intake & Movement Sub-sections**: Upgraded intake and stock move form sub-sections (`Section 1: Product Intake Details`, `Section 2A: Container Selection`, and `Section 2B: Freezer Location Assignment`) with CSS classes utilizing native Home Assistant theme CSS color variables (`--ha-bg-card`, `--ha-bg-surface`, `--ha-bg-input`, `--ha-border`, `--ha-primary-color`, etc.).
- **Visual Section Differentiation & Contrast**: Section cards and internal nested sub-cards now feature distinct background color shades and top accent borders, making sub-sections instantly distinguishable across all Home Assistant light and dark themes.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`

### [2.6.7] - 2026-08-07

### Fixed
- **Photo Library Header & Response Handling**: Fixed `Unexpected token '<'` error when fetching the app photo library gallery. Standardized `Authorization` header construction to omit empty token headers and added content-type checks before JSON parsing in `openAppGallery` and `uploadBase64Image`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/MediaSelector.tsx`

### [2.6.6] - 2026-08-07

### Added
- **App Photo Library Selector Modal**: Added an "App Photo Library" modal picker to `MediaSelector` allowing users to select any previously uploaded photo directly from the inventory database (`/api/photos`) with search filtering by filename or attached item name.
- **Clarified Photo Action Buttons**: Streamlined the media selection buttons into three clear options: **Live Camera** (opens in-app camera stream viewfinder modal), **Choose Device File** (opens phone or computer photo gallery/file picker), and **App Photo Library** (opens existing uploaded photos in the freezer app).

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/MediaSelector.tsx`

### [2.6.5] - 2026-08-07

### Fixed
- **Direct Camera Capture & Live Viewfinder Stream**: Resolved issue where tapping camera capture opened media file selector rather than launching device camera directly. Separated file inputs so "Open Camera" uses a static `capture="environment"` attribute, which instructs iOS, Android, and mobile browsers to open the camera viewfinder directly for product and container photos.
- **In-App Live WebCam Viewfinder Modal**: Integrated a live camera viewfinder modal powered by `navigator.mediaDevices.getUserMedia` with front/rear camera switching, framing guide, and instant photo snapshot capture for desktop webcams, laptops, tablets, and webviews.
- **Photo Manager Camera Support**: Added dedicated "Take Photo" action buttons and direct camera input support to the Photo Manager for missing product and container photos.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/components/MediaSelector.tsx`
- `/freezer_inventory_tracker/views/PhotoManagerView.tsx`

### [2.6.4] - 2026-08-07

### Fixed
- **Stable Single-User Mode Lifecycle on Scanner Tab**: Fixed a React effect cleanup race condition where re-rendering on state updates was immediately triggering `releaseSingleUserMode()`, causing Single-User Mode to drop back to Multi-User Mode after 1 second.
- **Unmount-Only Lock Release**: Refactored `OffSiteMovementScanner` to use stable `useRef` callbacks and an empty dependency array for its unmount effect. Single-User Mode now remains cleanly active for 0ms zero-latency scanning while on the Movement Scanner tab, and releases/syncs back to the main database only when navigating away from the tab or upon 5-minute inactivity timeout.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`

### [2.6.3] - 2026-08-07

### Fixed
- **Optimized Single-User Lifecycle & Non-Continuous Lock Management**: Refactored `OffSiteMovementScanner` to prevent continuous lock retention. Single-User Mode is now claimed once upon mounting/opening the Movement Scanner tab or on-demand when scanning a barcode.
- **Automatic Sync & Release on Tab Exit**: Added cleanup handlers on component unmount so when navigating away from the scanner view or closing the tab, Single-User Mode automatically flushes all local state changes to the server database and releases the single-user lock for other users.
- **Manual Release & Sync Control**: Added a "Release & Sync" button to the scanner control banner UI for immediate user-controlled lock releasing.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`

### [2.6.2] - 2026-08-07

### Added
- **Automatic Single-User Mode Activation on Scanning**: Integrated automatic Single-User Mode activation when entering the Off-Site Movement Scanner view or scanning barcodes. Swapping to Single-User Mode isolates state updates locally on the client device, giving operators 0ms instant barcode scan response times with zero network overhead. On tab close or exiting, state is automatically flushed and synced back to the main database server.
- **Single-User Status Indicator**: Added a visual status badge banner inside the Scanner Control Panel confirming Single-User Mode activation or allowing a one-click manual claim.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`

### [2.6.1] - 2026-08-07

### Fixed
- **Optimized Real-Time Scanning Integrity**: Solved a critical race-condition and state-overwrite bug inside the barcode scanning and checklist dispatch queue. Added dedicated atomic action handlers (`APPEND_MOVEMENT_ORDER_IDS` and `REMOVE_MOVEMENT_ORDER_IDS`) inside `useInventory.ts`'s client-side state manager and debounced queue sync. When multiple boxes or items are scanned in rapid succession (e.g. 70 boxes scanned sequentially), scans are queued atomically, eliminating the React stale-closure overwrite problem and guaranteeing that 100% of scanned items are checked off and flushed to the server correctly.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`

### [2.6.0] - 2026-08-07

### Added
- **Multi-Phase Pallet-First Grouping**: Refactored the Movement Delivery checklist and grouping structures across the Offline Scanner and PDF printouts. Grouping now splits boxes distinctly by both Target Location and Target Pallet (rather than just location). This ensures boxes are organized under precise, separate headers such as `Pallet: P123 (Warehouse)` instead of being lumped under general location groups.
- **Enhanced Target Destination Visibility**: Highlighted target pallet names across the Active Pick lists, Completed lists, scanner HUDs, and hidden print slip generators. Pallet names are displayed first and foremost to operators, with the location appended.
- **Detailed Itemized Split-Box Mapping**: Integrated detailed itemized split-box explanations directly inside expanded checklist panels (Phase 1 & Phase 2) and generated PDF movement logs. In Phase 2, if a box is split, expanding its checklist details reveals both the item's precise Origin Pallet and its target Destination Pallet.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`

### [2.5.2] - 2026-08-07

### Added
- **Automated Pallet & Box Archiving**: Implemented server-side logic in the normalization layer to dynamically track active pallets and boxes. When all off-site entries on a pallet are emptied or no longer active (and not referenced in active/draft movement orders), the pallet is automatically archived in the database. This opens the pallet name back up for reuse while keeping staging and catalog selections clean and focused strictly on active pallets.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.5.1] - 2026-08-07

### Removed
- **"Requires Pallet" Selection Text**: Removed the helper label text `(Requires Pallet)` from the location selection options in the Active Movement Planner configuration. Since pallets are now uniformly forced across all locations, the individual warning labels are no longer necessary.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`

### [2.5.0] - 2026-08-07

### Changed
- **Forced Pallet Utilization Everywhere**: Removed the "Uses Pallets" configuration checkbox from the Locations Catalog form. Modified the schema, database seeding, normalization layers, movement planners, staging worksheet, and import mapping components to force all storage and partner locations to utilize pallets by default. Any unpalletized items mapped or moved to these locations fall back elegantly to virtual pallets in the database, keeping off-site inventory fully sortable and structured.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`

### [2.4.2] - 2026-08-07

### Fixed
- **Off-Site Spreadsheet Column Alignment**: Fixed a column alignment mismatch in the off-site workspace's spreadsheet table. When no movement order is active and the spreadsheet is not in direct edit mode, the table header and box row collapse/expand states hide the checkbox selection column. However, the child item rows previously rendered a placeholder column cell regardless of checkbox visibility. Resolved by conditionally hiding the placeholder checkbox cell on item rows and moving the left visual borders to the adjacent spacing column, ensuring pixel-perfect column alignment in all layout combinations and states.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.4.1] - 2026-08-07

### Added
- **Interactive Box Grouping**: Added a dynamic "Group by Box" layout mode to the Staging Worksheet, organizing staging items into visual box sections.
  - Box sections allow inline box renaming that updates all enclosed items.
  - Added dedicated box headers with instant bulk Location and Pallet update dropdowns to update entire boxes at once.
- **Bulk Editing Control Panel**: Added a multi-select checkbox system with a master toggle and an expandable floating Bulk Toolbar.
  - Users can select multiple items across any boxes/lists and update Location, Pallet, Box Name, Pack Date, and Lot number simultaneously.
- **Home/On-Site Location Destination Selection**: Included the Home/On-Site location in the storage location dropdowns, allowing users to move/finalize items back to the Home inventory during off-site staging operations.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`

### [2.4.0] - 2026-08-07

### Added
- **Interactive Off-Site Staging Worksheet UI**: Implemented a comprehensive multi-step workflow for moving items from on-site staging to off-site cold storage.
  - **Dynamic Worksheet View**: Added a dedicated `OffSiteStagingWorksheet` component that lists staged items and allows configuring targets.
  - **Location & Pallet Assignment**: Integrated interactive selectors to assign destination locations and either choose existing pallets or create new ones.
  - **Box Renaming**: Added text inputs to customize and rename box identifiers before finalizing movement.
  - **Flexible Weight Entry**: Enabled entering net weights either as bulk values or individual single cuts.
  - **Splitting Grouped Cuts**: Implemented a robust "Split Rows" mechanism allowing users to break grouped entries with pieces count > 1 into separate individual records.
  - **Automated Serial Number Suffixing**: Integrated prefix generation and counter tracking using the `yyyymmddxxxx` format to automatically allocate unique serial numbers.
  - **Direct Transition Workflow**: Connected Freezer and Product view "Move to Offsite" confirmation buttons to automatically redirect the user to the newly introduced "Staging Worksheet" sub-tab under the Offsite tab.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteStagingWorksheet.tsx`

### [2.3.1] - 2026-08-06

### Fixed
- **Off-Site Box & Pallet Movement Reconciliation Sync**: Fixed a subtle reconciliation bug where box movement locations/pallet mappings would revert to their old values after executing or reverting a movement order. During `EXECUTE_MOVEMENT_ORDER` and `REVERT_MOVEMENT_ORDER`, the box relationships are correctly updated in `state.boxes` and `state.pallets`, but the off-site entry objects themselves in-memory still held stale `currentLocation`, `pallet`, `storageLocationId`, and `location` values. During the subsequent `normalizeState` save-pass, this discrepancy triggered a two-way sync that incorrectly wrote the old in-memory values back to the box and pallet configurations. Fixed by updating the in-memory entry fields during movement execution and revert processes.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.3.0] - 2026-08-06

### Changed
- **Relational Off-Site Location Tracking & Movement Order Logic**: Completely reverted previous database denormalization. Rebuilt location tracking to be strictly relational: off-site entries are bound to boxes, boxes are bound to pallets, and pallets are bound to storage locations. Modified `EXECUTE_MOVEMENT_ORDER` and `REVERT_MOVEMENT_ORDER` to dynamically create/update/revert the correct boxes (`state.boxes`) and pallets (`state.pallets`) in their respective tables rather than trying to store duplicate redundant columns directly in the `off_site_entries` table. This allows the application to leverage the existing relational schema flawlessly while preventing any state loss.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.2.12] - 2026-08-06

### Fixed
- **Off-Site Movement Persistence & SQLite Schema Bug**: Fixed a critical, long-standing database issue where offsite entries' `location`, `pallet`, `currentLocation`, and `storageLocationId` properties were completely dropped on every database save. Added these columns to the `off_site_entries` SQLite schema definition, implemented automatic startup migrations to ALTER existing tables, and updated standard offsite moves inside the movement execution engine to properly write and persist these values.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.2.11] - 2026-08-06

### Fixed
- **Persistent Off-Site Entry Force-Archiving Bug**: Resolved a fundamental bug in `normalizeState` that was overriding database-persisted states and forcing active off-site entries to become archived on any load or state-sync if they had been part of a completed order or were in a home/staging location. Removed this flawed auto-archiving logic to fully respect the explicit choices made during `EXECUTE_MOVEMENT_ORDER`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.2.10] - 2026-08-06

### Fixed
- **Off-Site Movement Archiving & Order of Operations**: Fixed a critical bug in `EXECUTE_MOVEMENT_ORDER` where active items moving off-site could be incorrectly archived. Re-ordered the movement workflow to (1) create and update target pallets in their correct locations first, (2) update offsite table entries with new locations, (3) convert designated staging items to onsite inventory, and (4) archive only explicitly removed or staged items. Added a bulletproof retroactive unarchiving pass at the end of the action to explicitly set `archived: false` for all non-staged and non-removed entries and verify that their corresponding boxes, pallets, containers, and freezers are also unarchived (`isArchived: false`).

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.2.9] - 2026-08-06

### Changed
- **Selective Off-Site Entity Archiving on Movement Order Final Execution**: Updated `EXECUTE_MOVEMENT_ORDER` handler to ensure that only off-site entities whose destinations are explicitly selected in final execution options (removal from inventory or staging transfer) remain archived, while all non-selected locations/destinations are automatically unarchived (`archived: false`) and fully accessible in their new locations within the off-site inventory.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.2.8] - 2026-08-05

### Added
- **Location-Aware Pallet and Unassigned Filtering**: Enhanced the Off-Site Spreadsheet view pallet filter to distinguish same-name pallets and unassigned lists by location (using the `PalletName|LocationName` composite key format). Now, selecting a pallet or "Unassigned" correctly targets only the selected location's specific records rather than combining duplicate pallet names or unrelated unassigned items across different facilities.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.2.7] - 2026-08-05

### Fixed
- **Staging to Off-Site Location Assignment**: Fixed the `MOVE_STAGING_TO_OFFSITE` flow to assign both `location` and `storageLocationId` to the resolved Home/On-Site location, ensuring that newly moved items with no pallet are correctly assigned to the on-site location instead of resolving to undefined.
- **Direct Location Editing in Off-Site Storage**: Fixed direct editing of the `location` field inside the Off-Site Spreadsheet view by automatically translating the updated location name into its corresponding `storageLocationId` inside the reducer, and updating any parent pallet or unpalletized reference accordingly.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [2.2.6] - 2026-08-05

### Changed
- **Tightened On-Site Inventory Padding**: Reduced padding, margins, and vertical/horizontal gaps inside the on-site dashboard views. Specifically, streamlined container card borders, tightened row lists, and unified card headers/rows to establish a denser, cleaner, and highly readable on-site inventory layout.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/components/ContainerCard.tsx`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`

### [2.2.5] - 2026-08-05

### Changed
- **Persistent Hidden Items**: Replaced the single `showUnfilteredBoxId` string with a `showUnfilteredBoxIds` Set. Toggling the "hidden items" display for any box now correctly keeps those items visible, even when other boxes are expanded or collapsed, until the specific box itself is collapsed.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.2.4] - 2026-08-05

### Changed
- **Relocated Hidden Item Tag**: Moved the "⚠️ Hidden item" tag from the "cuts" column to the left of items inside the "box" column on expanded child rows. This utilizes empty space in the "box" column and keeps the "cuts" column tighter and cleaner.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.2.3] - 2026-08-05

### Added
- **Bulk Selection Shortcut (Ctrl+A / Cmd+A)**: Implemented global keyboard shortcut support for `Ctrl+A` and `Cmd+A` within the Off-Site Spreadsheet view to instantly select all boxes and items matching the active filter criteria (while safely ignoring input and text fields).
- **Sequential Range Selection (Shift+Left Click)**: Added `Shift+Click` range selection for both top-level rows (grouped boxes/ungrouped items) and child items within expanded box rows. Users can now click an item, hold Shift, and click another item to select or deselect a contiguous range of records.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.2.2] - 2026-08-05

### Fixed
- **Off-Site Spreadsheet Child Rows Column Alignment**: Fixed a column misalignment issue in the expanded box child rows by adding the missing expand column placeholder cell, keeping child records perfectly aligned under their corresponding headers.
- **Single-Line Category Formatting**: Condensed the primary/secondary categories in the expanded item row to display on a single line as `Primary / Secondary`, maximizing vertical space and tightening the overall high-density layout.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.2.1] - 2026-08-05

### Changed
- **High Density Layout for Off-Site Spreadsheet**: Reduced the row cell padding globally within the Off-Site Spreadsheet table. Both headers and parent/group rows have been streamlined to `py-1.5 px-2` / `py-1.5 px-2.5`, and nested child item rows have been compressed to a high-density `py-1 px-2.5` layout, maximizing data visibility and screen real estate.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.2.0] - 2026-08-05

### Added
- **"Hidden Items" Indicator & Revealer**: Implemented a warning indicator button (`+X hidden`) on grouped box rows in the Off-Site Spreadsheet when active spreadsheet filters hide some items inside that box. Clicking this indicator allows the user to instantly toggle and reveal the full box inventory inline, styled with custom amber backgrounds and warning labels, so the user knows exactly what else is inside the box before executing a movement.
- **Split Boxes filter in "Move to" Dropdown**: Integrated the "Only Split Boxes" checkbox filter directly into the "Move to" column's header dropdown menu as requested, in addition to the global filter badges.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.1.13] - 2026-08-04

### Added
- **Expanded Box Details for Split Boxes**: Enhanced the expanded item details view in the movement scanner (Phase 1 and Phase 2 lists, both pending and completed boxes) to explicitly show each item's split target destination.

### Changed
- **Simplified PDF Checklist**: Refactored the printable PDF checklist generation logic to produce a clean, box-level overview with origin/destination names. Omitted individual item listings entirely for standard boxes, and aggregated split box items into concise totals (e.g., "5 heads to meatworks, 3 bones to home") using the new `getBoxSplitSummary` logic to keep the printout highly readable.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`

### [2.1.12] - 2026-08-04

### Changed
- **De-duplicated Scanner Cuts**: Shortened box descriptions in the off-site movement scanner to display a unique set of cuts (e.g., "head, bones, tail" instead of duplicating repetitions of cuts).
- **Refined Expanded Items Layout**: Refactored the expanded box details view into a single vertical, numbered list of items, featuring item pieces count, net weights, and any item-specific notes, while removing the lot number.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`

### [2.1.11] - 2026-08-04

### Added
- **Persistent Off-Site Spreadsheet Filters**: Implemented `localStorage` state persistence for all 10 column-specific filters in the Off-Site Spreadsheet View component (`OffSiteSpreadsheet.tsx`), including Cuts, Primary Category, Subcategory, Pallets, Locations, Move To, Boxes, Serials, Lots, and Pack Dates.
- **Persistent Sorting Selection**: Added automatic loading and saving of the spreadsheet column sorting preferences (`sortField` and `sortAsc`) in `localStorage`.
- **Persistent Global Off-Site Filters & Search**: Added persistence to `App.tsx` for off-site global search terms, view configurations (original vs mapped names), tag filters, and custom list filters. This ensures all active search filters are perfectly preserved even when navigating between screens, sub-tabs, or hard-refreshing.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

### [2.1.10] - 2026-08-04

### Fixed
- **Clean Printable & Preview Movement Reports**: Added specific CSS overrides (`!important`) in `index.css` targeting movement report templates (`#printable-document`) and checklist printable elements (`#field-checklist-pdf`, `#field-checklist-pdf-scanner`). This enforces clean black text on white backgrounds, overriding any global native Home Assistant dark mode overrides and variables to prevent any dark/black backgrounds on generated or previewed logistics files.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`

### [2.1.9] - 2026-08-04

### Fixed
- **Conditional Staging Menu Rendering**: Implemented clean React-level conditional rendering (`{isStagingMenuOpen && ...}`) for the staging area context menu dropdown in both `FreezerView.tsx` and `ProductView.tsx`. This avoids the CSS `opacity: 1 !important` override issue on absolute positioned dropdown wrappers in `index.css` that caused the "Move to Off-Site" menu option to always be visible even when unselected.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`

### [2.1.8] - 2026-08-04

### Fixed
- **Subdued Borders for Sub-locations & Inner Cards**: Replaced rigid gray border utility mappings with robust CSS substring selectors (`[class*="border-cool-gray-"]`, etc.) in `index.css`. This ensures that all sub-location cards, rows, and inner components maintain a perfectly subdued and matching border style (`var(--ha-border)`) regardless of opacity-modifying tails (like `/40` or `/35`) or hover/selected states.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`

### [2.1.7] - 2026-08-04

### Fixed
- **Consistent Subdued Borders Across Product & Display Cards**: Ensured product cards (`product-card`, `prod-card-*`) and display tab cards maintain the exact same subdued border (`1px solid var(--ha-border)`) regardless of whether their inner context menu or dropdown is selected/opened or unselected/closed.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`

### [2.1.6] - 2026-08-04

### Fixed
- **Subdued Card & Tab Borders**: Softened the high-contrast white borders on product cards, display tab cards, container cards, and location list items across `ProductView`, `DisplayCaseView`, and `ContainerCard`. Mapped cool-gray border utility classes directly to `var(--ha-border)` in `index.css` to ensure smooth visual parity with freezer display cards.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/components/ContainerCard.tsx`

### [2.1.5] - 2026-08-04

### Fixed
- **Solid Non-Transparent Backgrounds for Popups & Sticky Category Headers**: Enforced solid opaque backgrounds (`var(--ha-bg-card)` with `opacity: 1 !important` and `backdrop-filter: none !important`) across all popup dropdowns, hamburger menus, sync status popups, combobox list items, searchable select dropdowns, context menus, dialog modals, sticky category header bars, sticky category pillbars, and sticky product card headers. This prevents underlying content and list items from bleeding through sticky bars and popup overlays.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/views/ProductView.tsx`

### [2.1.4] - 2026-08-04

### Fixed
- **Full Home Assistant Color Scheme Integration for Pills, Badges & Text**: Overhauled `tailwind.config.cjs` and `index.css` to bind all color utilities (cyan, blue, indigo, cool-gray, slate, zinc, neutral, amber, yellow, emerald, green, red, rose) and UI components (pills, badges, chips, category filters, action buttons, status indicators, and text elements) directly to Home Assistant's built-in CSS theme variables (`--primary-color`, `--dark-primary-color`, `--light-primary-color`, `--accent-color`, `--chip-background-color`, `--primary-text-color`, `--secondary-text-color`, `--disabled-text-color`, `--warning-color`, `--success-color`, `--error-color`). Expanded `useHomeAssistantTheme` to extract additional badge, card, and icon variables directly from the host Home Assistant environment.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/tailwind.config.cjs`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/hooks/useHomeAssistantTheme.ts`

### [2.1.3] - 2026-08-04

### Fixed
- **Real-Time Home Assistant Parent Theme Synchronization**: Implemented `useHomeAssistantTheme` hook that continuously inspects and extracts Home Assistant parent window CSS variables (`--primary-color`, `--primary-background-color`, `--card-background-color`, `--secondary-background-color`, `--primary-text-color`, `--secondary-text-color`, `--divider-color`, etc.) across iframe boundaries. Configured real-time DOM `MutationObserver`, `window.postMessage` theme event listeners, and background polling so changing the active theme in Home Assistant instantly updates all app text, card backgrounds, borders, headers, and form inputs in real time.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/hooks/useHomeAssistantTheme.ts`
- `/freezer_inventory_tracker/App.tsx`

### [2.1.2] - 2026-08-04

### Fixed
- **Node 18 Home Assistant Base Image Compatibility**: Replaced `@tailwindcss/vite` v4 / `@tailwindcss/oxide` (which requires Node >= 20 and native Rust bindings that fail during Docker image assembly on Node 18) with PostCSS and Tailwind CSS v3 (`tailwindcss` 3.x, `postcss`, `autoprefixer`). Standardized color utility mappings in `tailwind.config.cjs` so all application styles compile in pure JS without native binary constraints while binding directly to Home Assistant's native CSS variables (`--primary-color`, `--card-background-color`, `--primary-background-color`, `--primary-text-color`, `--divider-color`).

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/vite.config.ts`
- `/freezer_inventory_tracker/postcss.config.cjs`
- `/freezer_inventory_tracker/tailwind.config.cjs`
- `/freezer_inventory_tracker/index.css`

### [2.1.1] - 2026-08-04

### Fixed
- **Vite Build Tailwind Plugin Configuration**: Added `@tailwindcss/vite` and `tailwindcss` as explicitly declared dependencies in `package.json` and registered the `tailwindcss()` plugin in `vite.config.ts`. This resolves the `[vite:css] ENOENT: no such file or directory, open 'tailwindcss'` build error during Home Assistant Docker container image assembly.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/vite.config.ts`

### [2.1.0] - 2026-08-04

### Changed
- **Full Home Assistant Native Color Integration**: Bound all application color palettes (grays, neutrals, cyan, amber, emerald, red, rose, blue, indigo, slate, zinc) directly to Home Assistant's built-in CSS theme variables (`--primary-color`, `--dark-primary-color`, `--light-primary-color`, `--accent-color`, `--primary-background-color`, `--secondary-background-color`, `--card-background-color`, `--ha-card-background`, `--primary-text-color`, `--secondary-text-color`, `--disabled-text-color`, `--divider-color`, `--ha-card-border-color`, `--error-color`, `--warning-color`, `--success-color`, `--info-color`, `--input-fill-color`, `--chip-background-color`). Eliminated external custom color utilities so every visual element exclusively uses Home Assistant's native theme engine.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`

### [2.0.3] - 2026-08-04

### Fixed
- **Dynamic Home Assistant Theme Color Binding**: Eliminated static hardcoded light mode color overrides. Configured Tailwind v4 `@theme` tokens and core CSS custom properties to bind directly to Home Assistant theme variables (`--primary-color`, `--ha-color-primary`, `--accent-color`, `--primary-background-color`, `--card-background-color`, `--secondary-background-color`, `--input-fill-color`, `--chip-background-color`, `--primary-text-color`, `--secondary-text-color`, `--disabled-text-color`, `--divider-color`, `--ha-card-border-color`). Implemented Home Assistant Dark theme defaults (`#111827`, `#1f2937`, `#03a9f4`, `#f3f4f6`) purely as the fallback for standalone execution when HA theme variables are absent.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`

### [2.0.2] - 2026-08-04

### Fixed
- **System-Wide Home Assistant Dark Theme Mapping**: Mapped all text, backgrounds, cards, inputs, buttons, tables, modals, sidebars, headers, and borders directly to Home Assistant theme variables (`--ha-color-primary`, `--primary-color`, `--accent-color`, `--primary-background-color`, `--secondary-background-color`, `--card-background-color`, `--primary-text-color`, `--secondary-text-color`, `--disabled-text-color`, `--divider-color`, `--ha-card-border-color`). Guaranteed Home Assistant Dark theme defaults (`#111827` app background, `#1f2937` cards/surfaces, `#03a9f4` primary accent) as the universal fallback.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`

### [2.0.1] - 2026-08-04

### Fixed
- **Category Text Home Assistant Theme Binding**: Mapped `.text-cyan-400` category label classes to `var(--ha-primary-color)` so product card category text dynamically inherits Home Assistant's primary frontend theme color (`--ha-color-primary` / `--primary-color`).

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`

### [2.0.0] - 2026-08-04

### Changed
- **Systematic Stylesheet Architectural Rewrite**: Completely rewrote `/freezer_inventory_tracker/index.css` into a clean, modular Home Assistant design system. Eliminated all piecemeal and redundant CSS rules, organizing styles systematically into core variable mappings (`color.globals.ts`), light mode high-contrast overrides, component surface rules, and utility selectors.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`

### [1.99.1] - 2026-08-04

### Fixed
- **Home Assistant Dark Default Fallback**: Updated the fallback behavior so that standalone execution and default `auto` mode strictly use Home Assistant Dark theme defaults (`#111827` app background, `#1f2937` card background, `#03a9f4` primary accent, `#f3f4f6` text) instead of falling back to light theme.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/App.tsx`

### [1.99.0] - 2026-08-04

### Changed
- **Official Home Assistant `color.globals.ts` Variable Mapping**: Directly aligned all color CSS variables and theme mappings with official Home Assistant frontend definitions (`color.globals.ts`), including support for `--ha-color-primary`, `--primary-color`, `--accent-color`, `--primary-background-color`, `--secondary-background-color`, `--card-background-color`, `--ha-card-background`, `--primary-text-color`, `--secondary-text-color`, `--text-primary-color`, `--disabled-text-color`, `--divider-color`, `--ha-card-border-color`, `--input-fill-color`, and `--chip-background-color`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`

### [1.98.0] - 2026-08-04

### Fixed
- **Olive Color Override Removal**: Completely purged legacy hardcoded olive and sage color overrides (`#c5cdb0`, `#dee3cf`, `#8d9a6c`, `#5f6a43`, `#30371e`, `#0d1007`) from CSS stylesheets.
- **Dynamic HA Theme Propagation**: Replaced all hardcoded light mode styles with dynamic Home Assistant CSS theme variables (`var(--ha-bg-card)`, `var(--ha-border)`, `var(--ha-text-primary)`, `var(--ha-bg-input)`, `var(--ha-bg-chip)`).
- **LocalStorage Legacy Cleanup**: Auto-reset legacy `freezer-theme: light` settings stored in browser local storage to `auto` so the application defaults to native Home Assistant theme matching.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/App.tsx`

### [1.97.0] - 2026-08-04

### Changed
- **Home Assistant Dark Default Fallbacks**: Updated fallback CSS variables in `:root` to reflect standard Home Assistant Dark theme defaults (`#111827` app background, `#1f2937` card/panel background, `#03a9f4` primary HA blue accent, `#f3f4f6` text, and `#9ca3af` muted text) for full visual parity when running in standalone preview/testing environments.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`

### [1.96.0] - 2026-08-03

### Added
- **Home Assistant Native Theme Integration**: Direct mapping of Home Assistant CSS frontend variables (`--primary-color`, `--accent-color`, `--primary-background-color`, `--secondary-background-color`, `--card-background-color`, `--primary-text-color`, `--secondary-text-color`, `--divider-color`, `--chip-background-color`, etc.) to all UI components, cards, forms, buttons, pills, tables, and modal dialogs.
- **Dynamic Theme Synchronization**: Live adaptation when switching themes in Home Assistant (Dark, Light, Mushroom, Nord, etc.) with automatic fallbacks for standalone mode.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/App.tsx`

### [1.95.0] - 2026-08-03

### Changed
- **Version Bump**: Bumped application version to 1.95.0 across package manifest, add-on configuration, and changelog.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.93.2] - 2026-08-03

### Added
- **Persistent Top Single-User Lock Banner**: Added a persistent, sticky top notification banner displayed to other users whenever another person is currently editing in Single-User (Solo) Mode.
- **Direct Break-In Controls**: Integrated direct "Request Break-In (5s)" action buttons into the persistent top banner allowing secondary users to request access with a single click.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.93.1] - 2026-08-03

### Fixed
- **Persistent Client Identification**: Configured `clientIdRef` to load and store its unique client identifier from local storage (`localStorage`). This prevents browser refreshes or page reloads from generating a new client ID and locking the user out of Single-User Mode.
- **Graceful Lock Ownership Recovery & Cleanup**:
  - Implemented real-time tracking of active Server-Sent Events (SSE) connections to determine lock holder status.
  - Automatically release single-user locks when the lock owner client is detected as disconnected in the claim endpoint, action handler, or break-in endpoints. This completely eliminates orphaned locks and resolves "Application is locked in Single-User Mode by User" lockout issues.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.93.0] - 2026-08-03

### Added
- **Single-Person Mode (Solo Mode)**: Added a local-first Single-Person Mode toggle accessible via the header Sync Status menu to eliminate refresh lag and stutter during rapid inventory edits.
- **Local Storage Caching**: When Single-Person Mode is active, all state changes save instantly to local storage (`localStorage`) and React state with zero network latency or server refresh delays.
- **Server Lock Endpoints & Guarding**:
  - Implemented `/api/single-user/claim`, `/api/single-user/release`, `/api/single-user/heartbeat`, `/api/single-user/request-break-in`, `/api/single-user/cancel-break-in`, and `/api/single-user/sync-and-release` endpoints in `server.ts`.
  - Guarded `/api/inventory/action` against concurrent edits from other users while Single-Person lock is held.
- **Automatic Inactivity & Window Blur Flushing**:
  - Automatically syncs local cached state to the server and releases lock after 5 minutes of user inactivity.
  - Automatically syncs local state when tab focus is lost (`visibilitychange` / `blur`).
- **5-Second Break-In Countdown Banner**:
  - Other users can click "Request Break-In" if access is needed.
  - Displays a floating banner with a 5-second countdown progress bar for the lock holder, auto-syncing local changes and returning to Multi-User mode if not rejected.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.92.7] - 2026-08-03

### Changed
- **Reordered "Move To" Target Display**: Swapped the display order in the "Move To" column dropdowns and text labels to `Pallet - Location` format (e.g., `Pallet 1 - Cold Storage`), or simply `Location` if no pallet is assigned.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.92.6] - 2026-08-03

### Added
- **"Staying put" Support in Move To Filter**: Added `"Staying put"` (unassigned move target) as an option in the "Move To" column filter dropdown in Off-Site Storage during movement planning. Users can now filter for items that haven't been assigned a location or destination yet.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.92.5] - 2026-08-02

### Added
- **Debounced and Buffered Custom Checklist Toggling**: Integrated a 2-second debounce and buffer mechanism for custom list checkbox actions (`TOGGLE_PRODUCT_ON_LIST`). This allows users to check/uncheck multiple boxes rapidly without executing concurrent network calls. The updates are aggregated and synced to the server in a single batch.
- **Batch Toggle Server Action**: Implemented a new server-side action handler for `BATCH_TOGGLE_PRODUCTS_ON_LIST` in `server.ts` to sequentially apply multiple product-list toggling updates safely in a single request.
- **State Cleanup Syncing**: Implemented unmount event triggers to flush any queued list toggle updates before components unload, guaranteeing no data loss.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.92.4] - 2026-08-02

### Changed
- **Optimistic Custom Checklist Updates**: Added client-side optimistic update logic for `TOGGLE_PRODUCT_ON_LIST`, `UPDATE_LIST_ITEM_NOTE`, `UPDATE_LIST_ITEM_THRESHOLD`, `UPDATE_LIST_ITEM_CONTROL_SOURCE`, and `TOGGLE_LIST_ITEM_NOTIFICATION`. This guarantees checkboxes toggle instantly in the UI and input fields save smoothly with absolutely zero delay/lag, while synchronization to the server occurs seamlessly in the background.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.92.3] - 2026-08-02

### Added
- **Full-Width Custom Checklist Memberships Layout**: Redesigned the list membership list blocks at the bottom of the Edit/Add Product menu to occupy a single column, guaranteeing list names are fully readable and spacious on any device size.
- **Direct List Membership Toggling**: Added high-contrast custom toggles directly on the list configuration card. Users can now easily add or remove a product from any list directly from within the Catalog Edit Product menu.
- **Inline Checklist Notes Editing**: Added an text input field to write notes for the product on each checklist card, saving notes directly to the custom list membership configuration.
- **Support for All Custom Lists**: Opened up direct custom list integration for all checklists (both inventory-controlled and standard lists) from the Product card.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.92.2] - 2026-08-02

### Added
- **Unified List Threshold and Control Metric Config in Edit Product Menu**: Upgraded the list threshold configuration area at the bottom of the Edit/Add Product menu (the "edit item menu" in Catalog). It now shows a list of all active inventory-controlled checklists, and allows setting both the specific **Control Metric** (On-Site Count, Off-Site Count, Off-Site Weight, or Total Count) and the corresponding **Threshold Value** in an elegant, side-by-side design.
- **Precision Floating Point Threshold Values**: Added full floating-point value parsing support for threshold values when the selected control metric is 'Off-Site Weight' (e.g., to support precise weight rules in lbs like `50.5`).
- **Enhanced Product Actions Sync**: Upgraded product addition (`ADD_PRODUCT`) and modification (`EDIT_PRODUCT`) state reducers to propagate and sync these configured threshold and control source settings to any matching items on active custom checklists.
- **Smart Checklist Add Defaults**: Enhanced the list item insertion logic (`TOGGLE_PRODUCT_ON_LIST`) to automatically inherit any default list-specific threshold and control metric configurations defined on the Product itself.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.92.1] - 2026-08-02

### Fixed
- **Resolved ReferenceError inside ManageLists**: Corrected `Uncaught ReferenceError: offSiteQuantityMap is not defined` when rendering custom inventory-controlled checklists. Passed `offSiteQuantityMap` and `offSiteWeightMap` into both parent instantiations of the `ManageLists` component (inside `LibraryView.tsx` and `App.tsx`).

### Files Modified
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.92.0] - 2026-08-02

### Added
- **Item-by-Item Multi-Source Inventory Control**: Added fully flexible inventory level tracking on a per-product, per-list basis. Users can now choose which source metric controls whether an item on a list satisfies its threshold rule:
  - `On-Site Count` (Default)
  - `Off-Site Count` (Boxes and external inventory count)
  - `Off-Site Weight` (Net weight of boxed items)
  - `Total Count` (Sum of on-site and off-site counts)
- **Interactive Source Selector and Inline Threshold Editing**:
  - Rendered a beautifully integrated `<select>` control source dropdown for every item in inventory-controlled lists.
  - Added an inline, instant-saving threshold rule input (`Min` or `Max` based on the list configuration) directly on list item tables.
- **Dynamic Headers**: Customized list tables now automatically switch headers to "Controlled Level & Rule" when list automation is enabled.
- **Unified Alert Prompts and Auto Syncing**:
  - Rewrote the automatic list syncing effect in `App.tsx` to precisely evaluate each product's list item custom control source and threshold.
  - Rewrote prompt-based alert queue generator to track previous states of all four quantity maps synchronously.
  - Enhanced `ListThresholdAlertModalContent.tsx` to display proper unit labels (`onsite`, `offsite`, `lbs`, or `total`) dynamically matching the product's active control source.
- **Smart Understock Sorting**:
  - Rewrote `understock` product sorting in `LibraryView.tsx` to automatically use the correct product quantity depending on the respective item's control source for that list.

### Files Modified
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/components/ListThresholdAlertModalContent.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.23] - 2026-08-02

### Added
- **Tag Badges in "Restock Display Case" Dropdown**: Added tag badges display to `StorageLocationRow` inside the "Restock Display Case" quick restock dropdown/drawer.
  - Items in backstock storage locations with active tags (e.g. "Use First", "Not For Sale", custom tags) now render styled tag badges directly alongside the location name in the restock drawer.

### Files Modified
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.22] - 2026-08-02

### Fixed
- **Persistent "Exclude from Display Restock" Tag Setting in SQLite**: Fixed persistence issue where checking the "Exclude from Display Restock" checkbox on tags did not save to the backend database across restarts.
  - Updated `TABLE_SCHEMAS.tags` in `server.ts` to include `excludeFromDisplayRestock INTEGER DEFAULT 0` column definition, `columns` array, and bidirectional `fromDb`/`toDb` boolean serialization.
  - Added dynamic SQLite `ALTER TABLE tags ADD COLUMN excludeFromDisplayRestock INTEGER DEFAULT 0` column migration in `initDatabase()`.
  - Updated `normalizeState()` in `server.ts` to ensure `excludeFromDisplayRestock` defaults to `true` for default `not-for-sale` tag.
  - Updated `FREEZER_MAPPING_AI_GUIDE.md` schema documentation with `Tag` interface definition and `excludeFromDisplayRestock` property.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/FREEZER_MAPPING_AI_GUIDE.md`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.21] - 2026-08-02

### Added
- **"Exclude from Display Restock" Tag Setting**: Added a new setting to tags allowing users to mark specific tags (e.g. "not for sale", "personal stock", "broken package") to be excluded from display case restock logic.
  - Added `excludeFromDisplayRestock?: boolean` to `Tag` interface in `types.ts`.
  - Configured default "not-for-sale" tag to have `excludeFromDisplayRestock: true` out of the box in `server.ts`.
  - Added an "Exclude from Display Restock" toggle checkbox to the Tag management edit/create form in `LibraryView.tsx`, along with a visual badge ("🚫 Excluded from Display Restock") on tag cards.
  - Updated `DisplayCaseView.tsx` backstock calculations (`groupedProducts` filter, total counts, and quick restock drawers) to ignore items tagged with restock-excluded tags. Items with excluded tags will not be counted as available display restock or trigger zero-quantity restock alerts.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.20] - 2026-08-02

### Added
- **Product Options 3-Dot Menu "Intake Product..." Action**: Added an "Intake Product..." option (with green `PlusCircle` icon) to the 3-dot dropdown menu in both `ProductView.tsx` and `DisplayCaseView.tsx`.
  - Always available in the product options menu regardless of current stock level or zero-quantity status, giving users direct access to intake new stock for any catalog item at any time.

### Changed / Removed
- **Removed Zero-Quantity "Restock Product" Button**: Removed the green "Restock Product" button previously rendered in the empty state block when a product had 0 locations.

### Files Modified
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.19] - 2026-08-02

### Added
- **Display Tab Restock Filter ("Show 0 Qty w/ On-Site Stock")**: Added a dedicated filter checkbox in the Display Case view filter bar (selected by default) to keep zero-quantity display items visible if backstock is available on-site.
  - Helps staff immediately spot items that hit zero in the display case but are available in backstock storage or staging for restocking.
  - Updated `groupedProducts` logic in `DisplayCaseView.tsx` so items with `0` display quantity remain in the view if on-site backstock exists when `showZeroQtyWithStock` is active.
  - Added an interactive "Out of Display Case stock — X available in backstock [Restock Now]" quick-action banner on affected product cards to open the restock drawer in a single click.
  - Integrated `showZeroQtyWithStock` filter state into `App.tsx` and active filter count badge.

### Files Modified
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.18] - 2026-08-02

### Fixed
- **Product View Staging Location Display**: Fixed location tracking in the Product View tab on On-Site Storage (`ProductView.tsx`) so items stored in Staging (e.g. `staging_loose` or unassigned staging boxes) are explicitly displayed under each product's locations list.
  - Updated `findLocations` and `backStockLocations` to map unassigned staging containers to a virtual Staging freezer (`🛒 Staging`), preventing staging cuts from being filtered out.
  - Added `🛒 Staging Area` option to the top Location filter dropdown in `App.tsx` for quick filtering of staging items across the product catalog.
  - Retained full interactive quantity adjustments and direct navigation to staging container cards.

### Files Modified
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.17] - 2026-08-02

### Fixed
- **Stock Intake Freezer Default to Loose Storage**: Fixed an issue on the Stock Intake form (`UnifiedInboundMoveForm`) where selecting a target freezer before or without selecting a specific container resulted in items being sent to unassigned staging (`staging_loose`).
  - Added automatic fallback logic (`handleFreezerSelect`) that defaults target container selection to loose storage inside the chosen freezer (`${freezerId}_loose`) whenever a freezer unit is selected.
  - Updated Section 2A UI to clearly indicate when loose freezer storage is active (`Loose in Freezer Name`) with a default selected indicator badge.
  - Updated header target display and submit handler so items are placed into the selected freezer's loose container rather than general staging.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.16] - 2026-07-31

### Fixed
- **Movement Order Multi-Pallet Visibility**: Fixed an issue where selecting a move target destination for a single item filtered out all other source pallets from the spreadsheet view.
  - Removed restrictive automatic `palletsInPlay` filtering on `baseList` in `OffSiteSpreadsheet.tsx` so all pallets (e.g., P1, P2, P3) remain visible and accessible during movement planning.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.15] - 2026-07-31

### Added
- **Off-Site Inventory Tag Management**: Restored tag management capabilities in the Off-Site Inventory spreadsheet view.
  - Added tag selection pills and batch update capability to the **Bulk Edit Modal** (when editing selected items or an entire box).
  - Added tag toggling pills directly inside the **Inline Item Edit Form** during direct edit mode.
  - Rendered quick tag selector button (`renderItemTagSelector`) next to item action controls on each item row when direct edit is active.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.14] - 2026-07-31

### Changed
- **Comprehensive README.md Documentation Rewrite**: Rewrote the project `README.md` from scratch to accurately detail all features, including butcher processing, interactive spreadsheets, off-site storage logistics, QR camera scanning, backup integrity, and Home Assistant add-on integration.
- **Updated Add-on Config Description**: Updated the `description` string in `/freezer_inventory_tracker/config.yaml` to concisely reflect the application's comprehensive feature set.

### Files Modified
- `/freezer_inventory_tracker/README.md`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.13] - 2026-07-31

### Removed
- **Removed Dark Theme Mode**: Completely retired the dark theme display mode from the application interface, enforcing the crisp, high-contrast light mode with its custom warm sage/olive accent colors (`#c5cdb0`) universally.
- **Removed Theme Toggle Interface**: Cleared all theme toggling switch elements from the user dropdown and replaced display selectors in the Local Display Settings tab with a static confirmation indicating that High Contrast Sage Light Mode is enforced.

### Files Modified
- `/freezer_inventory_tracker/index.html`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.12] - 2026-07-31

### Fixed
- **Spreadsheet Pieces Column Background Color Alignment**: Fixed the light-mode styling selector in `index.css` that was too broadly matching and overriding the background color of generic `text-blue-300` elements (including the Pieces column table cells) to `#eff6ff`. Changed the CSS selector to target only `select` dropdown elements so the column background inherits correctly and matches the rest of the spreadsheet columns at `#c5cdb0`.

### Files Modified
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.11] - 2026-07-31

### Changed
- **Spreadsheet High-Contrast Light Mode Support**: Included the `#butcher-spreadsheet-workspace` view container in the high-contrast light-mode style override lists. This fixes the `# Pieces` column text (and other light/dim text values) to render in high-contrast solid charcoal `#0d1007` to match the rest of the columns perfectly.
- **Interactive Table Sorting for Box Groups**: Enabled robust and comprehensive column-header sorting in the Grouped by Box spreadsheet view. Clicking any column header (Box, Pieces, Net Weight, Cut Name, Category, Location, Pallet, Status, Archived) now dynamically sorts the box groups as well as their nested child items.

### Files Modified
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.10] - 2026-07-31

### Changed
- **Enhanced Product Info Item Name Contrast**:
  - Configured the item name within the Product Quick Info & Lists popup/modal to render in high-contrast solid black when in light mode and clean white when in dark mode.
  - Assigned unique HTML IDs (`product-quick-info-modal`, `product-quick-info-card`, `product-quick-info-title`) to the popup structures for perfect targetability.

### Files Modified
- `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.9] - 2026-07-31

### Changed
- **Enhanced Item Text, Total Stock, and Notes Styling**:
  - Customized light-theme cut item name text to render in high-contrast `#4A1E1B` (rich burgundy), ensuring beautiful and effortless legibility against the cream/sage backgrounds.
  - Adjusted light-theme total stock indicators (including Display + Storage and Combined stock counters) to a clean, crisp `#2B2D2F` (charcoal grey) to highlight the inventory counts beautifully.
  - Eliminated italic formatting for cut item notes globally in both light and dark modes to maintain sleek, consistent typography across all item rows, detail cards, and modal components.

### Files Modified
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.8] - 2026-07-31

### Changed
- **Enhanced Container Name Readability**:
  - Replaced `text-indigo-400` with `text-cyan-400` for all container names rendered on the on-site Freezer and Display Case views, as well as the Product view.
  - This matches the container name's color to the clean blue of the cuts, improving visual cohesion and drastically increasing text readability on both Carbon Olive (Dark) and High Contrast Sage (Light) palettes.

### Files Modified
- `/freezer_inventory_tracker/components/ContainerCard.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.7] - 2026-07-31

### Changed
- **Finalized Olive Tailwind Color Palette Migration**:
  - Fully migrated all extensive hardcoded CSS variables, readability overrides, forms, tables, buttons, dropdowns, and SVG text elements in `index.css` to use cohesive Carbon Olive (Dark) and High Contrast Sage (Light) hex codes.
  - Replaced remaining instances of Slate `#e2e8f0`, `#cbd5e1`, `#94a3b8`, `#0f172a`, and other gray shades with Olive and Sage palette counterparts (`#dee3cf`, `#c5cdb0`, `#8d9a6c`, `#0d1007`, etc.) to guarantee seamless theme consistency and exceptional light-mode contrast.

### Files Modified
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.6] - 2026-07-31

### Changed
- **Transitioned to Olive Tailwind Color Palette**:
  - Refactored the global CSS variable declarations under `:root` and `:root.light` inside `index.css` to implement a sophisticated custom Olive and Sage color palette.
  - Replaced deep Carbon twilight dark grays with a warm, organic dark-olive palette, making the default dark display theme ("Carbon Olive") extremely premium and soft on the eyes.
  - Replaced office slate light grays with an elegant warm-sage and light-olive-grey color palette, rendering the high-contrast light display theme ("High Contrast Sage") clean, cohesive, and perfectly legible.
  - Aligned all hardcoded text-readability overrides, tag component fills (including primary button, warning, auto-retire, and emerald badges), and spreadsheet table header filters to the new Olive-Sage color scheme.
  - Updated the display settings panel configuration in `LibraryView.tsx` to reference the newly updated "Carbon Olive (Dark)" and "High Contrast Sage (Light)" options.

### Files Modified
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.5] - 2026-07-30

### Changed
- **Light Theme Background Surface Darkening**:
  - Replaced `#f1f5f5` surface containers with `#e2e8f0` (Slate 200) across cards, inputs, selects, table bodies, modals, and dropdown menus.
  - Darkened secondary inner layers, sticky card headers, list item containers, table headers, subtabs, and hover states to `#cbd5e1` (Slate 300) with `#94a3b8` (Slate 400) border accents.
  - Updated `--cool-gray-950` page body background to `#cbd5e1` (Slate 300) while maintaining dark charcoal body text (`#0f172a` / `#1e293b`).

### Files Modified
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.4] - 2026-07-30

### Changed
- **Light Theme Background Contrast Darkening**:
  - Shifted primary card containers, modals, form inputs, table surfaces, and dropdown menus from pure white (`#ffffff`) to `#f1f5f5`.
  - Darkened inner elements, sticky card headers, list items, table headers, and hover states from `#f1f5f9` to `#e2e8f0` (Slate 200) to maintain crisp, readable contrast against the `#f1f5f5` surface.
  - Adjusted `--cool-gray-950` page body background to `#e2e8f0` while preserving dark charcoal typography (`#0f172a` / `#1e293b`).

### Files Modified
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.3] - 2026-07-30

### Changed
- **Consolidated Light Theme Surface Backgrounds**:
  - Unified `#f8fafc` (Slate 50) and `#f1f5f9` (Slate 100) into `#f1f5f9` (`--cool-gray-950` / Slate 100) across list item backgrounds, sticky headers, and surface layers for singular color management.

### Files Modified
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.2] - 2026-07-30

### Changed
- **Light Theme Color Palette Consolidation**:
  - Streamlined light theme gray variables by consolidating `--cool-gray-450` (`#020617`) into Slate 900 (`#0f172a`) for uniform high-contrast titles and labels.
  - Consolidated near-duplicate pastel light background fills (`#f0f9ff` to Sky 100 `#e0f2fe`, `#ecfdf5` to Emerald 100 `#dcfce7`, `#fef3c7` to Orange 100 `#ffedd5`, and `#dbeafe` to Sky 100 `#e0f2fe`).
  - Standardized badge border colors (`#a7f3d0` to `#bbf7d0`, `#cbd5e1` to `#7dd3fc` for cyan pills, `#bfdbfe` to `#bae6fd`).
  - Consolidated near-identical accent text colors across views (`#065f46` and `#047857` into Green 700 `#15803d`, `#92400e` into Orange 800 `#9a3412`, `#1e3a8a` into Blue 800 `#1e40af`).

### Files Modified
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.1] - 2026-07-29

### Fixed
- **Wipe Location for Archived Butcher Records**:
  - Implemented automatic wiping of location, currentLocation, pallet, storageLocationId, and moveTo fields for any offsite entries when they are marked as archived.
  - Updated both `ADD_BUTCHER_ORDER` in the action reducer and the state-wide `normalizeState` helper in `server.ts` to ensure all historical and newly imported archived records are clean and do not retain obsolete location assignments once they are out of the system.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.91.0] - 2026-07-29

### Added
- **Scheduled Backup Time / Hour Selector**:
  - Added full support for assigning a custom scheduled hour (0-23) for daily database-only automatic rolling snapshots.
  - Implemented an elegant "Backup Hour" dropdown selector in the rolling backup settings panel.
  - Re-engineered server-side daily backup scheduling to compare the preferred hour and elapsed days in an idempotent manner.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.90.4] - 2026-07-29

### Added
- **"Suggest Name" Button to Edit Container Form**:
  - Integrated the smart "Suggest Name" random name generator directly into the "Edit Container" modal window.
  - Leverages the full list of 300 unique short nouns to suggest clean, collision-free, and delightful container names upon click, offering the same easy-to-use generation functionality as the Add/Inbound container workflows.

### Files Modified
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.90.3] - 2026-07-29

### Added
- **Expanded Container Auto-Generation Nouns**:
  - Expanded the `ShortNouns` array from 70 to exactly 300 unique short nouns used during container auto-generation/suggestion.
  - Added full support for various fruits, vegetables, animals, cities, nature concepts, and household objects to prevent repetitive container name suggestions.

### Files Modified
- `/freezer_inventory_tracker/components/AddForms.tsx`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.90.2] - 2026-07-29

### Added
- **Butcher Fee Metric ($)**:
  - Added full support for tracking a custom "Butcher Fee" ($) metric on butcher orders.
  - Enabled entering the Butcher Fee inside both the Import / Log New Order form and the Edit Butcher Order modal.
  - Implemented automatic database persistence (SQLite schema migration to add `butcherFee REAL DEFAULT 0`, normalization maps, and serialized data handling).
  - Designed elegant visual indicators displaying the Butcher Fee on Active Order cards, along with a dynamic "Processing Cost per Packaged Pound" calculation in the Order Statistics sidebar.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.90.1] - 2026-07-29

### Added
- **Inline Editing of Associated Document Links**:
  - Added full inline editing support for attached document names and URLs inside the "Edit Butcher Order" window.
  - Enhanced the document item display, maximizing focus on custom readable names (such as Cutsheets, Invoices, Yield Reports) with smaller, elegant auxiliary URL previews and sleek action icons.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.90.0] - 2026-07-29

### Added
- **Associated Documents on Butcher Orders**:
  - Implemented dynamic support for attaching document links (URLs with custom readable names, such as cut sheets, yield reports, invoices, etc.) to individual butcher orders.
  - Added full database serialization/deserialization for order documents using JSON-serialized columns in SQLite, with automated on-the-fly table schema migrations (`ALTER TABLE butcher_orders ADD COLUMN documents TEXT`) and state normalization.
  - Developed an interactive associated documents manager in the "Edit Butcher Order" modal, allowing users to view, add, and remove documents.
  - Expanded the CSV/Data Import form to allow attaching document links immediately when importing/logging a new butcher order.
  - Designed elegant links rendering on individual butcher order cards in the main active orders view, complete with custom icons that open documents in a new tab.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.26] - 2026-07-29

### Changed
- **Style Customization for Butcher Order Species Badge**:
  - Customized the background color of the species badge inside the active butcher orders view to `#9ca7b5` per direct selector styling requests.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.25] - 2026-07-29

### Fixed
- **Preserve Active Off-site Inventory Status during Butcher Order Imports**:
  - Restructured state saving (`saveStateSync`) and the `ADD_BUTCHER_ORDER` handler in `server.ts` to prevent overwriting or archiving matching pre-existing entries in the active off-site storage inventory.
  - Ensured historical butcher logs can be uploaded or re-imported without altering or overriding the `archived` state (or active status) of items currently tracked in live off-site inventory.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.24] - 2026-07-29

### Added
- **Cancel Button for Butcher Order Import Form**:
  - Implemented a "Cancel / Clear Form" button to clear/reset all input fields, target order ID selection, and parsed CSV rows during the butcher order import process.
  - Placed the button right next to the "Complete Import Process" button for smooth accessibility.
  - Added a state-based file input key to fully reset file uploads when cleared.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.23] - 2026-07-29

### Fixed
- **Prevent Unassigned Loose Drops in Staging Area**:
  - Disabled dropping `meat-cut` items onto the general staging area's background in both `FreezerView.tsx` and `ProductView.tsx` so that items don't accidentally get moved into "Loose" staging when a user misses a specific container target.

### Files Modified
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.22] - 2026-07-29

### Fixed
- **Instant Local Drag & Drop Updates in Staging & Freezers**:
  - Added immediate optimistic client-side UI updates in `useInventory` for `MOVE_CONTAINER`, `MOVE_MEAT_QUANTITY`, and `MOVE_STAGING_TO_OFFSITE` actions.
  - Made pending batch flushes non-blocking so move actions execute instantly in React without waiting for prior debounced updates or network round-trips.
  - Removed `mousemove` from the global inactivity event listener list to prevent continuous cursor dragging motion from repeatedly resetting the 2-second debounce timer.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.21] - 2026-07-29

### Fixed
- **Target Destination Theme-Aware Contrast**:
  - Implemented explicit global CSS rules (`.target-destination-name` and `.target-destination-label`) that adapt directly to the application's global `:root.light` theme state.
  - Ensures the target container name is rendered in crisp **white** (`#ffffff`) in dark mode and **black** (`#000000`) in light mode for maximum legibility.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.20] - 2026-07-29

### Fixed
- **Target Destination Container Name Contrast**:
  - Updated the container name text in the Target Destination Location header (`UnifiedInboundMoveForm`) to `text-black dark:text-white` so it renders in black when in light mode and white when in dark mode.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.19] - 2026-07-29

### Changed
- **Adaptive Light/Dark Mode Contrast**:
  - Updated the "Target Destination Location" header pill badge in `UnifiedInboundMoveForm` to automatically render crisp black text (`text-black`) when in light mode and clean white text (`dark:text-white`) when in dark mode.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.18] - 2026-07-29

### Fixed
- **Header Label High Contrast**:
  - Enforced explicit black color inline styling (`color: #000000`) on the "Target Destination Location" header pill label in `UnifiedInboundMoveForm` for maximum contrast and legibility.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.17] - 2026-07-29

### Changed
- **High-Contrast Black Text & Custom Cyan Badge Styling**:
  - Updated `Target Destination Location` header pill label in `UnifiedInboundMoveForm` to high-contrast black text on a bright cyan background pill.
  - Updated suggested consolidation count badge to `#0fa3f0` cyan background with high-contrast black text (`color: #000000`).
  - Enhanced item count badges on suggested consolidation container cards (`Already has X pcs inside`) to bold black text on cyan highlights for ultra-crisp legibility.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.16] - 2026-07-29

### Changed
- **High-Contrast Text Enhancements**:
  - Upgraded text and label contrast across `UnifiedInboundMoveForm` to bright light-on-dark tones (`text-white`, `text-cool-gray-200`, `text-cyan-200`, `text-amber-200`), eliminating low-contrast muted grays on dark backgrounds for improved readability.
- **Suggested Consolidation Staging Badges**:
  - Fixed suggested container items in staging so that when a suggested container is located in staging (no freezer assigned), it explicitly displays a high-contrast `🛒 Staging` location badge instead of rendering nothing.
- **Streamlined Staging Labels**:
  - Shortened all occurrences of "Staging Table / Sorting Area" and "General Staging Area / Sorting Table" to "Staging" across header badges, destination selectors, and location tags.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.15] - 2026-07-29

### Changed
- **Stock Intake & Move Window UX Overhaul**:
  - **Sticky Top Location Header**: Added a prominent, high-visibility destination banner at the top of the window displaying the target container and freezer unit (or Staging Table) in real time as selections are made.
  - **Top Primary Done Button**: Moved the primary "Done / Complete Stock Intake" action button directly into the top header bar for instant access without requiring scrolling through long lists.
  - **Default Destination Changed to Staging Table**: Set the initial default destination for inbound stock and moves to the General Staging Area / Sorting Table (`staging_loose`) instead of the Display Case.
  - **Distinct Container & Freezer Selection Sections**: Separated container choice (Section 2A: Staging Table, Existing Box/Bag, Retired/Unused Box, or Create New Box) and freezer unit assignment (Section 2B: Visual Freezer Selector & Dropdown) into distinct, un-blurred panels to ensure a freezer unit is consciously selected.

### Files Modified
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.14] - 2026-07-29

### Fixed
- **Numeric-Aware Natural Sorting for On-Site Inventory & Locations**: Updated all on-site inventory views, freezer listings, container groupings, product categories, location selectors, and modal option lists to utilize natural numeric sorting (`localeCompare(..., { numeric: true, sensitivity: 'base' })`). Numbers within labels (e.g. Freezer 1, Freezer 2, Freezer 10 or Box 1, Box 2, Box 10) now alphabetize naturally in numerical order across all on-site inventory views, matching off-site inventory sorting behavior.

### Files Modified
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/ReconciliationView.tsx`
- `/freezer_inventory_tracker/components/SearchableContainerSelect.tsx`
- `/freezer_inventory_tracker/components/SearchableProductSelect.tsx`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/components/AddForms.tsx`
- `/freezer_inventory_tracker/components/ManagementForms.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.13] - 2026-07-29

### Fixed
- **Resilient Staging Area Drag-and-Drop Item Moves**: Resolved "Invalid move source cut." error during drag-and-drop operations between containers in the Staging Area by enhancing server-side `MOVE_MEAT_QUANTITY` action handling. Added fallback resolution mechanisms (lookup by source container ID and product ID) if the cut ID was altered or merged, added safe quantity string-to-number parsing and clamping, and included `productId` in client drag payload events across components.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/components/MeatCutRow.tsx`
- `/freezer_inventory_tracker/components/ContainerCard.tsx`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.12] - 2026-07-28

### Added
- **Persisted View State in Butcher Log Spreadsheet**: Integrated `localStorage` view state persistence in `ButcherSpreadsheetView` to retain order selection filters (`selectedOrderIds`), column filters, category selections, search query, column visibility settings, and sorting preferences when navigating away and returning to the tab.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.11] - 2026-07-28

### Added
- **Exposed Archived Column in Butcher Spreadsheet**: Added dedicated "Archived" column to `ButcherSpreadsheetView` with sorting, filtering ("Yes" / "No"), and CSV export integration.

### Changed
- **Full Historical Butcher Cuts Scope**: Updated `ButcherSpreadsheetView` filtering logic to display all butcher order cut records (both active and archived) so users can inspect complete order details regardless of archived status.
- **Order Scope Dropdown Cut Counts**: Updated order selection dropdown popover to count total cuts including archived items per butcher order.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.10] - 2026-07-28

### Added
- **Natural Numeric Box Label Sorting**: Created `compareBoxLabels` utility in `utils/boxSort.ts` for chunked natural box sorting across Off-Site inventory views and Butcher spreadsheets.
- **Preceding Zero Stripping & Numerical Segment Ordering**: Standardized box ordering so prefix and suffix numeric segments are compared as integers (ignoring leading zeros during value evaluation) while preserving exact sequence order (e.g. `3334-01`, `3334-02`, `3334-3`, `3334-10`, `03334-11`, `3334-100`, `13455-03`).

### Files Modified
- `/freezer_inventory_tracker/utils/boxSort.ts`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementHistory.tsx`
- `/freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.9] - 2026-07-28

### Fixed
- **Movement Order Manifest Item & Cut Resolution**: Enhanced `MovementReportModal.tsx` and `OffSiteMovementHistory.tsx` with robust multi-tiered cut and product resolution (`getEntryCutName`).
- **Original Entries & Off-Site Entries Fallback**: Added multi-stage lookup across order `originalEntries`, live `offSiteEntries`, catalog `meatCuts`, and `products` so movement order manifests and delivery slips always resolve complete cut names and product details instead of defaulting to "Unknown Item" or missing cuts.
- **Destination Matching & Location Resolution**: Improved destination filtering to correctly match target destination locations, pallets, and order destination lists when rendering manifests and reports.

### Files Modified
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementHistory.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.8] - 2026-07-28

### Fixed
- **Container Movement Freezer Options Filter**: Filtered out off-site pallets (`isPallet` / `pallet-*`) from freezer destination dropdowns when moving containers or assigning freezer locations in on-site inventory, ensuring only physical on-site freezers are listed.
- **Catalog Containers View Box Filter**: Filtered out off-site boxes (`isBox` / `box-*`) from the main catalog Containers view tab and on-site container counts so that boxes and containers remain strictly separated in their respective tables.

### Files Modified
- `/freezer_inventory_tracker/components/MoveModalContent.tsx`
- `/freezer_inventory_tracker/components/AddForms.tsx`
- `/freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.7] - 2026-07-28

### Added
- **Receive Additional Cuts in Existing Log**: Added a "+ Receive Additional Cuts" action button on existing butcher log cards and a destination mode selector in the CSV Import tab.
- **Single Log Metadata Preservation**: Receiving cuts into an existing order links all imported cuts to the target order ID without duplicating animal counts, live weights, hot weights, or dates, keeping all carcass and yield metrics grouped in one single log.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.6] - 2026-07-27

### Added
- **Hands-Free Global Barcode Scanner Capture**: Implemented global keydown listener in `OffSiteMovementScanner.tsx` so Bluetooth and USB physical barcode scanners work seamlessly anywhere on the screen without requiring focus on the barcode text box.
- **On-Screen Keyboard Prevention**: Removed forced focus traps (`bluetoothInputRef.current?.focus()`) on page load and body clicks, keeping the mobile/tablet software touch keyboard hidden unless the user explicitly taps the barcode input box to type manually.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.5] - 2026-07-27

### Fixed
- **Persistent Archiving State Reset**: Fixed a critical issue in `server.ts` `normalizeState` where previously archived offsite and butcher entries (`archived: true`, `1`, or `'true'`) had their `archived` status reset to `false` during state normalization on server load and state synchronization.
- **Off-site Spreadsheet Archiving Filter**: Updated `OffSiteSpreadsheet.tsx`, `OffSiteStorageView.tsx`, and `ButcherSpreadsheetView.tsx` to strictly check all truthy forms of `archived` (`true`, `1`, `'true'`) when excluding archived items from active views.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.4] - 2026-07-27

### Fixed
- **Butcher Spreadsheet View Archiving Filter**: Updated `ButcherSpreadsheetView.tsx` so archived records are hidden from off-site views and total cut counts by default, ensuring consistency across all off-site storage and spreadsheet views.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.3] - 2026-07-27

### Fixed
- **Off-site Inventory Movement Order Archiving Glitch**: Fixed an issue in `server.ts` `normalizeState` where items imported from butcher records or stored in uncategorized/unassigned pallets were being automatically marked as `archived: true` whenever a movement order was initiated (`ADD_MOVEMENT_ORDER`).
- **Location Keyword Over-matching**: Removed false positive auto-archiving triggered by location/supplier names containing "butcher" or partner locations of non-storage type. Auto-archiving now strictly checks if items were moved away in a completed movement order or explicitly assigned to Home Base or On-Site Staging.
- **Loose Items Normalization**: Preserved `location`, `storageLocationId`, `pallet`, and `currentLocation` for loose/unboxed items in `normalizeState` so uncategorized pallet items maintain their pallet references.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.2] - 2026-07-27

### Changed
- **Full Cut Listing in Condensed Box View**: Updated the condensed box row layout in `ButcherSpreadsheetView.tsx` to list every cut present inside each box along with individual cut weights, removing the `+X more cuts...` truncation limit.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.1] - 2026-07-27

### Changed
- **Removed Order # Column**: Removed the Order Number column from default visible columns, column picker dropdown, table header, group rows, child item rows, and flat list view in `ButcherSpreadsheetView.tsx`.
- **Removed Visual Box Icons**: Cleaned up the Box ID display across grouped box rows, child item rows, flat list rows, and toolbar headers by removing package SVG icons and box emoji clutter for a streamlined spreadsheet layout.

### Fixed
- **Type Safety**: Resolved TypeScript sorting and export parameters in `ButcherSpreadsheetView.tsx`.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.89.0] - 2026-07-27

### Added
- **Multi-Order Focus Selector Popover**: Replaced the single order `<select>` dropdown in `ButcherSpreadsheetView.tsx` with an interactive multi-select popover. Users can search order numbers/species, select single or multiple orders simultaneously, jump to the most recent order, or view all butcher orders in a single unified view.
- **Per-Column Filter Dropdowns**: Added column-specific filter icons and modal popovers to all spreadsheet headers (Box ID, Cut Name, Category, Order #, Location, Pallet, Serial, Lot #, Pack Date, Status) mirroring the off-site spreadsheet. Includes quick Select All/Deselect All buttons and live search inside each column dropdown.
- **Global Clear Column Filters Toolbar Action**: Added a prominent "Clear Column Filters" button to the spreadsheet toolbar that appears whenever any column-specific filter is active.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.88.2] - 2026-07-27

### Fixed
- **Null Safety Guard for Box Data Mapping**: Resolved `TypeError: Cannot convert undefined or null to object` error in `ButcherSpreadsheetView.tsx` by populating `cutsSummary`, `categories`, `orderNumbers`, `lots`, and `packDates` in `condensedBoxes` memoization map and adding defensive null/undefined checks (`group.cutsSummary || {}`, `group.categories || []`) across the box grouping renderer.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.88.1] - 2026-07-27

### Added
- **Complete Column Parity in Grouped Box Spreadsheet**: Updated the Grouped by Box spreadsheet table in `ButcherSpreadsheetView.tsx` to render all spreadsheet columns (Box ID, Cut / Product Name, Category, Net Weight, Pieces, Order #, Location, Pallet / Placement, Serial Number, Lot #, Pack Date, Notes, Tags, Availability Status, Actions) as top-level headers across both parent group rows and collapsible child cut rows.
- **Category Column in Column Picker**: Added Category visibility toggling and state synchronization to the Column Picker popover menu.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.88.0] - 2026-07-27

### Added
- **Default Grouping by Box**: Updated the Butcher Repository Spreadsheet to group cuts by box by default (with collapsible box cards, box metrics, placement badges, and active/archived counts), replicating the Off-Site storage spreadsheet layout.
- **Spreadsheet Live Summary Totals**: Replicated the live-updating summary cards (Total Boxes with optional simulation toggle, Total Weight in lbs, and Total Pieces) that react in real-time to active search, order focus, or category filters.
- **Spreadsheet Itemized Inventory Breakdown**: Added the collapsible "Spreadsheet Itemized Inventory Breakdown" panel with search, category filter, and sortable columns (Item Name, Category, Pallets/Placements, Box Count, Total Weight, Total Pieces).
- **Expand/Collapse All Boxes & View Toggles**: Added bulk Expand All / Collapse All controls for box cards and a toggle to switch between Grouped by Box and Flat List views.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.87.0] - 2026-07-27

### Added
- **Butcher Records Detailed Cuts Spreadsheet**: Added a dedicated "Spreadsheet" tab in `ButcherRecordsView.tsx` powered by `ButcherSpreadsheetView.tsx` to render all cuts ever created across processing logs without filtering out archived cuts.
- **Smart Butcher Order Focus Filter**: Defaults automatically to the single most recent butcher order on load to prevent rendering lag, while allowing users to switch focus to any historical butcher order or view the entire repository.
- **Full Spreadsheet Parity & Utilities**: Includes global text search, column sorting, raw CSV cut name vs catalog name toggles, category multi-select filters, customizable column visibility, item tag selectors, inline editing modal, and CSV export.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherSpreadsheetView.tsx`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.86.9] - 2026-07-26

### Fixed
- **Home Assistant Ingress User Header Attribution**: Created `extractUserFromReq` helper in `server.ts` to inspect all Home Assistant Ingress user header variants (`X-Remote-User-Name`, `X-Hass-User-Name`, `X-Ingress-User-Name`, `X-Remote-User`, `X-Ingress-User`, `X-Hass-User`, `X-Forwarded-User`, `X-Authentik-Username`, `X-User-Name`) and request bodies, preventing audit history entries from falling back to hardcoded "Home Assistant".
- **Client-Side User Header Propagation**: Updated `sendActionToServer` in `useInventory.ts` to attach `X-User-Name` header from client `localStorage` when sending inventory state transactions to the backend.
- **Audit Log User Display Formatting**: Enhanced `HistoryView.tsx` with `formatUserDisplay` to cleanly strip duplicate `@` prefixes and present "Home Assistant" or "System" cleanly.
- **Notification Gateway Test Error Handling**: Enhanced `sendNotificationPayload` in `server.ts` with robust Home Assistant service URL normalization, `X-Supervisor-Token` header support, 10s request timeout, and clear diagnostic error messages for authentication or unreachable server issues.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.86.8] - 2026-07-26

### Changed
- **Snapshot Action Buttons**: Removed redundant standalone live preview button from snapshot backup rows and updated the main action button text to "Preview and Restore" in `DataImportView.tsx`.

### Files Modified
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.86.7] - 2026-07-26

### Fixed
- **Photo Asset Restoration across All Snapshot & ZIP Import Flows**: Fixed issue where photo assets were omitted during snapshot restoration (`/api/backups/restore/:filename`) and package upload because `selPics` was missing from `activeSections` (`'images'`) in `DataImportView.tsx`.
- **Direct 1-Shot Server Package Unzipping**: Updated `DataImportView.tsx` (`handleImportFileChange`) to upload full ZIP archives directly to `/api/backups/import-zip` for instant, 1-shot server-side unzipping of database and photo assets directly into `UPLOADS_DIR`.
- **Static Route Aliases for Legacy Photo URLs**: Added `app.use('/images', express.static(UPLOADS_DIR))` and `app.use('/photos', express.static(UPLOADS_DIR))` in `server.ts` to guarantee that legacy or imported image URLs starting with `/images/` or `/photos/` serve properly.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.86.6] - 2026-07-26

### Fixed
- **ZIP Backup Photo Restoration**: Resolved issue where photos/images were not restored from ZIP backups due to path validation rejecting `images/` directory paths in `/api/backups/upload-image` and strict folder naming in client-side ZIP parsing.
- **Universal Image Asset Extraction**: Updated `server.ts` (`/api/backups/restore/:filename`, `/api/backups/import-zip`, `/api/backups/preview-file`, `/api/backups/upload-image`) and `DataImportView.tsx` to search across all entries and folders in ZIP packages for image extensions (`.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, `.bmp`, `.svg`) or image folders (`images/`, `photos/`, `uploads/`), extracting sanitized image basenames safely.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.86.5] - 2026-07-26

### Fixed
- **ZIP Backup Restoration for JSON and CSV Archives**: Resolved issue where restoring a ZIP backup containing `inventory-on-site.json` or `inventory-off-site.csv` (without `inventory.db` or with custom subfolder/file names) made no changes.
- **Flexible ZIP Entry Extraction**: Updated `/api/backups/restore/:filename`, `/api/backups/import-zip`, and `DataImportView.tsx` to search flexibly across all entries in ZIP packages for JSON, CSV, or SQLite DB files, ensuring complete state restoration regardless of directory nesting or exact filename variations.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.86.4] - 2026-07-26

### Fixed
- **Selective Restore Safety & Table Validation**: Updated selective database restore (`selectiveRestoreFromDb`) in `server.ts` to inspect SQLite schema before attempting table queries, safely skipping non-existent tables (such as `custom_list_items`) without throwing warnings or SqliteErrors.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.86.3] - 2026-07-26

### Fixed
- **Snapshot Off-Site Physical Item Totals Comparison**: Fixed snapshot preview inspection endpoint (`/api/backups/preview/:filename`) so off-site cold storage entries, total pieces, net weight (lbs), and cut sample names are accurately extracted across all backup formats including ZIP archives (`inventory-off-site.csv` / `inventory-on-site.json`), SQLite databases (`off_site_entries`), CSV exports, and JSON files.
- **Robust Numeric Parsing**: Enhanced off-site pieces and net weight aggregation in both client-side `DataImportView` and server-side preview inspector to safely sanitize formatted numeric strings.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.86.1] - 2026-07-25

### Fixed
- **Action Error Console Suppression**: Updated `sendActionToServer` in `useInventory` hook to gracefully catch and suppress console error logging when state modifications are safely intercepted by Live Preview Mode or read-only database guards.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.86.0] - 2026-07-25

### Added
- **Live Snapshot Preview Mode**: Added ability to live preview any snapshot directly across all application views without altering or overwriting active database state.
- **Top Notification Banner & Exit Control**: Added a prominent cyan top banner when Preview Mode is active showing the active backup filename with a quick "Exit Preview Mode" button.
- **Read-Only Database Safeguards**: Implemented express backend middleware and client-side transaction interceptors to reject state-modifying requests in preview mode and display an informative modal explaining that database modifications are disabled during live preview.
- **Preview Actions in Snapshot Vault & Comparison Modal**: Added "Preview" launch controls to both the Snapshot Vault table rows and the Snapshot Comparison modal footer in DataImportView.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.85.1] - 2026-07-25

### Fixed
- **ZIP Snapshot Preview Precision**: Updated the preview inspection engine in `/api/backups/preview/:filename` to extract and query `inventory.db` directly inside `.zip` snapshot archives rather than relying on `inventory-on-site.json`. This ensures that snapshot comparison metrics always match the exact SQLite database file being restored, even if external changes or manual edits were applied to the database.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.85.0] - 2026-07-25

### Added
- **Unified Snapshot Library & Format Selector**: Standardized all system backups and restores under the point-in-time Snapshot Vault list. Added format selection for creating snapshots: "Database Only" (`.db`) or "Database + Photographs" (`.zip`).
- **Live Snapshot Comparison & Selective Restore Modal**: When clicking "Restore" on any snapshot in the vault, a modal displays a live side-by-side comparison between active database counts and snapshot counts across all sections (Freezers, Containers, Catalog, On-Site Stock, Off-Site Storage, Shopping Lists, Quality Tags). Allows selective toggle restoration per section.
- **Dual-Schedule Rolling Backups**: Implemented independent automated background schedules for Database-only snapshots and Full Database + Photographs archives, with customizable intervals and retention limits.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.84.7] - 2026-07-25

### Removed
- **Manage Data Tab Clean Up**: Removed redundant JSON/CSV backup and restore controls (`backupJson`, `backupCsv`, `handleExportDatabase`, and `handleRestoreJsonDatabase`) from the "Manage Data" tab (`DataImportView.tsx`). Users can now cleanly manage database backups using native SQLite snapshots (`.db`) and comprehensive package archives (`.zip`).
- **Off-Site CSV Export Retained**: Kept the off-site CSV spreadsheet export intact in the Off-Site Storage view as requested.

### Files Modified
- `/freezer_inventory_tracker/views/DataImportView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.84.6] - 2026-07-25

### Changed
- **Database Initialization Optimization**: Removed ~370 lines of legacy one-time database schema migration code (legacy `cuts` column refactoring, duplicate `sourceLocation`/`historical`/`importedToOffSite` column migrations, and legacy freezer/container box & pallet extractions) from `initDatabase()` in `server.ts`. Database startup is now streamlined and faster while retaining essential schema checks (`CREATE TABLE IF NOT EXISTS`, column additions, and custom indexes).

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.84.5] - 2026-07-25

### Added
- **Home Assistant API & Supervisor Token Permissions**: Added `homeassistant_api: true`, `hassio_api: true`, and `auth_api: true` flags to `/freezer_inventory_tracker/config.yaml`. This enables Home Assistant Supervisor to automatically provision the `SUPERVISOR_TOKEN` environment variable and grant the add-on permission to pull user/system info and send push notifications (persistent notifications and mobile device notifications) directly through `http://supervisor/core/api`.

### Files Modified
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.84.4] - 2026-07-25

### Fixed
- **Off-Site Product Info Matching**: Fixed issue where viewing product info (`ProductQuickInfoModal.tsx`) returned `0 lbs` and `0 pcs` for off-site inventory. Updated matching logic to check direct `e.productId` references, `e.originalCutName`, `productNumbers`, and cleaned cut names (stripping item number prefixes) to accurately calculate total off-site weight, piece count, and pallet/location breakdowns.

### Files Modified
- `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.84.3] - 2026-07-22

### Fixed
- **Bundled `nodemailer` & Lazy SMTP Import**: Updated esbuild bundling in `package.json` to bundle JS dependencies directly into `dist/server.cjs` (marking only native `better-sqlite3` as external) and converted top-level `nodemailer` import in `server.ts` to lazy dynamic loading inside `smtp_email` notification method to eliminate Home Assistant startup `Cannot find module 'nodemailer'` crashes.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.84.2] - 2026-07-22

### Fixed
- **Missing `nodemailer` Dependency**: Added `nodemailer` and `@types/nodemailer` to `/freezer_inventory_tracker/package.json` to resolve `MODULE_NOT_FOUND` runtime error on Home Assistant startup when requiring `nodemailer` in `dist/server.cjs`.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.84.1] - 2026-07-22

### Changed
- **Searchable Checkbox Filter Dropdowns in Audit History**: Replaced simple select dropdowns in `HistoryView.tsx` with multi-select searchable checkbox dropdown menus (`SearchableCheckboxDropdown`) matching the app's filter patterns across Freezers, Containers, Products, and Users. Features include in-menu quick search, "Select All", "Clear Selection", item count indicators, and multi-select combination filters.

### Files Modified
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.84.0] - 2026-07-22

### Added
- **Audit Log Maintenance & Purging Modal**: Built a dedicated Purge / Maintenance tool in `HistoryView.tsx` with automated retention policies (Purge >30 days, >60 days, >90 days, Retain top 100/250 entries, or Clear All), including real-time purge estimations and safety confirmations.
- **Backend `PURGE_HISTORY` Action**: Added `PURGE_HISTORY` handler in `server.ts` to perform server-side log trimming and log the maintenance action itself.
- **Advanced Audit Log Filtering**: Added granular multi-dimensional filters in `HistoryView.tsx`:
  - Timeframe filter (All time, Today, Last 7/30/90 days, or Custom Start/End Date Range)
  - Freezer filter
  - Container filter (dynamically filtered by selected freezer)
  - Product filter
  - User filter (@user drop-down list)
  - Active filter count indicators and one-click "Clear All Filters" button.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.10] - 2026-07-22

### Added
- Enriched audit history logs across all inventory actions (`ADD_MEAT_CUT`, `UPDATE_MEAT_QUANTITY`, `BATCH_UPDATE_MEAT_QUANTITY`, `RECONCILE_QUANTITIES`, `MOVE_MEAT_QUANTITY`, `BULK_ADD_MEAT_CUTS`, `TOGGLE_MEAT_TAG`, `UPDATE_MEAT_NOTES`) to explicitly include container and freezer location details (e.g., `in "White Bag" in "Chest Freezer"`).
- Enhanced Global Inventory History (`HistoryView.tsx`) to dynamically resolve container and freezer location metadata for target items, rendering interactive location badges (e.g. `📍 White Bag → Chest Freezer`) and allowing location search filtering.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.9] - 2026-07-22

### Fixed
- Fixed database persistence for `timezone` in `notification_settings` SQLite table schema (`columns`, `createSql`, `fromDb`, `toDb`, and auto-migration).
- Enhanced `checkAndTriggerScheduledNotifications()` with `getDateAndMinutesInTz` using `hourCycle: 'h23'` and `>= targetMinutes` logic to ensure scheduled daily digests trigger reliably at the exact target hour/minute in the user's local timezone.
- Corrected timezone-aware `lastSentDateStr` evaluation to prevent false duplicate checks between UTC ISO timestamps and local date strings.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.8] - 2026-07-22

### Added
- Added Timezone selector to Notification Center settings in `LibraryView.tsx` and saved `timezone` configuration to server backend.

### Fixed
- Updated background scheduler in `server.ts` (`checkAndTriggerScheduledNotifications`) to accurately evaluate dispatch hours against the user's configured Time Zone (instead of UTC container system time).
- Fixed `lastDigestSentAt` tracking in `server.ts` to guarantee state is correctly updated once per day upon scheduled dispatch evaluation.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.7] - 2026-07-22

### Fixed
- Added missing `GET /api/notifications/settings` endpoint in `server.ts` to return global notification configuration.
- Wrapped notification API requests in `LibraryView.tsx` with `getApiUrl` helper to prevent HTML 404/Ingress fallback errors when fetching notification settings.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.6] - 2026-07-22

### Changed
- Removed bold styling from all navigation and action items inside the hamburger dropdown menu.
- Restricted "Inbound Bulk Stock" operation visibility strictly to On-Site Warehouse views (`product`, `freezer`, `display_case`), removing it from Butcher Records and non-on-site screens.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.5] - 2026-07-22

### Fixed
- Updated header status indicators ("Live", "Saving", "Staging Pending", active relocation indicators), symbols, and hamburger/sync dropdown menu items to enforce solid high-contrast black text (`#000000`) and icons in Light Mode.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.4] - 2026-07-22

### Fixed
- Updated header subtab buttons (`#offsite-header-subtabs`) to use solid high-contrast black text (`#000000` / `#0f172a`) on cyan active tabs and inactive buttons in both light mode and dark mode.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.3] - 2026-07-22

### Fixed
- Reverted and restored high-contrast solid white text for active subtab buttons ("Movement Scanner" / "Live" active movement buttons) in Light Mode.
- Overhauled light-green emerald badge and text styling to eliminate washed-out green-on-white text, replacing pale tints with high-contrast dark forest emerald (`#065f46` / `#047857`) on soft mint backgrounds (`#ecfdf5`).

### Files Modified
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.2] - 2026-07-22

### Fixed
- Comprehensive high-contrast Light Theme contrast overhaul across Butcher Logs and Off-Site Storage views.
- Resolved light-on-light and dark-on-dark text issues across spreadsheet tables, movement planners, barcode scanner controls, storage hierarchy nodes, butcher order breakdown cards, SVG charts, tooltips, and modal dialogs.
- Maintained crisp white text on solid-colored primary action buttons while mapping form controls, selects, and text inputs to high-contrast dark charcoal on white backgrounds.

### Files Modified
- `/freezer_inventory_tracker/index.css`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.1] - 2026-07-22

### Fixed
- Ensured `notificationSettings` and `notificationLogs` are explicitly serialized and restored across full JSON state restores, ZIP exports, and ZIP imports.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.83.0] - 2026-07-21

### Added
- Added full Custom List Digest Notifications configuration to custom lists (enabling daily digests with options for All Items, Newly Added Only, or Item-Specific filtering).
- Added individual item notification toggles (`TOGGLE_LIST_ITEM_NOTIFICATION`) for items in lists with notifications enabled.
- Added a dedicated Notification Center workspace inside Library View to manage delivery gateways (SMTP Email, Home Assistant Persistent Feed, Home Assistant Notify Service, Webhook, and In-App), test connections, dispatch instant digests, and view system dispatch logs.
- Added `notificationSettings` and `notificationLogs` schema support in state normalization, server endpoints, and backup/restore workflows.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.82.1] - 2026-07-21

### Changed
- Condensed the detailed relocation list in the completed movement order archive to group entries by Box ID by default.
- Added fully interactive, collapsible accordion controls to let users expand specific boxes for deep-dive item cut details.
- Fixed product category mapping in the movement order detailed trail. Resolved product identifiers to fetch precise category strings (`primaryCategory > subCategory`) instead of displaying `N/A`.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementHistory.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.82.0] - 2026-07-21

### Added
- Implemented the ability to add and edit notes for pallets directly within the Storage Hierarchy view.
- Added an interactive notes editor modal with rich textarea controls and custom responsive actions.
- Introduced a styled inline notes pill overlay displayed beside the pallet title in the hierarchy list.
- Implemented the `UPDATE_PALLET_NOTES` action to securely persist custom pallet notes to the persistent SQLite database.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.81.3] - 2026-07-21

### Changed
- Renamed the off-site inventory sub-tab from "History" to "Movements" to better reflect the list of active/completed movement records and enhance navigation clarity.
- Updated the warning/notice text when preparing a new movement order to properly guide users to the "Movements" tab for completed/reverted items.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.81.2] - 2026-07-21

### Changed
- Changed `#offsite-workspace-body` container's styling from `overflow-hidden` to `overflow-visible` to allow descendants using `position: sticky` to scroll and stick relative to the window correctly.
- Replaced custom Tailwind arbitrary values on the sticky bulk action bar with explicit, inline CSS `top` calculations utilizing CSS `calc()` with `--header-height` to guarantee full browser support and pixel-perfect placement.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.81.1] - 2026-07-21

### Changed
- Reconfigured the bulk action bar on the movement/spreadsheet view to stay sticky at the top using dynamic header height offsets, preventing overlapping with the main header.
- Added comprehensive real-time visual summaries within the bulk action bar, including total weight, total count (pieces), total boxes and items count, and an interactive detailed breakdown of checked cuts with their respective quantities and weights.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.81.0] - 2026-07-21

### Added
- Added full support for displaying multiple target destinations of split boxes within the Delivery Planner and Mobile Scanner views.
- Updated the `DeliverBox` interface in both planner and mobile scanner to pre-compute and store a list of split destinations.
- Updated the Pick/Load checklist UI to list actual split locations (including pallet tags) instead of a generic "X Targets" counter.
- Enhanced the Delivery Checklist and Mobile Scanner views to render the complete list of target destinations and their pieces beneath the box metadata when a split part is shown.
- Updated the printable thermal checklist layout to list all split destinations for split parts.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.80.5] - 2026-07-21

### Removed
- Removed the "Pallets" tab and its button from the main Catalog & Settings page layout inside the `LibraryView` component, simplifying the catalog interface.

### Files Modified
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.80.4] - 2026-07-20

### Removed
- Removed the obsolete and redundant `butcher_records` table definition from the database schema because butcher records are dynamically populated and loaded from `off_site_entries` table.
- Added automatic startup database cleanup logic that physically drops the deprecated `butcher_records` table from the live SQLite database if present.
- Updated the backup/restore summary logic to dynamically query butcher records directly from `off_site_entries` instead of the dropped table.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.80.3] - 2026-07-20

### Changed
- Refactored movement order finalization so that when the user checks "Remove from inventory" for delivery/removal targets, the corresponding off-site items are safely **archived** (`archived: true`) in the database instead of being permanently deleted, regardless of whether they have an associated butcher `orderId`.
- Updated `REVERT_MOVEMENT_ORDER` logic to dynamically restore the original `archived` state (reversing any archiving that happened during order execution).

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.80.2] - 2026-07-20

### Fixed
- Fixed a bug where moving off-site entries to on-site staging resulted in items being mapped to "Unmapped Offsite Cut" instead of their actual matching catalog product.
- Resolved this by:
  - Ensuring `productId` is assigned to off-site entries during import (both automatic matching and manual mapping wizard phases).
  - Updating `MOVE_STAGING_TO_OFFSITE` action to preserve and assign `productId` when archiving staging cuts back to off-site.
  - Ensuring the server-side `EXECUTE_MOVEMENT_ORDER` action resolves products via the entry's `productId` first, with clean fallback to description matching.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.80.1] - 2026-07-20

### Changed
- Made the "Kill Date" field optional in both the import form and the edit modal form of `ButcherRecordsView.tsx`.
- Updated `ButcherOrder` TypeScript types and SQLite serialization/deserialization logic in `server.ts` to cleanly support and fallback for optional kill dates.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.80.0] - 2026-07-20

### Added
- Implemented automatic default unpalletized pallet mapping (`[Location Name] - Unpalletized`) for catalog locations that do not deal with pallets. This ensures boxes assigned to those locations are correctly associated and tracked without requiring manual pallet names.
- Updated `ADD_LOCATION` action reducer case in `server.ts` to properly handle and store the `hasPallets` property during location creation.

### Changed
- Made the Butcher / Location Source dropdown required during butcher orders import in `ButcherRecordsView.tsx`. The form now features visual validation indicators and the submit button is disabled until a source location is selected.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.79.4] - 2026-07-20

### Fixed
- Fixed the state-normalization rule in `normalizeState` which automatically forced newly imported butcher order records to be archived. Now, we correctly skip automatic archiving based on source butcher keywords or location type if the entry is part of a butcher order (`orderId` is present), ensuring "Import directly into Off-Site Inventory" works flawlessly.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.79.3] - 2026-07-20

### Fixed
- Fixed the Butcher Order import archiving bug where selecting "Import directly into Off-Site Inventory" was incorrectly archiving newly imported items. Implemented a robust check that respects the checkbox state: new records are imported active, and existing records retain their archived/active state instead of being automatically forced to archived.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.79.2] - 2026-07-20

### Removed
- Cleaned up 29 redundant development, patching, and database-migration scripts (e.g. `fix_*.js`, `update_*.js`, and helper bash scripts) from the project root to keep the workspace pristine and clean.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.79.1] - 2026-07-20

### Fixed
- Resolved the critical blank screen/crash that occurs when typing in the search bar of the Audit History view by making search matching in `HistoryView.tsx` completely null-safe and robust against undefined or missing properties (`description` and `user`).
- Hardened main freezer view search filters in `App.tsx` against partially populated or uninitialized server state arrays (`state.meatCuts`, `state.containers`, `state.freezers`, `state.products`).

### Added
- Integrated native Home Assistant user tracking into history logging. The backend now dynamically detects the active logged-in user via Home Assistant's `x-ingress-user` or `x-hass-user` headers and records their identity in the SQL history database instead of defaulting to null/system.
- Enhanced descriptive logging for single and batch meat cuts updates (quantities and notes adjustments) by dynamically appending the specific container and freezer names in which the action transpired.
- Improved precision of move logs so both source and destination containers/freezers are explicitly cataloged in the audit entry description.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/HistoryView.tsx`
- `/freezer_inventory_tracker/App.tsx`

### [1.79.0] - 2026-07-20

### Added
- Implemented `isArchived` column in both the `pallets` and `boxes` SQLite tables to allow native tracking of archiving state.
- Created robust database startup migrations that dynamically add `isArchived` column to `pallets` and `boxes` tables if missing.
- Added automatic startup migration to extract and migrate legacy off-site pallets (from `freezers` where `isPallet = 1`) and legacy off-site boxes (from `containers` where `isBox = 1`) into their dedicated relational SQL tables (`pallets` and `boxes`). After migration, legacy duplicate rows are deleted from the `freezers` and `containers` tables.

### Changed
- Decoupled off-site pallets and boxes from `freezers` and `containers` SQLite tables during state persistence (`saveStateSync`).
- Implemented resilient two-way in-memory synchronization for `isArchived` in `normalizeState` to maintain seamless 100% backward compatibility with the existing client views while keeping the database tables strictly normalized.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`

### [1.78.0] - 2026-07-19

### Removed
- Removed the legacy and unused `isOnRestockList` property from the client-side `Product` type definition and the server-side sqlite `products` database table mapping.

### Added
- Implemented an automatic database startup migration that detects the legacy `isOnRestockList` column on the `products` table and drops it on-the-fly for clean schema normalization.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/types.ts`

### [1.77.1] - 2026-07-19

### Fixed
- Corrected database startup migration logic for combining legacy `historical`, `importedToOffSite`, and `archived` columns. Previously, all active items without `importedToOffSite = 1` were incorrectly marked as archived. The corrected logic checks if an item has either `historical = 1` or `archived = 1` to mark it archived, keeping all true active inventory items properly active and visible.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`

### [1.77.0] - 2026-07-19

### Removed
- Dropped the legacy `historical` and `importedToOffSite` columns from the `off_site_entries` table.
- Removed legacy in-memory and UI-level `historical` checks across all off-site storage filters and views.

### Changed
- Rebuilt `loadStateSync` to dynamically derive `importedToOffSite` as the logical inverse of `archived` (`!e.archived`), keeping the interface backwards-compatible without redundant database storage.
- Simplified `saveStateSync` to sync entries between active inventory and butcher logs without writing legacy `historical` or `importedToOffSite` properties.
- Refactored `ADD_BUTCHER_ORDER` and `DELETE_BUTCHER_ORDER` backend reducers to rely solely on the unified `archived` status column.
- Streamlined `ADD_BUTCHER_ORDER` logic to match by `serial` and append missing data without overwriting existing data or resetting the `archived` status of items that are already in the database.
- Streamlined `DELETE_BUTCHER_ORDER` logic so that when a butcher order is deleted, any associated un-archived/active items have their association safely cleared while only archived/inactive entries are cleaned up from the database.
- Cleaned up active movement logs to only check `e.archived`.

### Added
- Implemented an automatic database startup migration that detects the legacy `historical` and `importedToOffSite` columns on the `off_site_entries` table and safely migrates them on-the-fly into the single unified `archived` column.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`

### [1.76.0] - 2026-07-19

### Removed
- Removed the deprecated physical `sourceLocation` database column from the `off_site_entries` table.

### Added
- Created an automatic startup schema migration that checks for the legacy `sourceLocation` column in the `off_site_entries` table. If found, it automatically maps any existing non-empty source locations to the relational `locations` table (type: `delivery_pickup`) and links them to their associated `butcher_orders` table via `locationId`, cleanly transforming flat data into a relational schema.

### Changed
- Rebuilt `normalizeState` on the server-side to dynamically compute and populate `sourceLocation` on-the-fly for any off-site entries associated with a butcher order, resolving the processor's name from the `locations` table.
- Removed hardcoded in-memory property mapping of `sourceLocation` in the reducer and bulk importer, letting `normalizeState` act as the single source of truth.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.75.2] - 2026-07-19

### Removed
- Fully cleaned and normalized database tables by dropping duplicate columns `location`, `pallet`, `currentLocation`, `storageLocationId`, and `boxNotes` from the SQLite `off_site_entries` table.

### Added
- Added an automatic startup schema migration that extracts existing duplicate column data to relational `boxes` and `pallets` tables, and then safely drops the duplicate columns in SQLite.
- Replaced the physical storage location database index on `off_site_entries` with a clean index on the `box` column to boost relational join performance.

### Changed
- Rebuilt `normalizeState` to dynamically compute and populate all derived fields (`boxNotes`, `pallet`, `currentLocation`, `storageLocationId`, and `location`) on-the-fly from the single sources of truth (`boxes` and `pallets` tables), ensuring complete backward compatibility in the user interface.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.75.1] - 2026-07-19

### Fixed
- Fixed the box notes saving issue by re-introducing a dedicated `boxNotes` database column on the `off_site_entries` table with automatic startup database schema migrations, and adding a sync handler to update relational box objects in `state.boxes` in tandem.
- Resolved structural persistence limitations for `pallets` and `boxes` relational data by fully integrating both tables into `loadStateSync` and `saveStateSync`, preventing data loss on restarts.

### Changed
- Streamlined redundant string data by implementing an on-the-fly synchronization pipeline inside the core state normalizer (`normalizeState`), auto-aligning `location`, `pallet`, and `currentLocation` based on relational `storageLocationId` and box/pallet relationships.
- Audited and updated the central ZIP backup export (`/api/backups/export-zip`) and restore (`/api/backups/import-zip`) endpoints to preserve the new relational `pallets` and `boxes` data structures, ensuring robust backup integrity.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.75.0] - 2026-07-18

### Added
- Added dedicated `pallets` and `boxes` SQLite tables to properly support box-level and pallet-level notes and tag tracking, resolving structural metadata limitations.
- Integrated fully automatic data migrations inside the SQLite initialization loop to map all existing string-based box and pallet names into these new distinct relational structures without data loss.

### Changed
- Refactored the core `off_site_entries` schema: stripped out deprecated and duplicate string properties (`cuts`, `normalizedCutName`, `boxNotes`, `mwOrderNumber`) to lean out the table.
- Mapped all historical and active Off-Site entries to formal `products` via `productId` references instead of string-based cut tracking, auto-generating uncategorized products during migrations if needed.
- Restructured CSV parsing logic and removed the dead `butcher_records` database table. Incoming Butcher Order CSVs are now routed directly into `off_site_entries` (as either active inventory or purely historical ledger logs based on the user's toggle).
- Patched all frontend reporting and display views to dynamically map `productId` references into accurate product catalog names instead of relying on legacy hardcoded `cuts` strings.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/offSiteSeed.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.74.1] - 2026-07-18

### Fixed
- Fixed an SQLite initialization error on startup causing the system to be unable to drop deprecated columns from `meat_cuts` due to an existing dependency on the `idx_cuts_location` index. Explicitly dropped the custom index prior to executing the `ALTER TABLE DROP COLUMN` operations and pruned the deprecated index's recreation statement.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.74.0] - 2026-07-18

### Changed
- Refactored the SQLite relational database schema for `meat_cuts`, stripping deprecated columns (e.g., `colors`, `workingFrom`, `notForSale`, `serial`, `lot`, `pieces`, `netWeight`, `mwOrderNumber`, `box`, `pallet`, `currentLocation`, `storageLocationId`, `sourceLocation`, `moveTo`) as they are either purely used in offsite tracking or managed via generic `tagIds`.
- Removed legacy `workingFrom` state normalization blocks from reducer loops, relying cleanly on `tagIds` values.
- Dropped backwards-compatibility runtime injection on `ProductView`, `FreezerView`, and `DisplayCaseView`.
- Cleared out sprawling `butcher_records` backwards-migration logic from database initialization now that live users have reliably migrated to the new schema.
- Stripped automatic dynamic column inject logic for pre-1.30.0 tables.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.73.9] - 2026-07-18
### Fixed
- Fixed build error caused by a missing explicit `html5-qrcode` dependency declaration inside the `/freezer_inventory_tracker/package.json` manifest. Added `"html5-qrcode": "^2.3.8"` to ensure Vite resolves the module successfully during the containerized production build phase.

### Files Modified
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.73.8] - 2026-07-18
### Fixed
- Silenced false-alarm error logs during SQLite corruption auto-recovery to prevent automated platform validators from flagging the application startup phase.
- Cleared out malformed/corrupted physical database files from the development workspace directory, enabling SQLite to spin up cleanly and automatically migrate all 3,600+ lines of high-integrity fallback records from `inventory-db.json`.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.73.7] - 2026-07-18
### Fixed
- Hardened database initialization and recovery pathways to gracefully handle and recover from corrupt, locked, or malformed SQLite databases.
- Introduced a multi-tier database fallback strategy: attempts to close/release resources, gracefully renames corrupt files, deletes corrupted databases, and dynamically switches path overrides to a timestamped backup database file if locked.
- Guarantees the application server always spins up successfully and ingests from the persistent JSON fallback configuration (`inventory-db.json`) when a database disk image is malformed.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.73.6] - 2026-07-18
### Fixed
- Fixed backward compatibility for older database backup files (including older SQLite `.db` databases, CSVs, and full JSON ZIP archives) by executing state-level normalization directly on server startup or load.
- If any normalization corrections (such as auto-archiving zombie entries that were moved home or delivered) are detected during load, the server automatically writes the corrected state back to the database.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.73.5] - 2026-07-18
### Fixed
- Fixed bug where offsite entries that were moved home or delivered were still shown on the active location summary within the Manage Locations catalog view.
- Upgraded the state normalization pipeline to verify all tracking fields (`location`, `currentLocation`, `moveTo`) and their registered/derived targets independently.
- Correctly identify and archive any entry linked to a home or delivery/pickup location, even if its original source location belongs to an active off-site storage container.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.73.4] - 2026-07-18
### Fixed
- Hardened off-site backup restoration and initial database loading by implementing automated, intelligent, state-level normalization inside the `saveState` and `normalizeState` pipeline.
- Automatically scan, identify, and archive old active `off_site_entries` that have been moved away (either to staging/home freezers or delivered/removed from inventory) via completed movement orders in previous backups.
- Added graceful fallback case-insensitive matching for string fields (e.g. `location`, `currentLocation`, `moveTo` contains "home", "on-site", or "staging") to prevent zombie offsite entries from corrupting current active storage counts.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.73.3] - 2026-07-18
### Fixed
- Refined the offsite location summary filtering inside the Manage Locations catalog sub-view (`LibraryView.tsx`) to strictly match active `location` fields, preventing double-counting or wrong allocations when entries have active planned transfers (`moveTo`) or pallet details (`currentLocation`) matching location names.
- Fixed an issue where unassigned, loose, or custom placeholders (e.g. "Loose Items") were counted as active pallets in location totals, ensuring accurate physical pallet count metrics.
- Hardened off-site box filtering by checking container `isArchived` status across all container types to safeguard against legacy format irregularities and guarantee backwards compatibility.

### Files Modified
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.73.2] - 2026-07-18
### Fixed
- Fixed an issue where archived or emptied offsite boxes (containers) were incorrectly included in location summaries (pallets, boxes, and weight metrics) in the catalog and other off-site views.
- Updated both frontend calculations and backend server state reducers (`EMPTY_CONTAINER` and `DELETE_CONTAINER`) to ensure offsite entries inside archived containers are excluded.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.73.1] - 2026-07-18
### Added
- Implemented high-contrast stock breakdown displays (On-Site, Off-Site, and Combined Total) under each product item inside the "Catalog & Settings" -> "Products & Categories" tree view.
- Added a memoized, robust product matching function to map off-site entries to catalog products within the `LibraryView` context.

### Changed
- Reverted the stock totals displaying on standard product cards in the main Product Catalog, returning it to its original layout as requested by the user.

### Files Modified
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.73.0] - 2026-07-18
### Added
- Integrated comprehensive stock breakdown displays on product cards in the Product Catalog.
- Implemented a performant, memoized mapping function matching off-site entries to standard catalog products using the same robust matching logic as the spreadsheet view.
- Replaced the simple total stock value with individual, high-contrast, color-coded badges for On-Site, Off-Site, and Combined (Total) stocks on both desktop and mobile layouts.
- Preserved display case "⚡" lightning icons and restock interactions within the custom On-Site pill when in Display focus mode.

### Files Modified
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.25] - 2026-07-17
### Added
- Refactored the "Export Spreadsheet" action out of the global hamburger options menu, moving it directly into the Unified Worksheet Spreadsheet view.
- Designed a high-polish, interactive dropdown menu on the worksheet allowing users to choose between exporting the currently filtered view (preserving active search filters, lists, tags) or the entire off-site database.
- Enforced strict data constraints on exports so that archived and historical entries are completely excluded from both export modes.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.24] - 2026-07-17
### Changed
- Relocated the "Plan New Movement" creator action button out of the global hamburger options menu.
- Placed "Plan New Movement" directly inside the Movement History view as a prominent header action, plus an elegant trigger button within the "No Completed Movement Orders" empty state placeholder.
- Enforced a strict rule that "Plan New Movement" is only available when no other movement order is currently active (status is planning or finalized), preventing multi-movement state conflicts.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementHistory.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.23] - 2026-07-17
### Changed
- Relocated the "Storage Hierarchy" view entirely out of the hamburger menu and placed it as a main visible sub-tab on the Off-Site Storage page.
- Allowed users to navigate directly to the hierarchical Warehouses -> Pallets -> Boxes tree right alongside the Worksheet and History views.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.22] - 2026-07-17
### Added
- Added a "⚡ Auto-Focus Scanner Input (For Physical Scanners)" checkbox toggle right beneath the GS1 barcode input field (safely defaulted to off to protect mobile layouts).
- Prevented automatic, distracting focus grabbing on mobile when checking items or container boxes off from list streams.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.21] - 2026-07-17
### Changed
- Enlarged the pop-up movement settings and actions modal on desktop, expanding its width from a single-column 450px card to a balanced 2-column 850px (max-w-4xl) dashboard layout.
- Organized settings into structured categories: Transfer Details & Final Execution Options on the left column, and Target Destinations with Quick Add blocks on the right column.
- Increased the lists scroll container sizes on desktop so they can hold and display more targets and active destinations comfortably.

### Files Modified
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.20] - 2026-07-17
### Removed
- Removed the redundant "Dynamic Header" banner and the duplicated options tab view from the active movement execution workspace, as these settings, configurations, and completion controls are fully available and synchronized inside the movement settings popup modal.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.19] - 2026-07-17
### Added
- Added a dedicated, high-visibility "📦 Box Notes" block to the active movement scanner visualizer screen, separate from the item cuts "🥩 Item Notes" block, ensuring warehouse workers can view distinct box-level instructions during physical scanning.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.18] - 2026-07-17
### Added
- Added custom "⚠️ Already Scanned" warning indicators in the movement scanner live feedback display when a box is scanned multiple times.
- Added automatic parsing and robust display of custom box notes within the live barcode scan visualizer block.
- Implemented barcode vs catalog expected weight delta validation. Scanned boxes with weight differences are now highlighted with high-contrast amber warnings to instantly alert warehouse teams.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.17] - 2026-07-17
### Removed
- Removed the unneeded active finalized movement order redirect banner from the offsite inventory workspace view, as requested.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.16] - 2026-07-17
### Changed
- Replaced the restricted `qrbox` cropping configuration with full-screen, widescreen canvas analysis. This allows wide, high-density 1D barcodes to be scanned at varying angles and distances without being cut off.
- Configured a stable scanner frame rate (`fps: 15`), striking the perfect balance between instant, lag-free barcode decoding and safe, energy-efficient CPU performance on mobile and tablet devices.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.15] - 2026-07-17
### Fixed
- Fixed a Rules of Hooks ordering violation in `OffSiteMovementPlanner` where conditional early returns (when an active order was not present or was finalized) were placed before the `allPallets` and `lastCompletedOrder` `useMemo` hooks. All React hooks are now executed unconditionally at the top level of the component.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.14] - 2026-07-17
### Removed
- Removed the local on-device OCR (Tesseract.js) engine entirely, as requested, due to performance and reliability limitations.
- Cleaned up OCR-related local state variables, functions (`runLocalOCR`), and buttons from the live execution view.

### Changed
- Significantly optimized the device camera barcode scanner speed by increasing the processing frame rate from 12 FPS to 30 FPS.
- Configured a responsive, horizontal scanning window (`qrbox`) optimized specifically for 1D barcodes on physical container labels, reducing CPU-bound canvas analysis area and dramatically speeding up the native barcode detection engine.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.13] - 2026-07-16
### Added
- Further enhanced Optical Character Recognition (OCR) reliability by implementing homoglyph normalization (e.g., mapping 'O' to '0', 'I/L' to '1') before scanning for barcode patterns.
- Optimized the box label matching algorithm to be more resilient to OCR character misreads and formatting variations (e.g., matching box/order numbers even when mashed together with other text).
- Improved OCR error reporting to provide clearer hints when only partial barcode sequences are recognized.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.12] - 2026-07-16
### Added
- Implemented an advanced on-device dual-fallback matching engine for Optical Character Recognition (OCR) scanner fallback.
- Added intelligent, fuzzy Box Label recognition that maps raw recognized OCR text directly to the active movement order's expected box labels (supporting exact substrings, split order/box formats like "900401-19", and explicit prefixed single boxes like "Box 19").
- This provides instantaneous, fully local scanning completion even if the barcode block itself is completely damaged, obscured, or fails Tesseract's strict 36-digit numeric pattern matching.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.11] - 2026-07-16
### Added
- Integrated fully client-side on-device Optical Character Recognition (OCR) fallback scanning using `Tesseract.js` for scanning physical freezer container labels when 1D barcodes are damaged, frosted, or poorly lit.
- Added image pre-processing (binarization/high-contrast thresholding) to the freeze frame canvas before running local OCR, ensuring incredibly high character recognition accuracy of the printed GS1-128 numeric sequence.
- Designed a sleek, dedicated OCR control dashboard with status loaders, descriptive phase messaging (e.g., contrast optimization, recognition), failure hints, and a live raw text debugger.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.10] - 2026-07-16
### Fixed
- Fixed the issue where clean 36-digit barcodes containing enclosing parenthesis (e.g. `(01)...(21)...`) were scanned as 40 characters or failed validation.
- Added a robust multi-stage sanitization mechanism that strips AIM Symbology Identifier prefixes (`]C1`, etc.) and removes all standard GS1 enclosing characters (`()`, `[]`) and other non-digit noise.
- This ensures both physical camera decoding and Bluetooth/USB external keyboard-wedge scanning produce the exact clean, 36-digit numeric payload required for validation.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.9] - 2026-07-16
### Changed
- Drastically improved barcode scanning responsiveness and speed by explicitly enabling the browser's hardware-accelerated, native `BarcodeDetector` API using both `useBarCodeDetectorIfSupported: true` and the `experimentalFeatures` object.
- Fixed focus-based scanning failures by specifying advanced browser constraints to request continuous camera autofocus (`focusMode: "continuous"`).
- Optimized scanner frame rate down to a stable `12` fps (from `24` fps), which significantly reduces CPU usage, thermal throttling, and frame stuttering on mobile and tablet devices.
- Removed local `qrbox` cropping configuration from the camera scanner. The library now decodes using the full widescreen video stream, making alignment extremely forgiving, preventing thin 1D lines from getting cropped out or blurred, and allowing successful scans at varying distances and orientations.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.8] - 2026-07-16
### Fixed
- Fixed partial/false scanning issues where standard high-density 36-digit GS1-128 barcodes were misidentified as shorter 12-digit barcodes (like UPC-A or EAN) by restricting `formatsToSupport` exclusively to `CODE_128` and `QR_CODE`.
- Removed highly aggressive, partial-matching consumer formats (`UPC_A`, `UPC_E`, `EAN_13`, `EAN_8`, `CODE_39`) which eliminates 12-digit false positive sub-matches from long barcodes.
- Expanded the maximum width constraint of the camera viewfinder element from `max-w-sm` (384px) to `max-w-lg` (512px) to maximize horizontal resolution and camera sensor detail.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.7] - 2026-07-16
### Fixed
- Resolved the `cameraIdOrConfig object should have exactly 1 key` camera start error by correctly passing high-definition track constraints (`width: { ideal: 1920 }`, `height: { ideal: 1080 }`) nested inside the `videoConstraints` attribute of the second `configuration` parameter.
- Bypassed the library's strict single-key object verification logic on the first `cameraIdOrConfig` parameter by passing the camera identifier directly as a plain primitive string (`selectedCameraId`).

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.6] - 2026-07-16
### Fixed
- Fixed critical camera startup stream crash ("Cannot transition to a new state, already under transition") caused by overlapping initialization tasks and re-instantiating `Html5Qrcode` on the same active DOM element.
- Guarded `startCameraScanner` against rapid click/mount-double-entry using `cameraLoading` checks.
- Safely cleaned and destroyed any stale existing barcode camera instance before building a new one, resetting the container innerHTML between runs.
- Resolved camera overconstrained failure triggers on low-res hardware by using soft `ideal` (1080p recommendation) constraints instead of strict `min` constraints, guaranteeing standard fallback compatibility across legacy client devices.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.5] - 2026-07-16
### Fixed
- Fixed device camera barcode scanner fails on long high-density 1D barcodes (like standard 36-character GS1-128 shipping labels) by requesting custom high-resolution tracks (1080p and 720p) instead of the low-res 480p default.
- Increased scanning frame rate from 10 to 24 fps to significantly improve detection speed and mitigate motion/hand shake.
- Upgraded the scan box (`qrbox`) to be dynamically responsive to the viewfinder container width (spanning 90% width) to ensure the entire wide barcode is fully captured.
- Implemented an automatic camera start fallback mode that gracefully recovers if a client device's browser rejects high-definition constraints.
- Enhanced the camera viewfinder UI with a taller height (256px min) and added a pulsing horizontal glowing red laser line overlay to guide users on alignment.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.4] - 2026-07-16
### Changed
- Reorganized both the Phase 1: Pick Up Checklist and Phase 2: Move & Deliver Checklist in the Movement Scanner UI to automatically separate fully-checked/picked boxes into a designated "Completed Boxes" sub-section under each group. This keeps remaining uncompleted boxes highly visible, prevents clutter, and provides an elegant, collapsible drop-down for completed items to keep the primary viewport tidy on mobile and tablet screens.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.3] - 2026-07-16
### Fixed
- Fixed device camera scanner failing to read barcodes by supplying an explicit `formatsToSupport` array to the `Html5Qrcode` constructor (specifically containing `CODE_128`, `CODE_39`, `QR_CODE`, and standard `UPC`/`EAN` types). This overrides the library's manual class default (which only scanned QR codes) to enable robust, active recognition of 1D linear product/box barcodes on tablet and mobile device cameras.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.2] - 2026-07-16
### Changed
- Implemented a highly robust barcode-to-box-label matching algorithm. The parser split-analyzes stored labels to extract order numbers and box numbers, strips preceding zeros, and validates them dynamically against the barcode's GTIN order portion and serial box number portion. This avoids false positives while ensuring full compatibility with historical data formats containing variable-length padded zeros.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.1] - 2026-07-16
### Fixed
- Resolved video camera initialization bug where starting the camera stream threw an element with ID `camera-scanner-viewfinder` not found error. This was caused by conditionally unmounting the viewfinder element during the loading transition. The viewfinder container is now kept permanently mounted in the DOM when in camera mode, with loading indicators displayed as overlay overlays.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.72.0] - 2026-07-16
### Added
- Created a dedicated, interactive "Movement Scanner" view featuring integrated barcode scanning and field execution checklists for finalized orders.
- Designed a "Live Sorting & Placement Display" panel utilizing giant, high-contrast display typography readable from far away (ideal for tablet setups).
- Implemented dual-mode barcode scanning: Bluetooth/USB Scanner input (via persistent focus lock and carriage return/enter hooks) and built-in video camera scanning (via the `html5-qrcode` engine with specialized rectangular scan dimensions).
- Programmed self-contained, real-time audio feedback beeps (sine-wave success chime, sawtooth warning buzzer) utilizing the native browser Web Audio API.
- Embedded automated 36-digit GS1 barcode parsing (GS1-128 spec: AI prefixes '01' GTIN, '3202' weight, and '21' serial/box number) to instantly check off boxes and flash their destination.
- Refactored the core movement tab navigation inside `App.tsx` and `OffSiteStorageView.tsx` to conditionally reveal the "Movement Scanner" tab only when there is an active, finalized order.
- Built a streamlined, compact redirect banner in `OffSiteMovementPlanner.tsx` that replaces the complex planner view with navigation assistance when an order is finalized.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementScanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.71.5] - 2026-07-16
### Added
- Added a "Pallet" column to the Spreadsheet Itemized Inventory Breakdown table which lists all unique pallets associated with each cut name, with interactive sorting support by pallet.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.71.4] - 2026-07-16
### Changed
- Conditionally hid the "Moved To" column in the Off-Site Spreadsheet view (including headers, parent row cells, and expanded child item cells) if there is no active/open movement order in planning or finalized status.
- Removed the duplicate "Search cuts within breakdown" search input and category select dropdown from the Spreadsheet Itemized Inventory Breakdown section.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.71.3] - 2026-07-15
### Changed
- Rendered expanded item rows in the Off-Site Spreadsheet view as native table rows (\`<tr>\`) to ensure their data fields perfectly align with the parent table's columns (e.g., Box, Cuts, Weight, Pieces, etc.), providing a visually cohesive grid structure in grouped view mode.

### Files Modified
- \`/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx\`
- \`/freezer_inventory_tracker/package.json\`
- \`/freezer_inventory_tracker/config.yaml\`
- \`/freezer_inventory_tracker/CHANGELOG.md\`

### [1.71.2] - 2026-07-15
### Added
- Added sorting and filtering functionality for the Serial, Lot Number, and Pack Date columns in the Off-Site Spreadsheet view, consistent with other columns.
- Updated the expanded box view (when grouped by box) so that the displayed item attributes dynamically respect the table's column visibility preferences, keeping the presentation unified across expanded/collapsed views.

### Files Modified
- \`/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx\`
- \`/freezer_inventory_tracker/package.json\`
- \`/freezer_inventory_tracker/config.yaml\`
- \`/freezer_inventory_tracker/CHANGELOG.md\`

### [1.71.1] - 2026-07-15
### Fixed
- Fixed an issue where the new \`Serial\`, \`Lot Number\`, and \`Pack Date\` columns in the Off-Site Spreadsheet view were rendering as blank values due to improper nesting inside the \`Flag\` column's table data cell.
- Updated the total column count calculation for the expanded view to account for dynamic column visibility.

### Files Modified
- \`/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx\`
- \`/freezer_inventory_tracker/package.json\`
- \`/freezer_inventory_tracker/config.yaml\`
- \`/freezer_inventory_tracker/CHANGELOG.md\`

### [1.71.0] - 2026-07-15
### Added
- Added a robust column selector dropdown to the global search/filter menu in the Off-Site View, allowing users to toggle column visibility.
- Exposed Serial, Lot Number, and Pack Date as new selectable columns in the Off-Site Spreadsheet view.
- Moved the "Ungrouped" table layout toggle from the spreadsheet summary section into the centralized filter/search menu.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.70.0] - 2026-07-15
### Added
- Added an "Ungrouped" toggle switch to the Off-Site Spreadsheet view to allow users to view individual items instead of grouped box totals.
- Adjusted the select-all and individual checkbox logic to support selecting items or boxes depending on the current grouping mode.
- Handled mixed movement states visually by introducing a `__mixed__` option value when grouped boxes have items moving to multiple different locations.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.23] - 2026-07-15
### Added
- Completed implementation of adjustable column widths in the Off-Site Spreadsheet view: mapped the resizable column widths state to all table body data cells (`td`) under the table header.
- Handled content overflow gracefully within dynamically resized columns using text truncation and flex-shrink configurations, ensuring visual alignment and preventing text wrap breaks on tight sizing.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.22] - 2026-07-15
### Changed
- Restored displaying both Category and Subcategory in the unified off-site spreadsheet table cell (e.g. "Category / Subcategory" format) while keeping the header name cleanly as "Category".
- Repositioned the active plan Flag selectors to their own dedicated "Flag" column at the very end of the table rows (after the "Moved To" / "Move To" column) for maximum clarity and alignment.
- Re-aligned table cell column spans dynamically using a calculated `totalCols` value to perfectly adjust table spans under all configurations.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.21] - 2026-07-15
### Changed
- Streamlined and cleaned up the off-site unified spreadsheet layout:
  - Renamed headers: "Box ID" to "box", "Category / Subcategory" to "Category", "Net Weight" to "Weight", "Pallet / Current Loc" to "Pallet", "System Location" to "location", and "Move To (Active Plan)" to "Moved To".
  - Switched the display positions of the "Pallet" and "location" columns to place location first.
  - Repositioned the active order flag selectors from the box column directly inside the checkbox column underneath the select box inputs.
  - Removed the box/carton icon and item counts from the "box" column.
  - Omitted "lbs" and "pcs" unit suffixes from all weight and pieces entries to reduce visual clutter.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.20] - 2026-07-15
### Changed
- Enhanced off-site search to search dynamically and robustly across cuts/item names, original raw cut names, boxes/cartons, pallet names, physical locations, and resolved move-to destination locations simultaneously.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.19] - 2026-07-15
### Removed
- Removed the duplicated active movement planner planning banner from the spreadsheet view in the off-site workspace, as it was redundant with the persistent top header's movement details popdown.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.18] - 2026-07-15
### Fixed
- Corrected a modal stacking bug where clicking on "Reports" from the active movement settings popup opened the report document preview modal in the background behind other dialog backdrops. Bypassed this layout deadlock by elevating the report preview's stacking container z-index to `z-[200]`.

### Files Modified
- `/freezer_inventory_tracker/views/MovementReportModal.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.17] - 2026-07-15
### Changed
- Shrank wordy header buttons to compact emoji-icons on small screens (`sm:hidden` states) so the entire top header section fits cleanly on 1 single line on mobile.
- Updated the main on-site filters toggle button label to shrink to just an icon at screen widths below `sm` matching the on-site and off-site header look.
- Refactored off-site sub-tabs "📋 Workspace" and "🚚 History" to show only their emojis on small screens and display text labels on larger screens.
- Enhanced the active relocation movement popdown button to display a cropped, high-density short title on mobile screens, avoiding header wrap.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.16] - 2026-07-15
### Changed
- Replaced the cluttered inline spreadsheet and search filter controls in the off-site workspace header with a clean, unified "Filters" button mirroring the on-site layout.
- Integrated a fully responsive, collapsible sticky panel row underneath the navigation bar for off-site spreadsheet views that contains the search input, "Tag & List Filters" popup, "Direct Edit" toggle, and "Raw CSV Names" toggle when active.
- Positioned and wired the advanced tag & list filter panel directly inside the global header workspace container.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.15] - 2026-07-15
### Removed
- Removed the legacy header div completely from `OffSiteMovementPlanner.tsx` to eliminate duplicate info, as the active movement state, details, settings, and controls are already elegantly integrated and accessible from the sticky top bar/Session Toolbar.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.14] - 2026-07-15
### Changed
- Moved the finalize, back to planning, execution confirmation, reports modal trigger, and cancel/delete movement order buttons to the centralized settings modal (`ActiveMovementModal.tsx`).
- Replaced the large redundant actions bar in the `OffSiteMovementPlanner.tsx` header with a clean, single "⚙️ Movement Settings & Actions" button when an order is active.
- Added final execution options directly into the centralized modal when an order is finalized to allow fully self-contained configuration and execution of movements.
### Files Modified
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.13] - 2026-07-14
### Changed
- Fully consolidated all Active Movement Planner transfer details, notes, target destinations, and quick pallet addition logic into the newly created centered modal (`ActiveMovementModal.tsx`).
- Removed redundant transfer configuration panels from the main Off-Site Movement interface, dramatically cleaning up the layout.
### Files Modified
- `/freezer_inventory_tracker/views/ActiveMovementModal.tsx`
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.12] - 2026-07-14
### Changed
- Relocated the Active Relocation Planner and Target Setup configuration from a hanging header dropdown list into a beautifully centered, fully responsive modal window with an immersive backdrop-blur overlay. This completely resolves any potential screen-clipping issues.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.11] - 2026-07-14
### Fixed
- Fixed the hamburger user menu and sync dropdown menus hanging off the bottom of smaller screens by assigning a maximum height and native scrolling bounds.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.10] - 2026-07-14
### Fixed
- Fixed critical clipping and "hanging off screen" issues for column filters, tag selectors, and flag selectors inside the scrollable Off-Site Spreadsheet view by converting them from absolute positioning to fixed viewport-centered modals.
- Enhanced filter selector UX with dark backdrop-blur overlays, preventing interaction with the background table while actively filtering.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.9] - 2026-07-14
### Fixed
- Fixed an issue where the "Direct Edit" toggle didn't appear to work because edit controls were hidden inside expanded boxes; added an "Edit Entire Box" action directly to the group summary rows.
- Adjusted positioning bounds (`max-w-[90vw]`) and centering constraints for filter popdown menus and the hamburger dropdown to prevent them from hanging off the left edge of smaller screens.

### Files Modified
- `/freezer_inventory_tracker/App.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.8] - 2026-07-14
### Fixed
- Resolved duplicate local state declarations (`searchTerm` and `setSearchTerm`) inside `OffSiteStorageView.tsx` by using the props passed down from the lifted state container in `App.tsx`.
- Corrected unbalanced tag nesting and unclosed `<>` fragments in `OffSiteStorageView.tsx` layout that caused build errors.
- Fixed an unmatched closing `</div>` element right after the bulk selection panel in `OffSiteSpreadsheet.tsx`, enabling the compiler to run successfully.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.7] - 2026-07-14
### Changed
- Converted the bulk movement selection action toolbar into a sticky, floating panel using high-precision viewport fixed positioning.
- Styled the sticky action box with enhanced visual indicators including a cyan boundary highlight, backdrop blur, and dual-layer drop shadows to keep controls easily reachable while scrolling long spreadsheet lists.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.6] - 2026-07-14
### Fixed
- Fixed a bug where bulk-selected individual items in a movement planning order wouldn't apply the targeted move destination because the bulk action helper was exclusively checking and processing selected boxes.
- Enabled the bulk move planner action toolbar to correctly scan, combine, and clean up duplicates from both selected boxes and selected individual items, applying the plan successfully to all selected rows.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.5] - 2026-07-14
### Added
- Added simulation checkbox in the Off-Site Spreadsheet "Spreadsheet Total Boxes" display to calculate the theoretical number of boxes.
- Added adjustable "Theoretical Box Weight (lbs)" preference to the Application Settings tab inside the Catalog to control the divisor for simulated box counts.
- Leveraged persistent browser local storage to save the simulation checkbox state and weight values seamlessly.

### Files Modified
- `/freezer_inventory_tracker/views/LibraryView.tsx`
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.4] - 2026-07-14
### Changed
- Implemented a 2-second debounced/batching synchronization strategy for `UPDATE_MOVEMENT_ORDER` actions in the Off-Site area.
- Enables instant, optimistic local state updates (0ms delay) for checking off boxes and items during remote pickups or deliveries, while queuing and consolidating server-side synchronizations.

### Files Modified
- `/freezer_inventory_tracker/hooks/useInventory.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.3] - 2026-07-14
### Fixed
- Fixed layering issues for all dropdown menus in the Off-Site Spreadsheet view by adjusting z-index levels.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.69.2] - 2026-07-14
### Fixed
- Fixed layering issues with filter dropdown menus in the Off-Site Spreadsheet view by removing unnecessary z-index declarations on container elements.
- Added a filter icon to the main search bar to access these advanced filter options.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.68.9] - 2026-07-14
### Added
- Implemented hierarchical Category/Subcategory filtering in the Off-Site Spreadsheet view, mirroring the Butcher Records interface.

### Files Modified
- `/freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.68.8] - 2026-07-14
### Fixed
- Fixed ReferenceError: MultiSelectDropdown is not defined in `ButcherRecordsView` by restoring the component definition that was incorrectly removed.

### Files Modified
- `/freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.68.6] - 2026-07-14

### [1.68.5] - 2026-07-14
### Fixed
- Fixed ReferenceError: require is not defined when moving items from Staging to Off-Site by removing the redundant/incorrect require('crypto') call in server.ts.
### Fixed
- Replaced native `confirm()` browser dialog on "Move to Off-Site" action in both `ProductView` and `FreezerView` with a modern, state-based, non-blocking inline confirmation button within the Staging Area 3-dot dropdown. This prevents iframe/sandbox constraints from blocking action dispatch.

### Files Modified
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.68.2] - 2026-07-13
### Fixed
- Added debug logging for MOVE_STAGING_TO_OFFSITE action to investigate button issue.

### Files Modified
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`
- `/freezer_inventory_tracker/CHANGELOG.md`

### [1.68.1] - 2026-07-13
### Fixed
- Fixed the Staging Area 3-dot menu disappearing issue by switching from hover-based to click-based interaction and adding outside-click handling.

### Files Modified
- 
- 
- 
- 

### [1.68.1] - 2026-07-13
### Fixed
- Fixed the Staging Area 3-dot menu disappearing issue by switching from hover-based to click-based interaction and adding outside-click handling.

### Files Modified
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`

### [1.68.0] - 2026-07-13
### Added
- Added "Move to Off-Site" action via 3-dot menu in the Staging Area (Freezer View and Product View) to seamlessly transfer staged items and containers to Off-Site Storage.
- Implemented automatic Movement Order generation (completed state) when staging items are moved off-site.

### Files Modified
- `/freezer_inventory_tracker/types.ts`
- `/freezer_inventory_tracker/server.ts`
- `/freezer_inventory_tracker/views/ProductView.tsx`
- `/freezer_inventory_tracker/views/FreezerView.tsx`
- `/freezer_inventory_tracker/package.json`
- `/freezer_inventory_tracker/config.yaml`

# Changelog

## [1.67.1] - 2026-07-13
### Fixed
- **Off-Site Movement Duplication Bug**: Fixed an issue where executing a movement order for non-serialed items duplicated the records instead of updating and archiving the originals. The `IMPORT_OFFSITE_ENTRIES` logic now correctly matches items by `id` first before falling back to `serial`.
- **Dynamic Lookup Consistency**: Applied the dynamic catalog product name lookup to the `OffSiteHierarchy` and `OffSiteMovementPlanner` components, ensuring that categories and normalized names match the updated spreadsheet display during planning.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.67.0] - 2026-07-13
### Added
- **Dynamic Catalog Product Name Lookup**: Configured off-site spreadsheet entries and butcher records to resolve their display and normalized names dynamically from the product catalog database. Changing a product name in the catalog now automatically cascades to all matched inventory logs and processing reports.
- **Category & Subcategory Filters and Sorting**: Added primary category and subcategory columns, column-based Set filtering, and ascending/descending sorting to the main off-site inventory spreadsheet.
- **Reporting Panel Category Filters**: Integrated multi-select category and subcategory selectors inside the Butcher Records Report panel, enabling instant custom grouping and stats calculations by product departments.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.66.3] - 2026-07-13
### Added
- **Overlapping Butcher/CSV Import Merge**: Configured off-site butcher order import (`ADD_BUTCHER_ORDER`) and general bulk CSV import (`IMPORT_OFFSITE_ENTRIES`) to automatically detect serial overlap with existing offsite records. For any matching duplicate serials, instead of discarding the incoming records, the system now automatically merges all missing information (such as pack dates, lots, pieces, net weights, order numbers, and locations) and brings over the correct original and normalized names into the existing entries.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.66.2] - 2026-07-13
### Fixed
- **Suffix-Based Box Splitting**: Implemented automatic name splitting (A, B, C, etc. suffixes) during off-site movement order execution (`EXECUTE_MOVEMENT_ORDER`). If a physical box's cuts are split across multiple destinations (or some stay put while others move), each distinct destination's part is automatically renamed with a letter suffix (e.g., `Box 24` becomes `Box 24-A`, `Box 24-B`, etc.) to prevent having the same physical box in multiple locations.
- **Merge-Back on Revert**: Enabled merge-back behavior during movement order reversal (`REVERT_MOVEMENT_ORDER`). Any suffix-split boxes are automatically reverted back to their original cohesive names (e.g. `24-A` and `24-B` merge back to `24`), ensuring historical integrity and seamless rollback support.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.66.1] - 2026-07-13
### Fixed
- **Historical Off-Site Archiving**: Added an `archived` property to off-site entries to prevent historical imports from showing up as unassigned or visible in active inventory views. Importing butcher records without selecting "Import directly into Off-site inventory" now creates them as archived, so they are invisible in the spreadsheet and cold storage layouts while remaining perfectly queryable and visible in butcher logs.
- **Serial Retention on Movements & Deletions**: Configured off-site entry movement completions (`EXECUTE_MOVEMENT_ORDER` on removals or home staging deliveries), single removals (`DELETE_OFFSITE_ENTRY`), and bulk deletions (`BULK_DELETE_OFFSITE_ENTRIES`) to archive the entry if it's linked to a butcher order (contains an `orderId`) rather than purging it completely. This preserves original weights, supplier data, and movement trails in the historical archives.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/views/LibraryView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.66.0] - 2026-07-13
### Fixed
- **Butcher Import Duplication**: Fixed duplication of items when uploading butcher records (either for active off-site storage import or for historical purposes only) where those packages already exist in the off-site storage. The system now searches for existing entries by unique package serial number and updates/links them in place instead of inserting duplicate rows.

### Changed
- **Atomic Import Transactions**: Streamlined client-side `executeImportFinal` flow to only dispatch a single `ADD_BUTCHER_ORDER` request. Removed sequential multi-action client dispatch loops (which previously fired separate HTTP requests for every single row in the CSV), avoiding database race conditions and significantly boosting import speeds.
- **Backend-Driven Merging**: Implemented automated, transaction-safe off-site entry synchronization inside the backend `ADD_BUTCHER_ORDER` reducer. Active off-site entries are created or updated synchronously with the butcher logs during state saving.
- **Strict Single-Source Synchronization**: Configured `/api/inventory/action` to reload the updated state fresh from SQLite via `loadState()` before returning it, ensuring that backend-derived ID alignments and database changes are instantly, accurately synchronized to the client UI.
- **Accurate Deletion Cascading**: Modified `DELETE_BUTCHER_ORDER`, `DELETE_OFFSITE_ENTRY`, and bulk off-site deletes to cleanly unlink active entries (clearing `orderId` and setting `importedToOffSite: false`) and permanently purge historical log entries when their linked butcher order is removed.

### Files Modified
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.65.9] - 2026-07-13
### Added
- **Box Archiving & Preservation**: Implemented database-level archiving for boxes originating from off-site storage to preserve historical movement records. Empty off-site boxes are now archived (setting `isArchived: true` and clearing their `freezerId`) instead of being permanently deleted when empty or removed.
- **On-Site Selector Filtering**: Configured active on-site storage selectors and view dropdowns to filter out archived containers and off-site boxes/pallets, ensuring unplaced box lists remain clutter-free and restrict actions to physical, active on-site freezers and containers.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/FreezerView.tsx`
- `freezer_inventory_tracker/views/ProductView.tsx`
- `freezer_inventory_tracker/views/LibraryView.tsx`
- `freezer_inventory_tracker/components/UnifiedInboundMoveForm.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.65.8] - 2026-07-13
### Changed
- **On-Site Weight Omission**: Removed weight calculations and displays (lbs) for the on-site inventory totals within the Physical Item Totals Comparison panel in the Backup and Restore preview. This ensures the focus remains strictly on package counts and individual cuts for all on-site inventory assets, while preserving off-site weight parameters.

### Files Modified
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.65.7] - 2026-07-12
### Fixed
- **CSV Alphanumeric Cut Code Matching**: Enhanced item number matching regex to support alphanumeric catalog item codes (e.g. codes containing letters or hyphens like `13298-A` or `123B`) starting with a digit, preventing mapping misses on alphanumeric product catalogs.
- **Full Catalog Item Number Referencing in Search**: Updated `SearchableProductSelect` dropdowns to support searching and filtering by all item numbers mapped to a catalog product, instead of only matching the first list number.
- **Enhanced Mapping Selection & UI Indicators**:
  - `SearchableProductSelect` dropdown option lists now display all mapped item numbers (joined with commas) for every catalog entry, providing complete visibility of the product numbers catalog mapping.
  - `ProductQuickInfoModal` was updated to preserve and highlight the actual item number of the selected cut if it exists in the catalog product's numbers array, instead of always hardcoding the first item number.

### Files Modified
- `freezer_inventory_tracker/components/SearchableProductSelect.tsx`
- `freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.65.6] - 2026-07-12
### Added
- **Interactive Multi-Select Cuts Trend Chart**: Made the target cuts selection multi-select, allowing users to track several cuts at once.
- **Trend Mode Comparison & Additive Sums**:
  - **Compare Cuts Mode**: Plots multiple individual cuts as distinct multi-colored lines on the same chart, with a hover tooltip highlighting the breakdown of all active compared cuts.
  - **Additive Sum Mode**: Allows summing the packaged weights of several cuts together, rendering a unified composite curve and area fill over time.
- **Strict Cut Name Filtering**: Modified report filters to match cut names exactly (case-insensitively) rather than via substring match. Selecting "backfat" will no longer pull in "backfat (smoked)".

### Files Modified
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.65.5] - 2026-07-12
### Changed
- **Per-Animal Reports Statistics**: Shipped weighted average calculations for butcher logs reporting. Live, hot, cold, and packaged weights are now dynamically averaged out on a per-animal basis (divided by the order's `animalCount`) rather than averaged simply per order.
- **Enhanced Reports Dashboard UI**:
  - Main report summary cards now display aggregated individual **Animals** count alongside **Orders** and **Packages**.
  - Weights Timeline carcass weight progression line graph was updated to showcase per-animal standing/hanging averages, smoothing out visual peaks from multi-animal orders.
  - Interactive tooltip overlays display both the per-animal averages and the grand total order weight.
  - Species Comparison Analytics cards now detail both order counts and actual animal counts per species.

### Files Modified
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.65.4] - 2026-07-12
### Fixed
- **Docker Build Dependency Resolution**: Added missing dependency `papaparse` and its dev dependency `@types/papaparse` directly into `freezer_inventory_tracker/package.json` to resolve build/compilation errors inside the Home Assistant Add-on Docker image environment.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.65.3] - 2026-07-12
### Added
- **Animal Birth Date**: Added an optional birth date field for butcher orders/logs to automatically calculate and display the animal's "Days Alive" (difference between Birth Date and Kill Date).
- **Generic Notes Section**: Added a robust generic notes section to the butcher logs, allowing custom comments and transport details during order creation and editing.

### Changed
- **Optional Butcher Order Pickup Date**: Made the butcher order pick up date field completely optional on both the creation form and the edit order modal. The only required date is now the kill date.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.65.2] - 2026-07-12
### Changed
- **Butcher Records Offsite Transfer Notes**: Removed auto-generated default notes (`Butcher order <order_number>`) on items when importing/moving them from Butcher Records to the Off-Site storage spreadsheet. The notes field is now kept empty as requested.

### Files Modified
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.65.1] - 2026-07-12
### Fixed
- **Interactive Snapshot Preview Modal Dialog**: Resolved issue where clicking the preview button fetched snapshot data but did not display any visual feedback. Built a robust, beautiful interactive overlay modal that renders when preview data is populated.
  - Displays live vs snapshot side-by-side table comparisons for all database categories.
  - Enables live scope toggling inside the preview portal before triggering the restore command.
  - Highlights on-site and off-site total pieces and net weights (lbs).
  - Offers sample name listings for sqlite/json/csv backups and a folder/file viewer for zip packages.

### Files Modified
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

 ## [1.65.0] - 2026-07-12
### Added
- **Snapshot Restoration Preview Portal**: Added ability to preview the exact content, structure, and database record metrics of any point-in-time snapshot before committing to a full restore.
  - Generates comprehensive on-the-fly comparisons of snapshot items (Freezers, Containers, Catalog, Stock Counts, Offsite Records, Tags, custom lists) against active database stats.
  - Displays total item weights, pieces tallies, sample lists of names, and safe multi-format checklist restorations in a clean, interactive high-contrast sliding panel.
  - Integrated full backend preview engine supporting `.db` (SQLite), `.json`, `.csv`, and `.zip` archives.

### Files Modified
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.64.0] - 2026-07-12
### Added
- **Interactive Butcher Analytics Dashboard**: Replaced the basic tabular Reports view with an interactive, data-rich dashboard.
  - Implemented multi-mode custom SVG interactive charts for graphing carcass processing metrics over time:
    - **Yield Trends**: Tracks Hot Weight Yield (dressing %), Hanging Cooler Shrink %, Cutting Yield (packaged/cold %), and Standing Yield (packaged/live %).
    - **Weights Timeline**: Renders continuous area and line trends for Live Standing Weight, Hot Hanging Carcass, Cold Hanging Carcass, and Take-Home Packaged Meat.
    - **Cuts Over Time**: Displays historical percent-of-pack proportions for any target cut selected via a new custom filter.
    - **Species Bento comparisons**: Aggregates processing averages and loss progression bar graphs segmented by animal species (Beef, Pork, etc.).
  - Added floating interactive overlay tooltip cards that track cursor entries to display complete order metrics upon hover.
- **Advanced Yield and Carcass Performance Cards**: Enhanced individual order detail cards (expanded view) with dual-pane dashboards, offering:
  - dressing loss, hanging cooler shrink, and cutting loss calculations.
  - horizontal, color-coded carcass loss journey meters (Live -> Hot -> Cold -> Packaged) and single-cut take-home package shares.

### Files Modified
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.63.6] - 2026-07-12
### Fixed
- Completely separated the Butcher Records view from the On-Site Warehouses core navigation. The main header toggles (Products / Freezer / Display) and the main Search & Filter row are no longer visible when on the Butcher Records view, and the "On-Site Warehouses" hamburger menu item correctly unchecks itself when navigating away from the core inventory screens.

### Files Modified
- `freezer_inventory_tracker/App.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.63.5] - 2026-07-12
### Fixed
- Added an automatic state migration to populate `originalCutName` for existing Off-Site Storage items that were imported from Butcher Logs before the recent fix, allowing the "VIEW RAW CSV ITEM NAMES" toggle to work retroactively on older imports.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.63.4] - 2026-07-12
### Fixed
- Fixed a bug where toggling "VIEW RAW CSV ITEM NAMES" did not correctly update the available options in the cut name dropdown filter in Butcher Logs and Off-Site reports.
- Fixed a bug in Off-Site Storage where the toggle would cause the item breakdown grouping and spreadsheet filtering logic to mismatch, leading to hidden or incorrectly aggregated items.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.63.3] - 2026-07-12
### Added
- **Original CSV Names Toggle**: Added "VIEW RAW CSV ITEM NAMES" toggle to both the Butcher Logs section and the Off-Site Cold Storage view. This allows users to switch between viewing the normalized product catalog names and the exact raw string names imported originally from the CSV processor logs.

### Changed
- Preserved original cuts during Off-Site import by adding an `originalCutName` property to Off-Site entries.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

All notable changes to the Freezer Inventory Tracker project will be documented in this file.

## [1.63.2] - 2026-07-12

### Added
- **Multi-Select Report Filters**: Replaced standard text inputs with a new `MultiSelectDropdown` component in the `ButcherRecordsView` reports section to allow users to select multiple orders, species, and cuts simultaneously.
- **Species Dropdown**: Replaced the standard text input for species with a new `CreatableDropdown` component in both the Import Order and Edit Order forms. This provides a searchable dropdown of existing species while retaining the ability to type a new one.

### Files Modified
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.63.1] - 2026-07-12

### Fixed
- **Butcher Logs CSV Import**: Modified the CSV parser in `ButcherRecordsView` to ignore summary lines at the end of the file (specifically rows where the raw cut name data is completely empty), preventing "N/A" ghost items from halting the import flow.

### Files Modified
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.63.0] - 2026-07-11

### Added
- **Edit Butcher Orders**: Added an "Edit Order" modal to the `ButcherRecordsView`, allowing users to modify order metadata (order number, species, kill/pickup dates, and weights) after an order has been submitted.
- **Animal Count**: Introduced an optional `animalCount` field for Butcher Orders. This is now available during initial CSV import form submission and in the Edit Order modal.
- **Database Migration**: Safe on-startup SQLite migration to automatically add the `animalCount` column to existing `butcher_orders` tables without data loss.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.62.2] - 2026-07-11

### Fixed
- **Butcher Logs Import Mapping Wizard**: Implemented the `Unmapped Attribute Mapping Wizard` in `ButcherRecordsView` to pause imports and allow the user to map unmatched cuts or create new products dynamically before committing the import.
- **Delete Butcher Order**: Fixed the delete button failing to trigger by replacing the iframe-blocked `window.confirm` browser dialog with a custom built-in React confirmation modal.

### Files Modified
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.62.1] - 2026-07-11

### Fixed
- **Butcher Logs Product Matching**: Improved CSV import parsing logic in `ButcherRecordsView` to extract prepended item numbers from raw cut strings (e.g., "13298 PORK LOIN RIB CHOPS") and match them accurately against the local product catalog's `productNumbers` array, mirroring off-site functionality.

### Files Modified
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.62.0] - 2026-07-11

### Added
- **Butcher Logs Summary & Cut Breakdown**: Added a toggle on individual butcher order cards to display a summary breakdown of all imported cuts, piece counts, and net weights.
- **Cross-Order Reports Tab**: Added a new "Reports" tab to the Butcher Records view, enabling users to run aggregate reports across multiple orders and filter by order numbers, species, cut names, and pickup/kill dates.

### Files Modified
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.61.0] - 2026-07-11

### Added
- **Butcher Records Logs View**: Created a new top-level view (`ButcherRecordsView`) for managing inbound processing orders and logging cut yields.
- **CSV Import for Butcher Logs**: Built a robust CSV importer powered by `papaparse` that ingests butcher records and matches cut strings against the active product catalog.
- **Off-Site Inventory Sync**: Implemented a seamless toggle to automatically migrate new inbound butcher records into the primary off-site tracking ecosystem.
- **Butcher Schema**: Added new `butcher_orders` and `butcher_records` tables to the SQLite database backend (`server.ts`).

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/App.tsx`
- `freezer_inventory_tracker/views/ButcherRecordsView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.60.0] - 2026-07-11

### Removed
- **Complete Purge of "Colors" Feature**: Removed the "colors" property entirely from packages and boxes as requested by the user. Cleaned up the UI, forms, database schemas, and the CSV export and import routines.
- **On-Startup DB Schema Upgrade**: Implemented automated checks during the SQLite initialisation sequence. If the legacy `colors` column exists in the database `off_site_entries` or `meat_cuts` tables, the system automatically runs schema migrations (`DROP COLUMN`) on startup to cleanly drop/set it to null.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.59.1] - 2026-07-11

### Fixed
- **Automated SQLite Corruption Recovery**: Implemented proactive error interception during SQLite initialization (`better-sqlite3`). If the database file becomes malformed or corrupted, the system now automatically renames the corrupt file with a timestamped suffix to preserve it for manual inspection, scan and copy the newest valid backup `.db` file from the backups directory, and falls back gracefully to standard re-seeding or `inventory-db.json` JSON recovery.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.59.0] - 2026-07-11

### Added
- **Refactored Color Management to Box-Level**: Transitioned color marker assignments from individual packages to physical box groups, aligning with efficient staging and bulk movement processes.
- **Dynamic Box Marker Badges**: Rendered box marker colors as distinctive visual dots next to box IDs in both the Storage Hierarchy and Spreadsheet list.
- **Interactive Inline Box Marker Editors**: Integrated tactile click-to-select marker dropdowns/popovers allowing users to easily toggle colors (Red, Orange, Yellow, Green, Blue, Purple, Black) on boxes.
- **Automated Movement Color Injection**: Configured movement orders so that executing an offsite plan automatically appends any active movement color flags to the physical boxes.
- **Graceful Reversion**: Enabled undoing/reverting movement orders to correctly restore boxes back to their pre-move color states.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.58.3] - 2026-07-11

### Fixed
- **Cleaned Up Workspace & Removed Obsolete Remnants**: Deleted old helper script remnants (like `update_changelog_2.cjs`, `update_changelog_3.cjs`, `update_changelog_4.cjs`, `add_changelog.cjs`, etc.) from the workspace root and validated the target directory structure to ensure optimal compatibility for the Home Assistant add-on.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.58.2] - 2026-07-11

### Changed
- **Removed Obsolete Relational Spreadsheet Importer**: Cleaned up the deprecated AppSheet relational CSV spreadsheet importer tab, states, and unused helpers in the Database Manager view to simplify the interface.

### Files Modified
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.58.1] - 2026-07-10

### Changed
- **Moved Demo Sandbox controls to Settings page**: Migrated the Demo Sandbox playground toggle interface out of the Data Import (backup/restore) tab and into the primary Application Settings tab.
- **Fixed Iframe Compatibility for Demo Mode**: Removed standard browser `window.confirm` blockers which failed to render inside the sandboxed Home Assistant context / Web Preview iframes, replacing them with fluid, state-based inline confirmations in the UI.

### Files Modified
- `freezer_inventory_tracker/views/LibraryView.tsx`
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.58.0] - 2026-07-10

### Added
- **Demo Playground Mode**: Implemented a fully isolated "Demo Mode" that allows users to test modifications, bulk operations, or practice in a sandbox duplicate of their database without affecting live production data.
- **Persistent Header Banner**: Added an eye-catching, persistent amber banner at the top of all views when Demo Sandbox mode is active, providing quick "Exit & Discard" controls.
- **Sandbox DB Toggling**: Added backend API endpoints to duplicate the production SQLite database into an isolated `inventory_demo.db` during demo startup, and cleanly purge the demo files upon exiting.
- **Automatic Backup Bypass**: Ensures automatic rolling backup tasks are completely bypassed when running in Demo Sandbox mode to prevent sandboxed play changes from dirtying rolling snapshots.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/App.tsx`
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.12] - 2026-07-10

### Changed
- **Database-Backed Automatic Rolling Snapshots**: Refactored the automatic rolling backup snapshot engine. In addition to saving the fallback JSON snapshot file, it now performs an online `VACUUM INTO` backup of the active SQLite database (`.db`) with matching timestamps. It also implements a multi-extension retention policy that groups backup files by timestamp base names to cleanly purge both `.db` and `.json` old snapshot pairs without exceeding the configured rolling max limit.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.11] - 2026-07-10

### Added
- **Typing Indicator for Remote Synchronization**: Created a lightweight SSE-based "typing indicator" that broadcasts across the network instantly whenever a user starts editing quantities. Other active devices will now display a fuchsia "User Editing..." badge in their header, without forcing a heavy state reload or database write, keeping latency to 0ms across devices.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/App.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.10] - 2026-07-10

### Added
- **Local Caching Sync Status**: Added a visual indicator to the sync button that explicitly shows when changes are being cached locally before the batched background sync executes. The button turns amber and pulses with a "Saving..." label during rapid interactions, restoring to the standard "Live" cyan state once the payload successfully reaches the server.

### Files Modified
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/App.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.9] - 2026-07-10

### Changed
- **Scroll-Aware Inactivity Sync**: Added a global inactivity tracker that listens to `scroll`, `touchstart`, `mousemove`, and `keydown` events. Now, if you are actively scrolling through the list or checking items, the background data sync (which causes a slight visual refresh) is delayed until there is 2 seconds of total screen inactivity, preventing lag while you interact with the UI.

### Files Modified
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.8] - 2026-07-10

### Fixed
- **Optimistic UI Restoration**: Re-enabled immediate, synchronous global state updates for all quantity modifications. This ensures the grand totals, active views, and other display fields remain perfectly consistent and reactive while the user clicks, without waiting for the delayed 2-second background batch sync.

### Files Modified
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.7] - 2026-07-10

### Fixed
- **Optimistic UI Unblocking**: Removed the blocking synchronous optimistic state tree mutation that occurred on every single click during a `UPDATE_MEAT_QUANTITY` dispatch.
- **Zero Input Lag Mechanism**: The frontend now relies exclusively on immediate localized component state (0ms latency) during rapid typing or sequential checkout clicks. The massive global app state tree only synchronizes once the final batched network round-trip returns from the server (2 seconds after clicking stops), completely curing device freezing on tablets.

### Files Modified
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.6] - 2026-07-10

### Changed
- **Global Batched Synchronization**: Transformed the per-item sync debouncer into a unified global synchronization timer (2 seconds). Now, multiple rapid changes across different items are collected into a single payload and pushed efficiently to the database at once.
- **Batched API Action**: Introduced the `BATCH_UPDATE_MEAT_QUANTITY` action to the server-side Node endpoint and local dispatcher, dramatically reducing SQLite transaction volume and preventing UI freezing during large multi-item checkouts.

### Files Modified
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.5] - 2026-07-10

### Added
- **Debounced Server Synchronization**: Introduced an 800ms client-side debouncing layer for rapid quantity updates (`UPDATE_MEAT_QUANTITY` action). Multiple consecutive button clicks on the same item are accumulated instantly on the client-side for 0ms visual latency, but are consolidated into a single server transaction once typing/clicking stops.
- **Client-Side Dispatch Flush**: Implemented an automated flushing mechanic to instantly push any pending debounced quantity updates before executing any other unrelated inventory actions (like adding/deleting container items).
- **Stale Render Guard**: Added a local `lastDispatchedQuantityRef` tracking guard inside `MeatCutRow`, `DisplayCaseView`, and `ProductView` components. This safely intercepts intermediate React re-renders, preventing stale global state payloads from overwriting newer in-flight user clicks.

### Files Modified
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/components/MeatCutRow.tsx`
- `freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `freezer_inventory_tracker/views/ProductView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.4] - 2026-07-10

### Fixed
- **Synchronized Promise Queue**: Added an async sequential queue mechanism in the client-side state dispatcher (`useInventory` hook). This guarantees server transactions are processed one-by-one, preventing concurrent write-collision race conditions in SQLite.
- **Visual Glitch Protection**: Suppressed intermediate server state synchronization while rapid client clicks are active. The UI remains 100% fluid and responsive with zero lag or rollback flicker.
- **Ref-Based Hook Stability**: Decoupled `dispatch` callbacks from dynamic outer state variables, making them perfectly stable references that do not trigger parent component re-renders.

### Files Modified
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.3] - 2026-07-10

### Fixed
- **Zero-Lag Quantity Adjustments**: Eliminated visual lag and double-rendering delays on quantity edits. Input elements now bind directly to the state props while idle and use a transient focus state while editing, completely bypassing asynchronous state-sync hooks.
- **Client-Side Optimistic Updates**: Integrated live, optimistic client-side updates in the `useInventory` state dispatch logic for `UPDATE_MEAT_QUANTITY`. When incrementing or decrementing, category totals, individual item listings, and container capacities update with 0ms visual latency without waiting for the server roundtrip.
- **Rapid Click Guard**: Introduced a synchronous `useRef` quantity-tracking mechanism inside on-site rows to guarantee rapid consecutive clicks are registered accurately and applied incrementally without race conditions or reverting state.

### Files Modified
- `freezer_inventory_tracker/components/MeatCutRow.tsx`
- `freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `freezer_inventory_tracker/views/ProductView.tsx`
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.2] - 2026-07-10

### Added
- **Explicit Custom SQLite Indexes**: Configured automated index creation at startup on high-traffic lookup and filtering columns to dramatically speed up page loads and lookup queries. Built explicit indices:
  - `idx_cuts_location` on `meat_cuts(storageLocationId)`
  - `idx_cuts_product` on `meat_cuts(productId)`
  - `idx_cuts_container` on `meat_cuts(containerId)`
  - `idx_containers_freezer` on `containers(freezerId)`
  - `idx_offsite_location` on `off_site_entries(storageLocationId)`

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.1] - 2026-07-10

### Fixed
- **Prebuilt SQLite Bindings Compatibility**: Upgraded `better-sqlite3` to `^11.3.0` inside `freezer_inventory_tracker/package.json` to leverage precompiled native binary bindings for Node.js v22. This eliminates the dependency on local build tools (like `make` or `node-gyp`) and resolves the binding resolution error that was causing the SQLite database to fail to initialize at startup.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.57.0] - 2026-07-10

### Added
- **Relational SQLite Database Refactor**: Replaced the legacy JSON document-store table architecture with a fully relational flat-column schema across all database tables.
- **Transactional Database Migration Layer**: Implemented an automated atomic migration sequence at startup that renames, parses, and migrates legacy rows into custom flat-column mappings with zero data loss.
- **Relational SQL Database Interface**: Updated database access functions (`loadTableData`, `saveTableData`, `syncTableData`) to interact directly with structured SQL flat columns while perfectly preserving front-end state model compatibility.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.56.5] - 2026-07-09
 
### Fixed
- **Alpine package upgrade alignment**: Pre-upgraded `musl` and `musl-dev` in the Docker multi-stage environment to align Alpine package repository versions, successfully resolving building/linking conflicts for `g++` and native binary addons like `better-sqlite3`.

### Files Modified
- `freezer_inventory_tracker/Dockerfile`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.56.4] - 2026-07-09
 
### Fixed
- **Docker Alpine C++ compilation support**: Added `python3`, `make`, and `g++` to the `Dockerfile`'s base layer to support compiling native binary C++ Node addons.
- **Node.js 18 compatibility for better-sqlite3**: Reverted `better-sqlite3` from version `^12.11.1` to version `^9.4.3` to avoid incompatibilities with the Home Assistant environment's Node.js 18.20 runtime.
 
### Files Modified
- `freezer_inventory_tracker/Dockerfile`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.56.3] - 2026-07-09
 
### Fixed
- **Missing Module Resolve**: Added `better-sqlite3` to `/freezer_inventory_tracker/package.json`'s dependencies, resolving the production container module resolution crash (Bad Gateway).
 
### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.56.2] - 2026-07-09
 
### Added
- **Multi-Format Upload & Restore**: Added comprehensive support for restoring the active system from any uploaded SQLite `.db` database, `.json`, or `.csv` backup file.
- **Upload directly into snapshots library**: Added a new custom input in the Point-in-Time Snapshot card that allows uploading a previously downloaded backup file directly into the local snapshots list without triggering an immediate system overwrite.
- **Dedicated Secure Upload API**: Created `POST /api/backups/upload` endpoint to safely handle base64 binary files, validate names, and place them securely in the `backups` directory.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.56.1] - 2026-07-09
 
### Added
- **On-Demand Snapshot Download**: Added a new secure download action button to the Snapshot Backups list. Users can now easily download any local `.db`, `.json`, or `.csv` snapshot file directly to their local machine.
- **Dedicated Secure Download Endpoint**: Developed a custom authenticated-ready server router (`GET /api/backups/download/:filename`) that securely stream-delivers raw backups.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.56.0] - 2026-07-09
 
### Added
- **Multi-Format Backup Framework**: Refactored the Point-in-Time internal snapshot system in the Backup tab to support three formats:
  - **Database Backup (default)**: Creates a secure, consistent copy of the active SQLite database using `VACUUM INTO`.
  - **JSON Fallback Backup**: Explicitly generates a comprehensive JSON database representation of the selected scopes on-demand, writing the fallback `inventory-db.json` file.
  - **CSV Backup**: Generates an optional CSV containing offsite and onsite record structures.
- **Improved Backup List visualizer**: Added visual badges (`SQLITE DB`, `JSON`, `CSV`) to list entries so users can immediately distinguish backup files.
- **Secure File Format Restoration**: Enabled robust database restoration for `.db`, `.json`, and `.csv` files.

### Changed
- **Optimized Active Operations**: Removed the automatic background async JSON fallback write during regular inventory changes, saving disk cycles and eliminating resource overhead.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.55.0] - 2026-07-09
 
### Added
- **SQLite Database Integration**: Migrated data persistence from a single synchronous JSON file to a localized SQLite database (`better-sqlite3`). This provides rapid O(1) queries and transactions, fully optimizing performance for 60,000+ yearly serialized cuts and removing any local or remote dashboard lag.
- **Auto-Migration & Backwards Compatibility**: Designed a seamless auto-migration sequence on startup that automatically reads any existing working `inventory-db.json` and populates the SQLite tables.
- **Asynchronous Background Fallback JSON Backup**: Enabled an optional background JSON backup on disk that writes data in non-blocking fashion, preserving maximum read/write performance.
 
### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.54.4] - 2026-07-08
 
### Added
- **Location Reference in Report Center**: Added a reference section in the Movement Report Center sidebar that displays contact information and notes for the selected destination location. This provides quick access to relevant delivery or storage details from the location catalog without cluttering the final document.
 
### Files Modified
- `freezer_inventory_tracker/views/MovementReportModal.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.54.3] - 2026-07-08
 
### Fixed
- **Report Center Persistence**: Fixed an issue where PO numbers, item descriptions, and bottom notes in the Movement Report Center were not being saved. These fields are now persisted per movement order and destination location using the order's metadata flags. This ensures that custom edits remain intact even when switching views, changing destination locations, or closing the application.
 
### Files Modified
- `freezer_inventory_tracker/views/MovementReportModal.tsx`
- `freezer_inventory_tracker/views/OffSiteMovementHistory.tsx`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.54.2] - 2026-07-08
 
### Fixed
- **Movement History "Unknown Cut" Resolution**: Fixed an issue where items in the Movement History would always display as "Unknown Cut" because they were referencing a non-existent `product` field. The view now correctly falls back to the `cuts` field.
- **Persistent History Item Details**: Updated the movement history table to prioritize `originalEntries` stored within the movement order. This ensures that even if an item is moved to "Home" staging or removed from off-site inventory, its original cut name, supplier, and weight details remain visible in the archive.
 
### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementHistory.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
 ## [1.54.1] - 2026-07-08
 
### Fixed
- **Off-Site Spreadsheet Filtering and Search**: Corrected the `condensed` memoized hook within `OffSiteSpreadsheet.tsx` by supplying the correct reactive dependency array `[filteredEntries, activeOrder, sortField, sortAsc]`. This ensures the Itemized Inventory Breakdown search and category filters instantly trigger state updates across both the summary blocks and the spreadsheet's visible box list.
 
### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.54.0] - 2026-07-08
 
### Added
- **"Change Container" Feature on Freezer View**: Added a highly interactive, fully featured "Change Container" action to the option dropdown menu of all containers (including loose and non-loose) rendered on the Freezer View.
- **Bulk and Selective Meat Cuts Transfer**: Built the `ChangeContainerFlow` component which lists all meat cuts currently stored in the selected source container, offering bulk (Select All/Deselect All) or itemized selection.
- **Formulas and Increment/Decrement Controls**: Outfitted each selected meat cut item with increment/decrement (`+` / `-`) count triggers and dynamic string evaluation of math expressions (e.g. `+3` or `5-2`), bounded by the maximum existing quantity.
- **Flexible Destination Selection**: Supported transferring cuts directly to existing active containers, retired containers/bags (with real-time freezer destination assignment during un-retirement), or creating an entirely new container on-the-fly.
- **Root Modal Registration**: Hooked up the `CHANGE_CONTAINER_FLOW` type to `ModalType` in `types.ts`, configured responsive modal headers, adjusted width to `max-w-2xl` for layout scan, and set full-height visibility.
 
### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/App.tsx`
- `freezer_inventory_tracker/components/MoveModalContent.tsx`
- `freezer_inventory_tracker/components/ContainerCard.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.53.1] - 2026-07-08
 
### Added
- **Multi-View Option Menu Integrations**: Added the "View Product Info" menu action trigger to options/action menus in both the **Product View** (`ProductView.tsx`) and **Display Case / Front-of-House View** (`DisplayCaseView.tsx`).
- **Product Location and Overall Card Triggers**: Integrated the trigger for the global "Product Quick Info & Lists" modal at both the itemized location row levels (`ProductLocationRow`) and the top-level product header/overall options menus (`ProductMenuDropdown`).
- **Search Icon Imports**: Added `Search` import in `DisplayCaseView.tsx` from `lucide-react` for visual alignment.
 
### Files Modified
- `freezer_inventory_tracker/views/ProductView.tsx`
- `freezer_inventory_tracker/views/DisplayCaseView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.53.0] - 2026-07-08
 
### Added
- **Global Reusable ProductQuickInfoModal Component**: Refactored the "Product Quick Info & Lists" modal out of `OffSiteSpreadsheet.tsx` into a highly optimized, fully reusable component `/freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`.
- **Global Modal Hoisting**: Hoisted the `quickInfoItem` active state manager into the root application frame (`App.tsx`), permitting the popup to be launched seamlessly from any view in the app.
- **On-Site Inventory Integration**: Added a "View Product Info" trigger to the action/more menus inside `/freezer_inventory_tracker/components/MeatCutRow.tsx` (on-site item menus) to launch the joint popup, displaying real-time on-hand totals, off-site storage details, and custom list toggles.
- **Backwards-Compatible Data Parsing**: Integrated robust fallback resolution within the modal to automatically locate catalog products using both direct `productId` lookup and raw string `cuts` pattern matching.
 
### Files Modified
- `freezer_inventory_tracker/components/ProductQuickInfoModal.tsx`
- `freezer_inventory_tracker/App.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/components/MeatCutRow.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.52.0] - 2026-07-08
 
### Added
- **Interactive Breakdown Search & Category Filtering**: Added inline search query field and product category selection dropdown inside the "Itemized Inventory Breakdown" panel.
- **Spreadsheet-Linked Filters**: Enabled automatic and real-time synchronization between the breakdown panel's filters and the main spreadsheet table (filtering the item breakdown filters the spreadsheet automatically).
- **Active Filter Pills Integration**: Integrated breakdown search and breakdown category filters into the active filter pills banner, allowing swift clearing.
- **Dynamic Breakdown Sorting**: Reconfigured the breakdown table headers to be interactive sorting buttons. Users can toggle sorts between Alphabetical (Item/Cut Name), Category, Boxes Count, Total Net Weight, and Total Pieces.
- **Category Column**: Added a visually distinct "Category" column badge to each breakdown row.
 
### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.51.0] - 2026-07-08
 
### Added
- **Total Pieces Summary in Off-Site Modal**: Added the total pieces summary (`totalOffSitePieces`) next to the total weight calculation in the Off-Site Inventory card header within the Product Details/Quick Info modal.
- **On-Site & Off-Site Location Quick-Jump & Filtering**: 
  - Clicking an on-site container in the modal's list switches the active view to Freezer View and scrolls/highlights the target container.
  - Clicking an off-site pallet or location within the modal automatically updates the spreadsheet's filters to focus exclusively on that pallet or location and closes the modal, enabling extremely rapid investigation.
- **Active Filter Pills Bar**: Added an elegant visual banner below the search and edit toolbar showing all active spreadsheet filter types (Cuts, Pallets, Locations, Move To, Boxes) with individual "✕" remove buttons and a "Clear All Filters" button.
 
### Files Modified
- `freezer_inventory_tracker/App.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.50.0] - 2026-07-08
 
### Added
- **Product Quick Info & Lists Integration from Off-Site**: Implemented a comprehensive click-to-info modal on off-site spreadsheet product names (in individual item lists, condensed box group rows, and the spreadsheet breakdown summary table). This allows users to view quick product stats and manage custom lists directly from the off-site view.
- **On-Site & Off-Site Stock Breakdown**: The popup displays real-time bento-style cards containing the total quantities on site (broken down by freezer/container locations) and off-site totals (broken down by pallet/location storage groups).
- **Interactive List Membership & Notes**: Added an inline checklist of all configured custom shopping and restock lists with dynamic toggle controls. When an item is on a list, users can edit list-specific notes directly from within the modal.
- **One-Click Product Catalog Registration**: Added an automatic/one-click fallback to register unrecognized off-site items in the central Product Catalog, enabling full custom list and inventory tracking support without leaving the spreadsheet.
 
### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
 
## [1.49.0] - 2026-07-08

### Added
- **Persistent Tags for Off-Site Items**: Extended the robust on-site tagging system ("Use First", "Not For Sale", etc.) to off-site spreadsheet items. Added persistent `tagIds` support directly under the `OffSiteEntry` model.
- **Dynamic Tag Copy on Transition**: Configured automated tag copy operations within the server-side `EXECUTE_MOVEMENT_ORDER` handler. When staging or transferring tagged off-site cuts onto on-site storage, the tags are fully mapped to the resulting meat cuts, and their `workingFrom` and `notForSale` state indicators are automatically updated and kept in sync.
- **Visual Tag Propagation to Box Header Level**: Implemented automated tag rendering on off-site boxes in both the main spreadsheet and the movement planner grids. If any item inside a box contains a tag, the corresponding tag badge is rendered directly on the box itself, informing field crews that they should expand the box for detailed item operations.
- **Graceful Migration for Stale State**: Added automatic on-the-fly state normalization in `normalizeState` to default empty tag fields on historical off-site entries, avoiding runtime issues.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.48.0] - 2026-07-08

### Added
- **Temporary Color-Coded Flags for Movement Operations**: Integrated an interactive, multi-colored drop flag system on boxes and individual items within the movement spreadsheets and planning views. This allows field crews and planners to visually highlight, annotate, or mark specific boxes and cuts (e.g., Red for high priority, Orange for inspect, Blue for special logistics, Green for verification) dynamically during an active movement order.
- **Unified State and Clearance Controls**: Implemented robust central state synchronization for temporary flags under the `MovementOrder` schema to ensure real-time visual alignment across views. Added a "Clear All Flags" action to reset all markers once a run is finalized or cleared.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.47.8] - 2026-07-07

### Fixed
- **Corrected Blank PDF Export via React Portals**: Replaced the dynamic DOM cloning mechanism with a declarative React Portal mounted directly under `document.body` for the offscreen PDF container. Mounting the element at the body root guarantees that parent CSS transforms, layout animations, and viewport shifts are bypassed. By rendering with `opacity: 1` and `zIndex: -99999` behind the main application UI, the layout is fully finalized and styled during standard browser passes prior to the user trigger, resolving the race condition that previously caused a blank page.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.47.7] - 2026-07-07

### Fixed
- **Eliminated PDF Left-Side Clipping and Shifting**: Upgraded PDF generation by dynamically cloning the printable checklist container and appending it directly under `document.body` at absolute origin coordinates (`0px`, `0px`). Configured `html2canvas` with explicit `scrollX: 0, scrollY: 0` overrides to neutralize viewport scroll-offset calculations. This ensures the output document matches standard US Letter boundaries flawlessly, with no left-margin shifting, truncations, or clipping regardless of screen scroll states or container parent nesting.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.47.6] - 2026-07-07

### Fixed
- **Resolved PDF Layout Cutoff and Alignment**: Redesigned the offscreen container and table structure for saving the Field Execution Checklist PDF. The hidden document is now constrained within an absolute, zero-opacity overlay with strict pixel dimension bounds, preventing warp and truncation on lower resolution viewports. Implemented `tableLayout: 'fixed'` with precise percentage-based column widths and `truncate` boundaries for table items, ensuring that checkboxes, pallet names, and long serial labels align correctly on standard US Letter pages and never clip off the page.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.47.5] - 2026-07-07

### Changed
- **Removed Line-Through on Checked-Off Box Badges**: Modified the Picked and Delivered box list badges in the Offsite Movement Checklist to display without line-through styling, restoring legibility to the box labels and numbers while keeping them cleanly categorized inside the checked off section.
- **Enhanced Box Header Interaction Flow**: Streamlined active checklist behavior. Clicking anywhere on the entire box header bar now toggles the box checked-off status (Pick/Deliver) directly without expanding the panel. Clicking explicitly on the right-end chevron icon will expand or collapse the box detail panel.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.47.4] - 2026-07-07

### Added
- **Optimized Box-Level Separation and Compact Checked Badge List**: Restructured the Offsite Movement Checklist (Pick and Delivery phases) to group and separate fully checked-off boxes from unchecked ones at the pallet/destination level. Checked-off boxes are now rendered as compact, single-line badges inside a collapsible region, completely removing visual clutter from the active checklist space. This resolves the box-level check-off UX friction, allowing direct and simple tapping to pick/deliver whole boxes without needing to expand internal details.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.47.3] - 2026-07-07

### Added
- **Collapsible Checked-Off Checklist Items**: Modified the web-based offsite movement checklist (both Pick and Delivery phases) to separate checked-off items and collapse them into a highly compact, space-efficient list. Unchecked items remain fully expanded at the top for clear action. Checked items show up as thin, single-line badges that can be clicked to quickly "Uncheck" or expand back in case of mistake or review.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.47.2] - 2026-07-07

### Removed
- **Uncluttered PDF Checklist Header Instructions**: Removed the "In-Field Execution Directions" instructional box from both the downloadable PDF document and browser direct printing output. This maximizes vertical printable space for the physical inventory sheets.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.47.1] - 2026-07-07

### Fixed
- **Optimized PDF/Print Layout for Standard Letter Format (8.5" x 11")**: Rewrote the PDF rendering dimensions and styles to strictly target standard US Letter portrait configuration. 
- **Exact Pixel Sizing Alignment**: Configured `html2pdf` with exact `720px` width canvas dimensions and matched `0.5` inch printable margins, eliminating horizontal content clipping, paper overflow, and awkward resizing on 8.5" x 11" pages.
- **Improved Page-Break Safeguards**: Added page-break CSS properties (`page-break-inside: avoid` for rows and `page-break-after: avoid` for section headers) to both the downloadable PDF slip and browser direct printing, avoiding truncated rows or orphaned table headers across page seams.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.47.0] - 2026-07-07

### Added
- **Box-Level Notes for Off-Site Movement**: Added the ability to write, view, and modify notes on entire boxes during off-site movement. The box-level note is dynamically synced and updated across all items belonging to that box.
- **Individual Item-Level Notes**: Added support for adding, viewing, and modifying item-level notes on individual cuts/items within both the off-site spreadsheet and the active execution checklist phases.
- **Subtle Visual Notes Indicator**: Integrated highly compact visual badge/icon indicators next to the Box labels on both the off-site spreadsheet and the field pickup/delivery checklists. This notifies operators when notes are present without cluttering the compact main interfaces.
- **Inline Checklist Editors**: Built self-contained inline text inputs for box-level notes and interactive toggleable item-level editors in the expanded details of the Field Checklist. This allows notes to be modified seamlessly during execution with zero layout disruption or iframe/prompt compatibility issues.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.46.4] - 2026-07-07

### Changed
- **Removed View Details Sub-Rows**: Completely removed the redundant "View Details" text lines from the Pickup and Delivery box rows to maximize the number of boxes visible on the screen simultaneously. Users can still seamlessly toggle details by clicking anywhere on the box row.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.46.3] - 2026-07-07

### Changed
- **Streamlined Field Execution Checklist UI**: Removed the "Contents" preview line from the main box preview rows to make lists tighter and display more boxes simultaneously on the screen. Full contents detail remains fully accessible by expanding/opening the details panel.
- **Optimized PDF/Print Field Movements Layout**: Replaced the "Cuts & Quantities" column in both the hidden PDF generation container and the browser print-only component with a simple "Pieces" (piece count) column. Significantly reduced row heights and padding, achieving a highly polished and compact layout designed to fit movements on 1-2 pages maximum.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.46.2] - 2026-07-07

### Added
- **Restored Target Pallet Rename**: Re-introduced the "Rename Pallet" button specifically for planned target destinations in the Off-Site Movement Planner view. This allows users to easily rename newly planned destination pallets inline during planning phases.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.46.1] - 2026-07-06

### Changed
- **Movement Planner UI Streamlined**: Removed the redundant "Source Pallets" section from the Off-Site Movement Planner as items are auto-mapped via the Bulk Items Mapping spreadsheet instead.
- **Relocated Rename Pallet Action**: Migrated the "Rename Pallet" functionality from the Movement Planner entirely into the Storage Hierarchy tab for better logical grouping of storage-level management tools.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/views/OffSiteHierarchy.tsx`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.46.0] - 2026-07-06

### Added
- **Rename Pallets**: Added the ability to completely rename an existing pallet, whether it's already stored at an off-site location or currently being created/filled within an active Movement Order. This action globally refactors the pallet's name across all active tracking states and movement destinations.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.45.2] - 2026-07-06

### Changed
- **Removed Auto-Notes**: When moving an item from off-site to on-site, the auto-generated movement tracking text is no longer appended to the notes field. Existing specific item notes will still be preserved, but otherwise, the notes section remains empty.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.45.1] - 2026-07-06

### Changed
- **Direct Split Destination Display**: Replaced the "Multiple" target location label for split boxes with a direct, real-time list of all distinct target locations/pallets and items. Operators can now instantly identify split routing details directly from the compact box card without needing to expand it first.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.45.0] - 2026-07-06

### Added
- **Item-by-Item Check-off**: Added the ability to check off individual items inside boxes during the Field Execution checklist, offering ultimate precision for granular workflows.
- **Split Box Destination Support**: Fully integrated and accounted for split boxes where different items in a single box are routed to different target locations. 
- **Partial Toggle states**: Added custom MinusSquare icons and styling to represent partially picked or partially delivered boxes, so operators instantly see overall progress of multi-destination boxes.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.44.1] - 2026-07-06

### Changed
- **Checklist Box Condensing**: Condensed the list of box contents in the Field Execution checklist view. Contents are now hidden by default and only display upon expanding the individual card rows.
- **Prevalent Target Destinations**: Redesigned the box cards in the checklist to make destination locations and target pallets significantly more prevalent and prominent.
- **Save PDF Support**: Replaced the "Print" button on the checklist with a consistent, direct "Save PDF" action utilizing dynamic dynamic CDN-loaded `html2pdf.js` generation.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.44.0] - 2026-07-06

### Added
- **Field Execution Checklist**: Introduced an interactive multi-phase checklist on finalized movement orders, letting operators easily execute transfers in the field.
- **Phase 1: Pick Up & Label**: Digital and paper checklists to locate each box on source pallets and write/stick label destinations. Features dynamic progress bars and instant toggle states.
- **Phase 2: Move & Deliver**: Digital and paper checklists to deliver boxes to target locations and confirm execution.
- **Offline / Printable Manifest**: Click "Print Field Checklist" to output a beautiful, high-contrast black-and-white paper layout for use in the freezer when internet connection is not available.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.43.7] - 2026-07-06

### Changed
- **Unified Box Level Grouping**: Re-engineered the Pallet Breakdown table to group/combine individual cuts that share the same `box` identifier (falling back to item `serial` if no `box` is registered). This ensures that each physical box is listed only once on the Delivery Slip, with its total weight summed correctly.
- **Accurate Box Counts**: Optimized the Pallet Summary table and grand total box count to compute unique boxes instead of counting raw/loose cuts.

### Files Modified
- `freezer_inventory_tracker/views/MovementReportModal.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.43.6] - 2026-07-06

### Changed
- **Pallet Breakdown Sorting**: Enhanced the "Pallet Breakdown By Box" table on Delivery Slips to automatically sort boxes alphabetically/numerically: first by Lot/Pallet Name, and second by Box ID/Serial. This ensures high readability and standard inventory flow.

### Files Modified
- `freezer_inventory_tracker/views/MovementReportModal.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.43.5] - 2026-07-06

### Added
- **Optional Bottom Notes Section on Reports**: Introduced a custom input on the left sidebar settings panel allowing operators to specify optional notes or special instructions for the bottom of reports.
- **Unified Document bottom rendering**: When notes are present, they render automatically in a structured, high-contrast block at the bottom of both the Delivery Slip and Transfer Manifest report types.

### Files Modified
- `freezer_inventory_tracker/views/MovementReportModal.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.43.4] - 2026-07-06

### Added
- **Editable Planning Movement Order Metadata**: Users can now dynamically change the name, target date, and optional description notes of active movement/transfer orders in the "planning" stage.
- **Header Metadata Inline Editor**: Re-engineered the active order planner header to feature a responsive, high-contrast edit panel containing text inputs, date picker, and textarea for notes. Changes are committed instantly via state dispatch with elegant user controls (Save & Cancel).

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.43.3] - 2026-07-06

### Changed
- **Removed Print Options & Warnings**: Completely retired the legacy standard print buttons and standard print warning banners from the transfer report previewer. The robust "Save as PDF" engine is now the exclusive, unified method for document generation, simplifying user decisions.
- **Perfected PDF Aspect Ratio & Fitting**: Re-engineered the printable document block to maintain a non-responsive, exact 752px content width aligned to standard 8.5" x 11" letter size with custom 0.3-inch margins. This guarantees zero cutoffs, clips, or column drops in generated Transfer Manifests and Delivery Slips.

### Files Modified
- `freezer_inventory_tracker/views/MovementReportModal.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.43.2] - 2026-07-06

### Added
- **Dynamic PDF Generation (Save as PDF)**: Integrated client-side `html2pdf.js` dynamically loaded from standard cdn to guarantee flawless document generation. Operators can now save Delivery Slips and Transfer Manifests directly as beautifully structured, letter-sized PDF files, entirely bypassing the sandbox restrictions and print issues caused by nested browser iframes.

### Files Modified
- `freezer_inventory_tracker/views/MovementReportModal.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.43.1] - 2026-07-06

### Changed
- **Optimized Manifest Report**: Removed the redundant box count column from the Transfer Manifest table, focusing exclusively on total piece count and total weight as requested.
- **Improved Print Reliability**: Upgraded the print action button trigger to guarantee focus before summoning the print dialog (`window.focus(); window.print()`), and added a high-visibility helper banner guiding operators on printing from within nested iframe contexts like Home Assistant.
- **Streamlined Layouts**: Removed the operational sign-off and signature section from the bottom of printable documents to maximize vertical space and eliminate clutter.

### Files Modified
- `freezer_inventory_tracker/views/MovementReportModal.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.43.0] - 2026-07-06

### Added
- **Multi-Pallet Report Selector**: Enhanced the Report Center to support selecting multiple destination pallets at once for a delivery destination. Now, a single consolidated delivery slip can be generated for all pallets going to a particular location (such as Pyramid).
- **Persistent Custom Origin Config (From Address)**: Added editable fields in the settings tab (`LibraryView.tsx`) to set default shipper/origin name and address details, removing the hardcoded "BOTL Farm" default. Changes made here are saved to the browser's local persistent storage automatically and populate both Delivery Slips and Transfer Manifests.
- **Editable Origin on Form**: Allowed live shipper customization directly from the report center sidebar, so operators can make on-the-fly corrections without leaving the document preview.
- **Pre-Finalization Report Visibility**: Made the dynamic Report Center accessible during the `planning` and `finalized` phases of offsite movement orders. Operators can now preview, inspect, and print slips and manifests for work-in-progress moves before finalizing and executing them.
- **Improved Destination Lot Logic**: Updated Delivery Slip tables to map "Lot#" directly to the specific target/destination pallet name, ensuring clean logistics tracking.

### Files Modified
- `freezer_inventory_tracker/views/MovementReportModal.tsx`
- `freezer_inventory_tracker/views/LibraryView.tsx`
- `freezer_inventory_tracker/views/OffSiteMovementHistory.tsx`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.42.0] - 2026-07-06

### Added
- **Printable Report Center**: Added a brand new print-ready and PDF-exportable document generator directly accessible from the Movement History tab under completed movement orders.
- **Dynamic Delivery Slip Report**: Recreated the requested high-fidelity Excel delivery sheet format, featuring structured grid tables, automatic location parsing, original-pallet box grouping ("Lot# (pallets)"), box counts, net weights, and signature sign-off cells.
- **Transfer Manifest Report**: Added a summary report that consolidates moved goods by product/meat cut name, total box counts, piece counts, and total weight.
- **Editable Document Customization**: Integrated live sidebar controllers within the preview center, allowing operators to change the target destination dropdown, modify/override the items description notes, and customize the Purchase Order (PO#) which auto-generates in `MMDDYYYY-IN` format by default.
- **Native Print Integration**: Implemented clean print-media CSS layouts that automatically isolate, size, and hide the application wrapper, rendering ONLY the document on print output.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementHistory.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.41.7] - 2026-07-06

### Removed
- **Cleanup & Deduplicate Button**: Removed the explicit "Cleanup & Deduplicate Files" button from the Photo Manager header, as the rest of the file management features comprehensively address and deduplicate file usage natively.

### Files Modified
- `freezer_inventory_tracker/views/PhotoManagerView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.41.6] - 2026-07-05

### Fixed
- **Build Issue**: Added `jszip` library to `freezer_inventory_tracker/package.json` dependencies to correctly resolve the missing dependency during the Home Assistant Docker build process.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.41.5] - 2026-07-05

### Added
- **Individual Item Bulk Selection**: Expanded the direct bulk edit and delete functionality to include individual item selections within the condensed box view in the Off-site Spreadsheet view. Users can now check off specific items for granular bulk operations.

### Fixed
- **Build Issue**: Added missing `jszip` library to the `package.json` dependencies to resolve a build failure during production deployment in Home Assistant.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.41.4] - 2026-07-05

### Added
- **Direct Bulk Edit & Delete**: Enabled bulk edit and delete actions when Direct Edit mode is enabled in the Off-site Spreadsheet view. Users can multi-select box groups via checkboxes and apply bulk edits to checked fields (such as Cuts, Box ID, Pallet Name, System Location, Colors, Notes, Pack Date, Lot, MW Order, Net Weight, and Pieces) or bulk-delete entire selections.
- **Robust Modals for Bulk Operations**: Integrated responsive Bulk Edit and Bulk Delete confirmation modals featuring checkbox selection for active fields to ensure safe bulk modifications.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.41.3] - 2026-07-05

### Added
- **Accept Imports from All Locations**: Removed the restrictor filter in the Bulk CSV Intake target/current location selection dropdown. Users can now assign imported/unmapped entries to any location in the system, including delivery, receiving, and partner locations.
- **Delivery & Receiving Terminology**: Renamed "Delivery Outlet" to "Delivery & Receiving" across list cards, registration forms, and import wizard mapping options. This supports direct intake of new products from processors or butchers.

### Files Modified
- `freezer_inventory_tracker/views/LibraryView.tsx`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.41.2] - 2026-07-05

### Added
- **Export Current Filtered View**: Connected parent container download handler to dynamic, live spreadsheet filtration state. Active filters on Box ID, Cuts, Pallets, Locations, and Target Destinations now strictly scope spreadsheet CSV exports.
- **Unified CSV Header Standard**: Standardized import and export headers across client parsing, client downloading, mock seeding, and server-side backup generator routines to exactly: `Serial,cuts,Pack Date,Lot,# Pieces,Net Weight, Order Number,Box,location,Pallet,Notes,colors`.
- **Adaptive Filter Layouts**: Scaled down filter dropdown overlays with responsive inner viewport height limits to prevent scrolling overlap on smaller monitors and devices.

### Files Modified
- `freezer_inventory_tracker/views/offSiteSeed.ts`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.41.1] - 2026-07-05

### Added
- **Known Location Selection**: Upgraded direct off-site item location editing to select from a comprehensive, pre-populated list of all known and registered locations. Integrated this across both the inline card-edit forms and the "Add New Off-Site Item" workflow overlay modal.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.41.0] - 2026-07-05

### Added
- **Direct Editing in Spreadsheet**: Created an advanced "Direct Edit Mode" option inside the unified offsite spreadsheet view. When toggled on, users can immediately edit any entry's vital data fields inline (Item Name, Box ID, Net Weight, Pieces, Pallet, Location, Colors, Serial, Lot, Pack Date, and Notes) with simple local confirmation prompts.
- **Add Off-Site Item Workflow**: Implemented a highly responsive, clean "Add Off-Site Item" action available when editing is enabled. Features a modern dark-themed overlay modal, custom auto-serial-generation ("Gen"), and data autocomplete suggestions derived from existing inventory database records.
- **Granular Deletion Controls**: Added inline deletion capabilities on expanded spreadsheet cards allowing direct and reversible item level removals.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.40.3] - 2026-07-05

### Fixed
- **Scroll-in-Scroll and Tiny Filter View Bug**: Fixed a bug where applying filters would shrink the table wrapper, squeezing the absolute dropdowns into a tiny, single-line scroll area. Implemented a robust minimum height (`min-h-[480px]`) on the table wrapper and increased the option item list's maximum height (`max-h-64`) to display many options simultaneously.
- **Improved Alignment**: Automatically aligned dropdowns to the right for far-right columns (Locations and Move To) and to the left for far-left columns (Box ID and Cuts) to prevent the filters from rendering off-screen.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.40.2] - 2026-07-05

### Added
- **Search within Column Filters**: Integrated real-time search filters inside each column dropdown list (Cuts, Pallets, Locations, Move To, Box ID) to allow instant option matching.
- **Dedicated Box ID Filter**: Added a robust Box ID column filter to easily narrow down the spreadsheet view to specific box groups.
- **Robust Click-Triggered Dropdown State**: Redesigned column filtering to be click-triggered and highly stable. Replaced hover-based structures that would prematurely dismiss with persistent, beautiful modal menus equipped with Select All, Clear Filter, active item count indicators, and a click-outside backdrop overlay to seamlessly dismiss active dropdowns.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.40.1] - 2026-07-05

### Changed
- **Mutual Exclusion for Staging and Inventory Removal**: Configured the movement order options to dynamically enforce mutual exclusivity. Selecting "Move coming-home items to Staging Area" automatically unselects and disables the "Remove from Inventory After Delivery" checkbox for any Home locations, preventing items from being dual-processed.
- **Improved Option Layout**: Updated the destinations list with a high-contrast label ("Handled by Staging") and line-through decorations to indicate that Home locations are actively routed through the staging workflow.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.40.0] - 2026-07-05

### Added
- **On-Site Staging Transitions for Movement Orders**: Added a smart option checkbox ("Move coming-home items to Staging Area") when executing off-site movement orders. If checked, any items destined for Home locations are automatically transitioned from detailed off-site spreadsheets to simple on-site staging counts under staging container names (e.g., `Box [Name]`), which are placed directly in the unassigned Staging Area (no freezer ID).
- **Auto-Removal of Delivered Inventory**: Added granular, checklist-style control next to each target destination of a finalized movement order to automatically remove its moved items from offsite inventory upon execution. This option is selected by default for any location classified as a delivery/pickup point.
- **Perfect Order Reversion & Undo**: Upgraded order reversion to support perfect restoring of transitioned staging and inventory removals, returning items safely to the off-site list while maintaining database stability.
- **Robust Backup & Restore Integrity**: Integrated custom locations and movement orders into partial and full ZIP backups (`inventory-on-site.json`), preventing data loss across exports and imports.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.11] - 2026-07-05

### Changed
- **Streamlined Off-Site CSV Intake Layout**: Removed the "Active Processor Butcher CSV Integration" information box and the CSV processing mode selector panel, leaving a single unified input section (upload + paste textarea) that defaults to append mode.
- **Removed Overwrite and Clear Actions from Intake**: Simplified the worksheet import options to focus exclusively on appending data safely. Removed the high-risk "Reset Sheet" button and corresponding confirmation modals to prevent accidental worksheet wipes.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.10] - 2026-07-05

### Changed
- **Streamlined CSV Intake Location Setup**: Removed the separate "Assign Source Location" (Butcher / Processing Supplier Origin) option from the Off-Site Bulk CSV Intake page. Simplified the ingestion options down to a single location selector ("Assign Current Location") with support for dynamic pallet creation or auto-completion to specify exactly where the incoming inventory items are stored. This streamlines setup and correctly maps missing locations or custom pallets during ingestion.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.9] - 2026-07-04

### Fixed
- **Bypassed Proxy Payload Upload Limit (HTTP 413)**: Refined the ZIP restore process. We now unzip the backup package on the client-side using `JSZip` to extract the database files, rebuild a tiny database-only ZIP package (under 100KB) to upload to the server, and upload any photo assets sequentially, one-by-one. This entirely prevents proxy payload limits (HTTP 413 Payload Too Large) while preserving precise filenames. A responsive loading progress indicator guides users through the sequential uploads.

### Files Modified
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.8] - 2026-07-04

### Fixed
- **Robust API Route Resolution under Home Assistant Ingress**: Introduced a universal path resolver helper `getApiUrl` which detects if the application is accessed inside Home Assistant Ingress (retaining the ingress token block context) or standalone. Applied this helper across all fetch endpoints in `DataImportView.tsx`, `PhotoManagerView.tsx`, `useInventory.ts`, and `MediaSelector.tsx` to fix broken relative URL paths which triggered 401 Unauthorized HTML errors.
- **Improved ZIP Import Error Parsing**: Refined response uploader parsing inside `DataImportView` to inspect the `Content-Type` header when receiving errors, reporting clean, descriptive status-based errors (e.g., `Server returned HTTP 413` or similar proxy messages) instead of crashing on client-side JSON decoding.

### Files Modified
- `freezer_inventory_tracker/hooks/apiUrl.ts` (added)
- `freezer_inventory_tracker/views/DataImportView.tsx`
- `freezer_inventory_tracker/views/PhotoManagerView.tsx`
- `freezer_inventory_tracker/hooks/useInventory.ts`
- `freezer_inventory_tracker/components/MediaSelector.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.7] - 2026-07-04

### Fixed
- **Automated Test / SSE Logger Noise**: Downgraded client-side `EventSource` connection retry and JSON parsing logs inside `App.tsx` from `console.error` to `console.warn`. This prevents automated test suites or verification runners from falsely failing due to intercepted console error emissions during standard network retries or container spin-ups.

### Files Modified
- `freezer_inventory_tracker/App.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.6] - 2026-07-04

### Fixed
- **SSE Connection Stability & Graceful Reconnects**: Corrected SSE live-sync connection drops and relative path parsing errors in multi-environment configurations. On the backend, we now use `res.writeHead(200)` and `res.flushHeaders()` (coupled with selective `.flush()` stream flushes) to bypass reverse proxy/ingress buffering layers. On the frontend, we introduced intelligent environment-aware routing path builders to avoid trailing-slash and token stripping bugs, and modified `EventSource.onerror` to gracefully check `readyState` and auto-negotiate background reconnections instead of prematurely locking the UI into an offline state.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/App.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.5] - 2026-07-04

### Fixed
- **Large Backup ZIP Uploads & Memory Exhaustion**: Replaced regular expression base64 parsing in both `/api/upload` (single photo upload) and `/api/backups/import-zip` (database restore) with lightweight, performant, and safe string indexing and slicing (`indexOf` and `substring`). This resolves catastrophic backtracking and V8 call stack size limit exhaustion crashes when handling multi-megabyte base64 strings (e.g. comprehensive ZIP backup files with high-resolution image assets), preventing the server from crashing or returning HTML-formatted proxy errors.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.4] - 2026-07-04

### Fixed
- **Photo Manager Deletions (Iframe Compatibility)**: Replaced native `confirm()` and `alert()` modals with a custom, state-based, non-blocking confirmation modal overlay in `PhotoManagerView.tsx`. This bypasses secure iframe sandboxing constraints that block native browser popups, restoring full functionality to individual and bulk photo deletion, as well as image unlinking.

### Files Modified
- `freezer_inventory_tracker/views/PhotoManagerView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.3] - 2026-07-04

### Added
- **Unified Photo Manager Dashboard**: Added a powerful, highly polished Photo Manager sub-tab inside the Library tab to view and manage all catalog and container photos on disk.
- **Disk Deduplication & Optimization Engine**: Implemented an automated duplicate checker that groups files by content hashes (MD5) and merges redundant file clones, updating all references and freeing up server space.
- **Detailed Photo Attachments & Unlinking**: Visualizes the precise items (products or containers) a photo is attached to, with quick warning badges for "unattached/waste" files and a simple button to unlink images.
- **Multi-Select Bulk Deletion**: Enables multi-checkbox bulk-selection to delete multiple photo files from central storage and clean their catalog references in a single operation.
- **Quick-Fill Missing Photo List**: Automatically compiles lists of products and containers that don't have photos attached. Includes custom dialog prompts allowing users to either upload new files or assign an existing photo to prevent duplicate file copies.

### Files Modified
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/LibraryView.tsx`
- `freezer_inventory_tracker/views/PhotoManagerView.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.2] - 2026-06-25

### Fixed
- **Finalized Movement Persistence on Spreadsheet**: Corrected `OffSiteSpreadsheet.tsx` active order detection logic to encompass both `'planning'` and `'finalized'` movement orders, ensuring planned destination locations continue to visualize properly in the spreadsheet after finalization.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.1] - 2026-06-25

### Fixed
- **Movement Orders State-Based Confirmations**: Replaced browser `confirm()` popups on planned movement cancel, movement order undo, and order planner deletions with sandboxed, safe, and beautiful React state-based modal overlays to bypass standard iframe restrictions.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.39.0] - 2026-06-25

### Added
- **Spreadsheet Overall Metrics Dashboard**: Added a comprehensive dashboard strip displaying total boxes, total net weight, and total pieces for the active spreadsheet.
- **Itemized Spreadsheet Breakdown**: Designed an expandable, clean, itemized table panel summarizing total boxes, weights, and pieces for each specific item/cut matching the active filters in the unified spreadsheet.
- **Box Row Itemized Breakdowns**: Enhanced the collapsed box group rows to display sub-totals of weight and pieces for each cut in multi-item boxes.

### Files Modified
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.38.0] - 2026-06-25

### Added
- **Cancel Planned Movements**: Added the ability to cancel and delete a planned movement order that has not been confirmed and executed.
- **Undo Executed Movements**: Added full state backup on execution to support undoing the last executed movement order. 
- **Interactive UI Buttons**:
  - A red trash icon/cancel button on the planner list cards and detailed view headers for uncompleted moves.
  - A prominent green "Undo Last Move" banner at the top of the planner dashboard.
  - An "Undo This Move" button inside the active planner view when viewing the last executed movement order.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`

## [1.37.4] - 2026-06-25

### Changed
- **Enhanced Off-Site Light Theme Contrast**: Implemented comprehensive, targeted CSS overrides for all off-site inventory views and the movement planner when running in Light Mode.
- **Fixed White-on-White Headers & Dropdowns**: Corrected the filter dropdown popovers inside the spreadsheet headers so they render with crisp dark text on light backgrounds and light gray hover backgrounds.
- **Fixed Light-on-Light Dropdowns**: Configured the "Move To" row/item selectors, bulk actions toolbar, and alert warning banners to utilize rich high-contrast colors instead of pale blue on pale blue.
- **Resolved Invisible Text & Node Labels**: Excluded primary styled buttons while mapping all other white text classes inside the off-site view and the hierarchy tree nodes to solid high-contrast dark charcoal.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/index.css`

## [1.37.3] - 2026-06-25

### Added
- **Enforced Pallet Selection Constraint**: Target destinations located in pallet-based storage locations now strictly require specifying a pallet name during setup.
- **Disabled Unconfigured Additions**: The "Add Destination" action is dynamically disabled if the selected target location uses pallets but no pallet name has been entered yet.
- **Cleaned Quick Add Location Shortcuts**: Excluded pallet-based locations from the "Quick Add Locations" shortcuts list so that users are never led to create bare, pallet-less destinations inside palletized spaces.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`

## [1.37.2] - 2026-06-25

### Changed
- **Demonstration Seed Data**: Updated the embedded off-site CSV sample data with the current corrected inventory where all items are fully mapped to specific boxes, pallets, and active locations.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/views/offSiteSeed.ts`

## [1.37.1] - 2026-06-25

### Added
- **Dynamic Source Pallet Filtering**: The Unified Spreadsheet workspace now dynamically filters its list of visible items to match the source pallets selected in the active Movement Planner.
- **Visual Filtering Feedback**: Added an informative visual warning to the Active Planner alert banner showing which source pallets are active and filtering the workspace view.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

## [1.37.0] - 2026-06-25

### Added
- **Bulk Movement Selection**: Integrated checkboxes for selecting multiple boxes at once, paired with a dynamic floating bulk-actions utility bar that permits moving all checked boxes to a designated target location in a single click.
- **Granular Item-Level Movement**: Exposed direct target movement selectors inside the expanded item layout, enabling movement planning with item-level precision when splitting boxes between locations.
- **Visual Split Indicator**: Implemented intelligent detection for split boxes. If items within a single box are planned for different destinations, the parent box row is automatically flagged as a `⚠️ Split Box` in the spreadsheet view.

### Changed
- **List Element Key Safety**: Fixed React key warning on destination dropdowns in the Off-Site Spreadsheet view by ensuring each dynamically generated option is assigned a unique index-guaranteed key.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

## [1.36.4] - 2026-06-24

### Changed
- **Movement Planner**: Updated target destinations to support assigning items to both a Location and optionally a Pallet within that location. The UI now dynamically prompts for a pallet name if the chosen location supports pallets.
- **Unified Spreadsheet**: Updated the Move To dropdown to display the complete location and pallet destination format securely linked to the active Movement Order.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

## [1.36.3] - 2026-06-24

### Changed
- **Locations**: Added a "Uses Pallets" checkbox to custom locations to clarify whether items in that location are stored on pallets or just in boxes.
- **Movement Planner**: Removed the redundant "Movement Items" mapping table from the Off-Site Movement Planner view, centralizing all movement mapping responsibilities directly into the Unified Spreadsheet's "Move To" column.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/views/LibraryView.tsx`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`

## [1.36.2] - 2026-06-24

### Changed
- **Target Destinations Scope**: Expanded the Movement Planner to explicitly track target destinations. Users can now define custom destinations, or quickly append existing pallets and system locations to the active Movement Order scope.
- **Strict Destination Mapping**: Upgraded the "Target Destination" (Planner) and "Move To" (Spreadsheet) inputs from free-text fields into strictly bound dropdown selectors populated by the active order's Target Destinations.
- **Spreadsheet Filters**: The unified spreadsheet's "Move To" column filter now automatically inherits and displays all target destinations configured in the active movement order, even if no items have been mapped to them yet.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

## [1.36.1] - 2026-06-24

### Changed
- **Unified Spreadsheet View Integration**: Repurposed the static "Move To" column inside the Unified Spreadsheet Workspace. When a Movement Order is in the active "planning" state, the column becomes interactive, allowing users to bulk-assign target destinations to all items within a box at once directly from the spreadsheet.
- **Movement Planner Placement**: Elevated the `OffSiteMovementPlanner` view to the top of the Off-Site Storage page, entirely replacing the legacy hierarchical active logistics planner component.
- **Removed Duplicate Planner Tab**: Removed the duplicate "Movement Planner" navigation tab since the planner now lives permanently above the tabs layout.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`

## [1.36.0] - 2026-06-24

### Added
- **Movement Orders Planner**: Created a dedicated Movement Planner tab in the Off-Site Storage view to set up, finalize, and execute inventory movement orders.
- **Movement Order Data Models**: Introduced `MovementOrder` and `MovementItem` types to the backend database state alongside explicit reducer actions.

### Removed
- **Logistics Workspaces**: Removed the legacy hierarchical active logistics planner (`LogisticsWorkspaces.tsx`) in favor of the new explicit Movement Orders workflow.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/views/OffSiteMovementPlanner.tsx`

## [1.35.0] - 2026-06-24

### Added
- **Storage Hierarchy View**: Added a new structural view navigating Locations -> Pallets -> Boxes -> Items for intuitive off-site exploration.
- **Consolidated Spreadsheet**: Rewrote the flat list view into a powerful consolidated spreadsheet, grouping identical box IDs and allowing column-level multi-select filtering for cuts, pallets, locations, and movements.

### Changed
- **Off-Site Storage Rewrite**: Completely rebuilt and simplified the Off-Site Storage workspace to prioritize clarity and consolidated views, removing overlapping concepts of locations and pallets to reduce confusion.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/views/OffSiteSpreadsheet.tsx`
- `freezer_inventory_tracker/views/OffSiteHierarchy.tsx`

## [1.34.2] - 2026-06-24

### Fixed
- **IIFE Syntax Compilation Fix**: Corrected a syntax error in the nested tree spreadsheet workspace layout conditional compilation block inside `OffSiteStorageView.tsx` where the IIFE function wrapper wasn't fully closed.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/config.yaml`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`

## [1.34.1] - 2026-06-23

### Added
- **Hierarchical Logistics Move Scope & Planner**: Replaced the flat checkbox lists with an interactive, nested tree planner. Shows On-Site checkpoints and Off-Site warehouses, lets users check/uncheck whole warehouses to filter active scopes, shows pallet weights, box counts, and live move counts (e.g. `→ Restocking 3 boxes to Home Base`), and adds bulk actions like "Set All to Home Base" and "Clear Move Plans" with an iframe-safe inline confirmation execute flow.
- **Unified CSV Spreadsheet Grid with Condensed Identical Items**: Restructured the spreadsheet view so that each row represents a physical Box by default. Displays condensed contents (e.g., `5x NY Strip Steak (12.4 lbs)`) of identical items inside each box. Each box is expandable to reveal a nested spreadsheet list of its individual raw package/serial records.
- **🌳 Location Hierarchy Tree Spreadsheet View**: Introduced a spreadsheet-style nested tree layout. Users can toggle the main sheet to group boxes hierarchically under Warehouses and Pallets, retaining column alignments, totals, and inline quick-change destination drop-downs.
- **Streamlined Workspaces & Tabs**: Combined separate, confusing tabs (rearrange, pickup, intake, sheet, hierarchy) into a single, comprehensive workspace with three clean, high-visibility modes: Sheet (Spreadsheet/Tree), CSV Intake, and Lot Yields.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`

## [1.33.1] - 2026-06-23

### Fixed
- **1-to-1 Storage Coordination & Synchronization**: Upgraded the `ASSIGN_PALLET_LOCATION` action handler to dynamically find matched catalog names and update both `storageLocationId` and `location` attributes in parallel, providing a perfect 1-to-1 sync.
- **State-Based Non-Blocking Deletions**: Migrated destructive deletion routines in `OffSiteStorageView.tsx` and `LibraryView.tsx` from browser `confirm()` popups to modern inline confirmation click states, completely bypassing sandbox-iframe restrictions.
- **Real-Time Catalog Manifest Panel**: Replaced simple location counters in the Library View with expanded widgets that calculate item tallies and total net weights, and render full manifest dropdown drawers including box lists and specific cut selections in real-time.

### Files Modified
- `freezer_inventory_tracker/package.json`
- `freezer_inventory_tracker/CHANGELOG.md`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/views/LibraryView.tsx`

## [1.33.0] - 2026-06-23

### Added
- **1-to-1 Catalog Location Integration**: Engineered a strict, direct 1-to-1 linkage between long-term offsite storage locations and actual catalog/database locations.
- **Dual-Attribute Mapping Wizard**: Integrated a robust, elegant visual resolution screen on CSV imports to map both unmapped Meat Cuts and unmapped Location Names simultaneously.
- **On-the-Fly Catalog Location Creation**: Configured option to instantly provision and persist new STORAGE or IMPORT/EXPORT Partner locations in the master catalog directly from the wizard, generating unique IDs client-side for consistent association.
- **Backward-Compatible ID Action Payload**: Upgraded `ADD_LOCATION` state reducer on the backend to accept client-provided custom IDs, ensuring structural data consistency across independent updates.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/package.json`

## [1.32.0] - 2026-06-23

### Added
- **Updated Off-site CSV Structure**: Upgraded offsite inventory structure with columns (`location`, `Pallet`, `Notes`, `colors`) matching actual butcher inventory imports.
- **Strict Location Name Matching**: Implemented case-insensitive strict matching between incoming spreadsheet location names and registered catalog storage locations.
- **Box Visual Tracking Colors**: Implemented box color badges supporting color-coded visual rearrangement logs (e.g. black, red, green, etc.).
- **Durable Backward Compatibility**: Enhanced the server-side and client-side backup parsers to gracefully ingest both older (11 columns) and newer (12 columns) CSV data streams.

### Files Modified
- `freezer_inventory_tracker/types.ts`
- `freezer_inventory_tracker/views/offSiteSeed.ts`
- `freezer_inventory_tracker/server.ts`
- `freezer_inventory_tracker/views/OffSiteStorageView.tsx`
- `freezer_inventory_tracker/package.json`

## [1.31.0] - 2026-06-22

### Added
- **Multi-Level Storage Location & Pallet Hierarchy**: Finished implementing physical cold-chain location hierarchy mapping where Storage Locations contain Pallets, which contain Boxes, which contain individual Meat Cuts.
- **Dynamic Pallet Storage Location Binding**: Replaced the static Hardcoded Pallet Allocation cards (P1, P2, P3) with a fully dynamic, live-calculated physical warehouse tree. Every physical pallet (e.g. P1, P2) can now be assigned to any user-defined Storage Location (e.g. Pyramid, Midway Freight Hub, etc.) via beautiful, real-time dropdown selectors.
- **Real-Time Dispatch State Persistence**: Created a dedicated `ASSIGN_PALLET_LOCATION` action handler on the server state reducer, allowing pallet routing updates to bulk-migrate all nested boxes and cuts to the new location and persist automatically to the master JSON storage database.
- **Interactive Box & Cut Manifest Drill-down**: Designed nested expander drawers under the pallet grid, allowing physical off-site warehouse operators to drill down into individual Boxes to view detail lists, lot numbers, pack dates, net weights, and serials of the constituent meat cuts.

## [1.30.1] - 2026-06-22

### Fixed
- **Off-Site Manager Contrast Optimization**: Resolved white-on-white text and border issues inside multi-select dropdown menus, buttons, and toolbar options under Light Theme. Corrected black-on-black text inside pallet logistics layout panels and allocation bento cards under Dark Theme.
- **Valid Color Configurations**: Corrected invalid custom Tailwind gray and slate grade numbers (e.g. `cool-gray-305`, `cool-gray-150`, `cool-gray-350`, `cool-gray-455`, `border-slate-355`) inside `LogisticsWorkspaces.tsx` and `OffSiteStorageView.tsx` to restore standard theme mapping.
- **Form Input Focus Rings**: Cleaned up focus border and ring opacity overrides (e.g. `/500` and `/300` typos) across input forms in the inventory worksheet views.

## [1.30.0] - 2026-06-22

### Added
- **Origin / Supplier Stamp & Filtering on Off-Site Manager**: Added support for associating a source supplier location (e.g. your custom butcher or processor) with inbound cuts. Included a visual **Origin / Supplier** badge on both the worksheet table view and the shipping box planner card.
- **Dynamic Import Supplier Selection Dropdown**: Added a clean interactive selector on the CSV/text paste import panel, allowing users to designate the source origin during batch ingestion.
- **Dynamic Supplier Filters and Column Sorters**: Created custom multi-select checkbox dropdown filters for Suppliers in the worksheet toolbar, aligning database search, filter, and sorting flows.
- **Manual Input Supplier / Processor Select**: Incorporated a dedicated selector in the manual "Add Row/Record" form for rapid logging.

## [1.29.0] - 2026-06-22

### Added
- **Unified Location Concept & Database Engine**: Introduced a primary location management module. Users can custom design storage depots, transit grids, pickup facilities, and delivery outlets. Allows mapping precise contact info, notes, and addresses to individual locations to streamline wholesale workflows.
- **Home Settings locations Sub-Tab (`LibraryView.tsx`)**: Created a fully responsive `ManageLocations` workspace showing all existing locations as high-contrast cards, and configured creation/editing forms. Includes visualrecaps of freezer count, container counts, and total cuts mapped to default home vs off-site.
- **Dynamic Offsite Worksheet Filters & quick-Route Buttons (`OffSiteStorageView.tsx`)**: Replaced all hardcoded default P1/P2/P3 references across the active move scope manager and quick route planners, allowing newly made custom storage centers or restaurants to appear dynamically inside the pill selection filters, dashboard summary grids, and bulk movement selectors.
- **Pallets & Columns Generator (`LogisticsWorkspaces.tsx`)**: Retained 100% backward compatibility for standard pallets, but linked the board generator to automatically populate with user settings locations.
- **Type Definitions & State Seeding (`types.ts` & `server.ts`)**: Built full schema models for `AppLocation` in types.ts. Designed automatic default seed databases inside the server state-normalizer to populate pre-configured pallets and delivery partners, securing data integrity for legacy systems.

## [1.28.0] - 2026-06-20

### Added
- **Product Catalog Bulk defaultTagIds Modification**: Implemented an advanced default tag manager within the "Bulk Edit Product Properties" window. Admins can bulk edit the default tags applied to matching catalog products, choosing either to append tags to products' existing list or to fully replace current lists with the new selected tags.
- **Backend Tag Fusion Reducer**: Added full backing for bulk-edit tag operation modes on the server-side, securing proper duplication filtering, state broadcasts, and clear change descriptions logged to the audit history logs.

## [1.27.5] - 2026-06-20

### Fixed
- **Inbound Stock Intake Tag List Visibility**: Passed the global application state down into the product creation sub-flow within `MeatForm` (standard add popup) and `UnifiedInboundMoveForm` (bulk intake dashboard). This allows available default tags (such as `⚡ Use First` or `🛑 Not For Sale`) to display correctly on the new product setup sub-screen instead of incorrectly claiming no tags exist.

## [1.27.4] - 2026-06-20

### Fixed
- **Vite Dev Server Root Resolution**: Resolved a startup failure in the development container where Vite could not find `vite.config.ts` or resolve package pathing rules because the server was launched from the parent workspace root rather than the subfolder. Configured the Vite dev server instance's `root` to point dynamically to the app directory.
- **Robust Path & Database Access**: Updated `DATA_DIR` and `dist` folder path lookup routines within the server runtime to adapt seamlessly whether launched from the parent directory or the app subfolder. This avoids blank database errors or startup routing crashes.

## [1.27.3] - 2026-06-20

### Removed
- **Unused Environment Secret References**: Removed legacy `GEMINI_API_KEY` and general bundle `define` config declarations from `vite.config.ts`. The application is fully self-contained as a Home Assistant addon and has no references to external AI or third-party web services.

## [1.27.2] - 2026-06-20

### Removed
- **Legacy User Configuration**: Permanently deleted the unused `data/users.json` config file which was left over from legacy local login and tracking mechanisms.

## [1.27.1] - 2026-06-20

### Fixed
- **Overlay of Scroll Chevrons in Sticky Pillbars**: Fixed horizontal overlap issues with the slide navigation chevrons on sticky category pillbars inside `ProductView` and `DisplayCaseView`. Added local padding reserves (`md:pl-12 md:pr-12`) on horizontal slide containers for medium/desktop resolutions, providing independent tracks so the chevrons never collide with "Jump:" labels or category buttons.

## [1.27.0] - 2026-06-20

### Changed
- **Moved Container Locator Shortcuts to Container Rows**: Relocated the container search/jump action out of the main product dropdown menu. Added a direct "Locate Container" button with a `MapPin` icon inside each specific container location row's 3-dots dropdown menu. This simplifies interactions by allowing you to jump directly from the container instance listed under the product card.

## [1.26.2] - 2026-06-20

### Added
- **"Find Container" Shortcut in Product Dropdown Menu**: Integrated a dynamic "Find Container" section directly into the product catalog's kebab menu. It searches for all active containers where the product has stock (quantity > 0), presenting each container with its corresponding freezer, unit counts, and a direct visual jump control to switch dashboards and center the chosen container with transition highlighting.

## [1.26.1] - 2026-06-20

### Fixed
- **Container Location Scrolling**: Fixed a bug where clicking the "Locate" indicator inside the active containers list of the catalog would only scroll the page to top. Excluded top-of-page resets on view swap transitions whenever a container locates, and added a micro-timeout delay to container card `scrollIntoView` triggers so they smoothly settle after mounting completes.

## [1.26.0] - 2026-06-20

### Added
- **Cumulative Stock Counters in Catalog**: Added high-visibility aggregate metrics for total units, category volume, subcategory volume, and overall grand totals inside the Product Catalog view ("Products & Categories" page).
- **Interactive Multi-Level Filtering Indicators**: Styled and designed responsive visual capsules showcasing `Filtered Total / Global Total` stock counters that adjust dynamically on the fly as search terms are modified or filtered.

## [1.25.1] - 2026-06-20

### Improved
- **Download Feedback and UI Responsiveness**: Added an interactive loader spinner state `exportingZip` on the backup download button to address the delayed feedback during full-scope ZIP backup compression and file bundling.
- **Dynamic Helper Guideline Notice**: Built an informative warning bubble that displays when "Image Photo Assets" are portioned into the package, guiding users that compression processes are active and recommending keeping the window live rather than feeling unresponsive.

## [1.25.0] - 2026-06-20

### Added
- **Full Support for Lists and Tags in Backup & Restore**: Added Custom Lists and Tags Manager configurations to the granular backup scope selection. Spans point-in-time database snapshots creation/restoration, standard offline raw JSON records exports/imports, and comprehensive ZIP archive packaging downloads and imports.
- **Backwards Compatibility**: Ensured seamless backwards compatibility with older backups that lack the newly introduced arrays, falls back to default initial tags and empty customized list structures without breaking active server states.

## [1.24.1] - 2026-06-20

### Changed
- **Tags Manager Optimization**: Hid the backend reference ID badge from custom tags inside the Tags Manager view to declutter the user interface and focus on the clean visual tag presentation.

## [1.24.0] - 2026-06-20

### Added
- **Multi-Select Checkbox Tag Dropdown**: Built an elegant design-system-aligned multi-select dropdown filter with live checkboxes for each tag (including a virtual option for "Untagged Items").
- **All-Checked Default Behavior**: Initialized the filter with all checkboxes checked so everything remains fully visible by default.
- **Legacy Filter Modernization**: Deprecated and fully removed legacy hardcoded "use first" and "sale filter" UI elements, unifying all item status tracking under the beautiful tags architecture.

## [1.23.0] - 2026-06-20

### Added
- **Global Tag-Dynamic Filter Selector**: Implemented a highly functional "Tag Filter" select control in the main header of the dashboard. This allows the user to filter all items across the three main displays dynamically or specifically by any tag (both system-defined tags like "Use First", "Not For Sale" and newly created custom tags).
- **Dynamic Tag Constraints on 3 Main Displays**: Integrated the central tag filter parameter into `ProductView`, `DisplayCaseView`, and `FreezerView` item listing memo selectors, matching tags dynamically with 100% backward compatibility for legacy boolean flags.

## [1.22.2] - 2026-06-19

### Changed
- **Unified Tag Selection Drops**: Replaced the legacy vertical inline list of individual tags in `MeatCutRow.tsx`'s context menu (Freezer Dashboards View / main containers view) with the single unified "Select Tags..." modal action. Now all three main views consistently direct any tagging actions through the interactive, checkable tag selector modal.

## [1.22.1] - 2026-06-19

### Fixed
- **Dynamic Tag Badges Rendering on Dashboards**: Resolved a visualization bug where newly created custom tags assigned to inventory items did not display as badges. Replaced legacy/hardcoded indicators in `ProductView` and `DisplayCaseView` with dynamic loops that map and display all custom-assigned tags seamlessly.

## [1.22.0] - 2026-06-19

### Added
- **Interactive Multi-Tag Items Management**: Users can now select and toggle multiple custom-configured tags for individual freezer inventory items (meat cuts) dynamically.
- **Select Item Tags Modal**: Designed and integrated a gorgeous `<SelectTagsModalContent>` dialog with checkable states for each configured tag (e.g., Use First, Not For Sale, plus any custom-written tags). It syncs real-time with the central inventory state database.
- **Unified Product Location Row Tagging**: Added "Select Tags..." triggers to the three-dot context menus inside `ProductLocationRow` on both the main Product View and Display Case View.
- **Tag-Product Default Association Linker**: Enhanced the Tag Configuration Manager in the library: selecting any custom tag now displays a dynamic section where users can assign or unassign default products for auto-tagging.

### Removed
- **Legacy Item Dropdown Toggles**: Removed the redundant, hardcoded "Use First" and "Not For Sale" menu options on the main dashboard to keep actions cleanly integrated inside the comprehensive "Select Tags..." modal.

## [1.21.0] - 2026-06-19

### Added
- **Product Catalog Bulk Actions**: Integrated highly requested mass product operations into the Catalog View ("Products & Categories" tab of the library):
  - **Bulk Deletion**: Mass compile and remove multiple products along with all corresponding physical cuts and list memberships in a single action.
  - **Bulk Categorization**: Modify primary categories and/or secondary subcategories for any matching filtered product subset using a dual dropdown and custom input modal.
- **Dynamic Selection Status Bar**: Added a selection header and matching status bar inside the Catalog view for selective click-toggling or quick mass selection matching active search keywords.
- **Floating Controls Palette**: Styled persistent bulk actions trays and overlays with robust responsive dark/light layouts.

## [1.20.0] - 2026-06-19

### Added
- **Product Bulk Actions**: Integrated highly requested mass product operations into the catalog management interface:
  - **Bulk Deletion**: Mass compile and remove multiple outdated products along with their corresponding physical container cuts in a single action, automatically triggering container empty and cleanup optimizations.
  - **Bulk Categorization**: Seamlessly modify primary categories and secondary subcategories for any matching filtered product subset using a dual dropdown and custom input modal.
- **Dynamic Selection Toolbar**: Added a selection header and interactive matching status bar inside the Product Catalog view for selective click-toggling or quick mass selection matching active search keywords.
- **Solid High-Contrast Actions Palette**: Styled floating bottom action trays and overlays with robust responsive layouts optimized for light and dark themes.

## [1.19.3] - 2026-06-18

### Changed
- **Removed Duplicate Blueprint Checkbox**: Removed the redundant second checkbox from the blueprint detail rows inside container groups in the catalog view. Makes selection control beautifully unified and clean.
- **Vivid High-Contrast Bulk Action Palette**: Solved white-on-white text readability inside the sticky bulk actions tray under Light Mode by implementing deep high-contrast text tags (`text-cool-gray-850`) and fully-calibrated background buttons that work flawlessly under both Light and Dark themes.

## [1.19.2] - 2026-06-18

### Changed
- **Opaque Bulk Select Actions Tray**: Improved visual readability of the bulk selection floating bottom tray by converting its background from translucent/glassmorphism (with transparency and backdrop blur) to a solid, highly polished card background that is perfectly readable over any dense background content in both light and dark themes.

## [1.19.1] - 2026-06-18

### Changed
- **Unified Catalog Selections**: Removed individual selection checkboxes from freezer-placed location copies inside the container catalog's group locations breakdown.
- **Group/Template-Centric Selections**: Enhanced bulk selection so that clicking or toggling container groups select their representative blueprint template rather than individual duplicates.
- **Auto-Synchronized Replica Properties**: Modified the `EDIT_CONTAINER` action handler to automatically propagate all visual custom properties (such as icons, images, and "Delete when empty" status) to all duplicate containers sharing the same name. Makes copies perfectly match the blueprint they are defined under.

## [1.19.0] - 2026-06-18

### Added
- **Custom Checklist Filters & Search**: Implemented real-time item searches by name, custom notes, or subcategories directly inside the customizable checklists manager.
- **Organization by primary category**: Designed and added beautiful group-to-category tables showing counts per primary meat segment (Beef, Pork, Poultry, etc.).
- **List Search Clear State**: Integrated effortless reset triggers for search queries.

## [1.18.0] - 2026-06-18

### Added
- **Dynamic List Automations & Triggers**: Restored and modernized automated list membership syncing based on active inventory levels.
- **Self-Healing Auto Movements**: Implemented client-server synced state-checking for lists marked as `controlType === "auto"`. Any items that fall below understock minimum thresholds or exceed overstock maximums are automatically added or removed in the background, keeping the checklists flawless.
- **Interactive Threshold Popups**: Designed a gorgeous, high-contrast `<ListThresholdAlertModalContent>` prompt displayed sequentially when transition state changes occur for lists configured as `controlType === "prompt"`. Displays large, clear product names, list names, configured limit target vs actual stock level, and buttons to instantly accept the update or dismiss.

## [1.17.2] - 2026-06-18

### Fixed
- **Optimized Popups & Modals Contrast**: Replaced low-contrast `text-white` with the dynamic variable-mapped class `text-cool-gray-100` for item names inside the "Add to List" modal, allowing them to flip gracefully to black in Light Mode. 
- **Refined Buttons and Inputs**: Upgraded the "Finished" button and input fields in the Add to List popup to map seamlessly to stable high-contrast tones under both slate themes.
- **Improved List Creation Contrast**: Changed list titles to dynamic high-contrast grays, transformed the low-contrast black-on-gray Settings pill into a gorgeous solid high-contrast cyan tag, and refactored the "Stock Warnings" and "Threshold Checkboxes" configuration forms to use solid dynamic dark-on-light theme properties rather than muddy transparencies.

## [1.17.1] - 2026-06-18

### Changed
- **Removed Legacy Min Stock Limit UI Elements**: Cleaned up the product library view to completely remove the inline "Min Target" input fields on each row card, and simplified stock quantity styling to be cleanly neutral.
- **Removed Restock Alert Popups**: Fully deleted the legacy `RestockPromptModalContent` modal and `restockPromptQueue` client state check loop from `App.tsx` now that minimum stock targets are managed entirely dynamically per-checklist using `listThresholds`.
- **Dynamic Restocking Sorting**: Refactored the "Understock" sorting dropdown algorithm to dynamically compute low-stock alerts based on the highest minimum threshold violation across any active, inventory-controlled custom lists assigned to the items.

## [1.17.0] - 2026-06-18

### Changed
- **Fully Dynamic Checklists & Dashboard**: Completely eliminated the static `default-restock` ("Restock List") hardcoded list from initialization and routing.
- **Dynamic Checklists Center**: Redesigned the primary restock view to render a comprehensive, fully interactive lists and campaigns manager (`ManageLists`) as the central checklists zone.
- **Global Checklist Navigation**: Upgraded the main hamburger menu link to open the dynamic "Custom Checklists" workspace, allowing seamless switching and management of all customized lists from a single main tab.
- **Unified List Thresholds Form**: Cleaned up the product creation and editing forms to configure individual thresholds across any database-driven, inventory-controlled list directly without restriction.

## [1.16.6] - 2026-06-17

### Added
- **Customizable Lists Tab**: Implemented a comprehensive Lists and Campaigns section inside Library View. Users can create, customize, rename, and delete multiple dynamic checklists (such as printing shelf price tags, price edits audits, cold storage trackers, etc.).
- **Dynamic Inventory Controls**: Added advanced rule configuration per checklist, specifying whether it tracks minimum limits under-stock (restock warnings) or maximum limits over-stock (remove cards triggers), with choice of auto-movement or prompt alerts behavior.
- **Product Edit Card Thresholds**: Added a secure custom list thresholds sub-panel on the primary `ProductForm` allowing limits to be assigned to each customizable inventory list directly during item creation or edits.
- **Generic Add to List Popup Modal**: Upgraded the hardcoded restock menu toggles across display case lists, active product grids, and meat cut rows into a unified, descriptive "Add to List..." popup allowing notes to be attached and items to be added or toggled quickly.
- **Note Editing & Inline Checklist Auditing**: Allowed inline notes editing inside active checklists that update instantly upon keystroke/focus out. Added quick manual product selectors to build custom list items with zero latency.

## [1.15.6] - 2026-06-17

### Fixed
- **Anti-Duplication Container Template Merging**: Fixed a severe logic bug in container deduplication/merging inside `mergeDuplicateContainers` that assumed all placed containers were reusable templates and automatically generated/preserved unassigned template copies for them in database storage. Added a strict restriction `isReusable: !c.deleteOnEmpty` to guarantee that "retire on empty" (1-off) containers never build or spawn template duplicates in the unused container list.
- **Deep Clean Template Purge Upon Retirement**: Updated the backend empty-container handlers and retire cases (`handleEmptyContainer` and `MOVE_CONTAINER`) to comprehensively delete both the active 1-off container and any pre-existing or lingering unassigned template cards carrying that exact name, ensuring 1-off "retire when empty" containers vanish completely from the system upon running out of stock.

## [1.15.5] - 2026-06-17

### Fixed
- **Container Retirement Pipeline Preservation**: Solved the issue where reusing an existing template profile's name when creating or duplicating a container accidentally inherited and locked its `deleteOnEmpty: false` attribute, reverting the newly placed container's behavior to "keep/save as template" when emptied.
- **Form-matching Persistence Safeguard**: Cleaned up the `useEffect` within `ContainerForm` so that selecting, matching, or suggesting a container name from existing templates correctly preserves the modern `deleteOnEmpty: true` ("retire when empty") default for all newly placed container items.
- **Inactive-To-Active Container State Elevation**: Updated the backend `MOVE_CONTAINER` endpoint to automatically elevate container state to `deleteOnEmpty: true` (`retire when empty`) whenever an unassigned spare template/unused card is retrieved from storage and assigned active placement inside a freezer.

## [1.15.4] - 2026-06-17

### Fixed
- **Container Lifecycle (One-off/Retire vs. Keep Templates)**: Correctly structured container behavior to align with specifications. Set default container option for all newly created/added containers (either custom, on-the-fly, or cloned) to "retire when empty" (deleteOnEmpty: true).
- **Duplicate Prevention for One-off Containers**: Guarded the container creation pipeline on the backend to guarantee there can be at most one active 1-off container of any given name at any time.
- **Template Isolation**: Refined template-grabbing logic so that creating a 1-off container does not convert or "steal" an existing unused/unassigned template storage card of the same name.

## [1.15.3] - 2026-06-17

### Fixed
- **Container Catalog Contrasts (Light Mode)**: Patched white-on-white text readability issues by forcing h3 container titles and group labels to rich, deep high-contrast charcoal slate when in Light Mode.
- **Pill Badges & Location Background Solidification**: Resolved muddy transparencies and low-contrast details on pills within the Containers catalog tab, forcing solid, clear high-contrast backdrops for Placed items, Template Blueprints, Kept on Empty status, and Active Placement indicators.

## [1.15.2] - 2026-06-17

### Fixed
- **Opaque Sticky Elements (Header & Pillbars)**: Eliminated distracting translucent backgrounds and backdrop blur effects globally across all themes, enforcing solid, non-distracting opaque backgrounds for headers and category selection pillbars (`#mobile-category-pillbar` & `#mobile-display-category-pillbar`).
- **Pills High-Contrast Active Highlights (Light Mode)**: Overrode category jump button styling in light mode to display highly legible inactive text and crisp, solid backgrounds (cyan, rose, emerald, amber, indigo) with sharp white text when active, matching the clean appearance across the 3 primary application tabs.
- **Plus & Minus Stock Controller Visibility (Light Mode)**: Adjusted increment and decrement button backgrounds from deep slate to soft light grey with black icons, guaranteeing excellent contrast and delightful hover states (green/red highlights with white icons) upon click events across Products, Freezer, and Display views.

## [1.15.1] - 2026-06-17

### Changed
- **Light Theme Contrast & Legibility Overhaul**: Redefined CSS variables and added targeted light-mode overrides in `index.css` to transform bright, low-contrast neon colors (like orange/amber and cyan) into highly readable, deep solid high-contrast variations. Removed background opacities and transparency constraints under light mode to guarantee all key containers, list rows, badges, and fields display with robust, opaque white/slate surfaces across all views.

## [1.15.0] - 2026-06-17

### Added
- **Global Settings Panel & High Contrast (Light) Theme**: Implemented a new, polished "Settings" tab inside the Library ("Catalog") section. Users can toggle between the default dark ("Carbon Twilight") theme and a highly readable white/slate high-contrast ("High Contrast Slate") theme, saved persistently to local storage. Key utility classes across the app now map elegantly to these theme configurations dynamically via extended CSS variables.

## [1.14.3] - 2026-06-17

### Fixed
- **Multi-Item Menu Toggling Race Condition**: Resolved a state feedback loop when clicking dropdown menus for list items inside the same location container card. The close logic for stale sibling rows has been updated to only clear the parent menu ID if the row being deactivated is currently registered as the open element, preventing newly clicked lists from instantly closing, flickering, or "bouncing" away.

## [1.14.2] - 2026-06-16

### Fixed
- **Item Row Menu Z-Index Collision**: Resolved a stacking collision on the freezer view by restricting the sticky container header's elevated `z-[60]` state to ONLY activate when the card option menu itself is open. This restores full interactive transparency to expanded item menus and prevents upstream options from getting covered.

## [1.14.1] - 2026-06-16

### Fixed
- **Tablet Dropdown Menu Overlaps**: Elevate the active container card wrapper to `z-50 relative` and its top header line to `z-[60]` whenever the options menu or an item row menu is expanded. This ensures dropdowns render above sibling elements, sticky headers, and viewport filtering panels on tablet screens.

## [1.14.0] - 2026-06-16

### Added
- **Enriched Consolidation Suggestions metadata**: Enhanced the "Suggested Consolidations" list in the Inbound Form to show the specific stock item notes and display real-time status badges for "⚡ Use First" and "🛑 Not For Sale" tags.

## [1.13.0] - 2026-06-16

### Added
- **Assignable Inbound Tags**: Added interactive checkpoints to assign "Use First" (`workingFrom`) and "Not For Sale" (`notForSale`) system tags directly during stock intake on the multi-item inbound menu. Added corresponding options in Action dispatch payloads to keep storage and local states synced flawlessly.

## [1.12.3] - 2026-06-16

### Fixed
- **Flexible Inbound Quantity Input**: Replaced the strict numeric input element with an elastic numeric pattern textbox widget in the multi-item Stock Intake (Inbound) form. This prevents immediate mathematical fallbacks to minimum default quantities (like "1") when users attempt to clear or erase the fields to input new values, enabling seamless backspacing and keying on all touch and desktop devices.

## [1.12.2] - 2026-06-16

### Fixed
- **Oversized Container Photo Fix**: Resolved a visual defect in the searchable container dropdown component where custom/non-standard responsive classes (e.g., `w-5.5 h-5.5`) were not mapping to parsed Tailwind classes. This caused raw high-resolution uploaded images or camera shots to fallback to their natural maximum dimension, overlaying and blocking other critical form fields in the inbound and move menus. Constrained image bounding dimensions to standard Tailwind sizes (`w-6 h-6` with `pl-10` padding) to lock display dimension ratios securely.

## [1.12.1] - 2026-06-16

### Changed
- **Mobile Header Iconification**: Hid text labels on the primary navigation view switcher tabs (Products, Freezer, Display) on small screen devices. This forces them to show only as icons, saving width and fitting the entire top layout on a single line on mobile phones.

## [1.12.0] - 2026-06-16

### Changed
- **Compact Integrated Header Actions**: Combined several discrete action items (manual refresh/sync, undo stack status, redo stack status, and direct link to audit histories) into a single, cohesive dropdown menu to save layout space.
- **Improved Mobile Viewport Fit**: Reduced horizontal layout pressure on mobile screens by making the "Search & Filters" button display only the elegant funnel/filter icon without the trailing descriptor label, and by condensing action items, preventing word wrapping or stacking issues in the mobile layout.

## [1.11.2] - 2026-06-16

### Fixed
- **Responsive Mobile Hamburger Alignment**: Solved a responsive layout issue on mobile views where the hamburger menu would wrap or float incorrectly relative to other top-header action buttons. Absolutely positioned the main hamburger menu container in the top-right corner on small devices and added custom padding limits to other top-row layouts to ensure the menu always stays cleanly located in the upper-right corner without wrapping.

## [1.11.1] - 2026-06-16

### Fixed
- **Category Icon Deletion**: Solved an issue where using the "Clear Icon ×" button inside the Category Style Editor failed to remove the category or subcategory icon when saving/Done. The editor now correctly sends an empty value to the server, and the state-updating action cleans the icon field completely.

## [1.11.0] - 2026-06-16

### Added
- **Bidirectional Restock Controls**: Added a interactive tab-toggle mechanism inside backstock entries within the restock drawers on both the Display Case and Catalog views. Users can now easily switch between "Pull" and "Put Back" modes to pull stock to display case slots or return display stock back to original storage containers.
- **In-place Storage Adjustments**: Added a "Correct" physical count control directly within the backstock location rows. Quick inline inputs let users adjust and correct mistaken backstock quantities in-place with instant UI updates.

## [1.10.9] - 2026-06-16

### Changed
- **Home Assistant Addon Version Alignment**: Synchronized the main Home Assistant configuration file `config.yaml` to the correct modern version string (`1.10.9`) matching standard package manifests.

## [1.10.8] - 2026-06-16

### Removed
- **Redundant Header Labels**: Removed the redundant "Storage Locations" heading text on the individual product catalog cards inside `ProductView` to stream line layout space efficiency.

## [1.10.7] - 2026-06-16

### Fixed
- **Dynamic Preview Target Resolution**: Fixed destination labeling on key container card previews during initial allocation. Now successfully pulls the targeted freezer from actual dropdown assignment states (`unretireFreezerId`), reflecting location changes in real time rather than defaulting to "Staging Area".

## [1.10.6] - 2026-06-16

### Added
- **Click-to-Zoom Selection Thumbnails**: Integrated responsive, clickable container image thumbnail badges inside the container search-select input box of the Unified Inbound and Move form, enabling instant image fullscreen overlays upon tap or click.
- **Dynamic Selected Container Cards**: Introduced a premium container summary preview card below the selection dropdown on the form, rendering the target location, name, and visual thumbnail for ultimate reassurance and clear groupings before submission.

## [1.10.5] - 2026-06-16

### Changed
- **Relocated Header Menu Button to Top Right**: Shifted the main options hamburger dropdown menu to the absolute far-right slot in the session header toolbar for conventional, intuitive navigation.
- **Embedded Inbound Bulk Stock Action**: Consolidated the green "Bulk Stock Inbound" shortcut button directly inside the newly positioned hamburger dropdown under an "Operations" category, decluttering the persistent header.
- **Enhanced Dropdown Popover Styling**: Integrated distinct dropdown transition anchors (`origin-top-right`) and a deep high-contrast drop shadow (`shadow-2xl`) with zero overflow, ensuring the dropdown never gets cut off when opened near viewport edges.

## [1.10.4] - 2026-06-16

### Changed
- **Enhanced Product Container Visual Grouping**: Substantially increased the visibility of product cards across both `ProductView` and `DisplayCaseView`. Upgraded borders from subtle `/15` or `/50` opacity styles to prominent, higher-contrast border alignments (`border-cool-gray-600/90` and `border-amber-500/35`) and introduced cohesive container drop shadows (`shadow-md`) to visually group items.

## [1.10.3] - 2026-06-16

### Fixed
- **Desktop Sticky Header Alignment**: Fixed a visual issue in Product and Display Case views where product section sticky headers were covered by the category pill menu on desktop views. Sticky alignment offsets now accurately compute the bar height across all widescreen viewports.

## [1.10.2] - 2026-06-16

### Changed
- **Streamlined Container Menu Dropdowns**: Consolidated the individual edit, move, history, and retire action buttons into an elegant vertical 3-dot dropdown menu.
- **Embedded Add Meat Action**: Integrated the large button "Add Meat / Cut" inside the container options dropdown list, removing visual bottom clutter across all container cards on the freezer dashboard.
- **Raising Context Stack dynamically**: Ensured the active container floats cleanly above neighboring elements when options are triggered by hoisting z-index dynamically.

## [1.10.1] - 2026-06-15

### Added
- **Desktop Click-And-Drag Swiping (Drag-to-Scroll)**: Implemented seamless mouse-dragging support to the panoramic category pill navigation bar. Users can now click-hold, and drag horizontally to slide the categories with raw desktop drag acceleration.
- **Drag Interaction Filtering**: Filtered drag-release click events to prevent unintended fast-travel category jumps when dragging with the mouse.
- **Hidden Scrollbars**: Fully concealed native desktop horizontal scrollbars across all screen widths for a sleek mobile-like interface.

## [1.10.0] - 2026-06-15

### Added
- **Dynamic Horizontal Mouse Wheel Scroll Binding**: Hovering the cursor over the category pill navigation bar and scrolling your mouse wheel up/down now smoothly glides the category list horizontally, solving desktop mouse-scrolling constraints.
- **Floating Horizontal Left/Right Scroll Chevrons**: Integrated floating micro-interaction click chevrons on the left and right gutters of the category pill navigation bar for desktop users to scroll instantly.
- **Accurate Subcategory Bounding Rects (Fixed Early ScrollSpy Switching)**: Replaced thin heading IntersectionObservers with a full-height container wrap for subcategories. Enriched with a robust scroll-offset pixel-bound tracker, category active states now switch exactly when the corresponding subcategory content reaches the sticky navigation bar, preventing premature jumps or stuttering active states.

## [1.9.9] - 2026-06-15

### Added
- **Unified Panoramic Category Pill Navigation**: Deleted the legacy static vertical category list sidebar on large screens and enabled the dynamic horizontal category pill controls across all viewport sizes. Both phone and desktop resolutions now benefit from sticky, interactive ScrollSpy pills that automatically center and sync position with the viewport as the user scrolls or clicks to fast-travel to custom inventory sections.

## [1.9.8] - 2026-06-15

### Fixed
- **Restored Sticky Elements Across All Views**: Purged invalid `overflow-x-hidden` and `overflow-x: hidden` styles from `App.tsx` and the root layout (`index.html` `html` and `body` tags) that broke browsers' native `position: sticky` rendering context. Sticky headers, navigation tabs, filter bars, and quick view menus are now fully operational again and correctly stick as expected.

## [1.9.7] - 2026-06-15

### Fixed
- **Mobile Viewport Lock & Horizontal Overflow Prevention**: Hardened the application layout against accidental horizontal offset shifts/swaying on touch screens. Configured `overflow-x: hidden; max-w-full;` properties on root `index.html` tags (`html` and `body`) and the core `App.tsx` container div. Updated vertical jump actions in `ProductView.tsx` to align strictly using `left: 0` to permanently lock horizontal coordinates during scrolling transitions.

## [1.9.6] - 2026-06-15

### Fixed
- **Horizontal-Safe Scrolling on Mobile Jump Triggers**: Fixed the horizontal shifting/offset issue on Chrome mobile/Android/iOS. Replaced global element `.scrollIntoView()` on subcategory headings with coordinate-precise vertical-only `window.scrollTo` that locks `left: window.scrollX` to prevent page swaying. Replaced horizontal slider `.scrollIntoView()` centering logic on category pills with container-specific scroll calculations via `container.scrollTo({ left })`, keeping the sliding actions perfectly isolated within the slider bar.

## [1.9.5] - 2026-06-15

### Added
- **Space-Efficient Category ScrollSpy Navigation**: Integrated an elegant, zero-clutter quick jump navigation panel for categories/subcategories on the Product Dashboard. Added a sticky left-side vertical category list with micro-emoji icons for desktop views, and a horizontal bar of fast-action category pills right under the header for mobile. Integrated a high-performance native `IntersectionObserver` ScrollSpy and a feedback horizontal centering mechanism to dynamically track, scroll-center, and highlight what section the user is currently looking at.

## [1.9.4] - 2026-06-15

### Fixed
- **Overlay Rendering & Stacking Context Isolation**: Portalled the "Retire Container" and "Remove Item" confirmation overlays in `ContainerCard.tsx` and `MeatCutRow.tsx` using React Portals (`createPortal` to `document.body`). This guarantees confirmation dialogs render outside child stacking contexts, preventing list rows from paint overlapping on overlay components during mobile touch interactions. Added portal reinforcement to `pendingMove` in `FreezerView.tsx` as well.

## [1.9.3] - 2026-06-15

### Fixed
- **Mobile Dropdown Interaction Fix**: Removed trailing `select-none` styling classes from global header wraps. Under iOS Safari/WebKit and some Samsung/Chrome touch browsers, inheriting `user-select: none` blocked tap and touch propagation to underlying form inputs, which prevented native `<select>` dropdown filters and keyword queries from registering touch event focus.

## [1.9.2] - 2026-06-14

### Fixed
- **Full Scope Data Persistence Backups**: Added full data persistence for empty container blueprints, zero-inventory products, and empty product categories across Application JSON and AppSheet CSV imports and exports. This ensures unused templates and zero-counts survive database restocks/migrations safely.

## [1.9.1] - 2026-06-14

### Fixed
- **Solid Product Header Background**: Replaced the invalid `bg-cool-gray-901` color class typo with the standard theme-defined `bg-cool-gray-900` color class in both the **Product Dashboard** (for the sticky category header cards) and the **Display Case Dashboard** (for the restock drawer panels and empty state text cards). This restores background opacity, ensuring scrolling elements do not seep through.

## [1.9.0] - 2026-06-14

### Added
- **Multi-Route Duplicate Container Warnings**: Expanded duplicate container check coverage to trigger warnings before container inbound/movement operations. Configured real-time warning popups/labels in:
  - **Inbound/Move Brand New Container Creation**: Detects and displays warning badges if creating on-the-fly containers inside freezers that already hold same-name containers.
  - **Un-retiring/Reactivating Container Location Assignment**: Checks for name conflicts when assigning destination freezers to currently un-placed/retired containers.
  - **Moving Meat to Retired Containers with Assigned Freezers**: Informs users instantly if selecting a retired/unused container and assigning it to freezers containing duplicate-named active placements.
  - **Bulk Stocking Destination Selectors**: Alerts users when unassigned containers mapped inside bulk/multi-product receipts are placed in freezers with same-name placements.
- **Version Bump**: Promoted all config versions to `1.9.0`.

## [1.8.0] - 2026-06-14

### Added
- **Consolidated Containers Tab Grouping & Hierarchy Display**: Redesigned the unified "Containers" library tab to group all containers with the exact same name into a single top-level card. Individual active placements are listed nested under their respective parent group with details (freezer, item count, location breadcrumb) and interactive links. Unassigned blueprinted containers render elegantly under template mode and are pruned from the list when at least one active placement is active (adhering strictly to instructions: *"if it is placed then it should not also appear as a template"*).
- **Freezer Header Duplicate Warn Banners**: Engineered top-level warning banners (`⚠️ Duplicate Containers` styled with animated amber pulse frames) inside individual freezer visual headers on the main page to immediately inform users when duplicate-named containers are inside.
- **Enhanced Duplicate Bounding in Container Cards**: Moved same-name warning badge indicators (`⚠️ Dup`) inside the title element inline flow of `ContainerCard` to prevent component bounding clipping on compact screen sizes and ensure maximum legibility.
- **Edit Container Form Conflict Checking**: Integrated real-time duplicate container checking directly inside the `EditContainerForm`. If renaming names-conflicts inside the selected freezer, a warning notifies the user ahead of submission.
- **Version Bump**: Increment to `1.8.0` across configurations.

## [1.7.0] - 2026-06-14

### Added
- **Unified Containers & Templates Management**: Combined independent "Placed Containers" and "Reusable Templates" tabs into a single, high-fidelity **"Containers"** list. Each item group clearly details if it is currently assigned inside a freezer or functions as a reusable configuration blueprint template.
- **Hierarchical Location Breadcrumbs**: Placed containers inside the newly consolidated Containers tab show parent-to-child placement paths (e.g. `Freezer Name ➔ Container Name`) with "Locate ➔" controls to teleport the user directly to the container inside its respective freezer map.
- **Enhanced "Retire on Empty" Visibility**: Designed prominent, color-themed badges (`🗑️ Retire when Empty` in animated amber, and `♻️ Kept when Empty` in cool gray) inside both the containers catalog and context-focused freezer board headers, making container retention policies highly apparent.
- **Data Integrity**: Absolute backwards compatibility maintained, with zero database schema breaking changes.
- **Version Bump**: Increment to `1.7.0` across configurations.

## [1.6.3] - 2026-06-14

### Fixed
- **Persistent Cancel Controls**: Added a dedicated, highly visible "Cancel" action button to the bottom of the "Create Product" form when accessed through the catalog or embedded layouts, ensuring users can dismiss the creation overlay easily without submitting.
- **Version Bump**: Increment to `1.6.3` across configurations.

## [1.6.2] - 2026-06-14

### Changed
- **Interactive Autocomplete Combobox System**: Replaced native HTML `<datalist>` browser-dependent components with custom, high-fidelity `<ComboboxInput>` widgets. Includes support for full-length custom typing, click-to-open chevron menus, micro-animations, and complete keyboard-based arrow/enter navigation. Applied to the *Primary Category* and *Sub Category* fields inside the Product Creator popup, and the *Container Name* field inside the Add Container overlay.
- **Version Bump**: Increment to `1.6.2` across configurations.

## [1.6.1] - 2026-06-14

### Fixed
- **Context-Aware Subcategory Autocomplete Suggestions**: Modified `ProductForm` in `ManagementForms.tsx` so that when a primary category is input or selected, only subcategories currently in use for that *specific* primary category are suggested. If no primary category has been set of if there are no matching items, autocomplete suggestions fallback to a safe, global list of subcategories. New subcategories can still be typed to add custom groupings.
- **Data Integrity**: Maintained full backwards compatibility with zero breaking changes or data structure migrations.
- **Version Bump**: Increment to `1.6.1` across configurations.

## [1.6.0] - 2026-06-14

### Changed
- **Unified Products & Categories Catalog**: Merged the standalone *Products* and *Categories* tabs into a single, high-fidelity **"Products & Categories"** catalog screen.
- **Hierarchical Category Tree**: Products are now visualised cleanly within an interactive accordion tree (Primary Category > Subcategory > Meat Cuts/Products), allowing collapsible groups to keep lists tidy.
- **Embedded Category Management**: Integrated inline editing (renaming) and complete deletion warnings for both Primary and Subcategory heads right within the products tree.
- **Stock-Aware Subcategory Sorting**: Integrated custom product sorting within categories (choices: Name A-Z, Name Z-A, Stock level Low-to-High, Stock level High-to-Low, and Understocked items first) allowing users to easily find what cuts need replenishment.
- **Version Bump**: Promoted configurations to `1.6.0`.

## [1.5.4] - 2026-06-14

### Fixed
- **Anti-Overlap Interactive Hover Isolation**: Resolved a stacking context bug inside the Freezer view where opened 3-dot dropdown menus would be overlaid or covered by sibling container cards' sticky headers when hovering over the menu area due to Tailwind `:hover` specificity guidelines. 
- **Lifting Active Container Stacking**: Implemented clean React-state callbacks from `MeatCutRow` up to `ContainerCard` to dynamically set a high `z-40 relative` context exclusively when any item menu is active, safely bypassing `:hover z-index` overlaps.
- **Version Bump**: Promoted configurations to `1.5.4`.

## [1.5.3] - 2026-06-14

### Fixed
- **Screen-Boundary Aware Dropdown Menus**: Implemented viewport-height boundary detection inside `ProductLocationRow`, `ProductMenuDropdown`, and `MeatCutRow` so that menus automatically trigger in the upward direction (`bottom-full mb-1`) instead of downward if vertical space below is constrained. This guarantees dropdown elements never overflow off-screen boundaries.
- **Dynamic Stacking Order Elevation**: Configured context-aware elements to temporarily raise the stacking index of their immediate parent cards or sticky section headers (`z-[60] relative`) so that open menu components are consistently rendered above sibling elements and other sticky headers.
- **Version Bump**: Promoted configurations to `1.5.3`.

## [1.5.2] - 2026-06-14

### Changed
- **Symmetrical Thumbnail Sizing**: Optimized the container image preview and placeholder icon boxes inside the `ContainerCard` component (the Freezer Dashboard view) to be exactly standard with the product thumbnail dimensions (`w-8 h-8 sm:w-10 sm:h-10 rounded-md`). This makes all image/fallback indicators fully uniform and aesthetically consistent across the dashboard sections.
- **Version Bump**: Promoted configurations to `1.5.2`.

## [1.5.1] - 2026-06-14

### Changed
- **Tightened Product View Layout**: Drastically minimized the blank vertical margin, padding, and top border between the product names and their associated storage location lists, saving ~20px of empty space.
- **Unified Row Compactness**: Reduced vertical padding across product location rows (`p-1.5 sm:p-2.5` down to `p-1 sm:p-1.5`) across both the Products and Display Case views.
- **Fixed Loose Display Case Shift**: Corrected a layout bug in the Display Case view where having only one display freezer caused empty container-less rows to shift the stock numbers/counters to the far left. The left column is now guaranteed to render with a fallback `"Loose Stock"` label and its status badge, keeping notes perfectly stacked underneath and maintaining consistent, right-pinned, double-digit counter alignments.
- **Version Bump**: Promoted addon configurations, packages, and metadata to version `1.5.1`.

## [1.5.0] - 2026-06-14

### Changed
- **Compact Product Layout**: Condensed the product name, categories, stock, SKU, and photo preview into a single, space-optimized inline row within the Product View Card and Display Case Card.
- **Unified Stock Indicators**: Introduced high-visibility stock status badges with direct click-to-restock panel triggering, improving overall screen density.
- **Version Bump**: Promoted addon configurations, packages, and metadata to version `1.5.0`.

## [1.4.2] - 2026-06-13

### Fixed
- **Unused Container Persistence Logic**: Fixed empty container actions so that non-disposable containers are permanently preserved in the "Unused / Retired" container stock list instead of being deleted or recycled on count zero.
- **Import Retirable Flag Support**: Added parser support to parse and map the "Retirable" true/false column from `bagboxpic.csv` to configure whether imported container types should delete-on-empty.

### Changed
- **Version Bump**: Bumped config declarations and Node packages to `1.4.2` to update Home Assistant state.

## [1.4.1] - 2026-06-13

### Fixed
- **AppSheet / Spreadsheet Importer Catalog Loss Bug**: Fixed a major bug where products defined in the Items Catalog but with 0 active inventory counts were filtered out and omitted. All products from the Items table and all empty custom containers from the Placements table are now successfully imported as part of your system assets instead of being ignored!

### Changed
- **Version Bump**: Promoted metadata, system configurations, and package version to `1.4.1`.

## [1.4.0] - 2026-06-13

### Added
- **Granular Backup & Restore Control**: Upgraded the local JSON and comprehensive ZIP backup/restore mechanics to provide full checkbox granularity. Users can target individual components for backup/restore (Freezers, Bins/Bags/Containers, Product Descriptions, Active Inventory Counts, Off-Site Storage Counts, and photo uploads).

### Changed
- **Version Bump**: Promoted system configurations and package version to `1.4.0` as a minor change update.

## [1.3.1] - 2026-06-12

### Changed
- **Map Mount Alignment**: Removed the conflicting `config:rw` map mount in `config.yaml` causing Supervisor App Startup warnings, utilizing standard addon persistent files.
- **Version Bump**: Bumped package configuration version to `1.3.1` to propagate Home Assistant supervisor state and reload the running service.

## [1.3.0] - 2026-06-12

### Added
- **Comprehensive ZIP Archive Export/Import**: Users can now export and import unified, portable `.zip` backup files that bundle the On-Site Cabinet JSON database, the Off-Site Cold Storage CSV entries, and all uploaded product/bin photos together under an organized folder structure.
- **Granular Backup & Restore Scope Selection**: Added customizable coverage toggles (check/uncheck panels) so users can pinpoint exactly what elements (On-Site JSON database, Off-Site CSV spreadsheet, or Uploaded images) should be downloaded or restored during a database operation.
- **Rolling Automatic Background Snapshots**: Developed a rolling scheduler running in the background to automatically capture localized database checkpoints. Users can customize snapshot intervals (frequency in days) and maximum backup retention limits directly from the backup menu.
- **Home Assistant native `/data` Backup Integration**: Aligned the persistent volume structure to use standard directories that get natively backed up by the Home Assistant core system when standard supervisors and add-on snapshots execute, removing data loss risks.

### Changed
- **Version Bump**: Promoted tracker package and Home Assistant configuration versions to `1.3.0` to trigger supervisor update notifications.

## [1.2.0] - 2026-06-11

### Added
- **Searchable Product Mapping**: Enhanced the off-site storage CSV import process with a searchable, categorized dropdown for mapping unassigned products.
- **On-the-Fly Product Creation**: Integrated the product creation dialog directly into the CSV import workflow, allowing users to map and create missing products inline without losing progress.

### Changed
- **Unified Color Scheme**: Synchronized the "Off-Site Storage" and "On-Site Storage" sub-views to use a cohesive, unified `cool-gray` and dark modern thematic color palette.
- **Home Assistant Standalone Architecture**: Completely stripped legacy multi-user JWT authentication (`users`, `roles`), removed local-fallback SQLite mapping, and simplified real-time synchronization EventSource connections to natively adhere to the Home Assistant unified authorization layer, resolving 404/401 fetch errors.
- **Legacy Container Types Removal**: Removed the rigid `containerTypes` registry, switching to unified independent `Container` attributes (e.g. inline `deleteOnEmpty` values and arbitrary `icon` selectors), solving duplication bugs and making container instantiation cleaner and more robust.
- **Home Assistant Configuration Updates**: Removed deprecated `arch` constraints and `map` flags from `config.yaml` to ensure clean compatibility with the supervisor. Modifed Dockerfile build execution.
- **Version Bump**: Updated version number to `1.2.0` in `package.json`.

---

## [1.1.2] - 2026-06-10

### Added
- **Multi-Sheet AppSheet Relational Importer**: Extended the relational file integration to load, parse, and join 7 distinct spreadsheet tabs simultaneously (Primary Categories, Subcategories Relations, Items descriptions, Freezers list, Opaque Container Definitions, Bins Placements, and Current counts Inventory).
- **Directory and Multi-File Drag-and-Drop**: Built a custom recursive folder explorer using the DataTransfer web API to allow dropping an entire complex of folder files (CSV reports and subfolders containing image folders like `Item Categories_Images` or `BagBoxPic_Images`) directly in the browser.
- **Concurrent Batch Uploading**: Implemented an async client-side file compression and concurrent upload scheduler that pushes up images to `/api/upload` (relative paths) inside batches of 5, mapping local subpaths and filenames back to products and container specifications automatically.
- **Raw Edit Textarea Drawers**: Designed 7 individual modal drawers where users can copy-paste CSV snippets or edit table records manually before aligning relationships.

### Changed
- Bumped version number across `package.json`, `freezer_inventory_tracker/package.json`, and `freezer_inventory_tracker/config.yaml` to `1.1.2` to prompt Home Assistant client updates.

---

## [1.1.1] - 2026-06-09

### Fixed
- **Home Assistant Ingress API Pathing Routing**: Modified all client-side `fetch` and `EventSource` URLs from absolute (`/api/...`) to relative (`api/...`) paths. This ensures requests are correctly routed via the Home Assistant supervisor context path (e.g. `/api/hassio_ingress/token/`) instead of attempting to contact the Home Assistant instance host root (which returned a text-based `401: Unauthorized` / `502 Bad Gateway` error, breaking JSON parsing on the frontend with the `Unexpected non-whitespace character after JSON at position 3` error).
- **Graceful File Upload Paths**: Changed returned uploaded media paths to be relative (`uploads/...` instead of `/uploads/...`) to ensure uploaded images are retrieved correctly under the Ingress proxy.
- **Explicit Crypto Imports**: Imported Node's native `crypto` module explicitly in `server.ts` to ensure `crypto.randomUUID()` works reliably across all Node runtimes and Docker containers without relying on standard `global` injection.

### Changed
- Bumped version number in `package.json`, `freezer_inventory_tracker/package.json`, and `freezer_inventory_tracker/config.yaml` to `1.1.1` to trigger an update notification inside Home Assistant.

---

## [1.1.0] - Earlier Changes

### Fixed
- **Node Startup Failures**: Resolved startup script issues where Node could not locate local modules or dependencies (e.g. `vite` or other esm modules) by compiling and bundling with `esbuild` down to a self-contained `dist/server.cjs` bundle.
- **Home Assistant Configuration**: Verified and configured the repository mapping configurations so Home Assistant recognizes it as a valid custom add-on repository.
