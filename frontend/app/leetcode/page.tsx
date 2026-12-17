"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";

type ProblemId = "two-sum" | "contains-duplicate" | "valid-parentheses" | "binary-search";
type TraceStep = {
  title: string;
  description: string;
  items: string[];
  currentIndex: number | null;
  matchIndex: number | null;
  structure: string[];
  formula: string;
  result: string | null;
};
type ProblemMemory = { sessions: number; hints: number; transferAttempts: number; firstTrySuccesses: number };
type LearningMemory = { problems: Partial<Record<ProblemId, ProblemMemory>> };
type TransferChallenge = { input: string; target?: string; answer: string; explanation: string };
type Problem = {
  id: ProblemId;
  title: string;
  pattern: string;
  difficulty: "Easy" | "Medium";
  statement: string;
  inputLabel: string;
  inputPlaceholder: string;
  defaultInput: string;
  targetLabel?: string;
  defaultTarget?: string;
  hints: string[];
  transfers: TransferChallenge[];
};

const MEMORY_KEY = "codementor.leetcodeCoach.progress.v2";
const OLD_MEMORY_KEY = "codementor.leetcodeCoach.progress.v1";
const MEMORY_EVENT = "codementor-learning-memory-updated";
const EMPTY_MEMORY: LearningMemory = { problems: {} };

const PROBLEMS: Problem[] = [
  {
    id: "two-sum",
    title: "Two Sum",
    pattern: "Array · Hash map",
    difficulty: "Easy",
    statement: "Given an array of integers and a target, find two different indices whose values add up to the target.",
    inputLabel: "ARRAY VALUES",
    inputPlaceholder: "2, 7, 11, 15",
    defaultInput: "2, 7, 11, 15",
    targetLabel: "TARGET",
    defaultTarget: "9",
    hints: [
      "For each number, ask: what value would complete the target?",
      "Keep track of values you have already passed. Before moving on, check whether the needed value is there.",
      "A lookup table can map each number to its index. Check for the complement before storing the current number, so an element is never paired with itself.",
    ],
    transfers: [
      { input: "4, 1, 8, 3", target: "7", answer: "0, 3", explanation: "4 + 3 = 7, at indexes 0 and 3." },
      { input: "10, 5, -2, 4", target: "3", answer: "1, 2", explanation: "5 + (−2) = 3, at indexes 1 and 2." },
      { input: "6, 13, 2, 9", target: "15", answer: "1, 2", explanation: "13 + 2 = 15, at indexes 1 and 2." },
    ],
  },
  {
    id: "contains-duplicate",
    title: "Contains Duplicate",
    pattern: "Array · Hash set",
    difficulty: "Easy",
    statement: "Given an integer array, decide whether any value appears at least twice.",
    inputLabel: "ARRAY VALUES",
    inputPlaceholder: "1, 2, 3, 1",
    defaultInput: "1, 2, 3, 1",
    hints: [
      "As you scan, ask whether you have encountered each value before.",
      "Keep a collection of values seen so far. What should happen when the current value is already there?",
      "A set is enough; you only need membership checks, not the earlier index. Stop as soon as a value repeats.",
    ],
    transfers: [
      { input: "5, 1, 8, 5", answer: "yes", explanation: "5 appears at indexes 0 and 3." },
      { input: "3, 7, 2, 9", answer: "no", explanation: "Every value appears only once." },
      { input: "-1, 4, 6, -1", answer: "yes", explanation: "−1 appears at indexes 0 and 3." },
    ],
  },
  {
    id: "valid-parentheses",
    title: "Valid Parentheses",
    pattern: "String · Stack",
    difficulty: "Easy",
    statement: "Given a string containing (), {}, and [], decide whether every opener is closed by the matching type in the correct order.",
    inputLabel: "BRACKET STRING",
    inputPlaceholder: "{[()]}",
    defaultInput: "{[()]}",
    hints: [
      "A closing bracket must match the most recent opener that has not been closed.",
      "Think of a stack: openers go on top, and a closer checks the top item.",
      "Reject a closer if the stack is empty or the top opener has a different type. At the end, the stack must also be empty.",
    ],
    transfers: [
      { input: "([{}])", answer: "valid", explanation: "Every closer matches the most recent unmatched opener." },
      { input: "([)]", answer: "invalid", explanation: ") arrives while [ is still the most recent unmatched opener." },
      { input: "(([]))", answer: "valid", explanation: "All three opener types close in reverse order." },
    ],
  },
  {
    id: "binary-search",
    title: "Binary Search",
    pattern: "Sorted array · Search",
    difficulty: "Easy",
    statement: "Given a sorted array and a target, return the target's index, or −1 when it is not present.",
    inputLabel: "SORTED ARRAY VALUES",
    inputPlaceholder: "1, 3, 5, 7, 9",
    defaultInput: "1, 3, 5, 7, 9",
    targetLabel: "TARGET",
    defaultTarget: "7",
    hints: [
      "Use the fact that the values are sorted. You do not need to check every element.",
      "Look at the middle value. Based on whether it is too small or too large, which half can you discard?",
      "Track inclusive left and right bounds. Recompute the middle after each narrowing step; stop when the bounds cross or the target is found.",
    ],
    transfers: [
      { input: "1, 3, 5, 7, 9, 11", target: "7", answer: "3", explanation: "7 is at index 3." },
      { input: "-5, -1, 2, 8, 12", target: "4", answer: "-1", explanation: "4 is absent, so the result is −1." },
      { input: "2, 4, 6, 8, 10, 12, 14", target: "2", answer: "0", explanation: "2 is at index 0." },
    ],
  },
];

