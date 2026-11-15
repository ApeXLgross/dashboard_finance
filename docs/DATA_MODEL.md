# Transaction Data Model

The transaction table is the central, confirmed data source. The Excel export and dashboard always use the same data.

| Field | Type | Meaning |
| --- | --- | --- |
| `Date` | Date | Transaction date from the PDF |
| `Description` | Text | Reference or transaction description |
| `Amount` | Number | Amount; income is positive, expenses are negative |
| `Balance` | Number, optional | Account balance after the transaction |
| `Category` | Text, optional | Expense category selected by the user |
| `SourceFile` | Text, optional | Name of the imported PDF |
| `ImportMonth` | Month | Month in which the file was imported |

`Date`, `Description`, and `Amount` must be present before export. Missing or uncertain values are marked in the interface so the user can review them.
