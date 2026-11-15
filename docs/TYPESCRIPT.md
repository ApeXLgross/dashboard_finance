# TypeScript frontend

The React source uses TypeScript in `frontend/src/react-app.tsx`. Shared transaction, period-total, category, and connection-graph types live in `frontend/src/types.ts`.

`npm run build` first runs `tsc --noEmit` and stops when type checking fails. Vite creates the production bundle only after the type check succeeds. CSS modules remain separate files and are declared through Vite's client types.

This structure keeps the growing analytics code safer as new pages, chart data shapes, and forecasting calculations are added.