const starterHint = "Write what you would check or track before looking at a hint.";

function readMemory(): string {
  try {
    if (typeof window === "undefined") return JSON.stringify(EMPTY_MEMORY);
    const current = window.localStorage.getItem(MEMORY_KEY);
    if (current) return current;
    const old = window.localStorage.getItem(OLD_MEMORY_KEY);
    if (!old) return JSON.stringify(EMPTY_MEMORY);
    const legacy = JSON.parse(old) as { completedSessions?: number; hintsRevealed?: number; transferAttempts?: number; transferFirstTrySuccesses?: number };
    const migrated: LearningMemory = {
      problems: {
        "two-sum": {
          sessions: safeCount(legacy.completedSessions),
          hints: safeCount(legacy.hintsRevealed),
          transferAttempts: safeCount(legacy.transferAttempts),
          firstTrySuccesses: safeCount(legacy.transferFirstTrySuccesses),
        },
      },
    };
    return JSON.stringify(migrated);
  } catch {
    return JSON.stringify(EMPTY_MEMORY);
  }
}

function safeCount(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function serverMemory(): string {
  return JSON.stringify(EMPTY_MEMORY);
}

function subscribeMemory(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(MEMORY_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(MEMORY_EVENT, callback);
  };
}

function parseMemory(snapshot: string): LearningMemory {
  try {
    const raw = JSON.parse(snapshot) as { problems?: Partial<Record<ProblemId, Partial<ProblemMemory>>> };
    const problems: LearningMemory["problems"] = {};
    for (const problem of PROBLEMS) {
      const progress = raw.problems?.[problem.id];
      if (!progress) continue;
      problems[problem.id] = {
        sessions: safeCount(progress.sessions),
        hints: safeCount(progress.hints),
        transferAttempts: safeCount(progress.transferAttempts),
        firstTrySuccesses: safeCount(progress.firstTrySuccesses),
      };
    }
    return { problems };
  } catch {
    return EMPTY_MEMORY;
  }
}

function parseIntegerArray(value: string): number[] | null {
  const parts = value.split(",").map((part) => part.trim());
  if (parts.length < 2 || parts.length > 20 || parts.some((part) => part === "")) return null;
  const numbers = parts.map(Number);
  return numbers.every(Number.isSafeInteger) ? numbers : null;
}

function frame(items: string[], title: string, description: string, structure: string[], formula: string, currentIndex: number | null = null, matchIndex: number | null = null, result: string | null = null): TraceStep {
  return { title, description, items, currentIndex, matchIndex, structure, formula, result };
}

function buildTrace(problem: Problem, rawInput: string, rawTarget: string): { steps?: TraceStep[]; error?: string } {
  if (problem.id === "valid-parentheses") {
    const characters = [...rawInput.trim()];
    if (characters.length === 0 || characters.length > 40 || characters.some((character) => !"()[]{}".includes(character))) {
      return { error: "Enter 1–40 bracket characters using only (), {}, or []." };
    }
    const matching: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
    const stack: Array<{ value: string; index: number }> = [];
    const steps = [frame(characters, "Ready to scan", "Open brackets are pushed onto a stack. Each closer must match the top opener.", [], "stack = empty")];
    for (let index = 0; index < characters.length; index++) {
      const character = characters[index];
      if ("([{ ".trim().includes(character) && !matching[character]) {
        stack.push({ value: character, index });
        steps.push(frame(characters, `Push ${character}`, `This is an opener, so add it to the top of the stack.`, stack.map((entry) => `${entry.value} at ${entry.index}`), `${character} → push`, index));
      } else {
        const top = stack[stack.length - 1];
        if (!top || top.value !== matching[character]) {
          steps.push(frame(characters, "Mismatch", top ? `${character} does not close the most recent opener ${top.value}.` : `${character} has no earlier opener to close.`, stack.map((entry) => `${entry.value} at ${entry.index}`), `expected ${top ? top.value : "an opener"}`, index, top?.index ?? null, "Invalid"));
          return { steps };
        }
        stack.pop();
        steps.push(frame(characters, `Match ${character}`, `${character} closes ${top.value}, the most recent unmatched opener.`, stack.map((entry) => `${entry.value} at ${entry.index}`), `${top.value}${character} → pop`, index, top.index));
      }
    }
    const valid = stack.length === 0;
    steps.push(frame(characters, valid ? "Valid string" : "Unclosed opener", valid ? "Every opener was matched and the stack is empty." : "The scan ended with open brackets still on the stack.", stack.map((entry) => `${entry.value} at ${entry.index}`), valid ? "stack = empty" : "stack is not empty", null, null, valid ? "Valid" : "Invalid"));
    return { steps };
  }

  const numbers = parseIntegerArray(rawInput);
  if (!numbers) return { error: "Enter 2–20 comma-separated whole numbers." };
  const items = numbers.map(String);
  const target = problem.targetLabel && rawTarget.trim() !== "" ? Number(rawTarget) : Number.NaN;
  if (problem.targetLabel && !Number.isSafeInteger(target)) return { error: "Enter a whole number for the target." };

  if (problem.id === "two-sum") {
    const seen = new Map<number, number>();
    const steps = [frame(items, "Ready to scan", "At each number, look for the value that would complete the target.", [], `target = ${target}`)];
    for (let index = 0; index < numbers.length; index++) {
      const value = numbers[index];
      const complement = target - value;
      const earlierIndex = seen.get(complement);
      if (earlierIndex !== undefined) {
        steps.push(frame(items, "Pair found", `${value} needs ${complement}; the lookup table has it at index ${earlierIndex}.`, Array.from(seen, ([number, at]) => `${number} → ${at}`), `${target} − ${value} = ${complement}`, index, earlierIndex, `Indexes ${earlierIndex}, ${index}`));
        return { steps };
      }
      seen.set(value, index);
      steps.push(frame(items, `Check index ${index}`, `${value} needs ${complement}. It has not appeared, so remember this value and continue.`, Array.from(seen, ([number, at]) => `${number} → ${at}`), `${target} − ${value} = ${complement}`, index));
    }
    steps.push(frame(items, "No pair found", "No two different indices add up to the target.", Array.from(seen, ([number, at]) => `${number} → ${at}`), `target = ${target}`, null, null, "No pair"));
    return { steps };
  }

  if (problem.id === "contains-duplicate") {
    const seen = new Map<number, number>();
    const steps = [frame(items, "Ready to scan", "Keep the values seen so far. A value already in the set is a duplicate.", [], "seen = empty")];
    for (let index = 0; index < numbers.length; index++) {
      const value = numbers[index];
      const earlierIndex = seen.get(value);
      if (earlierIndex !== undefined) {
        steps.push(frame(items, "Duplicate found", `${value} is already in the set from index ${earlierIndex}.`, Array.from(seen.keys(), String), `seen.has(${value}) → yes`, index, earlierIndex, "Duplicate exists"));
        return { steps };
      }
      seen.set(value, index);
      steps.push(frame(items, `Check index ${index}`, `${value} is new, so add it to the set.`, Array.from(seen.keys(), String), `seen.has(${value}) → no`, index));
    }
    steps.push(frame(items, "No duplicates", "The scan finished without seeing a value twice.", Array.from(seen.keys(), String), "scan complete", null, null, "All values are unique"));
    return { steps };
  }

  for (let index = 1; index < numbers.length; index++) {
    if (numbers[index] < numbers[index - 1]) return { error: "Binary Search needs values sorted from smallest to largest." };
  }
  let left = 0;
  let right = numbers.length - 1;
  const steps = [frame(items, "Set the search range", "Start with the full sorted array. Each comparison lets us discard half.", [`left = ${left}`, `right = ${right}`], `target = ${target}`)];
  while (left <= right) {
    const middle = Math.floor((left + right) / 2);
    const value = numbers[middle];
    if (value === target) {
      steps.push(frame(items, "Target found", `${value} equals the target at index ${middle}.`, [`left = ${left}`, `mid = ${middle}`, `right = ${right}`], `${value} = ${target}`, middle, middle, `Index ${middle}`));
      return { steps };
    }
    if (value < target) {
      steps.push(frame(items, `Discard the left half`, `The middle value ${value} is smaller than ${target}; search to its right.`, [`left = ${middle + 1}`, `right = ${right}`], `${value} < ${target}`, middle));
      left = middle + 1;
    } else {
      steps.push(frame(items, `Discard the right half`, `The middle value ${value} is larger than ${target}; search to its left.`, [`left = ${left}`, `right = ${middle - 1}`], `${value} > ${target}`, middle));
      right = middle - 1;
    }
  }
  steps.push(frame(items, "Target not found", "The search range is empty, so the target is not in the array.", [`left = ${left}`, `right = ${right}`], `${left} > ${right}`, null, null, "Index −1"));
  return { steps };
}

export default function LeetCodeCoachPage() {
  const [problemId, setProblemId] = useState<ProblemId>("two-sum");
  const problem = PROBLEMS.find((item) => item.id === problemId) ?? PROBLEMS[0];
  const [inputText, setInputText] = useState(problem.defaultInput);
  const [targetText, setTargetText] = useState(problem.defaultTarget ?? "");
  const [prediction, setPrediction] = useState("");
  const [predictionSubmitted, setPredictionSubmitted] = useState(false);
  const [trace, setTrace] = useState<TraceStep[] | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [hintCount, setHintCount] = useState(0);
  const [error, setError] = useState("");
  const [transferAnswer, setTransferAnswer] = useState("");
  const [transferResult, setTransferResult] = useState<boolean | null>(null);
  const [transferError, setTransferError] = useState("");
  const memorySnapshot = useSyncExternalStore(subscribeMemory, readMemory, serverMemory);
  const memory = useMemo(() => parseMemory(memorySnapshot), [memorySnapshot]);
  const progress = memory.problems[problemId] ?? { sessions: 0, hints: 0, transferAttempts: 0, firstTrySuccesses: 0 };
  const transfer = problem.transfers[progress.sessions % problem.transfers.length];
  const step = trace?.[stepIndex];

  function selectProblem(id: ProblemId) {
    const selected = PROBLEMS.find((item) => item.id === id) ?? PROBLEMS[0];
    setProblemId(id);
    setInputText(selected.defaultInput);
    setTargetText(selected.defaultTarget ?? "");
    setPrediction("");
    setPredictionSubmitted(false);
    setTrace(null);
    setStepIndex(0);
    setHintCount(0);
    setError("");
    setTransferAnswer("");
    setTransferResult(null);
    setTransferError("");
  }

  function lockPrediction() {
    if (!prediction.trim()) {
      setError("Write one sentence about your approach before continuing.");
      return;
    }
    setError("");
    setPredictionSubmitted(true);
  }

  function startWalkthrough() {
    if (!predictionSubmitted) {
      setError("Lock in your prediction before starting the walkthrough.");
      return;
    }
    const result = buildTrace(problem, inputText, targetText);
    if (result.error || !result.steps) {
      setError(result.error ?? "Could not create this walkthrough.");
      return;
    }
    setError("");
    setTrace(result.steps);
    setStepIndex(0);
    setTransferAnswer("");
    setTransferResult(null);
    setTransferError("");
  }

  function editInput(update: () => void) {
    update();
    setPrediction("");
    setPredictionSubmitted(false);
    setTrace(null);
    setStepIndex(0);
    setHintCount(0);
    setError("");
    setTransferAnswer("");
    setTransferResult(null);
    setTransferError("");
  }

  function submitTransfer() {
    const normalized = transferAnswer.trim().toLowerCase().replace(/\s+/g, "");
    const expected = transfer.answer.toLowerCase().replace(/\s+/g, "");
    const aliases: Record<string, string[]> = {
      yes: ["yes", "true", "duplicate"],
      no: ["no", "false", "unique"],
      valid: ["valid", "true"],
      invalid: ["invalid", "false"],
      "-1": ["-1", "notfound", "notfound(-1)"],
    };
    const correct = expected.includes(",")
      ? normalized.split(",").map(Number).sort((a, b) => a - b).join(",") === expected.split(",").map(Number).sort((a, b) => a - b).join(",")
      : (aliases[expected] ?? [expected]).includes(normalized);
    if (!normalized) {
      setTransferError(problem.id === "valid-parentheses" || problem.id === "contains-duplicate" ? "Enter valid or invalid, or yes or no." : "Enter your answer before checking it.");
      return;
    }
    setTransferError("");
    setTransferResult(correct);
    const current = progress;
    const updated: LearningMemory = {
      problems: {
        ...memory.problems,
        [problemId]: {
          sessions: current.sessions + 1,
          hints: current.hints + hintCount,
          transferAttempts: current.transferAttempts + 1,
          firstTrySuccesses: current.firstTrySuccesses + Number(correct),
        },
      },
    };
    try {
      window.localStorage.setItem(MEMORY_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event(MEMORY_EVENT));
    } catch {
      setTransferError("Progress could not be saved in this browser, but your answer was checked.");
    }
  }

  const isTransferVisible = Boolean(trace && stepIndex === trace.length - 1);

  return (
    <main className="min-h-screen bg-[#0D1117] text-[#E6EDF3]">
      <header className="flex min-h-[64px] flex-wrap items-center justify-between gap-3 border-b border-[#30363D] bg-[#161B22] px-5 py-3 sm:px-8">
        <div className="flex items-center gap-3 text-[11px] text-[#8B949E]"><Link href="/" className="font-medium text-[#E6EDF3] hover:text-[#3FB950]">Code review</Link><span>&gt;</span><span className="text-[#E6EDF3]">LeetCode Coach</span></div>
        <Link href="/" className="rounded-lg border border-[#30363D] px-3 py-2 text-[10px] font-medium text-[#B1BAC4] hover:border-[#3FB950] hover:text-[#3FB950]">Back to code review</Link>
      </header>

      <div className="mx-auto max-w-[1040px] px-5 pb-16 pt-8 sm:px-8 sm:pt-10">
        <div className="mb-7"><p className="mb-2 text-[10px] font-semibold tracking-[1.6px] text-[#3FB950]">LEETCODE COACH · PRACTICE MODE</p><h1 className="text-[29px] font-semibold tracking-[-1.1px] sm:text-[35px]">Choose a problem. Learn the pattern.</h1><p className="mt-2 max-w-[700px] text-[12px] leading-relaxed text-[#8B949E]">Make a prediction, reveal hints when you need them, then try a fresh example without help.</p><Link href="/leetcode/custom" className="mt-3 inline-flex rounded-lg border border-[#3FB950] px-3 py-2 text-[10px] font-semibold text-[#3FB950] hover:bg-[#12261A]">Working on another problem? Paste it for a custom guide →</Link></div>

        <section className="rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">CHOOSE A PROBLEM
            <select value={problemId} onChange={(event) => selectProblem(event.target.value as ProblemId)} className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 text-[11px] font-normal tracking-normal text-[#E6EDF3] outline-none focus:border-[#3FB950] sm:max-w-[420px]">{PROBLEMS.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.pattern}</option>)}</select>
          </label>
          <div className="mt-5 flex flex-wrap items-start justify-between gap-3"><div><span className="rounded-full bg-[#12261A] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.6px] text-[#3FB950]">{problem.pattern}</span><h2 className="mt-3 text-[16px] font-semibold">{problem.title}</h2></div><span className="rounded-full border border-[#30363D] px-2.5 py-1 text-[9px] text-[#8B949E]">{problem.difficulty}</span></div>
          <p className="mt-3 max-w-[800px] text-[12px] leading-[1.8] text-[#B1BAC4]">{problem.statement}</p>
          <div className={`mt-5 grid gap-4 ${problem.targetLabel ? "sm:grid-cols-[1fr_180px]" : "sm:grid-cols-1"}`}>
            <label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">{problem.inputLabel}
              <input value={inputText} onChange={(event) => editInput(() => setInputText(event.target.value))} placeholder={problem.inputPlaceholder} className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 text-[12px] font-normal tracking-normal text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950]" />
            </label>
            {problem.targetLabel && <label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">{problem.targetLabel}
              <input type="number" step="1" value={targetText} onChange={(event) => editInput(() => setTargetText(event.target.value))} className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 text-[12px] font-normal tracking-normal text-[#E6EDF3] outline-none focus:border-[#3FB950]" />
            </label>}
          </div>
          {error && <p role="alert" className="mt-3 text-[10px] text-[#F0883E]">{error}</p>}
        </section>

        <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">STEP 1 · MAKE A PREDICTION</p><h2 className="mt-1 text-[14px] font-semibold">What approach would you try?</h2></div>
          <p className="mt-2 text-[11px] leading-relaxed text-[#8B949E]">Write one sentence before seeing hints or the walkthrough. Your prediction stays on this page and is not saved.</p>
          <textarea value={prediction} disabled={predictionSubmitted} onChange={(event) => setPrediction(event.target.value)} rows={3} maxLength={500} placeholder={starterHint} className="mt-3 w-full resize-y rounded-lg border border-[#30363D] bg-[#0D1117] p-3 text-[11px] leading-relaxed text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950] disabled:opacity-70" />
          {!predictionSubmitted ? <button onClick={lockPrediction} className="mt-3 rounded-lg border border-[#3FB950] px-3 py-2 text-[10px] font-semibold text-[#3FB950] hover:bg-[#12261A]">Lock in my prediction</button> : <div className="mt-3 rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[9px] font-semibold tracking-[.7px] text-[#3FB950]">CHECK YOUR APPROACH</p><p className="mt-2 text-[10px] leading-relaxed text-[#B1BAC4]">{problem.hints[0]} Your prediction is now locked for this attempt.</p></div>}
        </section>

        <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">STEP 2 · HINT LADDER</p><h2 className="mt-1 text-[14px] font-semibold">Reveal one nudge at a time</h2></div><button onClick={() => setHintCount((count) => Math.min(count + 1, problem.hints.length))} disabled={!predictionSubmitted || hintCount >= problem.hints.length} className="rounded-lg border border-[#3FB950] px-3 py-2 text-[10px] font-semibold text-[#3FB950] hover:bg-[#12261A] disabled:cursor-default disabled:border-[#30363D] disabled:text-[#8B949E]">{!predictionSubmitted ? "Predict first" : hintCount >= problem.hints.length ? "All hints revealed" : `Reveal hint ${hintCount + 1}`}</button></div>
          {hintCount === 0 ? <p className="mt-3 text-[11px] leading-relaxed text-[#8B949E]">{predictionSubmitted ? "Think through your plan before you reveal a nudge." : "Lock in your prediction to unlock hints."}</p> : <ol className="mt-4 space-y-3">{problem.hints.slice(0, hintCount).map((hint, index) => <li key={`${problem.id}-${index}`} className="flex gap-3 rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#12261A] text-[10px] font-semibold text-[#3FB950]">{index + 1}</span><p className="text-[11px] leading-relaxed text-[#B1BAC4]">{hint}</p></li>)}</ol>}
          <button onClick={startWalkthrough} disabled={!predictionSubmitted} className="mt-4 rounded-lg bg-[#3FB950] px-4 py-2.5 text-[11px] font-semibold text-[#0D1117] transition hover:bg-[#56D364] disabled:cursor-default disabled:opacity-45">Start visual walkthrough</button>
        </section>

        {trace && step && <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">VISUAL WALKTHROUGH</p><h2 className="mt-1 text-[14px] font-semibold">{step.title}</h2></div><span className="rounded-full bg-[#1C2128] px-2.5 py-1 text-[9px] text-[#8B949E]">Step {stepIndex + 1} of {trace.length}</span></div>
          <p className="mt-3 text-[11px] leading-relaxed text-[#B1BAC4]">{step.description}</p>
          <div className="mt-5 overflow-x-auto pb-2"><div className="flex min-w-max gap-2">{step.items.map((item, index) => {
            const active = step.currentIndex === index;
            const matched = step.matchIndex === index;
            return <div key={`${index}-${item}`} className={`min-w-[58px] rounded-xl border p-2 text-center ${matched ? "border-[#3FB950] bg-[#12261A]" : active ? "border-[#58A6FF] bg-[#101F30]" : "border-[#30363D] bg-[#0D1117]"}`}><span className="block text-[8px] text-[#8B949E]">index {index}</span><span className="mt-1 block font-mono text-[15px] font-semibold">{item}</span>{active && <span className="mt-1 block text-[8px] text-[#58A6FF]">current</span>}{matched && <span className="mt-1 block text-[8px] text-[#3FB950]">matched</span>}</div>;
          })}</div></div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.8px] text-[#8B949E]">CURRENT STATE</p><div className="mt-2 flex flex-wrap gap-2">{step.structure.length === 0 ? <span className="text-[10px] text-[#8B949E]">empty</span> : step.structure.map((entry) => <span key={entry} className="rounded-md bg-[#1C2128] px-2 py-1 font-mono text-[10px] text-[#B1BAC4]">{entry}</span>)}</div></div><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.8px] text-[#8B949E]">CHECK</p><p className="mt-2 font-mono text-[11px] text-[#B1BAC4]">{step.formula}</p>{step.result && <p className="mt-2 text-[10px] font-semibold text-[#3FB950]">Result: {step.result}</p>}</div></div>
          <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#30363D] pt-4"><button onClick={() => setStepIndex((current) => Math.max(0, current - 1))} disabled={stepIndex === 0} className="rounded-lg border border-[#30363D] px-3 py-2 text-[10px] text-[#B1BAC4] hover:border-[#8B949E] disabled:cursor-default disabled:opacity-40">Previous</button>{step.result && <span className="text-[10px] text-[#3FB950]">Walkthrough complete.</span>}<button onClick={() => setStepIndex((current) => Math.min(trace.length - 1, current + 1))} disabled={stepIndex === trace.length - 1} className="rounded-lg border border-[#30363D] px-3 py-2 text-[10px] text-[#B1BAC4] hover:border-[#8B949E] disabled:cursor-default disabled:opacity-40">Next</button></div>
        </section>}

        {isTransferVisible && <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">STEP 3 · TRANSFER CHECK</p><h2 className="mt-1 text-[14px] font-semibold">Try a fresh example without hints</h2></div><p className="mt-2 text-[11px] leading-relaxed text-[#B1BAC4]">{problem.inputLabel.toLowerCase()}: <span className="font-mono text-[#E6EDF3]">{transfer.input}</span>{transfer.target && <> · {problem.targetLabel?.toLowerCase()}: <span className="font-mono text-[#E6EDF3]">{transfer.target}</span></>}</p><p className="mt-2 text-[10px] text-[#8B949E]">{problem.id === "two-sum" ? "Enter the two indexes, separated by a comma." : problem.id === "binary-search" ? "Enter the index, or -1 if the target is absent." : "Answer yes/no or valid/invalid."}</p><div className="mt-4 flex flex-wrap gap-3"><input value={transferAnswer} disabled={transferResult !== null} onChange={(event) => setTransferAnswer(event.target.value)} placeholder={problem.id === "two-sum" ? "e.g. 0, 2" : problem.id === "binary-search" ? "e.g. 3" : "yes / no"} aria-label="Transfer challenge answer" className="w-full max-w-[220px] rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 font-mono text-[11px] text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950] disabled:opacity-70" /><button onClick={submitTransfer} disabled={transferResult !== null} className="rounded-lg bg-[#3FB950] px-4 py-2.5 text-[10px] font-semibold text-[#0D1117] hover:bg-[#56D364] disabled:cursor-default disabled:opacity-50">Check my answer</button></div>{transferError && <p role="alert" className="mt-3 text-[10px] text-[#F0883E]">{transferError}</p>}{transferResult !== null && <p className={`mt-4 rounded-xl border p-3 text-[11px] leading-relaxed ${transferResult ? "border-[#245B32] bg-[#12261A] text-[#3FB950]" : "border-[#4B3A13] bg-[#2B2516] text-[#E3B341]"}`}>{transferResult ? "Correct on your first try. You applied the pattern to a new example." : `Not quite. ${transfer.explanation}`}</p>}</section>}

        <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">LEARNING MEMORY</p><h2 className="mt-1 text-[14px] font-semibold">Your {problem.title} practice</h2></div><span className="rounded-full bg-[#1C2128] px-2.5 py-1 text-[9px] text-[#8B949E]">This browser only</span></div>{progress.transferAttempts === 0 ? <p className="mt-3 text-[10px] leading-relaxed text-[#8B949E]">Finish a walkthrough and transfer check to start this problem’s progress record. Predictions and code are not saved.</p> : <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.7px] text-[#8B949E]">PRACTICE SESSIONS</p><p className="mt-1 text-[18px] font-semibold">{progress.sessions}</p></div><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.7px] text-[#8B949E]">TRANSFER · FIRST TRY</p><p className="mt-1 text-[18px] font-semibold">{progress.firstTrySuccesses}/{progress.transferAttempts}</p></div><div className="rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><p className="text-[8px] font-semibold tracking-[.7px] text-[#8B949E]">HINTS REVEALED</p><p className="mt-1 text-[18px] font-semibold">{progress.hints}</p></div></div>}<p className="mt-3 text-[9px] leading-relaxed text-[#8B949E]">This practice record is not proof of learning. It stays in local storage on this device; no account or server receives it.</p></section>

        <footer className="mt-8 text-center text-[9px] leading-relaxed text-[#8B949E]">Walkthroughs and transfer checks run in your browser. No solution code is provided.</footer>
      </div>
    </main>
  );
}
