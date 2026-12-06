/**
 * Accessible charts (Block 14): plain SVG, colour-blind-safe series colours from the design tokens (--color-chart1…4),
 * values printed on the bars, a one-sentence text alternative, and a "show as a table" toggle with the same numbers.
 * Presentational only (restyle freely; the numbers come from the API).
 */
import { useId, useState } from "react";
import { useT } from "../app/context";

export interface Series { key: string; label: string }
export interface BarDatum { label: string; values: Record<string, number> }

/** Grouped or stacked vertical bars. `summary` is the text alternative (what a sighted reader takes away). */
export function BarChart({ data, series, summary, stacked = false, height = 200, testId }: {
  data: BarDatum[]; series: Series[]; summary: string; stacked?: boolean; height?: number; testId?: string;
}) {
  const { t, fmt } = useT();
  const [table, setTable] = useState(false);
  const id = useId();
  const max = Math.max(1, ...data.map((d) => (stacked ? series.reduce((s, x) => s + (d.values[x.key] ?? 0), 0)
    : Math.max(0, ...series.map((x) => d.values[x.key] ?? 0)))));
  const W = Math.max(320, data.length * (stacked ? 56 : 40 * series.length + 16));
  const H = height, pad = 28, bw = stacked ? 40 : 34;
  return (
    <figure className="chart" data-testid={testId}>
      <figcaption id={`${id}-cap`} className="chart-summary">{summary}</figcaption>
      {series.length > 1 && (
        <ul className="chart-legend" aria-hidden="true">
          {series.map((s, i) => <li key={s.key}><span className={`chart-swatch c${(i % 4) + 1}`} />{s.label}</li>)}
        </ul>
      )}
      {table ? (
        <div className="table-wrap" tabIndex={0} role="region" aria-labelledby={`${id}-cap`}>
          <table className="table">
            <thead><tr><th scope="col">{t("chart.period")}</th>{series.map((s) => <th key={s.key} scope="col">{s.label}</th>)}</tr></thead>
            <tbody>{data.map((d) => <tr key={d.label}><th scope="row">{d.label}</th>{series.map((s) => <td key={s.key}>{fmt.number(d.values[s.key] ?? 0)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="chart-scroll">
          <svg viewBox={`0 0 ${W} ${H + pad}`} className="chart-svg" role="img" aria-labelledby={`${id}-cap`} preserveAspectRatio="xMinYMin meet">
            <line x1="0" y1={H} x2={W} y2={H} className="chart-axis" />
            {data.map((d, i) => {
              const step = W / data.length;
              const x0 = i * step + (step - (stacked ? bw : bw * series.length)) / 2;
              let acc = 0;
              return (
                <g key={d.label}>
                  {series.map((s, k) => {
                    const v = d.values[s.key] ?? 0;
                    const h = (v / max) * (H - 24);
                    const x = stacked ? x0 : x0 + k * bw;
                    const y = H - h - (stacked ? acc : 0);
                    if (stacked) acc += h;
                    return (
                      <g key={s.key}>
                        <rect x={x} y={y} width={bw - 4} height={Math.max(0, h)} className={`chart-bar c${(k % 4) + 1}`} />
                        {v > 0 && (!stacked || series.length === 1) && <text x={x + (bw - 4) / 2} y={y - 4} className="chart-value" textAnchor="middle">{fmt.number(v)}</text>}
                      </g>
                    );
                  })}
                  {stacked && series.length > 1 && acc > 0 && (
                    <text x={x0 + (bw - 4) / 2} y={H - acc - 4} className="chart-value" textAnchor="middle">
                      {fmt.number(series.reduce((s, x) => s + (d.values[x.key] ?? 0), 0))}
                    </text>
                  )}
                  <text x={i * step + step / 2} y={H + 20} className="chart-label" textAnchor="middle">{d.label}</text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
      <button type="button" className="link-button" onClick={() => setTable(!table)} aria-pressed={table}>
        {t(table ? "chart.showChart" : "chart.showTable")}
      </button>
    </figure>
  );
}

/** 35-day practice calendar: a filled square with a tick for practised days; every day has a text label. */
export function CalendarGrid({ days, summary }: { days: { day: string; practised: boolean; reps: number }[]; summary: string }) {
  const { t, fmt } = useT();
  return (
    <figure className="calendar" data-testid="calendar">
      <figcaption className="chart-summary">{summary}</figcaption>
      <ol className="calendar-grid">
        {days.map((d) => (
          <li key={d.day} className={`calendar-day${d.practised ? " done" : ""}`}
            aria-label={`${fmt.date(d.day)}: ${d.practised ? t("cal.practised", { reps: d.reps }) : t("cal.notPractised")}`}>
            <span aria-hidden="true">{d.practised ? "✓" : ""}</span>
          </li>
        ))}
      </ol>
      <p className="muted calendar-legend"><span className="calendar-day done legend" aria-hidden="true">✓</span> {t("cal.legendDone")} ·{" "}
        <span className="calendar-day legend" aria-hidden="true" /> {t("cal.legendNot")}</p>
    </figure>
  );
}
