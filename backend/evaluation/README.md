# Code Mentor benchmark

## Backend API tests

From `backend/`, install the development dependencies and run the API tests:

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest
```

The tests use an isolated temporary SQLite database and mock Gemini, so they do
not make network requests or require an API key. They lock down the health and
root responses, demo and live review behavior, saved review history, request
size validation, and the API error path.

## Run it

Start the backend from `backend/` with a configured Gemini key, then run:

```powershell
python evaluation/run_benchmark.py --passes 3 --delay-seconds 4
```

The runner checks `/api/health` and stops if Gemini is not configured. It calls `/api/review` once per case per pass, saves raw responses and per-pass summaries under `results/<UTC timestamp>/`, and includes failed calls in the API success rate. The four-second default pause helps avoid rate limiting; adjust it only when appropriate for the configured API quota.

## Dataset and scoring

`cases.json` has 31 short examples: 20 labeled buggy and 11 labeled correct, in Python, JavaScript, TypeScript, Java, C++, and Go. Each buggy case includes an expected issue concept and a list of text aliases. A generated finding counts as a match when its title, explanation, question, or hint contains one of those aliases (aliases are regular expressions). Unmatched findings count as false positives; expected concepts without a match count as misses.

This matching is a lightweight proxy. It can miss paraphrases and can accept a finding that mentions an alias without correctly diagnosing the issue. Review the raw output before treating scores as semantic quality measurements. The correct-code false-positive rate is the share of successful correct-code cases that received any findings. Latency excludes failed requests and measures each successful endpoint call.

The initial report in `results/20261129T070626Z/report.json` records three actual passes. It contains raw responses, the model name, per-pass metrics, and the median/range across passes. Five calls returned HTTP 503 and are excluded from issue-quality and latency scores, but included in API success rate. Hint usefulness requires a human rating and is not measured by this runner.
