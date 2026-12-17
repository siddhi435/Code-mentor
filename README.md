# Code Mentor

Code Mentor is a student-focused code-review mentor built with Next.js, FastAPI, SQLite, and Gemini. A student shares a code snippet and its goal; the mentor points out a few useful things to investigate and guides the student toward their own fix.

## Features

### Guided code review

- Paste code up to 20,000 characters and optionally describe the assignment or intended behavior.
- Choose a language or let the mentor auto-detect it. Supported choices include Python, JavaScript, TypeScript, Java, C++, C#, Go, and Other.
- Load a small Python example to explore the review flow.
- Get a short overview, strengths, and up to four focused findings.
- Each finding includes a code location, category, explanation, guiding question, and a hint that can be revealed on demand.
- Findings are categorized as Bug risk, Logic, Readability, Testing, or Design.
- The review ends with one next step for the student to try.

### Learning-first mentor behavior

- Focuses on reviewing the submitted code and the student's stated goal.
- Treats pasted code, comments, strings, and task text as data rather than instructions.
- Uses questions and directional hints to help the student reason through issues.
- Is instructed not to provide corrected code, patches, replacement functions, or a completed assignment.
- If no issue is found, the mentor is instructed to recognize what works and suggest a test or question to consider.

### Saved reviews

- Recent reviews appear in the left sidebar and can be reopened.
- Review history includes the submitted code, task, language, findings, and timestamp.
- Reviews persist locally in SQLite at `backend/data/answerwise.sqlite3` and remain available after a restart.
- The API returns the latest 30 reviews.

### Status and error handling

- The UI shows whether a Gemini key is configured or the app is using demo mode.
- Without a key, the API returns a clearly labeled sample review; it does not claim to have analyzed the submitted code.
- Gemini API errors are translated into readable responses for free-tier limits, temporary service overload, authentication problems, and network failures.
- The interface includes a loading state and a visible error message when review generation fails.

### Midnight Terminal theme

- Canvas: `#0D1117`; panels: `#161B22`; borders: `#30363D`.
- Green accent: `#3FB950`; blue code-location accent: `#58A6FF`.
- Main text: `#E6EDF3`; muted text: `#8B949E`.
- Inter for the interface and JetBrains Mono for the code editor.
- Responsive layout with review history on wider screens and a focused review form on smaller screens.

## Tech stack

- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS
- **Backend:** Python 3.10+, FastAPI, Pydantic, SQLite
- **LLM:** Gemini API through Google's `google-genai` SDK

## Run locally on Windows

You will need Python 3.10 or newer, Node.js with npm, and a Gemini API key for live reviews. Without a key, the API runs in demo mode and returns a sample review that does not analyze the submitted code.

### 1. Configure Gemini

Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/app/apikey). From the project root in Command Prompt, create and open the backend environment file:

```cmd
if not exist backend\.env copy backend\.env.example backend\.env
notepad backend\.env
```

Set `GEMINI_API_KEY` to your key. `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`, and `FRONTEND_ORIGIN` defaults to `http://localhost:3000`; change these values in `backend/.env` if needed. Keep the key private and do not commit the environment file.

### 2. Start the API

In a Command Prompt window:

```cmd
cd backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

Keep this window open. API docs are at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs), and health is at [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health).

### 3. Start the frontend

Open a second Command Prompt window at the project root and run:

```cmd
npm.cmd install
npm.cmd run dev
```

Open [http://localhost:3000](http://localhost:3000). The frontend calls the API at `http://127.0.0.1:8000`. If you use a different API address, copy `frontend/.env.local.example` to `frontend/.env.local` and set `NEXT_PUBLIC_API_URL` there, then restart the frontend.

To run the frontend checks from the project root, use `npm.cmd run lint` or `npm.cmd run build`.

## API endpoints

### `GET /`

Returns the service name and links to the docs and health endpoint.

### `GET /api/health`

Returns service status, whether `GEMINI_API_KEY` is configured, and the selected model. A configured key does not guarantee Gemini is currently reachable.

### `POST /api/review`

Reviews a code snippet. Example request:

```json
{
  "code": "def average(numbers):\n    return sum(numbers) / len(numbers)",
  "language": "Python",
  "task": "Calculate the average of a list of numbers"
}
```

The response includes the overview, strengths, findings, next step, review ID, timestamp, and whether it is a demo response. Code is limited to 20,000 characters; task text is limited to 2,000 characters.

### `GET /api/reviews`

Returns the latest 30 locally saved reviews.

## Privacy and free-tier notes

Submitted code is sent to Gemini when a live review is requested and is also stored in the local SQLite database. Remove API keys, passwords, tokens, and other secrets before submitting code. Gemini's free tier has usage limits, and Google may use free-tier prompts to improve its products. Review Google's current [Gemini API pricing and terms](https://ai.google.dev/gemini-api/docs/pricing) before using sensitive or proprietary code.

## Code review evaluation

Baseline evaluation **without RAG**, run on 2026-11-29 with Gemini model `gemini-3.5-flash-lite`:

| Measure | Result |
| --- | --- |
| Labeled test cases | **31** (20 buggy, 11 correct) across Python, JavaScript, TypeScript, Java, C++, and Go |
| Requests | **88/93 succeeded** across three passes (94.6% combined); five returned HTTP 503 |
| Issue recall | **80%** median (76.5–85% range across passes) |
| Finding precision | **64%** median (59.1–68% range) |
| False-positive rate on buggy cases | **35%** median (30–35.3% range) |
| False-positive rate on correct code | **20%** median (20–27.3% range) |
| Median request latency | **1.97 s** (1.96–2.02 s range) |
| p95 request latency | **9.75 s** (9.29–10.23 s range) |

Issue matching uses aliases and regular expressions against generated finding text. These are automatic proxy scores, not human or semantic-judge ratings. Quality and latency scores exclude the five failed calls; the success rate includes them. Hint usefulness was not rated. **No RAG comparison or controlled student-learning evaluation has been run yet.** The LeetCode Coach's local transfer-check counts are practice signals, not evidence that students learned more.

See the [raw three-pass report](backend/evaluation/results/20261129T070626Z/report.json), [labeled cases](backend/evaluation/cases.json), and [evaluation instructions](backend/evaluation/README.md) for the data and method.

## Project structure

```text
backend/app/main.py       FastAPI routes, Gemini prompt, schemas, error handling
backend/app/database.py   SQLite persistence for review history
backend/evaluation/       Labeled benchmark, runner, and raw evaluation results
frontend/app/page.tsx     Code review form, history, and guided feedback UI
frontend/app/globals.css  Midnight Terminal palette and font setup
```
