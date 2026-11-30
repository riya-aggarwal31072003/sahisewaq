import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import api, { getErrorMessage } from "../../api/axios.js";
import { Card, Field, Message, inputClass, smallBtn } from "../../components/ui.jsx";
import { todayIST, shortDate } from "../../utils/date.js";

const COLORS = {
  completed: "#0d9488",
  skipped: "#f59e0b",
  cancelled: "#94a3b8",
  wait: "#1e3a8a",
  booked: "#1e3a8a",
  served: "#0d9488",
};

const PRESETS = [
  { label: "Today", back: 0 },
  { label: "Last 7 days", back: 6 },
  { label: "Last 14 days", back: 13 },
  { label: "Last 30 days", back: 29 },
];

const TYPE_LABEL = {
  confirmation: "Booking confirmed",
  "turn-near": "Turn is near",
  called: "Your turn",
  delay: "Delay notice",
};
const STATUS_STYLE = {
  sent: "bg-green-100 text-green-800",
  simulated: "bg-blue-100 text-blue-800",
  failed: "bg-red-100 text-red-700",
};

const show = (v, suffix = "") => (v === null || v === undefined ? "-" : `${v}${suffix}`);

function Tile({ label, value, color }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-extrabold ${color}`}>{value}</p>
    </div>
  );
}

function Chart({ label, children }) {
  return (
    <div role="img" aria-label={label} className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

export default function Reports() {
  const [range, setRange] = useState({ from: todayIST(-6), to: todayIST() });
  const [serviceId, setServiceId] = useState("");
  const [services, setServices] = useState([]);
  const [data, setData] = useState(null);
  const [notifs, setNotifs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState({});

  useEffect(() => {
    api
      .get("/services", { params: { all: true } })
      .then((r) => setServices(r.data.data))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    if (range.from > range.to) {
      setMsg({ type: "err", text: "The start date must not be after the end date." });
      return;
    }
    setLoading(true);
    try {
      const params = { from: range.from, to: range.to };
      if (serviceId) params.serviceId = serviceId;
      const [rep, nt] = await Promise.all([
        api.get("/admin/reports", { params }),
        api.get("/admin/notifications", { params: { limit: 15 } }),
      ]);
      setData(rep.data);
      setNotifs(nt.data.data);
      setMsg({});
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [range, serviceId]);

  useEffect(() => {
    load();
  }, [load]);

  // Show only the hours that have activity (plus one hour either side)
  const hours = useMemo(() => {
    if (!data) return [];
    const used = data.perHour.filter((h) => h.booked || h.served).map((h) => h.hour);
    if (!used.length) return [];
    const lo = Math.max(0, Math.min(...used) - 1);
    const hi = Math.min(23, Math.max(...used) + 1);
    return data.perHour.filter((h) => h.hour >= lo && h.hour <= hi);
  }, [data]);

  const downloadCsv = () => {
    const rows = [
      ["Date", "Tokens", "Completed", "Skipped", "Cancelled", "Avg wait (min)"],
      ...data.perDay.map((d) => [d.date, d.total, d.completed, d.skipped, d.cancelled, d.avgWaitMin ?? ""]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sahisewaq-report-${data.from}-to-${data.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const s = data?.summary;

  return (
    <div className="space-y-6">
      <Card title="Reports">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => {
              const active = range.from === todayIST(-p.back) && range.to === todayIST();
              return (
                <button
                  key={p.label}
                  onClick={() => setRange({ from: todayIST(-p.back), to: todayIST() })}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                    active ? "border-brand-navy bg-brand-navy text-white" : "border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <Field label="From" htmlFor="r-from">
            <input id="r-from" type="date" value={range.from} max={todayIST()} className={inputClass}
              onChange={(e) => setRange({ ...range, from: e.target.value })} />
          </Field>
          <Field label="To" htmlFor="r-to">
            <input id="r-to" type="date" value={range.to} max={todayIST()} className={inputClass}
              onChange={(e) => setRange({ ...range, to: e.target.value })} />
          </Field>
          <Field label="Service" htmlFor="r-svc">
            <select id="r-svc" value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={inputClass}>
              <option value="">All services</option>
              {services.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
            </select>
          </Field>
        </div>
        <div className="mt-3"><Message msg={msg} /></div>
      </Card>

      {!data ? (
        loading && <p className="text-slate-500">Loading...</p>
      ) : s.total === 0 ? (
        <Card>
          <p className="text-slate-600">
            No tokens in this period. Try a wider range, or load sample history with{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5">npm run seed:demo</code> in the server folder.
          </p>
        </Card>
      ) : (
        <>
          <div className={`grid grid-cols-2 gap-3 lg:grid-cols-5 ${loading ? "opacity-60" : ""}`}>
            <Tile label="Tokens issued" value={s.total} color="text-brand-navy" />
            <Tile label="Completion rate" value={show(s.completionRate, "%")} color="text-brand-teal" />
            <Tile label="Avg waiting time" value={show(s.avgWaitMin, " min")} color="text-amber-600" />
            <Tile label="Avg service time" value={show(s.avgServiceMin, " min")} color="text-brand-navy" />
            <Tile label="Busiest hour" value={show(s.peakHour)} color="text-brand-teal" />
          </div>
          <p className="-mt-3 text-xs text-slate-500">
            Completion rate = completed ÷ (issued − cancelled). Waiting time counts tokens booked and called on the same day.
          </p>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Tokens per day">
              <Chart label="Bar chart of completed, skipped and cancelled tokens per day">
                <BarChart data={data.perDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={16} fontSize={12} />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip labelFormatter={shortDate} />
                  <Legend />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill={COLORS.completed} />
                  <Bar dataKey="skipped" name="Skipped" stackId="a" fill={COLORS.skipped} />
                  <Bar dataKey="cancelled" name="Cancelled" stackId="a" fill={COLORS.cancelled} />
                </BarChart>
              </Chart>
            </Card>

            <Card title="Average waiting time (minutes)">
              <Chart label="Line chart of average waiting time per day">
                <LineChart data={data.perDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={16} fontSize={12} />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip labelFormatter={shortDate} />
                  <Line type="monotone" dataKey="avgWaitMin" name="Avg wait (min)" stroke={COLORS.wait}
                    strokeWidth={2} dot={{ r: 3 }} connectNulls />
                </LineChart>
              </Chart>
            </Card>

            <Card title="Tokens served per counter">
              {data.perCounter.length === 0 ? (
                <p className="text-sm text-slate-500">No completed tokens at a counter in this period.</p>
              ) : (
                <Chart label="Bar chart of tokens served per counter">
                  <BarChart data={data.perCounter} layout="vertical" margin={{ left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" allowDecimals={false} fontSize={12} />
                    <YAxis type="category" dataKey="name" width={90} fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="served" name="Tokens served" fill={COLORS.completed} />
                  </BarChart>
                </Chart>
              )}
            </Card>

            <Card title="Peak hours">
              {hours.length === 0 ? (
                <p className="text-sm text-slate-500">No activity yet.</p>
              ) : (
                <Chart label="Bar chart of tokens booked and served per hour">
                  <BarChart data={hours}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="booked" name="Booked" fill={COLORS.booked} />
                    <Bar dataKey="served" name="Served" fill={COLORS.served} />
                  </BarChart>
                </Chart>
              )}
            </Card>
          </div>

          <Card title="By service">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="pb-2">Service</th>
                    <th className="pb-2">Tokens</th>
                    <th className="pb-2">Completed</th>
                    <th className="pb-2">Avg wait</th>
                  </tr>
                </thead>
                <tbody>
                  {data.perService.map((x) => (
                    <tr key={x._id} className="border-t border-slate-100">
                      <td className="py-2">
                        <p className="font-medium">{x.name}</p>
                        <p className="text-xs text-slate-500">{x.department}</p>
                      </td>
                      <td className="py-2">{x.total}</td>
                      <td className="py-2">{x.completed}</td>
                      <td className="py-2">{show(x.avgWaitMin, " min")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card
            title="Daily figures"
            action={<button onClick={downloadCsv} className={smallBtn}>Download CSV</button>}
          >
            <details>
              <summary className="cursor-pointer text-sm font-medium text-brand-navy">Show table</summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="pb-2">Date</th>
                      <th className="pb-2">Tokens</th>
                      <th className="pb-2">Completed</th>
                      <th className="pb-2">Skipped</th>
                      <th className="pb-2">Cancelled</th>
                      <th className="pb-2">Avg wait</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.perDay.map((d) => (
                      <tr key={d.date} className="border-t border-slate-100">
                        <td className="py-2">{d.date}</td>
                        <td className="py-2">{d.total}</td>
                        <td className="py-2">{d.completed}</td>
                        <td className="py-2">{d.skipped}</td>
                        <td className="py-2">{d.cancelled}</td>
                        <td className="py-2">{show(d.avgWaitMin, " min")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Card>
        </>
      )}

      <Card title="Recent notifications">
        {notifs.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing sent yet. Book a token to trigger one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="pb-2">Time</th>
                  <th className="pb-2">Token</th>
                  <th className="pb-2">Type</th>
                  <th className="pb-2">Channel</th>
                  <th className="pb-2">To</th>
                  <th className="pb-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {notifs.map((n) => (
                  <tr key={n._id} className="border-t border-slate-100">
                    <td className="py-2 whitespace-nowrap">
                      {new Date(n.createdAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                    </td>
                    <td className="py-2 font-medium">{n.tokenNo}</td>
                    <td className="py-2">{TYPE_LABEL[n.type] || n.type}</td>
                    <td className="py-2 uppercase">{n.channel}</td>
                    <td className="py-2">{n.to}</td>
                    <td className="py-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[n.status]}`}>
                        {n.status}
                      </span>
                      {n.previewUrl && (
                        <a href={n.previewUrl} target="_blank" rel="noopener noreferrer"
                          className="ml-2 text-xs font-medium text-brand-navy underline">
                          View email
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}