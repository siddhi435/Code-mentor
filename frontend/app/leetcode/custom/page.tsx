"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const MEMORY_KEY = "codementor.leetcodeCoach.customProgress.v1";
const MEMORY_EVENT = "codementor-custom-progress-updated";
type CustomProgress = { sessions: number; hints: number; transferFirstTry: number };
type CoachGuide = {
  prediction_feedback: string;
  hints: string[];
  visual_steps: Array<{
    title: string;
    explanation: string;
    items: string[];
    active_indices: number[];
    state: string[];
    operation: string;
  }>;
  transfer_prompt: string;
  transfer_input: string;
  transfer_answer: string;
  transfer_explanation: string;
};

const EMPTY_PROGRESS: CustomProgress = { sessions: 0, hints: 0, transferFirstTry: 0 };

function readProgress(): string {
  try {
    return typeof window === "undefined" ? JSON.stringify(EMPTY_PROGRESS) : window.localStorage.getItem(MEMORY_KEY) ?? JSON.stringify(EMPTY_PROGRESS);
  } catch {
    return JSON.stringify(EMPTY_PROGRESS);
  }
}

function serverProgress(): string {
  return JSON.stringify(EMPTY_PROGRESS);
}

function subscribeProgress(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(MEMORY_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(MEMORY_EVENT, callback);
  };
}

function parseProgress(snapshot: string): CustomProgress {
  try {
    const parsed = JSON.parse(snapshot) as Partial<CustomProgress>;
    const count = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
    return { sessions: count(parsed.sessions), hints: count(parsed.hints), transferFirstTry: count(parsed.transferFirstTry) };
  } catch {
    return EMPTY_PROGRESS;
  }
}

