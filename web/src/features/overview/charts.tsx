import { ReactNode, useCallback, useRef, useState } from 'react';

/**
 * Small, dependency-free chart kit for the company overview.
 *
 * Colours were checked with a colour-vision validator: blue (active), green (won) and red (lost)
 * stay distinguishable for colour-blind readers and clear 3:1 contrast on white. Colour never
 * carries meaning alone: every mark has a text label, a tooltip on hover and keyboard focus, and
 * every chart has a table view.
 */
export const CHART_COLOR = {
  active: '#257de0',
  won: '#008a17',
  lost: '#ec4647',
  track: '#eef2f7',
  grid: '#e7e7e7',
} as const;

const nf = new Intl.NumberFormat('en-IN');
export const fmt = (n: number) => nf.format(n);
export const pct = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : '0%';

// ---------------------------------------------------------------------------------------------
// Tooltip: one per chart, positioned inside the chart container, shown on hover and on focus.
// ---------------------------------------------------------------------------------------------

export interface TipLine {
  label: string;
  value: string;
  color?: string;
}
interface TipState {
  x: number;
  y: number;
  title: string;
  lines: TipLine[];
}

export function useChartTip() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<TipState | null>(null);

  const show = useCallback(
    (target: Element, title: string, lines: TipLine[], clientX?: number, clientY?: number) => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box) return;
      const mark = target.getBoundingClientRect();
      const rawX = (clientX ?? mark.left + mark.width / 2) - box.left;
      setTip({
        x: Math.min(Math.max(rawX, 80), box.width - 80),
        y: (clientY ?? mark.top) - box.top,
        title,
        lines,
      });
    },
    [],
  );

  /** Props for a hit target: hover, keyboard focus and a screen-reader label. */
  const bind = (title: string, lines: TipLine[]) => ({
    tabIndex: 0,
    role: 'img' as const,
    'aria-label': `${title}: ${lines.map((l) => `${l.label} ${l.value}`).join(', ')}`,
    onPointerMove: (e: React.PointerEvent) =>
      show(e.currentTarget, title, lines, e.clientX, e.clientY),
    onPointerLeave: () => setTip(null),
    onFocus: (e: React.FocusEvent) => show(e.currentTarget, title, lines),
    onBlur: () => setTip(null),
  });

  const view = tip && (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 min-w-36 -translate-x-1/2 -translate-y-[calc(100%+12px)] rounded-lg bg-navy-900 px-3 py-2 text-xs text-white shadow-lg"
      style={{ left: tip.x, top: tip.y }}
    >
      <p className="mb-1 font-medium text-slate-300">{tip.title}</p>
      {tip.lines.map((l) => (
        <p key={l.label} className="flex items-center gap-2">
          {l.color && <span className="h-0.5 w-3 rounded-full" style={{ background: l.color }} />}
          <span className="text-sm font-semibold">{l.value}</span>
          <span className="text-slate-300">{l.label}</span>
        </p>
      ))}
    </div>
  );

  return { containerRef, bind, view };
}

// ---------------------------------------------------------------------------------------------
// Info icon with an explanation, for metric definitions.
// ---------------------------------------------------------------------------------------------

export function InfoTip({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label={text}
        className="flex h-4 w-4 items-center justify-center rounded-full border border-slate-300 text-[10px] font-semibold text-muted hover:border-brand-600 hover:text-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-100"
      >
        i
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute top-6 left-1/2 z-30 hidden w-60 -translate-x-1/2 rounded-lg bg-navy-900 px-3 py-2 text-xs font-normal normal-case tracking-normal text-slate-100 shadow-lg group-focus-within:block group-hover:block"
      >
        {text}
      </span>
    </span>
  );
}

// ---------------------------------------------------------------------------------------------
// Card with a title, an info tip and a Chart / Table switch.
// ---------------------------------------------------------------------------------------------

export interface TableRow {
  label: string;
  value: number;
  share?: string;
}

export function ChartCard({
  title,
  info,
  table,
  className = '',
  children,
}: {
  title: string;
  info: string;
  table?: TableRow[];
  className?: string;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={`card flex flex-col p-5 ${className}`} aria-label={title}>
      <header className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold text-navy-900">
          {title}
          <InfoTip text={info} />
        </h2>
        {table && (
          <div
            className="flex rounded-lg border border-line p-0.5 text-xs"
            role="group"
            aria-label={`${title} view`}
          >
            {(['Chart', 'Table'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={(v === 'Table') === asTable}
                className={`rounded-md px-2 py-0.5 ${(v === 'Table') === asTable ? 'bg-brand-50 font-medium text-brand-700' : 'text-muted hover:text-ink'}`}
                onClick={() => setAsTable(v === 'Table')}
              >
                {v}
              </button>
            ))}
          </div>
        )}
      </header>
      {asTable && table ? <DataTable rows={table} /> : children}
    </section>
  );
}

