# Current Architecture

```text
PDF upload -> Python extraction API -> React review queue
                                             |
                                             v
                                  browser transaction ledger
                                             |
                     +-----------------------+--------------------+
                     v                       v                    v
                 Overview               Cash flow        Spending / ledger
```

The confirmed browser ledger is the shared data source for every React analytics view. The Python server serves the production React build and processes PDFs locally through `/api/import`.

Bank statement layouts vary, so extraction rules should be evaluated with representative anonymized PDFs before adding support for a new layout. See [React frontend](REACT_FRONTEND.md) for component and build details.
