"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, CircleX } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button, Callout, Field, Segmented, SelectInput, TextArea, TextInput, money, signedNumber, toneClass } from "@/components/kit";
import { CUSTOM_MARKETS, customSetupId, isCustomSetupId, lotUnits, loggableSetupById, MANUAL_CHECKS, MISTAKES, OTHER_SETUP_RISK_SCALE, PLAYBOOK_SETUPS, setupById, type PlaybookAccount } from "@/lib/playbook/config";
import { dayLocks, hardFailures, inAccountPlan, isLiveEntry, pnlUsd, preTradeChecks, riskBudget, sizePosition, usdPerUnitMove, type Check, type Grade, type JournalEntry, type Side } from "@/lib/playbook/rules";
import { roundTripCostPerUnitUsd } from "@/lib/costs/broker";
import { fmtPrice } from "@/lib/plan/weeklyPlan";
import { cn } from "@/lib/utils";
import { NewsNote } from "./News";

// Prefixes: each account's view and signals sit under [...KEY, accountId], so
// invalidating a prefix refreshes every account.
export const PLAYBOOK_KEY = ["playbook"] as const;
export const PLAYBOOK_SIGNALS_KEY = ["playbook-signals"] as const;

const dialogClass = "max-h-[92vh] max-w-[95vw] overflow-y-auto rounded-[12px] border border-rule bg-deck p-5 text-paper sm:max-w-xl md:max-w-2xl md:p-7";
const titleClass = "font-display text-xl font-semibold tracking-[-0.02em] text-paper";

// datetime-local wants local wall time without a zone.
const toLocalInput = (ms: number) => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
};
const fromLocalInput = (s: string) => (s ? new Date(s).getTime() : Date.now());
const n = (s: string) => (s.trim() === "" ? NaN : Number(s));

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json?.message || `Request failed (${res.status})`), { details: json?.details });
  return json;
}

function useRefresh() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: PLAYBOOK_KEY }), qc.invalidateQueries({ queryKey: PLAYBOOK_SIGNALS_KEY }), qc.invalidateQueries({ queryKey: ["playbook-discipline"] })]);
}

const ICON = {
  pass: <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-gain-ink" aria-label="Passed" />,
  warn: <CircleAlert size={16} className="mt-0.5 shrink-0 text-fees-ink" aria-label="Warning" />,
  fail: <CircleX size={16} className="mt-0.5 shrink-0 text-loss-ink" aria-label="Breaks a rule" />,
};