function DataTable({ rows }: { rows: TableRow[] }) {
  const hasShare = rows.some((r) => r.share);
  return (
    <div className="scroll-area max-h-80">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-white text-left text-xs uppercase text-muted">
          <tr>
            <th className="py-1.5 font-medium">Name</th>
            <th className="py-1.5 text-right font-medium">Leads</th>
            {hasShare && <th className="py-1.5 text-right font-medium">Share</th>}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-line">
              <td className="py-1.5">{r.label}</td>
              <td className="py-1.5 text-right font-medium">{fmt(r.value)}</td>
              {hasShare && <td className="py-1.5 text-right text-muted">{r.share}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Tall segmented bar: one whole split into parts (Active / Won / Lost).
// ---------------------------------------------------------------------------------------------

export interface Part {
  label: string;
  value: number;
  color: string;
  hint: string;
}

export function SegmentedBar({ parts, caption }: { parts: Part[]; caption: string }) {
  const { containerRef, bind, view } = useChartTip();
  const visible = parts.filter((p) => p.value > 0);
  // The whole is the sum of the parts, so the bar always fills its width exactly.
  const total = parts.reduce((n, p) => n + p.value, 0);
  return (
    <div ref={containerRef} className="relative">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{caption}</p>
      <div className="flex h-7 w-full gap-0.5" aria-label={caption}>
        {visible.map((p) => {
          const share = p.value / total;
          return (
            <div
              key={p.label}
              {...bind(p.label, [
                { label: 'leads', value: fmt(p.value), color: p.color },
                { label: 'of all leads', value: pct(p.value, total) },
              ])}
              className="flex h-full min-w-1 items-center rounded px-2 text-xs font-semibold text-white outline-none transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
              style={{ flex: `${p.value} 1 0%`, background: p.color }}
            >
              {/* Print the share only where it fits; otherwise the tooltip and legend carry it. */}
              {share >= 0.1 && pct(p.value, total)}
            </div>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2" title={p.hint}>
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
            {p.label}
            <span className="font-semibold text-ink">{fmt(p.value)}</span>
          </li>
        ))}
      </ul>
      {view}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Horizontal bar chart: categories down the side, value at each bar's tip.
// ---------------------------------------------------------------------------------------------

export interface BarRow {
  key: string;
  label: string;
  value: number;
  color?: string;
}

export function HBarChart({
  rows,
  total,
  unit = 'leads',
  twoColumns = false,
}: {
  rows: BarRow[];
  total: number;
  unit?: string;
  /** Split a long list into two columns on wide screens; bars still share one scale. */
  twoColumns?: boolean;
}) {
  const { containerRef, bind, view } = useChartTip();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div ref={containerRef} className="relative">
      <ul
        className={
          twoColumns ? 'grid gap-x-10 gap-y-1 md:grid-flow-col md:grid-cols-2' : 'space-y-1'
        }
        style={
          twoColumns
            ? { gridTemplateRows: `repeat(${Math.ceil(rows.length / 2)}, auto)` }
            : undefined
        }
      >
        {rows.map((r) => (
          <li key={r.key}>
            {/* The whole row is the hit target, not just the painted bar. */}
            <div
              {...bind(r.label, [
                { label: unit, value: fmt(r.value), color: r.color ?? CHART_COLOR.active },
                { label: 'of total', value: pct(r.value, total) },
              ])}
              className="group grid grid-cols-[8.5rem_1fr] items-center gap-3 rounded-md px-1 py-1.5 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              <span className="truncate text-sm text-ink" title={r.label}>
                {r.label}
              </span>
              {/* Bars share one track width, so lengths stay proportional; the value sits after. */}
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span
                    className="block h-4 rounded-r transition-[width] duration-500 group-hover:brightness-110"
                    style={{
                      width: `${(r.value / max) * 100}%`,
                      minWidth: r.value ? 4 : 0,
                      background: r.color ?? CHART_COLOR.active,
                    }}
                  />
                </span>
                <span className="w-8 shrink-0 text-sm font-semibold tabular-nums text-ink">
                  {fmt(r.value)}
                </span>
              </span>
            </div>
          </li>
        ))}
      </ul>
      {view}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Column chart: few categories along the bottom, value on each column's cap.
// ---------------------------------------------------------------------------------------------

export function ColumnChart({ rows, total }: { rows: BarRow[]; total: number }) {
  const { containerRef, bind, view } = useChartTip();
  const max = Math.max(1, ...rows.map((r) => r.value));
  const height = 176;
  return (
    <div ref={containerRef} className="relative">
      <div
        className="flex items-end gap-2 border-b"
        style={{ height: height + 24, borderColor: '#c2c2c2' }}
      >
        {rows.map((r) => (
          <div
            key={r.key}
            {...bind(r.label, [
              { label: 'leads', value: fmt(r.value), color: r.color ?? CHART_COLOR.active },
              { label: 'of all leads', value: pct(r.value, total) },
            ])}
            className="group flex h-full flex-1 flex-col items-center justify-end rounded-t-md outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-brand-600"
          >
            <span className="mb-1 text-sm font-semibold tabular-nums text-ink">{fmt(r.value)}</span>
            <span
              className="w-full max-w-6 rounded-t transition-[height] duration-500 group-hover:brightness-110"
              style={{
                height: (r.value / max) * height,
                minHeight: r.value ? 4 : 0,
                background: r.color ?? CHART_COLOR.active,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        {rows.map((r) => (
          <span key={r.key} className="flex-1 text-center text-xs leading-tight text-muted">
            {r.label}
          </span>
        ))}
      </div>
      {view}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Meter: a share of a whole (win rate).
// ---------------------------------------------------------------------------------------------

export function Meter({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      className="h-2 w-full rounded-full"
      style={{ background: '#d7ecdb' }}
    >
      <div
        className="h-2 rounded-full transition-[width] duration-500"
        style={{ width: `${value * 100}%`, background: CHART_COLOR.won }}
      />
    </div>
  );
}
