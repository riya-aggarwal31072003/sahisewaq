import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios.js";
import useQueueSocket from "../../hooks/useQueueSocket.js";
import { Card, Field, Message, inputClass, smallBtn } from "../../components/ui.jsx";

const REASONS = ["Senior citizen", "Person with disability", "Pregnant woman", "Medical emergency", "Other"];

export default function Priority() {
  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState("");
  const [list, setList] = useState([]);
  const [reason, setReason] = useState(REASONS[0]);
  const [msg, setMsg] = useState({});
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    api
      .get("/services")
      .then((r) => {
        setServices(r.data.data);
        if (r.data.data[0]) setServiceId(r.data.data[0]._id);
      })
      .catch((e) => setMsg({ type: "err", text: getErrorMessage(e) }));
  }, []);

  const load = useCallback(async () => {
    if (!serviceId) return;
    try {
      const { data } = await api.get(`/queue/service/${serviceId}/waiting`);
      setList(data.data);
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    }
  }, [serviceId]);

  useEffect(() => {
    setList([]);
    load();
  }, [load]);

  const connected = useQueueSocket(serviceId ? [serviceId] : [], load);

  const setPriority = async (t, priority) => {
    setBusyId(t._id);
    setMsg({});
    try {
      await api.put(`/tokens/${t._id}/priority`, { priority, reason: priority ? reason : "" });
      await load();
      setMsg({
        type: "ok",
        text: priority ? `${t.tokenNo} is now a priority token.` : `Priority removed from ${t.tokenNo}.`,
      });
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    } finally {
      setBusyId("");
    }
  };

  return (
    <Card
      title="Priority tokens"
      action={
        <span className="inline-flex items-center gap-2 text-xs text-slate-500">
          <span className={`h-2 w-2 rounded-full ${connected ? "bg-green-500" : "bg-slate-400"}`} />
          {connected ? "Live" : "Reconnecting..."}
        </span>
      }
    >
      <p className="mb-4 text-sm text-slate-600">
        Priority tokens are served before normal ones. Use this for senior citizens, people with
        disabilities and emergencies.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Service" htmlFor="svc">
          <select id="svc" value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={inputClass}>
            {services.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Reason to record" htmlFor="reason">
          <select id="reason" value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass}>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
      </div>

      <div className="mt-4"><Message msg={msg} /></div>

      {list.length === 0 ? (
        <p className="mt-6 text-sm text-slate-500">Nobody is waiting for this service today.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {list.map((t) => (
            <li
              key={t._id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                t.priority ? "border-brand-saffron bg-amber-50" : "border-slate-200"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold">
                  {t.position}
                </span>
                <div>
                  <p className="font-semibold">
                    {t.tokenNo}
                    {t.priority && (
                      <span className="ml-2 rounded bg-brand-saffron/30 px-1.5 text-xs font-semibold text-amber-800">
                        Priority{t.priorityReason ? `: ${t.priorityReason}` : ""}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {t.citizenName} · {t.mobile} · ~{t.estimatedWaitMin} min
                  </p>
                </div>
              </div>
              {t.priority ? (
                <button className={smallBtn} disabled={busyId === t._id} onClick={() => setPriority(t, false)}>
                  Remove priority
                </button>
              ) : (
                <button
                  disabled={busyId === t._id} onClick={() => setPriority(t, true)}
                  className="rounded-lg bg-brand-saffron px-3 py-1.5 text-sm font-semibold text-slate-900 hover:brightness-95 disabled:opacity-60"
                >
                  Make priority
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}