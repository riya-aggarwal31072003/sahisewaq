import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../api/axios.js";
import { socket } from "../api/socket.js";
import { useAuth } from "../context/AuthContext.jsx";
import { todayIST } from "../utils/date.js";

const STATUS_STYLE = {
  open: "bg-green-100 text-green-800",
  paused: "bg-amber-100 text-amber-800",
  closed: "bg-slate-200 text-slate-700",
};

const maskMobile = (m = "") => (m.length === 10 ? `XXXXXX${m.slice(6)}` : m);

export default function Staff() {
  const { user } = useAuth();
  const [info, setInfo] = useState(null); // counter, services, current, waiting
  const [lists, setLists] = useState({}); // waiting tokens per service
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ type: "", text: "" });
  const [connected, setConnected] = useState(false);
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/staff/counter");
      const results = await Promise.all(
        data.services.map((s) =>
          api.get(`/queue/service/${s._id}/waiting`).then((r) => r.data.data)
        )
      );
      setInfo(data);
      setLists(Object.fromEntries(data.services.map((s, i) => [s._id, results[i]])));
      setLoadError("");
    } catch (err) {
      setLoadError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Live updates: follow every service this counter handles
  const serviceKey = info?.services.map((s) => s._id).join(",") || "";
  useEffect(() => {
    if (!serviceKey) return;
    const ids = serviceKey.split(",");
    const date = todayIST();

    const join = () => ids.forEach((serviceId) => socket.emit("join", { serviceId, date }));
    const onConnect = () => {
      setConnected(true);
      join();
      load();
    };
    const onDisconnect = () => setConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("queue:update", load);

    if (socket.connected) {
      setConnected(true);
      join();
    } else {
      socket.connect();
    }

    const poll = setInterval(load, 30000); // safety net
    const clock = setInterval(() => setTick((t) => t + 1), 20000); // refreshes the timer

    return () => {
      ids.forEach((serviceId) => socket.emit("leave", { serviceId, date }));
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("queue:update", load);
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [serviceKey, load]);

  useEffect(() => () => socket.disconnect(), []);

  // Runs one action, then refreshes the screen
  const act = async (fn) => {
    setBusy(true);
    setNotice({ type: "", text: "" });
    try {
      await fn();
      await load();
    } catch (err) {
      setNotice({ type: "err", text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const setStatus = (status) => act(() => api.put("/staff/counter/status", { status }));

  const callNext = () =>
    act(async () => {
      const { data } = await api.post("/staff/counter/call-next");
      if (!data.data) setNotice({ type: "info", text: "No tokens are waiting right now." });
    });

  const complete = (id) => act(() => api.put(`/staff/tokens/${id}/complete`));

  const skip = (t) => {
    if (!window.confirm(`Skip token ${t.tokenNo}? Use this when the citizen is not present.`)) return;
    act(() => api.put(`/staff/tokens/${t._id}/skip`));
  };

  if (loading) return <div className="py-24 text-center text-slate-500">Loading your counter...</div>;

  if (!info) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-brand-navy">Staff dashboard</h1>
        <p role="alert" className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-amber-800">
          {loadError || "Could not load your counter."}
        </p>
        <button onClick={load} className="mt-4 rounded-lg bg-brand-navy px-5 py-2 font-semibold text-white">
          Try again
        </button>
      </div>
    );
  }

  const { counter, current, services } = info;
  const totalWaiting = Object.values(lists).reduce((n, l) => n + l.length, 0);
  const isOpen = counter.status === "open";
  const minutesServing = current?.calledAt
    ? Math.max(0, Math.floor((Date.now() - new Date(current.calledAt)) / 60000))
    : 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-navy">{counter.name}</h1>
          <p className="text-sm text-slate-600">
            Signed in as {user?.name} · {services.map((s) => s.name).join(", ") || "no services assigned"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full px-3 py-1 text-sm font-semibold capitalize ${STATUS_STYLE[counter.status]}`}>
            {counter.status}
          </span>
          <span className="inline-flex items-center gap-2 text-xs text-slate-500">
            <span className={`h-2 w-2 rounded-full ${connected ? "bg-green-500" : "bg-slate-400"}`} />
            {connected ? "Live" : "Reconnecting..."}
          </span>
        </div>
      </div>

      {(notice.text || loadError) && (
        <p
          role={notice.type === "err" || loadError ? "alert" : "status"}
          className={`mt-4 rounded-lg px-3 py-2 text-sm ${
            notice.type === "info" ? "bg-blue-50 text-blue-800" : "bg-red-50 text-red-700"
          }`}
        >
          {notice.text || loadError}
        </p>
      )}

      {services.length === 0 && (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Your counter has no services yet. Ask the admin to add one.
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        {/* Left: controls */}
        <div className="space-y-4 lg:col-span-3">
          {current ? (
            <div className="overflow-hidden rounded-3xl border-2 border-green-400 bg-white shadow-lg">
              <div className="bg-green-50 px-6 py-3 text-sm font-semibold text-green-800">Now serving</div>
              <div className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-6xl font-extrabold tracking-wide text-brand-navy">{current.tokenNo}</p>
                    <p className="mt-1 text-sm text-slate-600">{current.serviceId?.name}</p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-semibold">{current.citizenName}</p>
                    <p className="text-slate-600">{current.mobile}</p>
                    {current.priority && (
                      <span className="mt-1 inline-block rounded-full bg-brand-saffron/20 px-2 py-0.5 text-xs font-semibold text-amber-800">
                        Priority{current.priorityReason ? `: ${current.priorityReason}` : ""}
                      </span>
                    )}
                    <p className="mt-1 text-xs text-slate-500">With you for {minutesServing} min</p>
                  </div>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <button
                    onClick={() => complete(current._id)} disabled={busy}
                    className="rounded-xl bg-brand-teal py-3 text-lg font-semibold text-white hover:brightness-95 disabled:opacity-60"
                  >
                    Complete
                  </button>
                  <button
                    onClick={() => skip(current)} disabled={busy}
                    className="rounded-xl border border-red-300 py-3 text-lg font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    Skip
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <p className="text-slate-600">
                {isOpen
                  ? totalWaiting > 0 ? `${totalWaiting} waiting. Ready for the next citizen?` : "No one is waiting right now."
                  : `Your counter is ${counter.status}. Open it to start serving.`}
              </p>
              <button
                onClick={callNext} disabled={busy || !isOpen || totalWaiting === 0}
                className="mt-5 w-full rounded-2xl bg-brand-saffron py-5 text-2xl font-extrabold text-slate-900 shadow hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "Please wait..." : "Call next token"}
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="mb-3 text-sm font-semibold text-slate-700">Counter status</p>
            <div className="flex flex-wrap gap-2">
              {!isOpen ? (
                <button
                  onClick={() => setStatus("open")} disabled={busy}
                  className="rounded-lg bg-green-600 px-5 py-2 font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                >
                  {counter.status === "paused" ? "Resume" : "Open counter"}
                </button>
              ) : (
                <>
                  <button
                    onClick={() => setStatus("paused")} disabled={busy}
                    className="rounded-lg bg-amber-500 px-5 py-2 font-semibold text-white hover:bg-amber-600 disabled:opacity-60"
                  >
                    Pause (break)
                  </button>
                  <button
                    onClick={() => setStatus("closed")} disabled={busy}
                    className="rounded-lg border border-slate-300 px-5 py-2 font-semibold hover:bg-slate-100 disabled:opacity-60"
                  >
                    Close counter
                  </button>
                </>
              )}
              {counter.status === "paused" && (
                <button
                  onClick={() => setStatus("closed")} disabled={busy}
                  className="rounded-lg border border-slate-300 px-5 py-2 font-semibold hover:bg-slate-100 disabled:opacity-60"
                >
                  Close counter
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-slate-500">Finish the current token before pausing or closing.</p>
          </div>
        </div>

        {/* Right: queue */}
        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Waiting queue</h2>
              <span className="rounded-full bg-brand-navy/10 px-3 py-0.5 text-sm font-semibold text-brand-navy">
                {totalWaiting}
              </span>
            </div>

            {services.map((s) => {
              const list = lists[s._id] || [];
              return (
                <div key={s._id} className="mt-4">
                  {services.length > 1 && (
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-teal">{s.name}</p>
                  )}
                  {list.length === 0 ? (
                    <p className="text-sm text-slate-500">Nobody waiting.</p>
                  ) : (
                    <ul className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
                      {list.map((t) => (
                        <li
                          key={t._id}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                            t.priority ? "border-brand-saffron bg-amber-50" : "border-slate-200"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold">
                              {t.position}
                            </span>
                            <div>
                              <p className="font-semibold">
                                {t.tokenNo}
                                {t.priority && (
                                  <span className="ml-2 rounded bg-brand-saffron/30 px-1.5 text-xs font-semibold text-amber-800">
                                    Priority
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-slate-500">
                                {t.citizenName} · {maskMobile(t.mobile)}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs text-slate-500">~{t.estimatedWaitMin} min</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}