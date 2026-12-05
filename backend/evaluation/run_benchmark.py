"""Run the labeled Code Mentor benchmark against a live local API.

Issue matching is a transparent alias/regex check, not a semantic judge. Review
the saved raw responses before treating the automatic issue metrics as final.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import statistics
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent


def get_json(url: str) -> dict:
    with urlopen(url, timeout=5) as response:
        return json.loads(response.read())


def post_json(url: str, payload: dict) -> dict:
    request = Request(url, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
    with urlopen(request, timeout=180) as response:
        return json.loads(response.read())


def percentile(values: list[float], percent: int) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    return ordered[max(0, math.ceil(percent / 100 * len(ordered)) - 1)]


def score_case(case: dict, response: dict) -> dict:
    findings = response.get("findings", [])
    expected = case["expected_issues"]
    used_findings: set[int] = set()
    matched = 0
    details = []
    for issue in expected:
        aliases = [re.compile(alias, re.IGNORECASE) for alias in issue["aliases"]]
        hit = next((index for index, finding in enumerate(findings)
                    if index not in used_findings and any(
                        pattern.search(" ".join(str(finding.get(key, "")) for key in
                                                 ("title", "explanation", "guiding_question", "hint")))
                        for pattern in aliases)), None)
        if hit is not None:
            used_findings.add(hit)
            matched += 1
        details.append({"concept": issue["concept"], "matched": hit is not None,
                        "finding_index": hit})
    return {
        "true_positive": matched,
        "false_negative": len(expected) - matched,
        "false_positive": len(findings) - len(used_findings),
        "finding_count": len(findings),
        "has_findings": bool(findings),
        "issue_matches": details,
    }


def summarize(records: list[dict], cases: list[dict]) -> dict:
    successful = [record for record in records if record["api_success"]]
    tp = sum(record["score"]["true_positive"] for record in successful)
    fp = sum(record["score"]["false_positive"] for record in successful)
    fn = sum(record["score"]["false_negative"] for record in successful)
    correct_ids = {case["id"] for case in cases if case["label"] == "correct"}
    correct_records = [record for record in successful if record["case_id"] in correct_ids]
    latencies = [record["latency_seconds"] for record in successful]
    attempts = len(records)
    return {
        "attempts": attempts,
        "api_success_rate": len(successful) / attempts if attempts else 0,
        "issue_recall": tp / (tp + fn) if tp + fn else None,
        "finding_precision": tp / (tp + fp) if tp + fp else None,
        "false_positive_rate_bug_cases": sum(r["score"]["false_positive"] > 0 for r in successful
                                               if r["case_id"] not in correct_ids) /
                                              max(1, sum(r["case_id"] not in correct_ids for r in successful)),
        "correct_code_false_positive_rate": sum(r["score"]["has_findings"] for r in correct_records) /
                                           max(1, len(correct_records)),
        "latency_median_seconds": statistics.median(latencies) if latencies else None,
        "latency_p95_seconds": percentile(latencies, 95),
        "hint_usefulness": "not rated; requires human review",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api", default="http://127.0.0.1:8000", help="Backend base URL")
    parser.add_argument("--passes", type=int, default=3)
    parser.add_argument("--delay-seconds", type=float, default=4.0,
                        help="Pause between requests to stay within API rate limits")
    args = parser.parse_args()
    cases = json.loads((ROOT / "cases.json").read_text(encoding="utf-8"))
    try:
        health = get_json(f"{args.api}/api/health")
    except (URLError, TimeoutError, OSError) as exc:
        raise SystemExit(f"API unavailable at {args.api}: {exc}")
    if not health.get("gemini_configured"):
        raise SystemExit("Gemini is not configured. Set GEMINI_API_KEY in backend/.env and restart the API.")

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    output_dir = ROOT / "results" / stamp
    output_dir.mkdir(parents=True, exist_ok=False)
    all_records, pass_summaries = [], []
    for pass_number in range(1, args.passes + 1):
        records = []
        for case_index, case in enumerate(cases):
            payload = {"code": case["code"], "language": case["language"], "task": case["task"]}
            started = time.perf_counter()
            record = {"pass": pass_number, "case_id": case["id"], "label": case["label"]}
            try:
                response = post_json(f"{args.api}/api/review", payload)
                elapsed = time.perf_counter() - started
                if response.get("demo"):
                    raise RuntimeError("API returned a demo response")
                record.update({"api_success": True, "latency_seconds": elapsed,
                               "response": response, "score": score_case(case, response)})
            except Exception as exc:  # Keep failed calls visible in the report.
                record.update({"api_success": False, "latency_seconds": time.perf_counter() - started,
                               "error": str(exc)})
            records.append(record)
            all_records.append(record)
            if args.delay_seconds > 0 and case_index < len(cases) - 1:
                time.sleep(args.delay_seconds)
        summary = summarize(records, cases)
        pass_summaries.append(summary)
        print(f"Pass {pass_number}/{args.passes}: {summary}", flush=True)
        (output_dir / f"pass_{pass_number}.json").write_text(
            json.dumps({"summary": summary, "records": records}, indent=2), encoding="utf-8")

    combined = summarize(all_records, cases)
    metrics = ["issue_recall", "finding_precision", "false_positive_rate_bug_cases",
               "correct_code_false_positive_rate", "latency_median_seconds", "latency_p95_seconds",
               "api_success_rate"]
    across_passes = {}
    for metric in metrics:
        values = [summary[metric] for summary in pass_summaries if summary[metric] is not None]
        across_passes[metric] = {"median": statistics.median(values) if values else None,
                                 "range": [min(values), max(values)] if values else None}
    report = {"created_at_utc": datetime.now(timezone.utc).isoformat(), "api": args.api,
              "model": health.get("model"), "dataset_size": len(cases), "passes": args.passes,
              "delay_seconds_between_requests": args.delay_seconds,
              "scoring_note": "Alias/regex matching over generated finding text; not semantic adjudication.",
              "combined": combined, "across_passes": across_passes,
              "pass_summaries": pass_summaries, "records": all_records}
    (output_dir / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Saved raw responses and report to {output_dir}")
    return 0 if combined["api_success_rate"] == 1 else 2


if __name__ == "__main__":
    raise SystemExit(main())
