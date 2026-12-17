"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";

type TraceStep = {
  title: string;
  description: string;
  currentIndex: number | null;
  complement: number | null;
  seen: Array<[number, number]>;
  matchIndex: number | null;
  pair: [number, number] | null;
};

type LearningMemory = {
  completedSessions: number;
  hintsRevealed: number;
  transferAttempts: number;
  transferFirstTrySuccesses: number;
  lastPracticedAt: string | null;
};

type TransferChallenge = { numbers: number[]; target: number; answer: [number, number] };

const MEMORY_KEY = "codementor.leetcodeCoach.progress.v1";
const MEMORY_EVENT = "codementor-learning-memory-updated";
const EMPTY_MEMORY: LearningMemory = {
  completedSessions: 0,
  hintsRevealed: 0,
  transferAttempts: 0,
  transferFirstTrySuccesses: 0,
  lastPracticedAt: null,
};
const TRANSFER_CHALLENGES: TransferChallenge[] = [
  { numbers: [4, 1, 8, 3], target: 7, answer: [0, 3] },
  { numbers: [10, 5, -2, 4], target: 3, answer: [1, 2] },
  { numbers: [6, 13, 2, 9], target: 15, answer: [1, 2] },
];

function getMemorySnapshot(): string {
  try {
    return typeof window === "undefined" ? JSON.stringify(EMPTY_MEMORY) : window.localStorage.getItem(MEMORY_KEY) ?? JSON.stringify(EMPTY_MEMORY);
  } catch {
    return JSON.stringify(EMPTY_MEMORY);
  }
}

function getServerMemorySnapshot(): string {
  return JSON.stringify(EMPTY_MEMORY);
}

function subscribeToMemory(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(MEMORY_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(MEMORY_EVENT, callback);
  };
}

function parseMemory(snapshot: string): LearningMemory {
  try {
    const parsed = JSON.parse(snapshot) as Partial<LearningMemory>;
    const count = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
    return {
      completedSessions: count(parsed.completedSessions),
      hintsRevealed: count(parsed.hintsRevealed),
      transferAttempts: count(parsed.transferAttempts),
      transferFirstTrySuccesses: count(parsed.transferFirstTrySuccesses),
      lastPracticedAt: typeof parsed.lastPracticedAt === "string" ? parsed.lastPracticedAt : null,
    };
  } catch {
    return EMPTY_MEMORY;
  }
}

const hints = [
  "For each number, ask: what value would complete the target?",
  "Keep track of values you have already passed. Before moving on, check whether the needed value is there.",
  "A lookup table can map each number to its index. Check for the complement before storing the current number, so an element is never paired with itself.",
];

function makeTrace(numbers: number[], target: number): TraceStep[] {
  const seen = new Map<number, number>();
  const steps: TraceStep[] = [{
    title: "Ready to scan",
    description: "Move from left to right. At each number, look for the value that would complete the target.",
    currentIndex: null,
    complement: null,
    seen: [],
    matchIndex: null,
    pair: null,
  }];

  for (let index = 0; index < numbers.length; index++) {
    const value = numbers[index];
    const complement = target - value;
    const earlierIndex = seen.get(complement);

    if (earlierIndex !== undefined) {
      steps.push({
        title: "Pair found",
        description: `${value} needs ${complement} to make ${target}. The lookup table has ${complement} at index ${earlierIndex}.`,
        currentIndex: index,
        complement,
        seen: Array.from(seen.entries()),
        matchIndex: earlierIndex,
        pair: [earlierIndex, index],
      });
      return steps;
    }

    seen.set(value, index);
    steps.push({
      title: `Check index ${index}`,
      description: `${value} needs ${complement}. It has not appeared yet, so remember ${value} at index ${index} and continue.`,
      currentIndex: index,
      complement,
      seen: Array.from(seen.entries()),
      matchIndex: null,
      pair: null,
    });
  }

  steps.push({
    title: "No pair found",
    description: "No two different indices in this input add up to the target.",
    currentIndex: null,
    complement: null,
    seen: Array.from(seen.entries()),
    matchIndex: null,
    pair: null,
  });
  return steps;
}

