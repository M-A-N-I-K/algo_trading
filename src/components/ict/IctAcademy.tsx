"use client";

// The Concepts tab: a course through the ICT concepts in learning order, each
// drawn step by step on candles, ending with complete entry models and the
// exit models that manage them.

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, RotateCcw, SkipForward } from "lucide-react";
import { Button, Callout, Field, Panel, Segmented, Tag as KitTag, TextInput, tableClass, tdClass, thClass } from "@/components/kit";
import { useWidth } from "@/components/viz/shared";
import { getGuide } from "@/guides";
import { cn } from "@/lib/utils";
import { StepChart } from "./chart";
import { CONCEPT_LESSONS } from "./concepts";
import { DAY_TRADE, KILLZONES, fromNewYork, rMultiple } from "./data";
import { MODEL_LESSONS } from "./models";
import type { Lesson, ModelCard, Quiz, Stage } from "./types";

const LESSONS: Lesson[] = [...CONCEPT_LESSONS, ...MODEL_LESSONS];
const STAGES: Stage[] = ["Foundations", "Zones", "Context", "Entry models", "Exit models"];
const DONE_KEY = "ict-concepts-done";

const round2 = (n: number) => Math.round(n * 100) / 100;
const signedR = (r: number) => `${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(2)}R`;
const usd = (n: number) => `${n < 0 ? "−" : n > 0 ? "+" : ""}$${Math.abs(n).toFixed(2)}`;

function useDone() {
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    try {
      setDone(JSON.parse(localStorage.getItem(DONE_KEY) ?? "[]"));
    } catch {
      /* ignore a corrupt value */
    }
  }, []);
  const mark = (id: string) =>
    setDone((d) => {
      if (d.includes(id)) return d;
      const next = [...d, id];
      localStorage.setItem(DONE_KEY, JSON.stringify(next));
      return next;
    });
  const reset = () => {
    localStorage.removeItem(DONE_KEY);
    setDone([]);
  };
  return { done, mark, reset };
}

