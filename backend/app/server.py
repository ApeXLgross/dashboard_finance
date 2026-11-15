"""Small local server for Ledgerly.

It serves the static frontend and exposes a PDF-import endpoint. Uploaded files
are stored only in data/uploads (which is ignored by Git) so an import can be
audited during the current local run.
"""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from datetime import datetime
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parents[2]
FRONTEND_SOURCE = ROOT / "frontend"
FRONTEND = FRONTEND_SOURCE / "dist" if (FRONTEND_SOURCE / "dist" / "index.html").exists() else FRONTEND_SOURCE
UPLOADS = ROOT / "data" / "uploads"
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
DATE_RE = re.compile(r"(?<!\d)(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})(?!\d)")
AMOUNT_RE = re.compile(r"(?<![\d.,])([-+−]?\s*\d{1,3}(?:[.\s']\d{3})*(?:,\d{2})-?|[-+−]?\s*\d+(?:\.\d{2})-?)(?![\d.,])")


def safe_filename(value: str) -> str:
    name = Path(value).name
    cleaned = re.sub(r"[^A-Za-z0-9._ -]", "_", name).strip(" .")
    return cleaned or "statement.pdf"


def normalize_date(value: str) -> str | None:
    for pattern in ("%d.%m.%Y", "%d/%m/%Y", "%d-%m-%Y", "%d.%m.%y", "%d/%m/%y", "%d-%m-%y"):
        try:
            return datetime.strptime(value, pattern).date().isoformat()
        except ValueError:
            pass
    return None


def parse_amount(value: str) -> float | None:
    raw = value.replace("−", "-").replace(" ", "").replace("'", "")
    negative = raw.startswith("-") or raw.endswith("-")
    raw = raw.strip("+-")
    if "," in raw:
        raw = raw.replace(".", "").replace(",", ".")
    try:
        amount = float(raw)
    except ValueError:
        return None
    return -amount if negative else amount


def suggest_category(description: str, amount: float) -> str:
    if amount > 0:
        return "Income"
    text = description.casefold()
    if re.search(r"aldi|aktiv markt|rewe|edeka|lidl|penny|netto|kaufland|dm |rossmann|supermarkt|grocery", text):
        return "Groceries"
    if re.search(r"regionalverkehr|deutsche bahn|\brab\b|bvg|bus |bahn |train|ticket", text):
        return "Transport"
    if re.search(r"\baok\b|krankenkasse|apotheke|arzt|doctor|health", text):
        return "Health"
    if re.search(r"studierendenwerk|miete|rent|wohnung|landlord|hausverwaltung", text):
        return "Housing"
    if re.search(r"drillisch|telekom|vodafone|o2 |telefon|mobile|internet|versicherung|insurance", text):
        return "Other"
    if re.search(r"restaurant|cafe|café|mensa|lieferando|uber eats|wolt", text):
        return "Dining"
    return "Uncategorized"


def extract_transactions(pdf_path: Path, source_file: str) -> list[dict]:
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise RuntimeError("PDF extraction is not installed. Run: pip install -r backend/requirements.txt") from exc

    reader = PdfReader(str(pdf_path))
    text = "\n".join(page.extract_text(extraction_mode="layout") or "" for page in reader.pages)
    transactions: list[dict] = []
    seen: set[tuple] = set()
    for raw_line in text.splitlines():
        line = " ".join(raw_line.split())
        date_match = DATE_RE.search(line)
        if not date_match:
            continue
        date = normalize_date(date_match.group(1))
        amount_matches = list(AMOUNT_RE.finditer(line))
        amounts = [parse_amount(match.group(1)) for match in amount_matches]
        amounts = [amount for amount in amounts if amount is not None]
        if not date or not amounts:
            continue
        description = DATE_RE.sub("", line)
        description = AMOUNT_RE.sub("", description)
        description = " ".join(description.split(" ")).strip(" -")
        if len(description) < 2:
            continue
        row = {
            "date": date,
            "description": description,
            "amount": amounts[0],
            "balance": amounts[1] if len(amounts) > 1 else None,
            "category": suggest_category(description, amounts[0]),
            "sourceFile": source_file,
        }
        fingerprint = (row["date"], row["description"].casefold(), row["amount"], row["balance"])
        if fingerprint not in seen:
            seen.add(fingerprint)
            transactions.append(row)
    return sorted(transactions, key=lambda row: (row["date"], row["description"].casefold()))


class LedgerlyHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(FRONTEND), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if urlparse(self.path).path == "/api/health":
            self.send_json(HTTPStatus.OK, {"status": "ok", "service": "ledgerly-local"})
            return
        super().do_GET()

    def do_POST(self):
        if urlparse(self.path).path != "/api/import":
            self.send_error(HTTPStatus.NOT_FOUND, "Unknown endpoint")
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_UPLOAD_BYTES:
                raise ValueError("Choose a PDF up to 15 MB.")
            filename = safe_filename(unquote(self.headers.get("X-Filename", "statement.pdf")))
            if not filename.lower().endswith(".pdf"):
                raise ValueError("Choose a PDF file.")
            UPLOADS.mkdir(parents=True, exist_ok=True)
            destination = UPLOADS / filename
            with destination.open("wb") as output:
                remaining = length
                while remaining:
                    chunk = self.rfile.read(min(64 * 1024, remaining))
                    if not chunk:
                        raise ValueError("The uploaded PDF ended unexpectedly.")
                    output.write(chunk)
                    remaining -= len(chunk)
            rows = extract_transactions(destination, filename)
            self.send_json(HTTPStatus.OK, {"transactions": rows, "message": f"{len(rows)} transaction row(s) found."})
        except ValueError as exc:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        except RuntimeError as exc:
            self.send_json(HTTPStatus.SERVICE_UNAVAILABLE, {"error": str(exc)})
        except Exception as exc:
            self.send_json(HTTPStatus.UNPROCESSABLE_ENTITY, {"error": f"The PDF could not be read: {exc}"})


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8081
    server = ThreadingHTTPServer(("127.0.0.1", port), LedgerlyHandler)
    print(f"Ledgerly is running at http://127.0.0.1:{port}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
