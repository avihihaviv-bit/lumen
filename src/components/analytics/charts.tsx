"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--fg-subtle)", fontSize: 11, tickLine: false, axisLine: false } as const;

function Tip({ active, payload, label, unit, labelFmt }: { active?: boolean; payload?: { value: number; name: string }[]; label?: string; unit: string; labelFmt?: (l: string) => string }) {
  if (!active || !payload?.length || payload[0].value == null) return null;
  return (
    <div className="card px-3 py-2 text-xs shadow-[var(--shadow-lg)]" dir="rtl">
      <div className="text-fg-muted">{labelFmt ? labelFmt(String(label)) : label}</div>
      <div className="font-semibold text-fg tabular-nums">
        {payload[0].value} {unit}
      </div>
    </div>
  );
}

const fmtDay = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("he-IL", { day: "numeric", month: "numeric", timeZone: "UTC" });

export function BarSeries({ data, x, y, unit, color = "var(--chart-1)", height = 220, dateLabels = true }: { data: Record<string, unknown>[]; x: string; y: string; unit: string; color?: string; height?: number; dateLabels?: boolean }) {
  return (
    <div dir="ltr" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
          <XAxis dataKey={x} {...axis} tickFormatter={dateLabels ? fmtDay : undefined} minTickGap={16} />
          <YAxis {...axis} allowDecimals={false} width={44} />
          <Tooltip cursor={{ fill: "var(--bg-subtle)" }} content={<Tip unit={unit} labelFmt={dateLabels ? fmtDay : undefined} />} />
          <Bar dataKey={y} fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LineSeries({ data, x, y, unit, color = "var(--chart-1)", height = 220, domain = [0, 100] as [number, number], dateLabels = true, linear = false, labelKey }: { data: Record<string, unknown>[]; x: string; y: string; unit: string; color?: string; height?: number; domain?: [number, number]; dateLabels?: boolean; linear?: boolean; labelKey?: string }) {
  const byX = labelKey ? new Map(data.map((d) => [String(d[x]), String(d[labelKey])])) : null;
  return (
    <div dir="ltr" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey={x} {...axis} tickFormatter={dateLabels ? fmtDay : undefined} minTickGap={16} />
          <YAxis {...axis} domain={domain} width={44} />
          <Tooltip cursor={{ stroke: "var(--border-strong)" }} content={<Tip unit={unit} labelFmt={byX ? (l) => byX.get(l) ?? l : dateLabels ? fmtDay : undefined} />} />
          <Line type={linear ? "linear" : "monotone"} dataKey={y} stroke={color} strokeWidth={2} dot={{ r: 4, fill: color, stroke: "var(--bg-elevated)", strokeWidth: 2 }} activeDot={{ r: 6 }} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
