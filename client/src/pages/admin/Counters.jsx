import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios.js";
import { Card, Field, Message, inputClass, primaryBtn, ghostBtn, dangerBtn, smallBtn } from "../../components/ui.jsx";

const STATUS_STYLE = {
  open: "bg-green-100 text-green-800",
  paused: "bg-amber-100 text-amber-800",
  closed: "bg-slate-200 text-slate-700",
};

export default function Counters() {
  const [offices, setOffices] = useState([]);
  const [services, setServices] = useState([]);
  const [staff, setStaff] = useState([]);
  const [counters, setCounters] = useState([]);
  const [form, setForm] = useState({ officeId: "", name: "", serviceIds: [] });
  const [editId, setEditId] = useState(null);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [o, s, st, c] = await Promise.all([
        api.get("/offices"),
        api.get("/services"),
        api.get("/auth/users", { params: { role: "staff" } }),
        api.get("/counters"),
      ]);
      setOffices(o.data.data);
      setServices(s.data.data);
      setStaff(st.data.data);
      setCounters(c.data.data);
      setForm((f) => (f.officeId || !o.data.data[0] ? f : { ...f, officeId: o.data.data[0]._id }));
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const officeServices = services.filter((s) => s.officeId === form.officeId);
  const officeName = (id) => offices.find((o) => o._id === id)?.name || "";

  const toggleService = (id) => {
    setForm((f) => ({
      ...f,
      serviceIds: f.serviceIds.includes(id) ? f.serviceIds.filter((x) => x !== id) : [...f.serviceIds, id],
    }));
    setErrors({});
  };

  const reset = () => {
    setForm({ officeId: offices[0]?._id || "", name: "", serviceIds: [] });
    setEditId(null);
    setErrors({});
  };

  const save = async (ev) => {
    ev.preventDefault();
    setMsg({});
    const e = {};
    if (!form.officeId) e.officeId = "Choose an office";
    if (!form.name.trim()) e.name = "Required";
    if (form.serviceIds.length === 0) e.serviceIds = "Pick at least one service";
    setErrors(e);
    if (Object.keys(e).length) return;

    setBusy(true);
    const wasEdit = !!editId;
    try {
      const body = { name: form.name.trim(), serviceIds: form.serviceIds };
      if (wasEdit) await api.put(`/counters/${editId}`, body);
      else await api.post("/counters", { ...body, officeId: form.officeId });
      reset();
      await load();
      setMsg({ type: "ok", text: wasEdit ? "Counter updated." : "Counter added. Now assign a staff member." });
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const edit = (c) => {
    setEditId(c._id);
    setErrors({});
    setForm({ officeId: c.officeId, name: c.name, serviceIds: c.serviceIds.map((s) => s._id) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const assign = async (c, staffId) => {
    setMsg({});
    try {
      await api.put(`/counters/${c._id}/assign`, { staffId: staffId || null });
      await load();
      setMsg({ type: "ok", text: staffId ? `Staff assigned to ${c.name}.` : `Staff removed from ${c.name}.` });
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    }
  };

  const remove = async (c) => {
    if (!window.confirm(`Delete "${c.name}"? This cannot be undone.`)) return;
    setMsg({});
    try {
      if (c.staffId) await api.put(`/counters/${c._id}/assign`, { staffId: null });
      await api.delete(`/counters/${c._id}`);
      await load();
      setMsg({ type: "ok", text: "Counter deleted." });
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6">
      <Card title={editId ? "Edit counter" : "Add a counter"}>
        <form onSubmit={save} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Office" htmlFor="c-office" error={errors.officeId}>
              <select
                id="c-office" value={form.officeId} disabled={!!editId}
                onChange={(e) => setForm({ ...form, officeId: e.target.value, serviceIds: [] })}
                className={`${inputClass} disabled:bg-slate-100`}
              >
                <option value="">Select</option>
                {offices.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="Counter name" htmlFor="c-name" error={errors.name}>
              <input id="c-name" value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setErrors({}); }} className={inputClass} placeholder="Counter 2" />
            </Field>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Services this counter handles</legend>
            {officeServices.length === 0 ? (
              <p className="text-sm text-slate-500">Add services to this office first.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {officeServices.map((s) => {
                  const on = form.serviceIds.includes(s._id);
                  return (
                    <label
                      key={s._id}
                      className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm ${
                        on ? "border-brand-teal bg-brand-teal/10 font-medium text-brand-teal" : "border-slate-300"
                      }`}
                    >
                      <input type="checkbox" className="sr-only" checked={on} onChange={() => toggleService(s._id)} />
                      {on ? "✓ " : ""}{s.name}
                    </label>
                  );
                })}
              </div>
            )}
            {errors.serviceIds && <p className="mt-1 text-sm text-red-600">{errors.serviceIds}</p>}
          </fieldset>

          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={primaryBtn}>
              {busy ? "Saving..." : editId ? "Save changes" : "Add counter"}
            </button>
            {editId && <button type="button" onClick={reset} className={ghostBtn}>Cancel</button>}
          </div>
        </form>
        <div className="mt-3"><Message msg={msg} /></div>
      </Card>

      <Card title={`All counters (${counters.length})`}>
        {counters.length === 0 ? (
          <p className="text-sm text-slate-500">No counters yet.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {counters.map((c) => (
              <div key={c._id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{c.name}</p>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLE[c.status]}`}>
                    {c.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500">{officeName(c.officeId)}</p>
                <p className="mt-2 text-sm">
                  {c.serviceIds.length ? c.serviceIds.map((s) => s.name).join(", ") : <span className="text-slate-500">No services</span>}
                </p>

                <label htmlFor={`as-${c._id}`} className="mb-1 mt-3 block text-xs font-medium text-slate-600">
                  Assigned staff
                </label>
                <select
                  id={`as-${c._id}`} value={c.staffId?._id || ""} onChange={(e) => assign(c, e.target.value)}
                  className={inputClass}
                >
                  <option value="">No staff</option>
                  {staff.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}{s.counterId && s.counterId._id !== c._id ? ` (now at ${s.counterId.name})` : ""}
                    </option>
                  ))}
                </select>

                <div className="mt-3 flex gap-2">
                  <button className={smallBtn} onClick={() => edit(c)}>Edit</button>
                  <button className={dangerBtn} onClick={() => remove(c)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}