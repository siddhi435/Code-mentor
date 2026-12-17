"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Finding = { location: string; category: "Bug risk" | "Logic" | "Readability" | "Testing" | "Design"; title: string; explanation: string; guiding_question: string; hint: string };
type Review = { id: string; task: string; language: string; code: string; overview: string; strengths: string[]; findings: Finding[]; next_step: string; asked_at: string; demo: boolean };
type ApiStatus = "checking" | "online" | "offline";
type GeminiRequestStatus = "not-tested" | "working" | "failed";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const sampleCode = `def average(numbers):
    total = 0
    for number in numbers:
        total += number
    return total / len(numbers)`;

function Sparkle() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z"/></svg>;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function Home() {
  const [code, setCode] = useState("");
  const [task, setTask] = useState("");
  const [language, setLanguage] = useState("Auto-detect");
  const [review, setReview] = useState<Review | null>(null);
  const [history, setHistory] = useState<Review[]>([]);
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [geminiRequestStatus, setGeminiRequestStatus] = useState<GeminiRequestStatus>("not-tested");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>({});

  useEffect(() => {
    let mounted = true;
    const checkHealth = async () => {
      try {
        const response = await fetch(`${API}/api/health`, { cache: "no-store" });
        if (!response.ok) throw new Error("Health check failed");
        const data = await response.json();
        if (mounted) {
          setApiStatus("online");
          setGeminiConfigured(Boolean(data?.gemini_configured));
        }
      } catch {
        if (mounted) setApiStatus("offline");
      }
    };
    void checkHealth();
    const healthTimer = window.setInterval(checkHealth, 15000);
    fetch(`${API}/api/reviews`).then((response) => response.ok ? response.json() : []).then((data) => { if (Array.isArray(data)) setHistory(data); }).catch(() => undefined);
    return () => {
      mounted = false;
      window.clearInterval(healthTimer);
    };
  }, []);

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code.trim()) return;
    setLoading(true); setError(""); setReview(null); setRevealedHints({});
    try {
      const response = await fetch(`${API}/api/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim(), task: task.trim(), language }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.detail ?? "The review service is unavailable. Check that the API is running.");
      }
      const result: Review = await response.json();
      setReview(result);
      setGeminiRequestStatus(result.demo ? "not-tested" : "working");
      setHistory((current) => [result, ...current.filter((item) => item.id !== result.id)]);
    } catch (reason) {
      setGeminiRequestStatus("failed");
      setError(reason instanceof Error ? reason.message : "Could not review this code. Please try again.");
    } finally { setLoading(false); }
  }

  function startNewReview() {
    setCode(""); setTask(""); setReview(null); setError(""); setRevealedHints({});
  }

  const serviceStatus = apiStatus === "checking"
    ? "Checking API..."
    : apiStatus === "offline"
      ? "API offline"
      : !geminiConfigured
        ? "Sample mode"
        : geminiRequestStatus === "working"
          ? "Gemini responded"
          : geminiRequestStatus === "failed"
            ? "Gemini request failed"
            : "Gemini key detected";
  const serviceColor = apiStatus === "offline" || geminiRequestStatus === "failed"
    ? "bg-[#F85149]"
    : apiStatus === "online" && geminiConfigured
      ? "bg-[#3FB950]"
      : "bg-[#E3B341]";

  function openReview(item: Review) {
    setCode(item.code); setTask(item.task); setLanguage(item.language); setReview(item); setError(""); setRevealedHints({});
  }

  return <main className="min-h-screen bg-[#0D1117] text-[#E6EDF3]">
    <aside className="fixed inset-y-0 left-0 z-10 hidden w-[260px] flex-col border-r border-[#30363D] bg-[#161B22] px-5 py-6 lg:flex">
      <a href="#" className="mb-9 flex items-center gap-3 px-1"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#3FB950] text-[#0D1117]"><Sparkle/></span><span className="text-[15px] font-semibold tracking-[-.4px]">code<span className="text-[#3FB950]">mentor</span></span></a>
      <button onClick={startNewReview} className="flex items-center justify-center gap-2 rounded-lg bg-[#3FB950] px-3 py-2.5 text-[12px] font-semibold text-[#0D1117] transition hover:bg-[#56D364]"><span className="text-[16px] leading-none">+</span> New review</button>
      <Link href="/leetcode" className="mt-2 flex items-center justify-center rounded-lg border border-[#30363D] px-3 py-2.5 text-[11px] font-medium text-[#B1BAC4] transition hover:border-[#3FB950] hover:text-[#3FB950]">LeetCode Coach <span className="ml-2 rounded bg-[#12261A] px-1.5 py-0.5 text-[8px] text-[#3FB950]">NEW</span></Link>
      <div className="mt-8 flex items-center justify-between px-1"><p className="text-[10px] font-semibold tracking-[1.3px] text-[#8B949E]">RECENT REVIEWS</p><span className="text-[10px] text-[#8B949E]">{history.length}</span></div>
      <nav className="mt-3 space-y-1 overflow-y-auto">{history.map((item) => <button key={item.id} onClick={() => openReview(item)} className={`w-full rounded-lg px-3 py-2.5 text-left transition ${review?.id === item.id ? "bg-[#12261A] text-[#3FB950]" : "text-[#8B949E] hover:bg-[#1C2128]"}`}><span className="block truncate text-[11px] font-medium">{item.task || `${item.language} code review`}</span><span className="mt-1 block text-[9px] text-[#8B949E]">{formatDate(item.asked_at)}{item.demo ? " - demo" : ""}</span></button>)}</nav>
      <div className="mt-auto rounded-xl border border-[#30363D] bg-[#161B22] p-3.5"><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${serviceColor}`}/><span className="text-[10px] font-medium text-[#B1BAC4]">{serviceStatus}</span></div><p className="mt-2 text-[9px] leading-relaxed text-[#8B949E]">Status refreshes every 15 seconds. Gemini is verified when a review runs.</p></div>
    </aside>

    <section className="min-h-screen lg:ml-[260px]">
      <header className="flex h-[64px] items-center justify-between border-b border-[#30363D] bg-[#161B22] px-5 sm:px-8"><div className="flex items-center gap-2 text-[11px] text-[#8B949E]"><span>Workspace</span><span>&gt;</span><span className="font-medium text-[#E6EDF3]">Code review</span></div><div className="flex items-center gap-3"><Link href="/leetcode" className="text-[10px] font-medium text-[#3FB950] hover:text-[#56D364]">LeetCode Coach</Link><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${serviceColor}`}/><span className="text-[10px] text-[#8B949E]">{serviceStatus}</span></div></div></header>

      <div className="mx-auto max-w-[1040px] px-5 pb-16 pt-8 sm:px-8 sm:pt-10">
        <div className="mb-7"><p className="mb-2 text-[10px] font-semibold tracking-[1.6px] text-[#3FB950]">CODE-REVIEW MENTOR</p><h1 className="text-[29px] font-semibold tracking-[-1.1px] sm:text-[35px]">Learn to spot it yourself.</h1><p className="mt-2 max-w-[650px] text-[12px] leading-relaxed text-[#8B949E]">Get thoughtful code review, questions, and small hints. The mentor won&apos;t write your corrected solution for you.</p></div>

        <form onSubmit={submitReview} className="overflow-hidden rounded-2xl border border-[#30363D] bg-[#161B22] shadow-[0_10px_35px_rgba(32,74,50,.05)]"><div className="grid gap-4 border-b border-[#30363D] p-4 sm:grid-cols-[1fr_210px] sm:p-5"><label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">WHAT ARE YOU TRYING TO DO?<input maxLength={2000} value={task} onChange={(event) => setTask(event.target.value)} placeholder="Describe the assignment or intended behavior (optional)" className="mt-1.5 w-full rounded-lg border border-[#30363D] px-3 py-2.5 text-[11px] font-normal tracking-normal text-[#E6EDF3] outline-none placeholder:text-[#8B949E] focus:border-[#3FB950]"/></label><label className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">LANGUAGE<select value={language} onChange={(event) => setLanguage(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#161B22] px-3 py-2.5 text-[11px] font-normal tracking-normal text-[#E6EDF3] outline-none focus:border-[#3FB950]"><option>Auto-detect</option><option>Python</option><option>JavaScript</option><option>TypeScript</option><option>Java</option><option>C++</option><option>C#</option><option>Go</option><option>Other</option></select></label></div><div className="p-4 sm:p-5"><div className="mb-2 flex items-center justify-between"><label htmlFor="code" className="text-[10px] font-semibold tracking-[.5px] text-[#8B949E]">PASTE YOUR CODE</label><button type="button" onClick={() => setCode(sampleCode)} className="text-[10px] font-medium text-[#3FB950] hover:text-[#56D364]">Load sample</button></div><textarea id="code" required maxLength={20000} rows={13} value={code} onChange={(event) => setCode(event.target.value)} spellCheck={false} placeholder="Paste the code you want feedback on..." className="w-full resize-y rounded-xl border border-[#30363D] bg-[#0D1117] p-4 font-mono text-[11px] leading-[1.75] text-[#E6EDF3] outline-none placeholder:font-sans placeholder:text-[#8B949E] focus:border-[#3FB950]"/><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="max-w-[520px] text-[9px] leading-relaxed text-[#8B949E]">Your code is sent to Gemini for review. Remove API keys, passwords, and other secrets first.</p><button disabled={loading || !code.trim()} className="flex items-center gap-2 rounded-lg bg-[#3FB950] px-4 py-2.5 text-[11px] font-semibold text-[#0D1117] transition hover:bg-[#56D364] disabled:cursor-not-allowed disabled:opacity-50"><Sparkle/>{loading ? "Reviewing..." : "Review my code"}</button></div></div></form>

        {error && <div role="alert" className="mt-5 rounded-xl border border-[#5A2323] bg-[#2D1715] px-4 py-3 text-[11px] leading-relaxed text-[#F0883E]">{error}</div>}

        {loading && <div className="mt-6 rounded-2xl border border-[#30363D] bg-[#161B22] p-6"><div className="flex items-center gap-3"><span className="grid h-9 w-9 animate-pulse place-items-center rounded-xl bg-[#12261A] text-[#3FB950]"><Sparkle/></span><div><p className="text-[12px] font-semibold">Reading your code</p><p className="mt-1 text-[10px] text-[#8B949E]">Looking for useful observations and questions...</p></div></div><div className="mt-5 space-y-2"><div className="h-2 w-full animate-pulse rounded bg-[#30363D]"/><div className="h-2 w-5/6 animate-pulse rounded bg-[#30363D]"/></div></div>}

        {review && !loading && <article className="mt-6 overflow-hidden rounded-2xl border border-[#30363D] bg-[#161B22] shadow-[0_10px_35px_rgba(0,0,0,.22)]"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#30363D] bg-[#161B22] px-5 py-4 sm:px-6"><div><p className="mb-1 text-[9px] font-semibold tracking-[1.2px] text-[#8B949E]">MENTOR REVIEW - {review.language.toUpperCase()}</p><h2 className="text-[13px] font-semibold text-[#E6EDF3]">{review.task || "Review feedback"}</h2></div><span className={`rounded-full px-2 py-1 text-[9px] font-medium ${review.demo ? "bg-[#2B2516] text-[#E3B341]" : "bg-[#12261A] text-[#3FB950]"}`}>{review.demo ? "Demo review" : "Guided review"}</span></div><div className="p-5 sm:p-6"><p className="text-[12px] leading-[1.8] text-[#B1BAC4]">{review.overview}</p>{review.strengths.length > 0 && <section className="mt-5 rounded-xl bg-[#12261A] p-4"><h3 className="mb-2 text-[10px] font-semibold tracking-[.8px] text-[#3FB950]">WHAT&apos;S WORKING</h3><ul className="space-y-1.5">{review.strengths.map((strength, index) => <li key={`${index}-${strength}`} className="flex gap-2 text-[10px] leading-relaxed text-[#B1BAC4]"><span className="text-[#3FB950]">OK</span>{strength}</li>)}</ul></section>}<div className="mt-5 space-y-3">{review.findings.map((finding, index) => <section key={`${finding.title}-${index}`} className="rounded-xl border border-[#30363D] p-4"><div className="mb-2 flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#1C2128] px-2 py-1 text-[8px] font-semibold uppercase tracking-[.5px] text-[#8B949E]">{finding.category}</span><span className="text-[9px] text-[#58A6FF]">{finding.location}</span></div><h3 className="text-[12px] font-semibold text-[#E6EDF3]">{finding.title}</h3><p className="mt-2 text-[10px] leading-[1.75] text-[#8B949E]">{finding.explanation}</p><div className="mt-3 rounded-lg border-l-2 border-[#3FB950] bg-[#1C2128] px-3 py-2.5"><p className="text-[9px] font-semibold tracking-[.5px] text-[#3FB950]">THINK ABOUT IT</p><p className="mt-1 text-[10px] leading-relaxed text-[#B1BAC4]">{finding.guiding_question}</p></div><button onClick={() => setRevealedHints((current) => ({ ...current, [index]: !current[index] }))} className="mt-3 text-[9px] font-semibold text-[#3FB950] hover:text-[#56D364]">{revealedHints[index] ? "Hide hint" : "Reveal a small hint"}</button>{revealedHints[index] && <p className="mt-2 rounded-lg bg-[#2B2516] px-3 py-2.5 text-[10px] leading-relaxed text-[#E3B341]">{finding.hint}</p>}</section>)}</div><div className="mt-5 rounded-xl border border-[#4B3A13] bg-[#2B2516] px-4 py-3"><p className="text-[10px] leading-[1.7] text-[#E3B341]"><span className="font-semibold">Your next step: </span>{review.next_step}</p></div></div><div className="flex items-center justify-between border-t border-[#30363D] px-5 py-3 sm:px-6"><span className="text-[9px] text-[#8B949E]">Hints guide your thinking; you write the fix.</span><button onClick={startNewReview} className="text-[10px] font-semibold text-[#3FB950] hover:text-[#56D364]">Review another snippet +</button></div></article>}

        {!review && !loading && history.length === 0 && <div className="mt-8 grid gap-3 sm:grid-cols-3">{[{ number: "01", title: "Share the goal", text: "Tell the mentor what your code should do." }, { number: "02", title: "Get focused feedback", text: "See strengths and a few high-value issues." }, { number: "03", title: "Work it out", text: "Use questions and hints to find your own fix." }].map((step) => <div key={step.number} className="rounded-xl border border-[#30363D] bg-[#161B22] p-4"><p className="text-[9px] font-semibold tracking-[1px] text-[#8B949E]">{step.number}</p><h3 className="mt-2 text-[11px] font-semibold">{step.title}</h3><p className="mt-1.5 text-[10px] leading-relaxed text-[#8B949E]">{step.text}</p></div>)}</div>}

        <footer className="mt-8 text-center text-[9px] leading-relaxed text-[#8B949E]">The mentor gives learning guidance, not a finished solution. Remove secrets before submitting code.</footer>
      </div>
    </section>
  </main>;
}