export default function IctAcademy() {
  const [current, setCurrent] = useState(0);
  const [exampleIdx, setExampleIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>();
  const { done, mark, reset } = useDone();

  const lesson = LESSONS[current];
  const example = lesson.examples[Math.min(exampleIdx, lesson.examples.length - 1)];
  const lastStep = example.steps.length - 1;

  function goLesson(i: number) {
    setCurrent(Math.max(0, Math.min(LESSONS.length - 1, i)));
    setExampleIdx(0);
    setStep(0);
  }
  function goExample(i: number) {
    setExampleIdx(i);
    setStep(0);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowRight") setStep((s) => Math.min(lastStep, s + 1));
      if (e.key === "ArrowLeft") setStep((s) => Math.max(0, s - 1));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lastStep]);

  const stepCaption = example.steps[step].caption;

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="ICT Concepts"
        note="Learn each concept in order, step by step on the chart, then put them together into entry models and exit models. Use ← → to step through a chart."
        aside={
          <div className="flex items-center gap-3 text-xs text-fog">
            <span>
              <span className="font-mono text-paper">{done.length}</span> / {LESSONS.length} lessons learned
            </span>
            {done.length > 0 && (
              <button type="button" onClick={reset} className="text-mist underline-offset-2 hover:text-paper hover:underline">
                Reset
              </button>
            )}
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[210px_minmax(0,1fr)] 2xl:grid-cols-[210px_minmax(0,1fr)_330px]">
          <nav className="flex gap-3 overflow-x-auto lg:row-span-2 lg:flex-col lg:overflow-visible 2xl:row-span-1" aria-label="Lessons">
            {STAGES.map((stage, si) => (
              <div key={stage} className="flex shrink-0 flex-col gap-1.5">
                <p className="px-1 font-mono text-[10.5px] uppercase tracking-wider text-mist">
                  {si + 1} · {stage}
                </p>
                <div className="flex gap-1.5 lg:flex-col">
                  {LESSONS.map((l, i) =>
                    l.stage !== stage ? null : (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => goLesson(i)}
                        aria-current={i === current ? "step" : undefined}
                        className={cn(
                          "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-left text-[13px] transition-colors lg:whitespace-normal",
                          i === current ? "border-signal bg-deck-2 text-paper" : "border-rule bg-deck text-fog hover:border-signal/60 hover:text-paper",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[9px]",
                            done.includes(l.id) ? "border-gain bg-gain/20 text-gain-ink" : "border-rule text-mist",
                          )}
                          aria-label={done.includes(l.id) ? "learned" : undefined}
                        >
                          {done.includes(l.id) ? <Check size={10} /> : null}
                        </span>
                        {l.name}
                      </button>
                    ),
                  )}
                </div>
              </div>
            ))}
          </nav>

          <div className="flex min-w-0 flex-col gap-3">
            {lesson.examples.length > 1 && (
              <Segmented
                label="Example"
                size="sm"
                value={String(exampleIdx)}
                onChange={(v) => goExample(Number(v))}
                options={lesson.examples.map((e, i) => ({ value: String(i), label: e.title }))}
              />
            )}
            <div ref={ref} className="relative overflow-hidden rounded-[10px] border border-rule bg-ink">
              <StepChart example={example} step={step} width={width} label={`${lesson.name}: ${example.title}, step ${step + 1}: ${stepCaption}`} />
            </div>

            <div className="flex flex-col gap-2 rounded-[10px] border border-rule bg-deck-2/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wide text-signal">
                  Step {step + 1} of {lastStep + 1}
                </span>
                <div className="flex gap-1">
                  {example.steps.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={`Step ${i + 1}`}
                      onClick={() => setStep(i)}
                      className={cn("h-1.5 w-5 rounded-full", i <= step ? "bg-signal" : "bg-rule")}
                    />
                  ))}
                </div>
              </div>
              <p className="min-h-[3.2em] text-[14px] leading-relaxed text-paper" aria-live="polite">
                {stepCaption}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
                    <ChevronLeft size={14} /> Back
                  </Button>
                  {step < lastStep ? (
                    <Button variant="primary" size="sm" onClick={() => setStep((s) => s + 1)}>
                      Next step <ChevronRight size={14} />
                    </Button>
                  ) : (
                    <Button variant="secondary" size="sm" onClick={() => setStep(0)}>
                      <RotateCcw size={13} /> Replay
                    </Button>
                  )}
                  {step < lastStep && (
                    <Button variant="ghost" size="sm" onClick={() => setStep(lastStep)}>
                      <SkipForward size={13} /> Show all
                    </Button>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => goLesson(current - 1)} disabled={current === 0}>
                    <ChevronLeft size={14} /> Prev lesson
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => goLesson(current + 1)} disabled={current === LESSONS.length - 1}>
                    Next lesson <ChevronRight size={14} />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <aside className="grid content-start gap-3 rounded-[10px] border border-rule bg-deck-2/40 p-4 lg:col-start-2 md:grid-cols-2 2xl:col-start-3 2xl:row-start-1 2xl:grid-cols-1">
            <span className="font-mono text-[11px] uppercase tracking-wide text-signal md:col-span-full 2xl:col-span-1">
              {lesson.stage} · Lesson {current + 1} of {LESSONS.length}
            </span>
            <div className="md:col-span-full 2xl:col-span-1">
              <h3 className="font-display text-lg font-semibold tracking-[-0.01em] text-paper">{lesson.name}</h3>
              <p className="font-mono text-xs text-mist">{lesson.tag}</p>
            </div>
            <ul className="flex flex-col gap-2 text-[13.5px] leading-relaxed text-fog marker:text-signal">
              {lesson.bullets.map((b, i) => (
                <li key={i} className="ml-4 list-disc pl-0.5">
                  {b}
                </li>
              ))}
            </ul>
            <Callout tone="good" title="How to spot it">
              <ul className="flex flex-col gap-1.5">
                {lesson.howToSpot.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </Callout>
            <Callout tone="warning" title="Common mistake">
              {lesson.mistake}
            </Callout>
            <Callout tone="info" title="Why it matters">
              {lesson.why}
            </Callout>
            {lesson.quiz && <QuizCard key={lesson.id} quiz={lesson.quiz} onCorrect={() => mark(lesson.id)} learned={done.includes(lesson.id)} />}
          </aside>
        </div>
      </Panel>

      {lesson.extra === "killzones" && <KillzoneTable />}
      {lesson.model && <ModelPanel key={lesson.id} name={lesson.name} model={lesson.model} />}
      {lesson.extra === "exits" && <ExitComparison />}
    </div>
  );
}

