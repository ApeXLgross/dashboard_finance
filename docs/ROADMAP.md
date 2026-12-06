# Roadmap

| Phase | Goal | Status |
| --- | --- | --- |
| 1. Foundation | Folders, documentation, data model | Completed |
| 2. Import UI | Choose PDF, upload status, and error guidance | Completed |
| 3. Transaction table | Review, correct, categorize, and protect against duplicates | Completed |
| 4. Export | Download confirmed transactions as an Excel file | Completed (restored in 3.0 via `POST /api/export`; CSV fallback) |
| 5. Dashboard | Filterable metrics, categories, and balance history | Completed |
| 6. History | Compare several monthly imports in the same browser | Completed |
| 7. Bank-specific parsing | Validate and tune extraction for supported bank layouts | In progress (balance check and description cleanup done; tested with one real Commerzbank export) |
| 8. Cleanup (3.0) | 5+1 dock pages instead of 7 tabs, shared logic, editing, transfers, backup | Completed |
| 9. On-device ML | Category learning, recurring payments, anomalies, forecast | Completed |
| 10. Planning | Budgets with progress, goals, what-if simulator | Completed |
| 11. Offline assistant | Natural-language questions answered on-device; model file export/import | Completed |
| 12. Multilingual import | In-browser PDF reader for German, English, French, Spanish, Japanese; card statements; currencies | Completed (fictional samples; real non-German statements still to test) |
| 13. Savings planner | Yearly goal, fixed vs. flexible costs, optimizer, dreams | Completed |
| 14. Offline app | Installable PWA for iPad/iPhone, service worker, icons, GitHub Pages | Completed (real-device check pending) |
| 15. Next | Real-device test on iPad, real JA/FR/ES statements, month-first US dates, optional Japanese UI, IndexedDB storage | Planned |

## Working rule

A step counts as complete only after it is recorded in `STATUS.md` and tested with a realistic sample file.
