# Frontend

This folder contains the React analytics application.

- `src/react-app.tsx`: typed application state, analytics pages, chart drill-down, forecasting, transaction details, and PDF review flow.
- `src/types.ts`: shared TypeScript data contracts.
- `src/react.css`: responsive iPad-inspired light and dark visual system.
- `dist/`: production build served by `backend/app/server.py`.

Build the frontend with:

```powershell
npm install
npm run build
```

For development, start the Python service on port 8081 and run `npm run dev`. Vite serves the development UI on `http://127.0.0.1:5173` and proxies `/api` requests to Python.
