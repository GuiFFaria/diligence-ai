"""Download the latest 10-K for a few public companies from SEC EDGAR into data/raw.

SEC asks automated clients to identify themselves. Set SEC_USER_AGENT to
"<app name> <contact email>" if the default is rejected.
"""

import os
import sys
import time
from pathlib import Path

import httpx

COMPANIES = {
    "ford": "0000037996",
    "hertz": "0001657853",
    "boeing": "0000012927",
}
UA = os.environ.get("SEC_USER_AGENT", "diligence-ai-research-script")
OUT = Path(__file__).resolve().parent.parent / "data" / "raw"


def latest_10k(client: httpx.Client, cik: str) -> tuple[str, str, str]:
    data = client.get(f"https://data.sec.gov/submissions/CIK{cik}.json").json()
    recent = data["filings"]["recent"]
    for form, acc, doc, date in zip(
        recent["form"],
        recent["accessionNumber"],
        recent["primaryDocument"],
        recent["filingDate"],
        strict=True,
    ):
        if form == "10-K":
            url = (
                f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/"
                f"{acc.replace('-', '')}/{doc}"
            )
            return data["name"], date, url
    raise LookupError(f"No 10-K found for CIK {cik}")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with httpx.Client(headers={"User-Agent": UA}, timeout=60, follow_redirects=True) as client:
        for slug, cik in COMPANIES.items():
            target = OUT / f"{slug}-10k.htm"
            if target.exists():
                print(f"skip {target.name}")
                continue
            try:
                name, date, url = latest_10k(client, cik)
                resp = client.get(url)
                resp.raise_for_status()
            except (httpx.HTTPError, LookupError) as exc:
                print(f"FAILED {slug}: {exc}", file=sys.stderr)
                continue
            target.write_bytes(resp.content)
            print(f"{name} 10-K filed {date} -> {target.name} ({len(resp.content) // 1024} KB)")
            time.sleep(0.5)  # stay well under SEC's rate limit


if __name__ == "__main__":
    main()
