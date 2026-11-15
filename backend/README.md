# Backend

`app/server.py` is the local Ledgerly server. It serves `frontend/` and provides:

- `GET /api/health` for a quick running check;
- `POST /api/import` for a PDF upload and text-based transaction extraction.

Install the single PDF dependency once, then start the application from the project root:

```powershell
python -m pip install -r backend/requirements.txt
python backend/app/server.py
```

Open `http://127.0.0.1:8081`. Imported PDFs are kept locally in `data/uploads/` during the run and are excluded from Git. The frontend remains the review authority: users should correct every parsed row before adding it to the ledger.
