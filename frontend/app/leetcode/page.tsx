"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type TraceStep = {
  title: string;
  description: string;
  currentIndex: number | null;
  complement: number | null;
  seen: Array<[number, number]>;
  matchIndex: number | null;
  pair: [number, number] | null;
};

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
  const step = trace?.[stepIndex];

  const pairLabel = useMemo(() => {
    if (!step?.pair) return null;
    return `[${step.pair[0]}, ${step.pair[1]}]`;
  }, [step]);

  function startWalkthrough() {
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
    setHintCount(0);
  }

  function revealHint() {
    setHintCount((current) => Math.min(current + 1, hints.length));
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
              <input value={numbersText} onChange={(event) => { setNumbersText(event.target.value); setTrace(null); }} placeholder="2, 7, 11, 15" className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 text-[12px] font-normal tracking-normal text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950]" />
            </label>
            <label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">TARGET
              <input type="number" step="1" value={targetText} onChange={(event) => { setTargetText(event.target.value); setTrace(null); }} className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2.5 text-[12px] font-normal tracking-normal text-[#E6EDF3] outline-none focus:border-[#3FB950]" />
            </label>
          </div>
          {error && <p role="alert" className="mt-3 text-[10px] text-[#F0883E]">{error}</p>}
          <button onClick={startWalkthrough} className="mt-4 rounded-lg bg-[#3FB950] px-4 py-2.5 text-[11px] font-semibold text-[#0D1117] transition hover:bg-[#56D364]">Start visual walkthrough</button>
        </section>

        <section className="mt-5 rounded-2xl border border-[#30363D] bg-[#161B22] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">HINT LADDER</p><h2 className="mt-1 text-[14px] font-semibold">Try a nudge before revealing more</h2></div>
            <button onClick={revealHint} disabled={hintCount >= hints.length} className="rounded-lg border border-[#3FB950] px-3 py-2 text-[10px] font-semibold text-[#3FB950] hover:bg-[#12261A] disabled:cursor-default disabled:border-[#30363D] disabled:text-[#8B949E]">{hintCount >= hints.length ? "All hints revealed" : `Reveal hint ${hintCount + 1}`}</button>
          </div>
          {hintCount === 0 ? <p className="mt-3 text-[11px] leading-relaxed text-[#8B949E]">Start with the question: if the current number is x, what value do you need to reach the target?</p> : <ol className="mt-4 space-y-3">{hints.slice(0, hintCount).map((hint, index) => <li key={hint} className="flex gap-3 rounded-xl border border-[#30363D] bg-[#0D1117] p-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#12261A] text-[10px] font-semibold text-[#3FB950]">{index + 1}</span><p className="text-[11px] leading-relaxed text-[#B1BAC4]">{hint}</p></li>)}</ol>}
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

        <footer className="mt-8 text-center text-[9px] leading-relaxed text-[#8B949E]">This starter coach uses a local, deterministic walkthrough. It doesn’t send your input to Gemini.</footer>
      </div>
    </main>
  );
}