function parseNumbers(value: string): number[] | null {
  const parts = value.split(",").map((part) => part.trim());
  if (parts.length < 2 || parts.length > 20 || parts.some((part) => part === "")) return null;
  const numbers = parts.map(Number);
  return numbers.every(Number.isSafeInteger) ? numbers : null;
}

export default function LeetCodeCoachPage() {
  const [numbersText, setNumbersText] = useState("2, 7, 11, 15");
  const [targetText, setTargetText] = useState("9");
  const [trace, setTrace] = useState<TraceStep[] | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [hintCount, setHintCount] = useState(0);
  const [error, setError] = useState("");
  const [prediction, setPrediction] = useState("");
  const [predictionSubmitted, setPredictionSubmitted] = useState(false);
  const memorySnapshot = useSyncExternalStore(subscribeToMemory, getMemorySnapshot, getServerMemorySnapshot);
  const memory = useMemo(() => parseMemory(memorySnapshot), [memorySnapshot]);
  const [transferAnswer, setTransferAnswer] = useState("");
  const [transferResult, setTransferResult] = useState<boolean | null>(null);
  const [transferError, setTransferError] = useState("");
  const step = trace?.[stepIndex];
  const transferIndex = transferResult === null
    ? memory.completedSessions % TRANSFER_CHALLENGES.length
    : Math.max(0, memory.completedSessions - 1) % TRANSFER_CHALLENGES.length;
  const transfer = TRANSFER_CHALLENGES[transferIndex];

  const pairLabel = useMemo(() => {
    if (!step?.pair) return null;
    return `[${step.pair[0]}, ${step.pair[1]}]`;
  }, [step]);

  function startWalkthrough() {
    if (!predictionSubmitted) {
      setError("Write down your approach and lock in your prediction before starting the walkthrough.");
      return;
    }
    const numbers = parseNumbers(numbersText);
    const target = targetText.trim() === "" ? Number.NaN : Number(targetText);
    if (!numbers) {
      setError("Enter 2–20 comma-separated whole numbers.");
      return;
    }
    if (!Number.isSafeInteger(target)) {
      setError("Enter a whole number for the target.");
      return;
    }
    setError("");
    setTrace(makeTrace(numbers, target));
    setStepIndex(0);
    setTransferAnswer("");
    setTransferResult(null);
    setTransferError("");
  }

  function submitPrediction() {
    if (!prediction.trim()) {
      setError("Write one sentence about how you would approach the problem first.");
      return;
    }
    setError("");
    setPredictionSubmitted(true);
  }

  function editProblemInput(update: () => void) {
    update();
    setTrace(null);
    setPrediction("");
    setPredictionSubmitted(false);
    setHintCount(0);
    setTransferAnswer("");
    setTransferResult(null);
    setError("");
  }

  function revealHint() {
    setHintCount((current) => Math.min(current + 1, hints.length));
  }

  function submitTransfer() {
    const indexes = transferAnswer.split(",").map((part) => Number(part.trim()));
    if (indexes.length !== 2 || indexes.some((index) => !Number.isSafeInteger(index) || index < 0 || index >= transfer.numbers.length) || indexes[0] === indexes[1]) {
      setTransferError("Enter two different valid indices, separated by a comma.");
      return;
    }
    const normalized = [...indexes].sort((left, right) => left - right);
    const expected = [...transfer.answer].sort((left, right) => left - right);
    const correct = normalized[0] === expected[0] && normalized[1] === expected[1];
    setTransferError("");
    setTransferResult(correct);

    const updated: LearningMemory = {
      completedSessions: memory.completedSessions + 1,
      hintsRevealed: memory.hintsRevealed + hintCount,
      transferAttempts: memory.transferAttempts + 1,
      transferFirstTrySuccesses: memory.transferFirstTrySuccesses + Number(correct),
      lastPracticedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(MEMORY_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event(MEMORY_EVENT));
    } catch {
      setTransferError("Progress could not be saved in this browser, but your answer was checked.");
    }
  }

  return (
    <main className="min-h-screen bg-[#0D1117] text-[#E6EDF3]">
      <header className="flex min-h-[64px] flex-wrap items-center justify-between gap-3 border-b border-[#30363D] bg-[#161B22] px-5 py-3 sm:px-8">
        <div className="flex items-center gap-3 text-[11px] text-[#8B949E]">
          <Link href="/" className="font-medium text-[#E6EDF3] hover:text-[#3FB950]">Code review</Link>
          <span>&gt;</span>
          <span className="text-[#E6EDF3]">LeetCode Coach</span>
        </div>
        <Link href="/" className="rounded-lg border border-[#30363D] px-3 py-2 text-[10px] font-medium text-[#B1BAC4] hover:border-[#3FB950] hover:text-[#3FB950]">Back to code review</Link>
      </header>

      <div className="mx-auto max-w-[1040px] px-5 pb-16 pt-8 sm:px-8 sm:pt-10">
        <div className="mb-7">
          <p className="mb-2 text-[10px] font-semibold tracking-[1.6px] text-[#3FB950]">LEETCODE COACH · STARTER PROBLEM</p>
          <h1 className="text-[29px] font-semibold tracking-[-1.1px] sm:text-[35px]">Learn the idea behind Two Sum.</h1>
          <p className="mt-2 max-w-[700px] text-[12px] leading-relaxed text-[#8B949E]">Reveal hints at your own pace, then step through how a lookup table helps find a pair. This walkthrough uses your input in your browser.</p>
        </div>

        <section className="rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="rounded-full bg-[#12261A] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.6px] text-[#3FB950]">Array · Hash map</span>
              <h2 className="mt-3 text-[16px] font-semibold">Two Sum</h2>
            </div>
            <span className="rounded-full border border-[#30363D] px-2.5 py-1 text-[9px] text-[#8B949E]">Easy</span>
          </div>
          <p className="mt-3 max-w-[800px] text-[12px] leading-[1.8] text-[#B1BAC4]">Given an array of integers and a target, find two different indices whose values add up to the target. For this first walkthrough, enter an input and follow the search one step at a time.</p>

          <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_180px]">
            <label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">ARRAY VALUES
              <input value={numbersText} onChange={(event) => editProblemInput(() => setNumbersText(event.target.value))} placeholder="2, 7, 11, 15" className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 text-[12px] font-normal tracking-normal text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950]" />
            </label>
            <label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">TARGET
              <input type="number" step="1" value={targetText} onChange={(event) => editProblemInput(() => setTargetText(event.target.value))} className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 text-[12px] font-normal tracking-normal text-[#E6EDF3] outline-none focus:border-[#3FB950]" />
            </label>
          </div>
          {error && <p role="alert" className="mt-3 text-[10px] text-[#F0883E]">{error}</p>}
          <button onClick={startWalkthrough} disabled={!predictionSubmitted} className="mt-4 rounded-lg bg-[#3FB950] px-4 py-2.5 text-[11px] font-semibold text-[#0D1117] transition hover:bg-[#56D364] disabled:cursor-default disabled:opacity-45">Start visual walkthrough</button>
        </section>

        <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">STEP 1 · MAKE A PREDICTION</p><h2 className="mt-1 text-[14px] font-semibold">What approach would you try?</h2></div>
          <p className="mt-2 text-[11px] leading-relaxed text-[#8B949E]">Write one sentence before seeing hints or the walkthrough. Your prediction stays in this page and is not saved.</p>
          <textarea value={prediction} disabled={predictionSubmitted} onChange={(event) => setPrediction(event.target.value)} rows={3} maxLength={500} placeholder="For each number, I would..." className="mt-3 w-full resize-y rounded-lg border border-[#30363D] bg-[#0D1117] p-3 text-[11px] leading-relaxed text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950] disabled:opacity-70" />
          {!predictionSubmitted ? <button onClick={submitPrediction} className="mt-3 rounded-lg border border-[#3FB950] px-3 py-2 text-[10px] font-semibold text-[#3FB950] hover:bg-[#12261A]">Lock in my prediction</button> : <div className="mt-3 rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[9px] font-semibold tracking-[.7px] text-[#3FB950]">SELF-CHECK YOUR APPROACH</p><ul className="mt-2 space-y-1 text-[10px] leading-relaxed text-[#B1BAC4]"><li>· Does it find the complement by subtracting the current value from the target?</li><li>· Does it remember earlier values and their indexes?</li><li>· Does it check before storing the current value?</li></ul></div>}
        </section>

        <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">STEP 2 · HINT LADDER</p><h2 className="mt-1 text-[14px] font-semibold">Try a nudge before revealing more</h2></div>
            <button onClick={revealHint} disabled={!predictionSubmitted || hintCount >= hints.length} className="rounded-lg border border-[#3FB950] px-3 py-2 text-[10px] font-semibold text-[#3FB950] hover:bg-[#12261A] disabled:cursor-default disabled:border-[#30363D] disabled:text-[#8B949E]">{!predictionSubmitted ? "Predict first" : hintCount >= hints.length ? "All hints revealed" : `Reveal hint ${hintCount + 1}`}</button>
          </div>
          {hintCount === 0 ? <p className="mt-3 text-[11px] leading-relaxed text-[#8B949E]">{predictionSubmitted ? "If the current number is x, what value do you need to reach the target?" : "Lock in your prediction to unlock the hints."}</p> : <ol className="mt-4 space-y-3">{hints.slice(0, hintCount).map((hint, index) => <li key={hint} className="flex gap-3 rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#12261A] text-[10px] font-semibold text-[#3FB950]">{index + 1}</span><p className="text-[11px] leading-relaxed text-[#B1BAC4]">{hint}</p></li>)}</ol>}
        </section>

        {trace && step && <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">VISUAL WALKTHROUGH</p><h2 className="mt-1 text-[14px] font-semibold">{step.title}</h2></div>
            <span className="rounded-full bg-[#1C2128] px-2.5 py-1 text-[9px] text-[#8B949E]">Step {stepIndex + 1} of {trace.length}</span>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-[#B1BAC4]">{step.description}</p>

          <div className="mt-5 overflow-x-auto pb-2">
            <div className="flex min-w-max gap-2">
              {(parseNumbers(numbersText) ?? []).map((value, index) => {
                const active = step.currentIndex === index;
                const matched = step.matchIndex === index;
                return <div key={`${index}-${value}`} className={`w-[64px] rounded-xl border p-2 text-center ${matched ? "border-[#3FB950] bg-[#12261A]" : active ? "border-[#58A6FF] bg-[#101F30]" : "border-[#30363D] bg-[#0D1117]"}`}>
                  <span className="block text-[8px] text-[#8B949E]">index {index}</span>
                  <span className="mt-1 block font-mono text-[15px] font-semibold">{value}</span>
                  {active && <span className="mt-1 block text-[8px] text-[#58A6FF]">current</span>}
                  {matched && <span className="mt-1 block text-[8px] text-[#3FB950]">needed</span>}
                </div>;
              })}
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.8px] text-[#8B949E]">LOOKUP TABLE · VALUE → INDEX</p><div className="mt-2 flex flex-wrap gap-2">{step.seen.length === 0 ? <span className="text-[10px] text-[#8B949E]">empty</span> : step.seen.map(([value, index]) => <span key={`${value}-${index}`} className="rounded-md bg-[#1C2128] px-2 py-1 font-mono text-[10px] text-[#B1BAC4]">{value} → {index}</span>)}</div></div>
            <div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.8px] text-[#8B949E]">TARGET CHECK</p><p className="mt-2 font-mono text-[11px] text-[#B1BAC4]">{step.complement === null ? `target = ${targetText || "?"}` : `${targetText} − ${step.currentIndex === null ? "?" : (parseNumbers(numbersText) ?? [])[step.currentIndex]} = ${step.complement}`}</p>{pairLabel && <p className="mt-2 text-[10px] font-semibold text-[#3FB950]">Answer indices: {pairLabel}</p>}</div>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#30363D] pt-4">
            <button onClick={() => setStepIndex((current) => Math.max(0, current - 1))} disabled={stepIndex === 0} className="rounded-lg border border-[#30363D] px-3 py-2 text-[10px] text-[#B1BAC4] hover:border-[#8B949E] disabled:cursor-default disabled:opacity-40">Previous</button>
            {step.pair && <span className="text-[10px] text-[#3FB950]">You found the pair.</span>}
            <button onClick={() => setStepIndex((current) => Math.min(trace.length - 1, current + 1))} disabled={stepIndex === trace.length - 1} className="rounded-lg border border-[#30363D] px-3 py-2 text-[10px] text-[#B1BAC4] hover:border-[#8B949E] disabled:cursor-default disabled:opacity-40">Next</button>
          </div>
        </section>}

        {trace && stepIndex === trace.length - 1 && <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">STEP 3 · TRANSFER CHECK</p><h2 className="mt-1 text-[14px] font-semibold">Try a fresh example without hints</h2></div>
          <p className="mt-2 text-[11px] leading-relaxed text-[#B1BAC4]">Find the two indices in <span className="font-mono text-[#E6EDF3]">[{transfer.numbers.join(", ")}]</span> that add to <span className="font-mono text-[#E6EDF3]">{transfer.target}</span>. Enter the indices, not the values.</p>
          <div className="mt-4 flex flex-wrap gap-3"><input value={transferAnswer} disabled={transferResult !== null} onChange={(event) => setTransferAnswer(event.target.value)} placeholder="e.g. 0, 2" aria-label="Two indices for the transfer challenge" className="w-full max-w-[220px] rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 font-mono text-[11px] text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950] disabled:opacity-70" /><button onClick={submitTransfer} disabled={transferResult !== null} className="rounded-lg bg-[#3FB950] px-4 py-2.5 text-[10px] font-semibold text-[#0D1117] hover:bg-[#56D364] disabled:cursor-default disabled:opacity-50">Check my answer</button></div>
          {transferError && <p role="alert" className="mt-3 text-[10px] text-[#F0883E]">{transferError}</p>}
          {transferResult !== null && <p className={`mt-4 rounded-xl border p-3 text-[11px] leading-relaxed ${transferResult ? "border-[#245B32] bg-[#12261A] text-[#3FB950]" : "border-[#4B3A13] bg-[#2B2516] text-[#E3B341]"}`}>{transferResult ? "Correct on your first try. You applied the idea to a new input." : `Not quite. The pair is at indexes ${transfer.answer[0]} and ${transfer.answer[1]} (${transfer.numbers[transfer.answer[0]]} + ${transfer.numbers[transfer.answer[1]]} = ${transfer.target}). Use this result to check your complement search.`}</p>}
        </section>}

        <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">LEARNING MEMORY</p><h2 className="mt-1 text-[14px] font-semibold">Your Two Sum practice</h2></div><span className="rounded-full bg-[#1C2128] px-2.5 py-1 text-[9px] text-[#8B949E]">This browser only</span></div>
          {memory.transferAttempts === 0 ? <p className="mt-3 text-[10px] leading-relaxed text-[#8B949E]">Finish the walkthrough and try a fresh example to start your progress record. Your prediction and code are never saved.</p> : <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.7px] text-[#8B949E]">PRACTICE SESSIONS</p><p className="mt-1 text-[18px] font-semibold">{memory.completedSessions}</p></div><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.7px] text-[#8B949E]">TRANSFER · FIRST TRY</p><p className="mt-1 text-[18px] font-semibold">{memory.transferFirstTrySuccesses}/{memory.transferAttempts}</p></div><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.7px] text-[#8B949E]">HINTS REVEALED</p><p className="mt-1 text-[18px] font-semibold">{memory.hintsRevealed}</p></div></div>}
          <p className="mt-3 text-[9px] leading-relaxed text-[#8B949E]">This is a practice record, not proof of learning. It stays in local storage on this device; no account or server receives it.</p>
        </section>

        <footer className="mt-8 text-center text-[9px] leading-relaxed text-[#8B949E]">This starter coach uses a local, deterministic walkthrough. It doesn’t send your input to Gemini.</footer>
      </div>
    </main>
  );
}