export function CheckList({ checks }: { checks: Check[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {checks.map((c) => (
        <li key={c.id} className="flex gap-2 text-[13px] leading-snug">
          {ICON[c.status]}
          <span>
            <span className="text-paper">{c.label}</span>
            <span className="text-fog"> · {c.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- plan and log a trade ---------- */

export interface PlanDefaults {
  setupId?: string;
  side?: Side;
  grade?: Grade | null;
  entry?: number;
  stop?: number | null;
  target?: number | null;
  signalEntry?: number | null;
}

export function PlanTradeDialog({ open, onClose, defaults, entries, account, stoppedElsewhere, tradesElsewhere }: { open: boolean; onClose: () => void; defaults: PlanDefaults; entries: JournalEntry[]; account: PlaybookAccount; stoppedElsewhere: string[]; tradesElsewhere: number }) {
  // Remount the form whenever it opens with new defaults.
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className={dialogClass}>
        {open && <PlanTradeForm key={`${account.id}:${JSON.stringify(defaults)}`} defaults={defaults} entries={entries} account={account} stoppedElsewhere={stoppedElsewhere} tradesElsewhere={tradesElsewhere} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function PlanTradeForm({ defaults, entries, account, stoppedElsewhere, tradesElsewhere, onDone }: { defaults: PlanDefaults; entries: JournalEntry[]; account: PlaybookAccount; stoppedElsewhere: string[]; tradesElsewhere: number; onDone: () => void }) {
  const refresh = useRefresh();
  const [setupId, setSetupId] = useState(loggableSetupById(defaults.setupId ?? "")?.id ?? account.setups[0]?.id ?? PLAYBOOK_SETUPS[0].id);
  const [side, setSide] = useState<Side>(defaults.side ?? "LONG");
  const [grade, setGrade] = useState<"A" | "B" | "none">(defaults.grade ?? "none");
  const [entry, setEntry] = useState(defaults.entry !== undefined ? String(defaults.entry) : "");
  const [stop, setStop] = useState(defaults.stop != null ? String(defaults.stop) : "");
  const [target, setTarget] = useState(defaults.target != null ? String(defaults.target) : "");
  const [time, setTime] = useState(toLocalInput(Date.now()));
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState("");
  const [override, setOverride] = useState("");

  const setup = loggableSetupById(setupId) ?? PLAYBOOK_SETUPS[0];
  const custom = isCustomSetupId(setup.id);
  const g: Grade | null = grade === "none" ? null : grade;
  const budget = riskBudget(setup.symbol, g, account, setup);
  const e = n(entry), s = n(stop), t = n(target);
  // Commission (measured from the MT5 report) and spread for the round trip, per unit.
  const costPerUnit = Number.isFinite(e) && e > 0 ? roundTripCostPerUnitUsd(setup.symbol, e).total : 0;
  const suggested = Number.isFinite(e) && Number.isFinite(s) ? sizePosition(setup.symbol, e, s, budget.amount, costPerUnit) : null;
  const [lotsText, setLotsText] = useState<string | null>(null); // null = follow the suggestion
  const lots = lotsText === null ? (suggested?.lots ?? NaN) : n(lotsText);
  // $ lost if the stop is hit, commission and spread included.
  const riskAmount =
    Number.isFinite(lots) && Number.isFinite(e) && Number.isFinite(s)
      ? lots * lotUnits(setup.symbol) * (Math.abs(e - s) * usdPerUnitMove(setup.symbol, s) + costPerUnit)
      : 0;

  const checks = useMemo(() => {
    if (!Number.isFinite(e) || !Number.isFinite(s)) return [];
    const auto = preTradeChecks(
      { setupId, side, grade: g, entry: e, stop: s, target: Number.isFinite(t) ? t : null, riskAmount, signalEntry: defaults.signalEntry ?? null, time: fromLocalInput(time) },
      entries,
      account,
      stoppedElsewhere,
      tradesElsewhere,
    );
    const manual: Check[] = MANUAL_CHECKS.map((m) => ({ id: m.id, label: m.label, status: ticked.has(m.id) ? "pass" : "fail", detail: ticked.has(m.id) ? "Ticked" : "Not ticked yet", hard: true }));
    return [...auto, ...manual];
  }, [setupId, side, g, e, s, t, riskAmount, defaults.signalEntry, time, entries, account, stoppedElsewhere, tradesElsewhere, ticked]);
  const broken = hardFailures(checks);
  // A day-ending rule refuses a trade entered now; an earlier one can still be logged.
  const locks = isLiveEntry(fromLocalInput(time), Date.now()) ? dayLocks(checks) : [];

  const save = useMutation({
    mutationFn: () =>
      send("/api/playbook/trades", "POST", {
        accountId: account.id,
        setupId,
        side,
        grade: g,
        entryPrice: e,
        stopLoss: s,
        takeProfit: Number.isFinite(t) ? t : null,
        lots,
        riskAmount,
        signalEntry: defaults.signalEntry ?? null,
        entryTime: fromLocalInput(time),
        manualChecks: [...ticked],
        overrideReason: broken.length ? override : "",
        notes,
      }),
    onSuccess: async () => {
      await refresh();
      onDone();
    },
  });

  const ready = Number.isFinite(e) && Number.isFinite(s) && Number.isFinite(lots) && lots > 0;
  const autoChecks = checks.filter((c) => !MANUAL_CHECKS.some((m) => m.id === c.id));

  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle className={titleClass}>Plan a trade · {account.name}</DialogTitle>
        <p className="text-[13px] text-fog">Every rule is checked as you type. A trade that breaks one can still be logged with a reason, and it&apos;s marked as a rule break.</p>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Setup"
          htmlFor="pb-setup"
          className="sm:col-span-2"
          hint={custom ? "Your own trade, not a Playbook signal. That's fine: it's sized at the account's risk and still has to pass the stop, slot and daily-loss rules." : undefined}
        >
          <SelectInput id="pb-setup" value={setupId} onChange={(ev) => { setSetupId(ev.target.value); setLotsText(null); }}>
            <optgroup label="This account's setups">
              {PLAYBOOK_SETUPS.filter((x) => inAccountPlan(account, x.id)).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.platformSymbol} · {x.strategyName} · {x.interval}
                </option>
              ))}
            </optgroup>
            <optgroup label={`Other playbook setups (${Math.round(OTHER_SETUP_RISK_SCALE * 100)}% risk unless shown)`}>
              {PLAYBOOK_SETUPS.filter((x) => !inAccountPlan(account, x.id)).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.platformSymbol} · {x.strategyName} · {x.interval}{x.riskScale !== undefined ? ` · ${Math.round(x.riskScale * 100)}% risk` : ""}
                </option>
              ))}
            </optgroup>
            <optgroup label="Your own trade (not a Playbook signal)">
              {CUSTOM_MARKETS.map((m) => (
                <option key={m.symbol} value={customSetupId(m.symbol)}>
                  {m.platformSymbol} · Own trade
                </option>
              ))}
            </optgroup>
          </SelectInput>
        </Field>
        <Field label="Direction">
          <Segmented label="Direction" value={side} onChange={setSide} options={[{ value: "LONG", label: "Long" }, { value: "SHORT", label: "Short" }]} />
        </Field>
        <Field label="Grade" hint="From the signal, or Weekly plan: A is a long below last week's midpoint or a short above it.">
          <Segmented label="Grade" value={grade} onChange={setGrade} options={[{ value: "A", label: "A" }, { value: "B", label: "B" }, { value: "none", label: "None" }]} />
        </Field>
        <Field label="Entry" htmlFor="pb-entry">
          <TextInput id="pb-entry" inputMode="decimal" value={entry} onChange={(ev) => setEntry(ev.target.value)} />
        </Field>
        <Field label="Stop loss" htmlFor="pb-stop">
          <TextInput id="pb-stop" inputMode="decimal" value={stop} onChange={(ev) => setStop(ev.target.value)} />
        </Field>
        <Field label="Target" htmlFor="pb-target" hint="Optional">
          <TextInput id="pb-target" inputMode="decimal" value={target} onChange={(ev) => setTarget(ev.target.value)} />
        </Field>
        <Field
          label="Lots"
          htmlFor="pb-lots"
          hint={
            budget.skip
              ? `${budget.skip}: the plan sizes it at nothing.`
              : suggested
              ? `Plan: ${budget.riskPct}% = ${money(budget.amount, { sign: false })}. ${suggested.lots} lot risks ${money(suggested.riskAtLots, { sign: false })}, of which ${money(suggested.costAtLots, { sign: false })} is commission and spread${suggested.belowMinLot ? ", more than the plan: the stop is too tight for the smallest lot" : ""}. 1 lot = ${lotUnits(setup.symbol).toLocaleString()} ${setup.symbol.startsWith("XA") ? "oz" : setup.symbol.startsWith("BTC") || setup.symbol.startsWith("ETH") ? "coin" : "units"}.`
              : "Enter entry and stop to size it."
          }
        >
          <TextInput id="pb-lots" inputMode="decimal" value={lotsText ?? (suggested ? String(suggested.lots) : "")} onChange={(ev) => setLotsText(ev.target.value)} />
        </Field>
        <Field label="Entry time" htmlFor="pb-time">
          <TextInput id="pb-time" type="datetime-local" value={time} onChange={(ev) => setTime(ev.target.value)} />
        </Field>
        <div className="flex flex-col justify-end">
          <p className="text-[13px] text-fog">At risk</p>
          <p className="font-display text-xl font-semibold tabular-nums text-paper">{money(riskAmount, { sign: false })}</p>
        </div>
      </div>

      {autoChecks.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-medium text-paper">Rules</h3>
          <CheckList checks={autoChecks} />
        </section>
      )}

      <section>
        <h3 className="mb-2 text-sm font-medium text-paper">Before you enter</h3>
        <div className="flex flex-col gap-2">
          {MANUAL_CHECKS.map((m) => (
            <label key={m.id} className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug text-paper">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-[var(--gain)]"
                checked={ticked.has(m.id)}
                onChange={(ev) => setTicked((prev) => { const next = new Set(prev); if (ev.target.checked) next.add(m.id); else next.delete(m.id); return next; })}
              />
              <span className="flex flex-col gap-0.5">
                {m.label}
                {m.id === "news" && <NewsNote symbol={setup.symbol} at={fromLocalInput(time)} />}
              </span>
            </label>
          ))}
        </div>
      </section>

      <Field label="Notes" htmlFor="pb-notes" hint="Why this trade, in a sentence. Read it again when you review.">
        <TextArea id="pb-notes" className="min-h-16" value={notes} onChange={(ev) => setNotes(ev.target.value)} />
      </Field>

      {locks.length > 0 ? (
        <Callout tone="critical" title={`Done for today on ${account.name}`}>
          <p>{locks.map((c) => c.detail).join(". ")}. New trades open again tomorrow. To log a trade you already took, set its entry time.</p>
        </Callout>
      ) : ready && broken.length > 0 && (
        <Callout tone="critical" title={`Breaks ${broken.length} rule${broken.length > 1 ? "s" : ""}: ${broken.map((b) => b.label.toLowerCase()).join(", ")}`}>
          <p className="mb-2">The best move is not to take it. If you already did, log it so the journal stays honest: it will count against your rule-following numbers.</p>
          <TextInput aria-label="Reason for taking it anyway" placeholder="Why you took it anyway" value={override} onChange={(ev) => setOverride(ev.target.value)} />
        </Callout>
      )}

      {save.error && <Callout tone="critical">{save.error.message}</Callout>}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
        <Button
          variant={broken.length ? "danger" : "primary"}
          disabled={!ready || save.isPending || locks.length > 0 || (broken.length > 0 && override.trim() === "")}
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Saving…" : broken.length ? "Log as rule break" : "Log trade"}
        </Button>
      </div>
    </div>
  );
}

/* ---------- close or edit a trade ---------- */

export function CloseTradeDialog({ trade, onClose }: { trade: JournalEntry | null; onClose: () => void }) {
  return (
    <Dialog open={trade !== null} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className={dialogClass}>{trade && <CloseTradeForm key={trade.id} trade={trade} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function CloseTradeForm({ trade, onDone }: { trade: JournalEntry; onDone: () => void }) {
  const refresh = useRefresh();
  const closing = trade.status === "OPEN";
  const setup = setupById(trade.setupId);
  const [exitPrice, setExitPrice] = useState(trade.exitPrice != null ? String(trade.exitPrice) : "");
  // The platform's Profit column (price move only), then its Commission and Swap.
  const [profitText, setProfitText] = useState<string | null>(null); // null = follow the price estimate
  const [commissionText, setCommissionText] = useState<string | null>(null); // null = follow the cost estimate
  const [swapText, setSwapText] = useState("");
  const [time, setTime] = useState(toLocalInput(trade.exitTime ?? Date.now()));
  const [reason, setReason] = useState<"stop" | "target" | "breakeven" | "manual">((trade.exitReason as "stop") ?? "target");
  const [mistakes, setMistakes] = useState<Set<string>>(new Set(trade.mistakes));
  const [notes, setNotes] = useState(trade.notes);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const x = n(exitPrice);
  const estimate = Number.isFinite(x) ? pnlUsd(trade.symbol, trade.side, trade.quantity, trade.entryPrice, x) : NaN;
  const profit = profitText === null ? estimate : n(profitText);
  const commissionEstimate = -roundTripCostPerUnitUsd(trade.symbol, trade.entryPrice).commission * trade.quantity;
  const commissionIn = commissionText === null ? commissionEstimate : commissionText.trim() === "" ? 0 : n(commissionText);
  const commission = -Math.abs(commissionIn);
  const swap = swapText.trim() === "" ? 0 : n(swapText);
  const pnl = profit + commission + swap;
  const r = Number.isFinite(pnl) && trade.riskAmount > 0 ? pnl / trade.riskAmount : NaN;

  const save = useMutation({
    mutationFn: () =>
      send(`/api/playbook/trades/${trade.id}`, "PATCH", {
        ...(closing ? { exitPrice: x, profit, commission, swap, exitTime: fromLocalInput(time), exitReason: reason } : {}),
        mistakes: [...mistakes],
        notes,
      }),
    onSuccess: async () => { await refresh(); onDone(); },
  });
  const remove = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/playbook/trades/${trade.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Couldn't delete the trade.");
    },
    onSuccess: async () => { await refresh(); onDone(); },
  });

  const price = (v: number) => fmtPrice(v, trade.symbol);
  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle className={titleClass}>
          {closing ? "Close" : "Review"} {trade.side.toLowerCase()} {setup?.platformSymbol ?? trade.symbol}
        </DialogTitle>
        <p className="text-[13px] text-fog">
          {setup?.strategyName} {setup?.interval} · entry {price(trade.entryPrice)} · stop {price(trade.stopLoss)}
          {trade.takeProfit !== null && <> · target {price(trade.takeProfit)}</>} · {money(trade.riskAmount, { sign: false })} at risk
        </p>
      </DialogHeader>

      {closing && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Exit price" htmlFor="pb-exit">
            <TextInput id="pb-exit" inputMode="decimal" value={exitPrice} onChange={(ev) => setExitPrice(ev.target.value)} />
          </Field>
          <Field label="Exit time" htmlFor="pb-exit-time">
            <TextInput id="pb-exit-time" type="datetime-local" value={time} onChange={(ev) => setTime(ev.target.value)} />
          </Field>
          <Field label="Profit ($)" htmlFor="pb-pnl" hint={Number.isFinite(estimate) ? `From prices: ${money(estimate)}. Use the platform's Profit column: the price move, spread included.` : "The platform's Profit column, before commission and swap."}>
            <TextInput id="pb-pnl" inputMode="decimal" value={profitText ?? (Number.isFinite(estimate) ? estimate.toFixed(2) : "")} onChange={(ev) => setProfitText(ev.target.value)} />
          </Field>
          <Field label="Commission ($)" htmlFor="pb-commission" hint={`Estimate ${money(commissionEstimate)}. Always counted as a cost, so 3.5 and -3.5 mean the same.`}>
            <TextInput id="pb-commission" inputMode="decimal" value={commissionText ?? commissionEstimate.toFixed(2)} onChange={(ev) => setCommissionText(ev.target.value)} />
          </Field>
          <Field label="Swap ($)" htmlFor="pb-swap" hint="As the platform shows it: negative when you paid, positive when you earned. Blank is 0.">
            <TextInput id="pb-swap" inputMode="decimal" placeholder="0" value={swapText} onChange={(ev) => setSwapText(ev.target.value)} />
          </Field>
          <div className="flex flex-col justify-end">
            <p className="text-[13px] text-fog">Net P&amp;L · result</p>
            <p className={cn("font-display text-xl font-semibold tabular-nums", Number.isFinite(r) ? toneClass(r) : "text-fog")}>
              {Number.isFinite(pnl) ? money(pnl) : "—"} · {Number.isFinite(r) ? signedNumber(r, 2, "R") : "—"}
            </p>
          </div>
          <Field label="How it closed" className="sm:col-span-2">
            <Segmented
              label="How it closed"
              value={reason}
              onChange={setReason}
              options={[{ value: "target", label: "Target" }, { value: "stop", label: "Stop" }, { value: "breakeven", label: "Breakeven" }, { value: "manual", label: "By hand" }]}
            />
          </Field>
        </div>
      )}

      <section>
        <h3 className="mb-1 text-sm font-medium text-paper">Mistakes</h3>
        <p className="mb-2 text-[13px] text-fog">Be honest: the scorecard adds up what each one costs you.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {MISTAKES.map((m) => (
            <label key={m.id} className="flex cursor-pointer items-start gap-2.5 text-[13px] text-paper">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-[var(--loss)]"
                checked={mistakes.has(m.id)}
                onChange={(ev) => setMistakes((prev) => { const next = new Set(prev); if (ev.target.checked) next.add(m.id); else next.delete(m.id); return next; })}
              />
              {m.label}
            </label>
          ))}
        </div>
      </section>

      <Field label="Notes" htmlFor="pb-close-notes">
        <TextArea id="pb-close-notes" className="min-h-16" value={notes} onChange={(ev) => setNotes(ev.target.value)} />
      </Field>

      {(save.error || remove.error) && <Callout tone="critical">{(save.error ?? remove.error)!.message}</Callout>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {trade.synced ? (
          <span className="text-[12px] text-mist">Synced from MT5: prices and P&amp;L come from there.</span>
        ) : confirmDelete ? (
          <span className="flex items-center gap-2 text-[13px] text-fog">
            Delete this trade?
            <Button size="sm" variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>Delete</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Keep</Button>
          </span>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>Delete</Button>
        )}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onDone}>Cancel</Button>
          <Button variant="primary" disabled={save.isPending || (closing && (!Number.isFinite(x) || !Number.isFinite(pnl)))} onClick={() => save.mutate()}>
            {save.isPending ? "Saving…" : closing ? "Close trade" : "Save"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ---------- edit an open trade ---------- */

export function EditTradeDialog({ trade, onClose }: { trade: JournalEntry | null; onClose: () => void }) {
  return (
    <Dialog open={trade !== null} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className={dialogClass}>{trade && <EditTradeForm key={trade.id} trade={trade} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EditTradeForm({ trade, onDone }: { trade: JournalEntry; onDone: () => void }) {
  const refresh = useRefresh();
  const setup = setupById(trade.setupId);
  const [entry, setEntry] = useState(String(trade.entryPrice));
  const [stop, setStop] = useState(String(trade.stopLoss));
  const [target, setTarget] = useState(trade.takeProfit != null ? String(trade.takeProfit) : "");
  const [lotsText, setLotsText] = useState(trade.lots != null ? String(trade.lots) : "");
  const [time, setTime] = useState(toLocalInput(trade.entryTime));
  const [notes, setNotes] = useState(trade.notes);

  const e = n(entry), s = n(stop), t = n(target), lots = n(lotsText);
  const hasLots = lotsText.trim() !== "";
  const quantity = hasLots ? lots * lotUnits(trade.symbol) : trade.quantity;
  // Same sum the server stores: $ lost at the stop, before costs.
  const riskAmount = Number.isFinite(e) && Number.isFinite(s) && Number.isFinite(quantity) ? quantity * Math.abs(e - s) * usdPerUnitMove(trade.symbol, s) : NaN;
  const ready = Number.isFinite(e) && Number.isFinite(s) && e !== s && (!hasLots || lots > 0) && (target.trim() === "" || Number.isFinite(t));

  const save = useMutation({
    mutationFn: () =>
      send(`/api/playbook/trades/${trade.id}`, "PATCH", {
        entryPrice: e,
        stopLoss: s,
        takeProfit: target.trim() === "" ? null : t,
        ...(hasLots ? { lots } : {}),
        entryTime: fromLocalInput(time),
        notes,
      }),
    onSuccess: async () => { await refresh(); onDone(); },
  });

  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle className={titleClass}>Edit {trade.side.toLowerCase()} {setup?.platformSymbol ?? trade.symbol}</DialogTitle>
        <p className="text-[13px] text-fog">Match the trade to what your platform shows. Risk is recalculated from the new entry, stop and lots.</p>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Entry" htmlFor="pb-edit-entry">
          <TextInput id="pb-edit-entry" inputMode="decimal" value={entry} onChange={(ev) => setEntry(ev.target.value)} />
        </Field>
        <Field label="Stop loss" htmlFor="pb-edit-stop">
          <TextInput id="pb-edit-stop" inputMode="decimal" value={stop} onChange={(ev) => setStop(ev.target.value)} />
        </Field>
        <Field label="Target" htmlFor="pb-edit-target" hint="Optional">
          <TextInput id="pb-edit-target" inputMode="decimal" value={target} onChange={(ev) => setTarget(ev.target.value)} />
        </Field>
        <Field label="Lots" htmlFor="pb-edit-lots">
          <TextInput id="pb-edit-lots" inputMode="decimal" value={lotsText} onChange={(ev) => setLotsText(ev.target.value)} />
        </Field>
        <Field label="Entry time" htmlFor="pb-edit-time">
          <TextInput id="pb-edit-time" type="datetime-local" value={time} onChange={(ev) => setTime(ev.target.value)} />
        </Field>
        <div className="flex flex-col justify-end">
          <p className="text-[13px] text-fog">At risk</p>
          <p className="font-display text-xl font-semibold tabular-nums text-paper">
            {Number.isFinite(riskAmount) ? money(riskAmount, { sign: false }) : "—"}
            {Number.isFinite(riskAmount) && Math.abs(riskAmount - trade.riskAmount) > 0.005 && <span className="ml-2 text-[13px] font-normal text-fog">was {money(trade.riskAmount, { sign: false })}</span>}
          </p>
        </div>
      </div>

      <Field label="Notes" htmlFor="pb-edit-notes">
        <TextArea id="pb-edit-notes" className="min-h-16" value={notes} onChange={(ev) => setNotes(ev.target.value)} />
      </Field>

      {save.error && <Callout tone="critical">{save.error.message}</Callout>}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
        <Button variant="primary" disabled={!ready || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
