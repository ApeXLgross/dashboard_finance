"""Small local server for Ledgerly.

It serves the static frontend and exposes two endpoints:

* ``POST /api/import`` extracts transactions from a PDF statement. Uploaded files are
  stored only in data/uploads (ignored by Git) so an import can be audited locally.
* ``POST /api/export`` turns confirmed transactions into a formatted Excel workbook.

Category suggestions here are a fallback; the browser applies the learned categorizer.
"""

from __future__ import annotations

import io
import json
import re
import sys
from collections import defaultdict
from datetime import date, datetime
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parents[2]
FRONTEND_SOURCE = ROOT / "frontend"
FRONTEND = FRONTEND_SOURCE / "dist" if (FRONTEND_SOURCE / "dist" / "index.html").exists() else FRONTEND_SOURCE
UPLOADS = ROOT / "data" / "uploads"
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_EXPORT_BYTES = 25 * 1024 * 1024
MONEY_FORMAT = '#,##0.00 "€";[Red]-#,##0.00 "€"'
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


UMLAUT_FIXES = {
    "�berweisung": "Überweisung",
    "�bertrag": "Übertrag",
    "t�bing": "tübing",
    "m�nchen": "münchen",
    "geb�hr": "gebühr",
    "b�cker": "bäcker",
    "k�ln": "köln",
    "n�rnberg": "nürnberg",
    "stra�e": "straße",
}
BIC_RE = re.compile(r"\b[A-Z]{6}[A-Z0-9]{2}XXX\b|\b[A-Z]{6}(?:[0-9][A-Z0-9]|[A-Z][0-9])(?:[A-Z0-9]{3})?\b")
IBAN_RE = re.compile(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b")
TRAILING_CURRENCY_RE = re.compile(r"\s+(EUR|€)\s*$", re.IGNORECASE)


def repair_umlauts(text: str) -> str:
    """Some bank PDFs embed fonts without a Unicode map for umlauts, so extraction yields U+FFFD.

    Known words are repaired exactly; any remaining replacement character becomes ü/Ü,
    the most frequent German umlaut in bank descriptions.
    """
    if "�" not in text:
        return text

    def keep_case(fixed: str):
        def replace(match: re.Match) -> str:
            original = match.group(0)
            if original.isupper():
                return fixed.upper()
            if original[0].isupper() or fixed[0].isupper():
                return fixed[0].upper() + fixed[1:]
            return fixed
        return replace

    for broken, fixed in UMLAUT_FIXES.items():
        text = re.sub(re.escape(broken), keep_case(fixed), text, flags=re.IGNORECASE)
    text = re.sub(r"(?<![A-Za-zÄÖÜäöüß])�", "Ü", text)
    return text.replace("�", "ü")


def clean_description(text: str) -> str:
    """Repairs broken umlauts and removes noise such as trailing currency codes and BIC codes."""
    text = repair_umlauts(text)
    text = IBAN_RE.sub("", text)
    text = BIC_RE.sub("", text)
    text = TRAILING_CURRENCY_RE.sub("", text)
    return " ".join(text.split()).strip(" -/")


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
    if re.search(r"studierendenwerk|studentenwerk|miete|rent|wohnung|landlord|hausverwaltung", text):
        return "Housing"
    if re.search(r"drillisch|telekom|vodafone|o2 |telefon|mobile|internet|versicherung|insurance", text):
        return "Other"
    if re.search(r"restaurant|cafe|café|mensa|lieferando|uber eats|wolt", text):
        return "Dining"
    return "Uncategorized"


def reconcile_balances(rows: list[dict]) -> list[dict]:
    """Checks previous balance + amount == balance for consecutive rows in statement order.

    When the check fails and the balance difference matches another number on the same line,
    that difference becomes the amount (this also fixes a missing minus sign). Rows that still
    do not reconcile are marked ``needsReview`` so the user checks them before saving.
    """
    previous = None
    for row in rows:
        candidates = row.pop("_amounts", [])
        balance = row.get("balance")
        if previous is not None and balance is not None:
            difference = round(balance - previous["balance"], 2)
            if abs(difference - row["amount"]) > 0.01:
                if any(abs(abs(value) - abs(difference)) <= 0.01 for value in candidates):
                    row["amount"] = difference
                    row["category"] = suggest_category(row["description"], difference)
                else:
                    row["needsReview"] = True
        if balance is not None:
            previous = row
    return rows


def build_workbook(rows: list[dict]) -> bytes:
    """Creates a formatted Excel workbook with transactions, a monthly summary, and categories."""
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font, PatternFill
        from openpyxl.utils import get_column_letter
    except ImportError as exc:
        raise RuntimeError("Excel export is not installed. Run: pip install -r backend/requirements.txt") from exc

    header_font = Font(bold=True, color="FFFFFF")
    header_fill = PatternFill("solid", fgColor="5B50E6")

    def style_sheet(sheet, widths: list[int]) -> None:
        for cell in sheet[1]:
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = Alignment(vertical="center")
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
        for index, width in enumerate(widths, start=1):
            sheet.column_dimensions[get_column_letter(index)].width = width

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Transactions"
    sheet.append(["Date", "Description", "Amount", "Balance", "Category", "Type", "Source"])
    monthly: dict[str, dict[str, float]] = defaultdict(lambda: {"income": 0.0, "expenses": 0.0, "transfers": 0.0})
    categories: dict[str, float] = defaultdict(float)
    for row in sorted(rows, key=lambda item: (str(item.get("date", "")), str(item.get("description", "")))):
        amount = float(row.get("amount") or 0)
        kind = str(row.get("type") or ("income" if amount >= 0 else "expense"))
        raw_date = str(row.get("date", ""))
        try:
            cell_date: date | str = date.fromisoformat(raw_date)
        except ValueError:
            cell_date = raw_date
        balance = row.get("balance")
        category = str(row.get("category") or "Uncategorized")
        sheet.append([
            cell_date,
            str(row.get("description", "")),
            amount,
            float(balance) if balance not in (None, "") else None,
            category,
            kind.capitalize(),
            str(row.get("sourceFile") or ""),
        ])
        month = raw_date[:7]
        if kind == "transfer":
            monthly[month]["transfers"] += amount
        elif kind == "income":
            monthly[month]["income"] += amount
        else:
            monthly[month]["expenses"] += abs(amount)
            categories[category] += abs(amount)
    for cells in sheet.iter_rows(min_row=2):
        cells[0].number_format = "DD.MM.YYYY"
        cells[2].number_format = MONEY_FORMAT
        cells[3].number_format = MONEY_FORMAT
    style_sheet(sheet, [13, 48, 14, 14, 16, 11, 26])

    summary = workbook.create_sheet("Monthly summary")
    summary.append(["Month", "Income", "Expenses", "Net", "Transfers"])
    for month in sorted(monthly):
        values = monthly[month]
        summary.append([month, values["income"], values["expenses"], values["income"] - values["expenses"], values["transfers"]])
    for cells in summary.iter_rows(min_row=2):
        for cell in cells[1:]:
            cell.number_format = MONEY_FORMAT
    style_sheet(summary, [12, 15, 15, 15, 15])

    category_sheet = workbook.create_sheet("Categories")
    category_sheet.append(["Category", "Spent", "Share"])
    total = sum(categories.values()) or 1
    for name, value in sorted(categories.items(), key=lambda item: -item[1]):
        category_sheet.append([name, value, value / total])
    for cells in category_sheet.iter_rows(min_row=2):
        cells[1].number_format = MONEY_FORMAT
        cells[2].number_format = "0.0%"
    style_sheet(category_sheet, [20, 15, 10])

    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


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
        description = clean_description(description)
        if len(description) < 2:
            continue
        row = {
            "date": date,
            "description": description,
            "amount": amounts[0],
            "balance": amounts[1] if len(amounts) > 1 else None,
            "category": suggest_category(description, amounts[0]),
            "sourceFile": source_file,
            "_amounts": amounts,
        }
        fingerprint = (row["date"], row["description"].casefold(), row["amount"], row["balance"])
        if fingerprint not in seen:
            seen.add(fingerprint)
            transactions.append(row)
    reconcile_balances(transactions)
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
        path = urlparse(self.path).path
        if path == "/api/export":
            self.handle_export()
            return
        if path != "/api/import":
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

    def handle_export(self) -> None:
        """Returns an .xlsx built from the posted JSON rows. Nothing is written to disk."""
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_EXPORT_BYTES:
                raise ValueError("The export request is empty or too large.")
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            rows = payload.get("rows") if isinstance(payload, dict) else None
            if not isinstance(rows, list):
                raise ValueError('Send transactions as {"rows": [...]}.')
            body = build_workbook(rows)
            filename = safe_filename(str(payload.get("filename") or "ledgerly-transactions.xlsx"))
            if not filename.lower().endswith(".xlsx"):
                filename += ".xlsx"
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (ValueError, TypeError) as exc:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        except RuntimeError as exc:
            self.send_json(HTTPStatus.SERVICE_UNAVAILABLE, {"error": str(exc)})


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
