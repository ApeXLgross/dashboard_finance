"""Unit tests for the local Ledgerly server helpers. All values are synthetic."""

import io
import unittest

from backend.app.server import build_workbook, clean_description, normalize_date, parse_amount, reconcile_balances, safe_filename, suggest_category


class ParsingTests(unittest.TestCase):
    def test_parse_amount_formats(self):
        self.assertEqual(parse_amount("1.234,56"), 1234.56)
        self.assertEqual(parse_amount("-12,50"), -12.5)
        self.assertEqual(parse_amount("12,50-"), -12.5)
        self.assertEqual(parse_amount("−7,00"), -7.0)
        self.assertEqual(parse_amount("99.95"), 99.95)
        self.assertIsNone(parse_amount("abc"))

    def test_normalize_date(self):
        self.assertEqual(normalize_date("03.11.2026"), "2026-11-03")
        self.assertEqual(normalize_date("3/11/26"), "2026-11-03")
        self.assertIsNone(normalize_date("2026-13-40"))

    def test_safe_filename(self):
        self.assertEqual(safe_filename("../../etc/passwd"), "passwd")
        self.assertEqual(safe_filename("état 11.pdf"), "_tat 11.pdf")

    def test_clean_description(self):
        self.assertEqual(clean_description("�berweisung Example Bank S.A ABCDLULLXXX  EUR"), "Überweisung Example Bank S.A")
        self.assertEqual(clean_description("Lastschrift T�binger Studentenwerk"), "Lastschrift Tübinger Studentenwerk")
        self.assertEqual(clean_description("Lastschrift Gr�n GmbH EUR"), "Lastschrift Grün GmbH")
        self.assertEqual(clean_description("Lastschrift SUPERMARKT TUEBINGEN"), "Lastschrift SUPERMARKT TUEBINGEN")
        self.assertEqual(clean_description("Überweisung Jane Example ABCDBEB1 BE12345678901234"), "Überweisung Jane Example")
        self.assertEqual(clean_description("Gutschrift Max Muster DE89 3704 0044 0532 0130 00 Miete"), "Gutschrift Max Muster Miete")

    def test_category_fallback(self):
        self.assertEqual(suggest_category("REWE Markt", -20), "Groceries")
        self.assertEqual(suggest_category("Anything", 50), "Income")


class BalanceReconciliationTests(unittest.TestCase):
    def row(self, amount, balance, amounts):
        return {"date": "2026-11-01", "description": "Example shop", "amount": amount, "balance": balance, "category": "", "_amounts": amounts}

    def test_consistent_rows_are_untouched(self):
        rows = reconcile_balances([self.row(100.0, 1000.0, [100.0, 1000.0]), self.row(-50.0, 950.0, [-50.0, 950.0])])
        self.assertEqual(rows[1]["amount"], -50.0)
        self.assertNotIn("needsReview", rows[1])
        self.assertNotIn("_amounts", rows[1])

    def test_missing_minus_sign_is_fixed(self):
        rows = reconcile_balances([self.row(100.0, 1000.0, [100.0, 1000.0]), self.row(50.0, 950.0, [50.0, 950.0])])
        self.assertEqual(rows[1]["amount"], -50.0)
        self.assertNotIn("needsReview", rows[1])

    def test_unreconcilable_row_needs_review(self):
        rows = reconcile_balances([self.row(100.0, 1000.0, [100.0, 1000.0]), self.row(-20.0, 950.0, [-20.0, 950.0])])
        self.assertTrue(rows[1]["needsReview"])


class WorkbookTests(unittest.TestCase):
    def test_workbook_has_three_formatted_sheets(self):
        from openpyxl import load_workbook

        rows = [
            {"date": "2026-10-01", "description": "Salary", "amount": 2000, "balance": 2500, "category": "Income", "type": "income"},
            {"date": "2026-10-02", "description": "REWE", "amount": -40.5, "balance": 2459.5, "category": "Groceries", "type": "expense"},
            {"date": "2026-10-03", "description": "To savings", "amount": -200, "balance": 2259.5, "category": "Other", "type": "transfer"},
        ]
        workbook = load_workbook(io.BytesIO(build_workbook(rows)))
        self.assertEqual(workbook.sheetnames, ["Transactions", "Monthly summary", "Categories"])
        transactions = workbook["Transactions"]
        self.assertEqual(transactions.max_row, 4)
        self.assertEqual(transactions["F4"].value, "Transfer")
        summary = workbook["Monthly summary"]
        self.assertEqual([cell.value for cell in summary[2]], ["2026-10", 2000, 40.5, 1959.5, -200])
        self.assertEqual(workbook["Categories"]["A2"].value, "Groceries")


if __name__ == "__main__":
    unittest.main()