export default function CustomLeetCodeCoachPage() {
  const [title, setTitle] = useState("");
  const [statement, setStatement] = useState("");
  const [sampleInput, setSampleInput] = useState("");
  const [expectedOutput, setExpectedOutput] = useState("");
  const [prediction, setPrediction] = useState("");
  const [predictionLocked, setPredictionLocked] = useState(false);
  const [guide, setGuide] = useState<CoachGuide | null>(null);
  const [hintCount, setHintCount] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [visualStarted, setVisualStarted] = useState(false);
  const [transferAnswer, setTransferAnswer] = useState("");
  const [transferResult, setTransferResult] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const progressSnapshot = useSyncExternalStore(subscribeProgress, readProgress, serverProgress);
  const progress = useMemo(() => parseProgress(progressSnapshot), [progressSnapshot]);
  const currentStep = guide?.visual_steps[stepIndex];

  function lockPrediction() {
    if (!prediction.trim()) {
      setError("Write a sentence about your approach before continuing.");
      return;
    }
    setError("");
    setPredictionLocked(true);
  }

  async function generateGuide() {
    if (!predictionLocked) {
      setError("Lock in your prediction before generating hints.");
      return;
    }
    if (!title.trim() || statement.trim().length < 20 || !sampleInput.trim()) {
      setError("Add a title, a problem statement of at least 20 characters, and a sample input.");
      return;
    }
    setLoading(true);
    setError("");
    setGuide(null);
    setHintCount(0);
    setStepIndex(0);
    setVisualStarted(false);
    setTransferResult(null);
    try {
      const response = await fetch(`${API}/api/coach/guide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problem_title: title.trim(),
          problem_statement: statement.trim(),
          sample_input: sampleInput.trim(),
          expected_output: expectedOutput.trim(),
          student_prediction: prediction.trim(),
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.detail ?? "Could not generate a guide. Check that the backend is running.");
      const result = payload as CoachGuide;
      if (!Array.isArray(result.hints) || result.hints.length !== 3 || !Array.isArray(result.visual_steps) || result.visual_steps.length < 2) {
        throw new Error("The generated guide was incomplete. Please try again.");
      }
      setGuide(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not generate a guide. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function checkTransfer() {
    if (!guide || !transferAnswer.trim()) {
      setError("Enter your transfer answer before checking it.");
      return;
    }
    const normalized = (value: string) => value.trim().toLowerCase().replace(/\s+/g, "");
    const correct = normalized(transferAnswer) === normalized(guide.transfer_answer);
    setTransferResult(correct);
    setError("");
    const updated = {
      sessions: progress.sessions + 1,
      hints: progress.hints + hintCount,
      transferFirstTry: progress.transferFirstTry + Number(correct),
    };
    try {
      window.localStorage.setItem(MEMORY_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event(MEMORY_EVENT));
    } catch {
      setError("Your answer was checked, but progress could not be saved in this browser.");
    }
  }

  function resetPrediction() {
    setPrediction("");
    setPredictionLocked(false);
    setGuide(null);
    setHintCount(0);
    setStepIndex(0);
    setVisualStarted(false);
    setTransferAnswer("");
    setTransferResult(null);
    setError("");
  }

  return (
    <main className="min-h-screen bg-[#0D1117] text-[#E6EDF3]">
      <header className="flex min-h-[64px] flex-wrap items-center justify-between gap-3 border-b border-[#30363D] bg-[#161B22] px-5 py-3 sm:px-8">
        <div className="flex items-center gap-3 text-[11px] text-[#8B949E]"><Link href="/" className="font-medium text-[#E6EDF3] hover:text-[#3FB950]">Code review</Link><span>&gt;</span><Link href="/leetcode" className="font-medium text-[#E6EDF3] hover:text-[#3FB950]">LeetCode Coach</Link><span>&gt;</span><span className="text-[#E6EDF3]">Custom problem</span></div>
        <Link href="/leetcode" className="rounded-lg border border-[#30363D] px-3 py-2 text-[10px] font-medium text-[#B1BAC4] hover:border-[#3FB950] hover:text-[#3FB950]">Back to problem list</Link>
      </header>

      <div className="mx-auto max-w-[1040px] px-5 pb-16 pt-8 sm:px-8 sm:pt-10">
        <div className="mb-7"><p className="mb-2 text-[10px] font-semibold tracking-[1.6px] text-[#3FB950]">OPEN-ENDED PROBLEM COACH</p><h1 className="text-[29px] font-semibold tracking-[-1.1px] sm:text-[35px]">Bring any problem.</h1><p className="mt-2 max-w-[740px] text-[12px] leading-relaxed text-[#8B949E]">Paste a question, make a prediction, then get tailored hints and a visual walkthrough for your sample input.</p></div>

        <section className="rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div className="grid gap-4">
            <label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">PROBLEM TITLE<input value={title} disabled={predictionLocked} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="e.g. Longest Substring Without Repeating Characters" className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 text-[11px] font-normal tracking-normal text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950] disabled:opacity-70" /></label>
            <label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">PROBLEM STATEMENT<textarea value={statement} disabled={predictionLocked} onChange={(event) => setStatement(event.target.value)} maxLength={6000} rows={5} placeholder="Paste the problem statement and any rules or constraints..." className="mt-1.5 w-full resize-y rounded-lg border border-[#30363D] bg-[#0D1117] p-3 text-[11px] font-normal leading-relaxed tracking-normal text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950] disabled:opacity-70" /></label>
            <div className="grid gap-4 sm:grid-cols-2"><label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">SAMPLE INPUT<textarea value={sampleInput} disabled={predictionLocked} onChange={(event) => setSampleInput(event.target.value)} maxLength={2000} rows={3} placeholder="Paste one small sample input" className="mt-1.5 w-full resize-y rounded-lg border border-[#30363D] bg-[#0D1117] p-3 text-[11px] font-normal leading-relaxed tracking-normal text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950] disabled:opacity-70" /></label><label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">EXPECTED OUTPUT (OPTIONAL)<textarea value={expectedOutput} disabled={predictionLocked} onChange={(event) => setExpectedOutput(event.target.value)} maxLength={1000} rows={3} placeholder="Add the sample's expected output if known" className="mt-1.5 w-full resize-y rounded-lg border border-[#30363D] bg-[#0D1117] p-3 text-[11px] font-normal leading-relaxed tracking-normal text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950] disabled:opacity-70" /></label></div>
          </div>
        </section>

        <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">STEP 1 · PREDICT</p><h2 className="mt-1 text-[14px] font-semibold">What approach would you try first?</h2></div><p className="mt-2 text-[11px] leading-relaxed text-[#8B949E]">Lock in your idea before hints are generated. Your prediction is sent with the problem to Gemini for tailored feedback, but is not saved in your practice history.</p><textarea value={prediction} disabled={predictionLocked} onChange={(event) => setPrediction(event.target.value)} maxLength={1000} rows={3} placeholder="I would start by..." className="mt-3 w-full resize-y rounded-lg border border-[#30363D] bg-[#0D1117] p-3 text-[11px] leading-relaxed text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950] disabled:opacity-70" />{!predictionLocked ? <button onClick={lockPrediction} className="mt-3 rounded-lg border border-[#3FB950] px-3 py-2 text-[10px] font-semibold text-[#3FB950] hover:bg-[#12261A]">Lock in my prediction</button> : <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-[10px] text-[#3FB950]">Prediction locked. Ready to generate your personalized guide.</p><button onClick={resetPrediction} className="text-[10px] text-[#8B949E] underline hover:text-[#E6EDF3]">Edit my prediction</button></div>}</section>

        {error && <p role="alert" className="mt-4 rounded-xl border border-[#5A2323] bg-[#2D1715] px-4 py-3 text-[11px] text-[#F0883E]">{error}</p>}

        <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">STEP 2 · GET A GUIDE</p><h2 className="mt-1 text-[14px] font-semibold">Hints and a visual trace for your sample</h2></div><button onClick={guide && !visualStarted ? () => setVisualStarted(true) : generateGuide} disabled={!predictionLocked || loading} className="rounded-lg bg-[#3FB950] px-4 py-2.5 text-[10px] font-semibold text-[#0D1117] hover:bg-[#56D364] disabled:cursor-default disabled:opacity-45">{loading ? "Building your guide…" : guide && !visualStarted ? "Start visual walkthrough" : guide ? "Generate a new guide" : "Generate hints and visual guide"}</button></div>
          {!guide ? <p className="mt-3 text-[10px] leading-relaxed text-[#8B949E]">A guide is generated only after you lock in your prediction. The problem statement, sample, and prediction are sent to your backend and Gemini; don’t paste private or sensitive content.</p> : <><div className="mt-4 rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[9px] font-semibold tracking-[.7px] text-[#3FB950]">FEEDBACK ON YOUR APPROACH</p><p className="mt-2 text-[11px] leading-relaxed text-[#B1BAC4]">{guide.prediction_feedback}</p></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">HINT LADDER</p><p className="mt-1 text-[10px] text-[#B1BAC4]">Reveal one hint at a time.</p></div><button onClick={() => setHintCount((count) => Math.min(count + 1, guide.hints.length))} disabled={hintCount >= guide.hints.length || visualStarted} className="rounded-lg border border-[#3FB950] px-3 py-2 text-[10px] font-semibold text-[#3FB950] hover:bg-[#12261A] disabled:cursor-default disabled:border-[#30363D] disabled:text-[#8B949E]">{hintCount >= guide.hints.length ? "All hints revealed" : `Reveal hint ${hintCount + 1}`}</button></div>{hintCount > 0 && <ol className="mt-3 space-y-2">{guide.hints.slice(0, hintCount).map((hint, index) => <li key={index} className="flex gap-3 rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#12261A] text-[10px] font-semibold text-[#3FB950]">{index + 1}</span><p className="text-[11px] leading-relaxed text-[#B1BAC4]">{hint}</p></li>)}</ol>}</>}
        </section>

        {visualStarted && guide && currentStep && <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">VISUAL WALKTHROUGH · {title || "CUSTOM PROBLEM"}</p><h2 className="mt-1 text-[14px] font-semibold">{currentStep.title}</h2></div><span className="rounded-full bg-[#1C2128] px-2.5 py-1 text-[9px] text-[#8B949E]">Step {stepIndex + 1} of {guide.visual_steps.length}</span></div><p className="mt-3 text-[11px] leading-relaxed text-[#B1BAC4]">{currentStep.explanation}</p>
          {currentStep.items.length > 0 && <div className="mt-5 overflow-x-auto pb-2"><div className="flex min-w-max gap-2">{currentStep.items.map((item, index) => <div key={`${index}-${item}`} className={`max-w-[180px] rounded-xl border p-2 text-center ${currentStep.active_indices.includes(index) ? "border-[#58A6FF] bg-[#101F30]" : "border-[#30363D] bg-[#0D1117]"}`}><span className="block text-[8px] text-[#8B949E]">item {index}</span><span className="mt-1 block font-mono text-[11px] font-semibold">{item}</span>{currentStep.active_indices.includes(index) && <span className="mt-1 block text-[8px] text-[#58A6FF]">active</span>}</div>)}</div></div>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.8px] text-[#8B949E]">STATE</p><div className="mt-2 flex flex-wrap gap-2">{currentStep.state.length === 0 ? <span className="text-[10px] text-[#8B949E]">No tracked state</span> : currentStep.state.map((entry, index) => <span key={`${index}-${entry}`} className="rounded-md bg-[#1C2128] px-2 py-1 font-mono text-[10px] text-[#B1BAC4]">{entry}</span>)}</div></div><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.8px] text-[#8B949E]">OPERATION</p><p className="mt-2 text-[11px] leading-relaxed text-[#B1BAC4]">{currentStep.operation}</p></div></div>
          <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#30363D] pt-4"><button onClick={() => setStepIndex((index) => Math.max(0, index - 1))} disabled={stepIndex === 0} className="rounded-lg border border-[#30363D] px-3 py-2 text-[10px] text-[#B1BAC4] hover:border-[#8B949E] disabled:opacity-40">Previous</button><button onClick={() => setStepIndex((index) => Math.min(guide.visual_steps.length - 1, index + 1))} disabled={stepIndex === guide.visual_steps.length - 1} className="rounded-lg border border-[#30363D] px-3 py-2 text-[10px] text-[#B1BAC4] hover:border-[#8B949E] disabled:opacity-40">Next</button></div>
        </section>}

        {visualStarted && guide && stepIndex === guide.visual_steps.length - 1 && <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">STEP 3 · TRANSFER CHECK</p><h2 className="mt-1 text-[14px] font-semibold">Try a related example without hints</h2></div><p className="mt-3 text-[11px] leading-relaxed text-[#B1BAC4]">{guide.transfer_prompt}</p><div className="mt-2 rounded-lg bg-[#0D1117] p-3 font-mono text-[10px] leading-relaxed text-[#8B949E]">{guide.transfer_input}</div><div className="mt-4 flex flex-wrap gap-3"><input value={transferAnswer} disabled={transferResult !== null} onChange={(event) => setTransferAnswer(event.target.value)} placeholder="Your answer" aria-label="Transfer challenge answer" className="w-full max-w-[360px] rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 text-[11px] text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950] disabled:opacity-70" /><button onClick={checkTransfer} disabled={transferResult !== null} className="rounded-lg bg-[#3FB950] px-4 py-2.5 text-[10px] font-semibold text-[#0D1117] hover:bg-[#56D364] disabled:opacity-50">Check my answer</button></div>{transferResult !== null && <p className={`mt-4 rounded-xl border p-3 text-[11px] leading-relaxed ${transferResult ? "border-[#245B32] bg-[#12261A] text-[#3FB950]" : "border-[#4B3A13] bg-[#2B2516] text-[#E3B341]"}`}>{transferResult ? "Correct on your first try. You applied the idea to a fresh input." : `Not quite. ${guide.transfer_explanation}`}</p>}</section>}

        <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">LEARNING MEMORY</p><h2 className="mt-1 text-[14px] font-semibold">Custom problem practice</h2></div><span className="rounded-full bg-[#1C2128] px-2.5 py-1 text-[9px] text-[#8B949E]">This browser only</span></div>{progress.sessions === 0 ? <p className="mt-3 text-[10px] leading-relaxed text-[#8B949E]">Complete a custom transfer check to start your record. Problem statements, predictions, and code are not stored.</p> : <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.7px] text-[#8B949E]">COMPLETED CHECKS</p><p className="mt-1 text-[18px] font-semibold">{progress.sessions}</p></div><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.7px] text-[#8B949E]">TRANSFER · FIRST TRY</p><p className="mt-1 text-[18px] font-semibold">{progress.transferFirstTry}/{progress.sessions}</p></div><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.7px] text-[#8B949E]">HINTS REVEALED</p><p className="mt-1 text-[18px] font-semibold">{progress.hints}</p></div></div>}<p className="mt-3 text-[9px] leading-relaxed text-[#8B949E]">This practice record is not proof of learning. Only counts are saved in local storage; no account or server receives them.</p></section>

        <footer className="mt-8 text-center text-[9px] leading-relaxed text-[#8B949E]">AI-generated traces can be imperfect. Check them against your problem’s rules and sample output.</footer>
      </div>
    </main>
  );
}
