import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios.js";
import useQueueSocket from "../../hooks/useQueueSocket.js";
import { Card, Message } from "../../components/ui.jsx";

const COUNTER_STYLE = {
  open: "bg-green-100 text-green-800",
  paused: "bg-amber-100 text-amber-800",
  closed: "bg-slate-200 text-slate-700",
};

export default function Monitor() {
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState({});

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/monitor");
      setData(data);
      setMsg({});
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const connected = useQueueSocket(data ? data.services.map((s) => s._id) : [], load);

  if (!data) return msg.text ? <Message msg={msg} /> : <p className="text-slate-500">Loading...</p>;

  const { totals } = data;
  const tiles = [
    ["Waiting", totals.waiting, "text-amber-600"],
    ["Being served", totals.inProgress, "text-green-600"],
    ["Completed today", totals.completed, "text-brand-teal"],
    ["Counters open", `${totals.openCounters} / ${totals.counters}`, "text-brand-navy"],
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>Queue status for {data.date}</span>
        <span className="inline-flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${connected ? "bg-green-500" : "bg-slate-400"}`} />
          {connected ? "Live" : "Reconnecting..."}
        </span>
      </div>
      <Message msg={msg} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([label, value, color]) => (
          <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{label}</p>
            <p className={`mt-1 text-3xl font-extrabold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <Card title="Counters">
        {data.counters.length === 0 ? (
          <p className="text-sm text-slate-500">No counters yet. Add one in the Counters tab.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.counters.map((c) => (
              <div key={c._id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{c.name}</p>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${COUNTER_STYLE[c.status]}`}>
                    {c.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{c.staff ? `Staff: ${c.staff}` : "No staff assigned"}</p>
                <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  {c.current ? (
                    <>
                      Serving <span className="font-bold text-brand-navy">{c.current.tokenNo}</span>
                      <span className="text-slate-500"> for {c.current.minutes} min</span>
                    </>
                  ) : (
                    <span className="text-slate-500">Idle</span>
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-500">Served today: {c.servedToday}</p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Services">
        {data.services.length === 0 ? (
          <p className="text-sm text-slate-500">No active services yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="pb-2">Service</th>
                  <th className="pb-2">Tokens issued</th>
                  <th className="pb-2">Waiting</th>
                  <th className="pb-2">Done</th>
                  <th className="pb-2">Skipped / Cancelled</th>
                  <th className="pb-2">Avg time</th>
                  <th className="pb-2">Wait for new</th>
                </tr>
              </thead>
              <tbody>
                {data.services.map((s) => {
                  const pct = Math.min(100, Math.round((s.total / s.dailyTokenLimit) * 100));
                  return (
                    <tr key={s._id} className="border-t border-slate-100">
                      <td className="py-3">
                        <p className="font-medium">{s.name}</p>
                        <p className="text-xs text-slate-500">{s.department}</p>
                      </td>
                      <td className="py-3">
                        <p>{s.total} / {s.dailyTokenLimit}</p>
                        <div className="mt-1 h-1.5 w-24 rounded-full bg-slate-100">
                          <div
                            className={`h-1.5 rounded-full ${pct >= 90 ? "bg-red-500" : "bg-brand-teal"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 font-semibold text-amber-600">{s.waiting}</td>
                      <td className="py-3">{s.completed}</td>
                      <td className="py-3">{s.skipped} / {s.cancelled}</td>
                      <td className="py-3">{s.avgServiceMin} min</td>
                      <td className="py-3">
                        {s.activeCounters === 0 ? (
                          <span className="text-xs text-red-600">No open counter</span>
                        ) : (
                          `~${s.estimatedWaitMin} min`
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}