"""Run tests/cases.csv through the real check pipeline and report how it did.

Needs GEMINI_API_KEY. Usage: python eval.py [--split dev|hidden|all]

If any scam in the hidden set is called safe, this writes backend/safe_verdict_off.flag,
which switches the "safe" verdict off (safe then becomes "not sure").
"""
import argparse
import asyncio
import csv
import sys
from collections import Counter

from backend import check, config

CASES = config.ROOT / "tests" / "cases.csv"


async def run_case(sem, row):
    async with sem:
        for attempt in range(5):  # eval measures classification, not availability: retry model errors
            result = await check.run_check(row["text"], row["input_type"])
            if result.get("status") != "err_model":
                break
            await asyncio.sleep(3 * (attempt + 1))
    return row, result


def verdict_of(result):
    return result["verdict"] if result.get("status") == "ok" else result.get("status", "none")


async def main(split):
    with CASES.open(encoding="utf-8", newline="") as handle:
        rows = [r for r in csv.DictReader(handle) if split == "all" or r["split"] == split]
    sem = asyncio.Semaphore(1)
    outcomes = await asyncio.gather(*(run_case(sem, r) for r in rows))

    if any(r.get("status") == "key_not_set_llm" for _, r in outcomes):
        print("GEMINI_API_KEY is not set; cannot evaluate.")
        return 2

    by_split = {}
    for row, result in outcomes:
        by_split.setdefault(row["split"], []).append((row, verdict_of(result), result))

    hidden_scam_called_safe = False
    for name, items in sorted(by_split.items()):
        scams = [i for i in items if i[0]["expected_verdict"] == "scam"]
        safes = [i for i in items if i[0]["expected_verdict"] == "safe"]
        got = Counter(v for _, v, _ in scams)
        called_safe = [i for i in scams if i[1] == "safe"]
        false_alarms = [i for i in safes if i[1] == "scam"]
        print(f"\n== {name} ({len(items)} cases) ==")
        print(f"scams caught (verdict scam):   {got['scam']}/{len(scams)}")
        print(f"scams flagged unsure:          {got['unsure']}/{len(scams)}")
        print(f"scams called safe (must be 0): {len(called_safe)}")
        print(f"false alarms (safe -> scam):   {len(false_alarms)}/{len(safes)}")
        print(f"other outcomes on scams:       { {k: v for k, v in got.items() if k not in ('scam', 'unsure', 'safe')} }")
        for expected in ("scam", "unsure", "safe"):
            counts = Counter(v for r, v, _ in items if r["expected_verdict"] == expected)
            print(f"  expected {expected:<6} -> {dict(counts)}")
        missed = [f"{r['id']}={v}" for r, v, _ in scams if v != "scam"]
        if missed:
            print(f"  scams not called scam: {', '.join(missed)}")
        for row, verdict, _ in called_safe + false_alarms:
            print(f"  ! {row['id']}: expected {row['expected_verdict']}, got {verdict}")
        if name == "hidden" and called_safe:
            hidden_scam_called_safe = True

    if hidden_scam_called_safe:
        config.SAFE_OFF_FLAG.write_text("a scam in the hidden set was called safe\n", encoding="utf-8")
        print(f"\nA hidden scam was called safe. Wrote {config.SAFE_OFF_FLAG.name}: the safe verdict is now OFF.")
        return 1
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--split", default="all", choices=["dev", "hidden", "all"])
    sys.exit(asyncio.run(main(parser.parse_args().split)))
