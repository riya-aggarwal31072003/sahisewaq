import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/axios.js";
import { socket } from "../api/socket.js";
import { todayIST, nowHHMM, formatDate } from "../utils/date.js";

const MOBILE_RE = /^[6-9]\d{9}$/;
const inputClass =
  "w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/30";

const STATUS = {
  waiting: { label: "Waiting", cls: "bg-amber-100 text-amber-800" },
  "in-progress": { label: "Your turn", cls: "bg-green-100 text-green-800" },
  completed: { label: "Completed", cls: "bg-slate-200 text-slate-700" },
  skipped: { label: "Skipped", cls: "bg-red-100 text-red-700" },
  cancelled: { label: "Cancelled", cls: "bg-slate-200 text-slate-700" },
};

const readSaved = () => {
  try {
    return JSON.parse(localStorage.getItem("sq_last_token"));
  } catch {
    return null;
  }
};

export default function Track() {
  const [params] = useSearchParams();

  // Starting values: from the QR link, else from the last booked token
  const start = useMemo(() => {
    const saved = readSaved();
    const tn = params.get("tokenNo");
    if (tn) {
      const d = params.get("date") || todayIST();
      const match = saved && saved.tokenNo === tn.toUpperCase() && saved.date === d;
      return { tokenNo: tn.toUpperCase(), date: d, mobile: match ? saved.mobile : "" };
    }
    if (saved) return { tokenNo: saved.tokenNo, date: saved.date, mobile: saved.mobile };
    return { tokenNo: "", date: todayIST(), mobile: "" };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [form, setForm] = useState(start);
  const [token, setToken] = useState(null);
  const [queue, setQueue] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [connected, setConnected] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState({ type: "", text: "" });

  const activeRef = useRef(null); // the lookup currently shown
  const loadRef = useRef(null);

  // Fetch token details and queue status together
  const load = async (values, silent = false) => {
    if (!silent) {
      setLoading(true);
      setError("");
    }
    try {
      const q = {
        tokenNo: values.tokenNo.trim().toUpperCase(),
        mobile: values.mobile,
        date: values.date,
      };
      const [lk, st] = await Promise.all([
        api.get("/tokens/lookup", { params: q }),
        api.get("/queue/status", { params: q }),
      ]);
      activeRef.current = q;
      setToken(lk.data.data);
      setQueue(st.data.queue);
    } catch (err) {
      if (silent) return; // keep the last good view during background refreshes
      setToken(null);
      setQueue(null);
      activeRef.current = null;
      setError(getErrorMessage(err));
    } finally {
      if (!silent) setLoading(false);
    }
  };
  loadRef.current = load;

  // Auto-load when we arrive with everything filled in
  useEffect(() => {
    if (start.tokenNo && MOBILE_RE.test(start.mobile)) load(start);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Live updates: join this service's room, refetch on every change
  const serviceId = token?.serviceId?._id;
  const tokenDate = token?.date;
  useEffect(() => {
    if (!serviceId || !tokenDate) return;

    const refresh = () => activeRef.current && loadRef.current(activeRef.current, true);
    const join = () => socket.emit("join", { serviceId, date: tokenDate });
    const onConnect = () => {
      setConnected(true);
      join();
      refresh(); // catch anything missed while disconnected
    };
    const onDisconnect = () => setConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("queue:update", refresh);

    if (socket.connected) {
      setConnected(true);
      join();
    } else {
      socket.connect();
    }

    const poll = setInterval(refresh, 30000); // safety net if the socket drops

    return () => {
      socket.emit("leave", { serviceId, date: tokenDate });
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("queue:update", refresh);
      clearInterval(poll);
    };
  }, [serviceId, tokenDate]);

  useEffect(() => () => socket.disconnect(), []);

  const submit = (e) => {
    e.preventDefault();
    setActionMsg({ type: "", text: "" });
    if (!form.tokenNo.trim()) return setError("Enter your token number, for example I-003");
    if (!MOBILE_RE.test(form.mobile)) return setError("Enter the 10-digit mobile number used for booking");
    load(form);
  };

  // Dates a waiting token can move to
  const dateOptions = useMemo(() => {
    if (!token) return [];
    const closeTime = token.serviceId?.closeTime || "17:00";
    const closedToday = nowHHMM() >= closeTime;
    return Array.from({ length: 8 }, (_, i) => {
      const value = todayIST(i);
      return {
        value,
        label: `${i === 0 ? "Today, " : i === 1 ? "Tomorrow, " : ""}${formatDate(value)}`,
        disabled: value === token.date || (i === 0 && closedToday),
      };
    }).filter((d) => d.value !== token.date);
  }, [token]);

  useEffect(() => {
    const firstOk = dateOptions.find((d) => !d.disabled);
    setNewDate(firstOk ? firstOk.value : "");
  }, [dateOptions]);

  const cancel = async () => {
    if (!window.confirm("Cancel this token? This cannot be undone.")) return;
    setActionBusy(true);
    setActionMsg({ type: "", text: "" });
    try {
      await api.put(`/tokens/${token._id}/cancel`, { mobile: token.mobile });
      await load(activeRef.current, true);
      setActionMsg({ type: "ok", text: "Your token has been cancelled." });
    } catch (err) {
      setActionMsg({ type: "err", text: getErrorMessage(err) });
    } finally {
      setActionBusy(false);
    }
  };

  const reschedule = async () => {
    setActionBusy(true);
    setActionMsg({ type: "", text: "" });
    try {
      const { data } = await api.put(`/tokens/${token._id}/reschedule`, {
        mobile: token.mobile,
        date: newDate,
      });
      const next = { tokenNo: data.data.tokenNo, mobile: token.mobile, date: data.data.date };
      setForm(next);
      await load(next, true);
      setActionMsg({
        type: "ok",
        text: `Moved to ${formatDate(data.data.date)}. Your new token is ${data.data.tokenNo}.`,
      });
    } catch (err) {
      setActionMsg({ type: "err", text: getErrorMessage(err) });
    } finally {
      setActionBusy(false);
    }
  };

  const status = token ? STATUS[token.status] : null;
  const isToday = token?.date === todayIST();

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-center text-3xl font-bold text-brand-navy">Track your token</h1>
      <p className="mb-8 mt-1 text-center text-slate-600">See your place in the queue, live.</p>

      {!token && (
        <form onSubmit={submit} noValidate className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <label htmlFor="tokenNo" className="mb-1 block text-sm font-medium">Token number</label>
            <input
              id="tokenNo" value={form.tokenNo} placeholder="e.g. I-003" className={`${inputClass} uppercase`}
              onChange={(e) => setForm({ ...form, tokenNo: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="mobile" className="mb-1 block text-sm font-medium">Mobile number</label>
            <input
              id="mobile" value={form.mobile} inputMode="numeric" maxLength={10} className={inputClass}
              onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, "") })}
            />
          </div>
          <div>
            <label htmlFor="date" className="mb-1 block text-sm font-medium">Visit date</label>
            <input
              id="date" type="date" value={form.date} className={inputClass}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </div>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button
            type="submit" disabled={loading}
            className="w-full rounded-lg bg-brand-navy py-2.5 font-semibold text-white hover:bg-brand-navy/90 disabled:opacity-60"
          >
            {loading ? "Searching..." : "Track token"}
          </button>
          <p className="text-center text-sm text-slate-500">
            No token yet? <Link to="/book" className="font-medium text-brand-navy underline">Book one</Link>
          </p>
        </form>
      )}

      {token && queue && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between bg-gradient-to-br from-brand-navy to-brand-teal px-6 py-5 text-white">
              <div>
                <p className="text-xs uppercase tracking-widest text-white/80">Token</p>
                <p className="text-4xl font-extrabold">{token.tokenNo}</p>
                <p className="mt-1 text-sm text-white/90">{token.serviceId?.name}</p>
              </div>
              <div className="text-right">
                <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${status.cls}`}>
                  {status.label}
                </span>
                <p className="mt-2 text-sm text-white/90">{formatDate(token.date)}</p>
              </div>
            </div>

            <div className="p-6">
              {token.status === "waiting" && isToday && (
                <>
                  <div className="grid grid-cols-2 divide-x divide-slate-200 text-center">
                    <div className="pr-4">
                      <p className="text-xs text-slate-500">Your position</p>
                      <p className="text-5xl font-extrabold text-brand-navy">#{queue.position}</p>
                      <p className="text-xs text-slate-500">
                        {queue.ahead === 0 ? "You are next" : `${queue.ahead} ahead of you`}
                      </p>
                    </div>
                    <div className="pl-4">
                      <p className="text-xs text-slate-500">Estimated wait</p>
                      <p className="text-5xl font-extrabold text-brand-teal">
                        {queue.estimatedWaitMin === 0 ? "0" : `~${queue.estimatedWaitMin}`}
                      </p>
                      <p className="text-xs text-slate-500">minutes</p>
                    </div>
                  </div>
                  {queue.ahead <= 3 && (
                    <p role="status" className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-center text-sm font-medium text-amber-800">
                      Your turn is near. Please reach the office now.
                    </p>
                  )}
                  {queue.counterAssumed && (
                    <p className="mt-3 text-center text-xs text-slate-500">
                      No counter is open yet, so the estimate assumes one counter.
                    </p>
                  )}
                </>
              )}

              {token.status === "waiting" && !isToday && (
                <p className="rounded-lg bg-amber-50 px-3 py-3 text-center text-sm text-amber-800">
                  Please visit on <strong>{formatDate(token.date)}</strong>. Your live position appears on that day.
                </p>
              )}

              {token.status === "in-progress" && (
                <div className="rounded-xl bg-green-50 p-5 text-center">
                  <p className="text-sm font-medium text-green-800">It's your turn</p>
                  <p className="mt-1 text-3xl font-extrabold text-green-700">
                    Go to {token.counterId?.name || "your counter"}
                  </p>
                </div>
              )}

              {token.status === "completed" && (
                <p className="text-center text-slate-600">Your service is complete. Thank you for using SahiSewaQ.</p>
              )}
              {token.status === "skipped" && (
                <p className="text-center text-slate-600">
                  Your token was skipped because you were not present when called. Please book a new token.
                </p>
              )}
              {token.status === "cancelled" && (
                <p className="text-center text-slate-600">This token was cancelled.</p>
              )}

              {queue.nowServing?.length > 0 && (
                <div className="mt-5 border-t border-slate-200 pt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Now serving</p>
                  <div className="flex flex-wrap gap-2">
                    {queue.nowServing.map((n) => (
                      <span key={n._id} className="rounded-lg bg-slate-100 px-3 py-1 text-sm font-medium">
                        {n.tokenNo} <span className="text-slate-500">at {n.counterId?.name || "counter"}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${connected ? "bg-green-500" : "bg-slate-400"}`} />
                {connected ? "Live: updates automatically" : "Reconnecting..."}
              </span>
              <button onClick={() => { setToken(null); setQueue(null); setActionMsg({ type: "", text: "" }); }} className="font-medium text-brand-navy underline">
                Track another
              </button>
            </div>
          </div>

          {actionMsg.text && (
            <p
              role={actionMsg.type === "err" ? "alert" : "status"}
              className={`rounded-lg px-3 py-2 text-sm ${actionMsg.type === "err" ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"}`}
            >
              {actionMsg.text}
            </p>
          )}

          {token.status === "waiting" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold">Change of plans?</h2>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <select
                  aria-label="New visit date" value={newDate} onChange={(e) => setNewDate(e.target.value)}
                  className={`${inputClass} sm:flex-1`}
                >
                  {dateOptions.map((d) => (
                    <option key={d.value} value={d.value} disabled={d.disabled}>
                      {d.label}{d.disabled ? " (closed)" : ""}
                    </option>
                  ))}
                </select>
                <button
                  onClick={reschedule} disabled={actionBusy || !newDate}
                  className="rounded-lg bg-brand-navy px-5 py-2 font-semibold text-white hover:bg-brand-navy/90 disabled:opacity-50"
                >
                  Reschedule
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">Rescheduling gives you a new token number for that day.</p>
              <button
                onClick={cancel} disabled={actionBusy}
                className="mt-4 w-full rounded-lg border border-red-300 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Cancel this token
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}