function QuizCard({ quiz, onCorrect, learned }: { quiz: Quiz; onCorrect: () => void; learned: boolean }) {
  const [picked, setPicked] = useState<number | null>(null);
  const right = picked === quiz.answer;
  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-rule bg-deck p-3">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wide text-signal">Check yourself</span>
        {learned && <KitTag tone="gain">Learned</KitTag>}
      </div>
      <p className="text-[13.5px] leading-relaxed text-paper">{quiz.q}</p>
      <div className="flex flex-col gap-1.5">
        {quiz.options.map((o, i) => {
          const state = picked === null ? "idle" : i === quiz.answer ? "right" : i === picked ? "wrong" : "idle";
          return (
            <button
              key={i}
              type="button"
              disabled={picked !== null && right}
              onClick={() => {
                setPicked(i);
                if (i === quiz.answer) onCorrect();
              }}
              className={cn(
                "rounded-md border px-2.5 py-1.5 text-left text-[13px] transition-colors",
                state === "right" && picked !== null && right && "border-gain bg-gain/10 text-paper",
                state === "wrong" && "border-loss bg-loss/10 text-paper",
                (state === "idle" || (state === "right" && !right)) && "border-rule text-fog hover:border-signal/60 hover:text-paper",
              )}
            >
              {o}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <p className={cn("text-[13px] leading-relaxed", right ? "text-gain-ink" : "text-loss-ink")}>
          {right ? "Correct. " : "Not quite, try again. "}
          {right && <span className="text-fog">{quiz.explain}</span>}
        </p>
      )}
    </div>
  );
}

function KillzoneTable() {
  const [summer, setSummer] = useState(false);
  return (
    <Panel
      title="Killzone clock"
      note="ICT quotes New York time. Your MT5 server runs New York + 7h (+6h for the few weeks in March and Oct/Nov when the US and Europe change clocks on different dates). India has no daylight saving, so IST shifts by an hour between US winter and summer."
      aside={
        <Segmented
          label="Season"
          size="sm"
          value={summer ? "summer" : "winter"}
          onChange={(v) => setSummer(v === "summer")}
          options={[
            { value: "winter", label: "US winter (EST)" },
            { value: "summer", label: "US summer (EDT)" },
          ]}
        />
      }
    >
      <div className="overflow-x-auto">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Killzone</th>
              <th className={thClass}>New York</th>
              <th className={thClass}>MT5 server</th>
              <th className={thClass}>India (IST)</th>
              <th className={thClass}>What usually happens</th>
            </tr>
          </thead>
          <tbody>
            {KILLZONES.map((k) => {
              const a = fromNewYork(k.ny[0], summer);
              const b = fromNewYork(k.ny[1], summer);
              return (
                <tr key={k.name}>
                  <td className={cn(tdClass, "whitespace-nowrap font-medium")}>{k.name}</td>
                  <td className={cn(tdClass, "whitespace-nowrap font-mono text-[13px]")}>{a.ny}–{b.ny}</td>
                  <td className={cn(tdClass, "whitespace-nowrap font-mono text-[13px]")}>{a.server}–{b.server}</td>
                  <td className={cn(tdClass, "whitespace-nowrap font-mono text-[13px]")}>{a.ist}–{b.ist}</td>
                  <td className={cn(tdClass, "text-fog")}>{k.use}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function ModelPanel({ name, model }: { name: string; model: ModelCard }) {
  const [account, setAccount] = useState("10000");
  const [riskPct, setRiskPct] = useState("0.5");
  const t = model.trade;
  const riskUsd = (Number(account) || 0) * ((Number(riskPct) || 0) / 100);
  const dist = Math.abs(t.entry - t.stop);
  const units = dist > 0 ? riskUsd / dist : 0;
  const rows = t.exits.map((x) => {
    const r = rMultiple(t.entry, t.stop, x.price);
    return { ...x, r, usd: r * riskUsd * x.share };
  });
  const totalR = rows.reduce((s, x) => s + x.r * x.share, 0);

  return (
    <Panel title={`Model ${name}: the rules`} note={model.idea}>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-[120px_minmax(0,1fr)]">
          {model.rules.map((r) => (
            <div key={r.label} className="contents">
              <dt className="font-mono text-[11px] uppercase tracking-wide text-signal sm:pt-0.5">{r.label}</dt>
              <dd className="text-[13.5px] leading-relaxed text-paper">{r.text}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-[10px] border border-rule bg-deck-2/40 p-4">
            <p className="font-mono text-[11px] uppercase tracking-wide text-signal">Worked example: the chart's trade</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Account ($)">
                <TextInput inputMode="decimal" value={account} onChange={(e) => setAccount(e.target.value)} />
              </Field>
              <Field label="Risk per trade (%)">
                <TextInput inputMode="decimal" value={riskPct} onChange={(e) => setRiskPct(e.target.value)} />
              </Field>
            </div>
            <p className="text-[13px] leading-relaxed text-fog">
              {t.direction === "long" ? "Buy" : "Sell"} at <span className="font-mono text-paper">{t.entry}</span>, stop{" "}
              <span className="font-mono text-paper">{t.stop}</span>: <span className="font-mono text-paper">{round2(dist)}</span> points of risk. Risking{" "}
              <span className="font-mono text-paper">${riskUsd.toFixed(2)}</span> means a size of{" "}
              <span className="font-mono text-paper">{round2(units)}</span> units ($ risk ÷ stop distance). If the stop is hit you lose exactly{" "}
              <span className="font-mono text-paper">${riskUsd.toFixed(2)}</span> (1R), before costs.
            </p>
            <table className={tableClass}>
              <thead>
                <tr>
                  <th className={thClass}>Exit</th>
                  <th className={thClass}>Price</th>
                  <th className={thClass}>Share</th>
                  <th className={thClass}>R</th>
                  <th className={thClass}>P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.label}>
                    <td className={cn(tdClass, "text-[13px]")}>{x.label}</td>
                    <td className={cn(tdClass, "font-mono text-[13px]")}>{x.price}</td>
                    <td className={cn(tdClass, "font-mono text-[13px]")}>{Math.round(x.share * 100)}%</td>
                    <td className={cn(tdClass, "font-mono text-[13px] text-gain-ink")}>{signedR(x.r)}</td>
                    <td className={cn(tdClass, "font-mono text-[13px] text-gain-ink")}>{usd(x.usd)}</td>
                  </tr>
                ))}
                <tr>
                  <td className={cn(tdClass, "font-medium")}>Whole trade</td>
                  <td className={tdClass} />
                  <td className={tdClass} />
                  <td className={cn(tdClass, "font-mono text-[13px] font-semibold text-gain-ink")}>{signedR(totalR)}</td>
                  <td className={cn(tdClass, "font-mono text-[13px] font-semibold text-gain-ink")}>{usd(totalR * riskUsd)}</td>
                </tr>
              </tbody>
            </table>
            <p className="text-xs text-mist">One winning example, chosen to teach. It says nothing about how often the model wins: see the backtests below.</p>
          </div>

          <div className="flex flex-col gap-2 rounded-[10px] border border-rule bg-deck p-4">
            <p className="font-mono text-[11px] uppercase tracking-wide text-signal">Pre-trade checklist</p>
            <ul className="flex flex-col gap-1.5 text-[13.5px] leading-relaxed text-paper">
              {model.checklist.map((c) => (
                <li key={c} className="flex gap-2">
                  <span className="mt-[3px] h-3.5 w-3.5 shrink-0 rounded-[3px] border border-mist" aria-hidden="true" />
                  {c}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <TestedTable tested={model.tested} />
      <CodedVersions coded={model.coded} />
    </Panel>
  );
}

function TestedTable({ tested }: { tested: ModelCard["tested"] }) {
  const total = tested.rows.reduce((t, r) => t + r.totalR, 0);
  const trades = tested.rows.reduce((t, r) => t + r.trades, 0);
  return (
    <div className="mt-5 flex flex-col gap-3">
      <p className="text-[13.5px] text-fog">
        <span className="font-medium text-paper">This model, backtested.</span> The rules above coded exactly (src/strategies/ictModels.ts) and run on your broker&apos;s MT5 15m bars,
        Sep 2023 – Nov 2026 (BTC and ETH from Apr 2024), with resting limit orders and FundingPips costs. Results in R, after costs.
      </p>
      <div className="overflow-x-auto">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Market</th>
              <th className={thClass}>Trades</th>
              <th className={thClass}>Win</th>
              <th className={thClass}>Profit factor</th>
              <th className={thClass}>Total</th>
            </tr>
          </thead>
          <tbody>
            {tested.rows.map((r) => (
              <tr key={r.market}>
                <td className={cn(tdClass, "py-1.5 text-[13px]")}>{r.market}</td>
                <td className={cn(tdClass, "py-1.5 font-mono text-[13px]")}>{r.trades}</td>
                <td className={cn(tdClass, "py-1.5 font-mono text-[13px]")}>{r.winPct}%</td>
                <td className={cn(tdClass, "py-1.5 font-mono text-[13px]")}>{r.pf.toFixed(2)}</td>
                <td className={cn(tdClass, "py-1.5 font-mono text-[13px]", r.totalR >= 0 ? "text-gain-ink" : "text-loss-ink")}>{signedR(r.totalR).replace(/(\.\d)\d/, "$1")}</td>
              </tr>
            ))}
            <tr>
              <td className={cn(tdClass, "font-medium")}>All markets</td>
              <td className={cn(tdClass, "font-mono text-[13px]")}>{trades.toLocaleString()}</td>
              <td className={tdClass} />
              <td className={tdClass} />
              <td className={cn(tdClass, "font-mono text-[13px] font-semibold", total >= 0 ? "text-gain-ink" : "text-loss-ink")}>{signedR(total).replace(/(\.\d)\d/, "$1")}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <Callout tone={total >= 0 ? "info" : "warning"} title="Verdict">
        {tested.verdict}
      </Callout>
    </div>
  );
}

function CodedVersions({ coded }: { coded: ModelCard["coded"] }) {
  if (!coded) return null;
  return (
    <div className="mt-5 flex flex-col gap-3">
      <p className="text-[13.5px] text-fog">
        <span className="font-medium text-paper">Related strategies.</span> These coded strategies trade a close variant of this model; their guides show every rule and the full results.
      </p>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {coded.map((c) => {
          const g = getGuide(c.key);
          if (!g) return null;
          const verdict = g.backtest.verdict.split(/(?<=\.)\s/)[0];
          return (
            <div key={c.key} className="flex flex-col gap-2 rounded-[10px] border border-rule bg-deck-2/40 p-3">
              <Link href={`/guides/${c.key}`} className="font-medium text-signal underline-offset-2 hover:underline">
                {g.name}
              </Link>
              <p className="text-xs text-fog">{c.note}</p>
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={thClass}>Market</th>
                    <th className={thClass}>Trades</th>
                    <th className={thClass}>Win</th>
                    <th className={thClass}>Return</th>
                  </tr>
                </thead>
                <tbody>
                  {g.backtest.rows.map((r) => (
                    <tr key={`${r.symbol}-${r.timeframe}`}>
                      <td className={cn(tdClass, "py-1.5 text-[12.5px]")}>
                        {r.symbol} {r.timeframe}
                      </td>
                      <td className={cn(tdClass, "py-1.5 font-mono text-[12.5px]")}>{r.trades}</td>
                      <td className={cn(tdClass, "py-1.5 font-mono text-[12.5px]")}>{r.winRatePct}%</td>
                      <td className={cn(tdClass, "py-1.5 font-mono text-[12.5px]", r.returnPct >= 0 ? "text-gain-ink" : "text-loss-ink")}>
                        {r.returnPct >= 0 ? "+" : "−"}
                        {Math.abs(r.returnPct)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs leading-relaxed text-fog">{verdict}</p>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-mist">Each guide quotes its test period and settings (most use 5 May – 3 Nov 2026 on Binance candles). A model that looks clean on a hand-picked chart can still lose money once every setup is taken.</p>
    </div>
  );
}

function ExitComparison() {
  const t = DAY_TRADE;
  const r = (p: number) => rMultiple(t.entry, t.stop, p);
  const rows = [
    { name: "Stopped out", how: "Price hits the stop before anything else.", r: -1, when: "The cost of every idea. Keep it at exactly 1R by sizing from the stop." },
    { name: "All out at TP1", how: "Close everything at the 112 swing high.", r: r(t.tp1), when: "Choppy days, or when the draw is far away or unclear." },
    { name: "Half at TP1, rest at breakeven", how: "Runner stopped at entry after TP1.", r: r(t.tp1) / 2, when: "The worst case once TP1 is hit with the partial plan." },
    { name: "Trail behind structure", how: "Stop under each new higher low; out at 110.2 on the CHoCH.", r: r(t.trailExit), when: "Strong trends with no obvious draw, where a fixed target would cut the winner short." },
    { name: "Half at TP1, half at TP2", how: "The model A plan.", r: (r(t.tp1) + r(t.tp2)) / 2, when: "The default: banks profit early and still reaches the draw." },
    { name: "All out at TP2", how: "Hold everything to the 118 draw.", r: r(t.tp2), when: "Clean days with a clear, close draw. Biggest result, biggest give-back risk." },
  ];
  const max = Math.max(...rows.map((x) => Math.abs(x.r)));
  return (
    <Panel title="Same entry, six exits" note="The model A long (buy 103.1, stop 99) under each exit plan. Only the exit changes.">
      <div className="overflow-x-auto">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Exit plan</th>
              <th className={thClass}>What happens</th>
              <th className={cn(thClass, "w-[200px]")}>Result</th>
              <th className={thClass}>Use it when</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.name}>
                <td className={cn(tdClass, "whitespace-nowrap font-medium")}>{x.name}</td>
                <td className={cn(tdClass, "text-fog")}>{x.how}</td>
                <td className={tdClass}>
                  <div className="flex items-center gap-2">
                    <span className={cn("w-[58px] shrink-0 font-mono text-[13px]", x.r >= 0 ? "text-gain-ink" : "text-loss-ink")}>{signedR(x.r)}</span>
                    <span className="h-2 rounded-sm" style={{ width: `${(Math.abs(x.r) / max) * 120}px`, background: x.r >= 0 ? "var(--gain)" : "var(--loss)" }} />
                  </div>
                </td>
                <td className={cn(tdClass, "text-fog")}>{x.when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Callout tone="info" title="Pick one exit plan and keep it" className="mt-4">
        Switching plans trade by trade, after seeing what price does, is how winners get cut and losers get held. Choose the plan before the entry, write it in the journal, and judge it over 30+ trades, not one.
      </Callout>
    </Panel>
  );
}
