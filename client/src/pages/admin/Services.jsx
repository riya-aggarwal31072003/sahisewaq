import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios.js";
import { Card, Field, Message, inputClass, primaryBtn, ghostBtn, dangerBtn, smallBtn } from "../../components/ui.jsx";

const blank = (officeId = "") => ({
  officeId, department: "", name: "", prefix: "",
  avgDurationMin: 10, dailyTokenLimit: 100, openTime: "09:00", closeTime: "17:00",
});

export default function Services() {
  const [offices, setOffices] = useState([]);
  const [list, setList] = useState([]);
  const [form, setForm] = useState(blank());
  const [editId, setEditId] = useState(null);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [o, s] = await Promise.all([
        api.get("/offices"),
        api.get("/services", { params: { all: true } }),
      ]);
      setOffices(o.data.data);
      setList(s.data.data);
      setForm((f) => (f.officeId || !o.data.data[0] ? f : { ...f, officeId: o.data.data[0]._id }));
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const officeName = (id) => offices.find((o) => o._id === id)?.name || "";
  const set = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: "" }));
  };

  const validate = () => {
    const e = {};
    if (!form.officeId) e.officeId = "Choose an office";
    if (!form.department.trim()) e.department = "Required";
    if (!form.name.trim()) e.name = "Required";
    if (!/^[A-Za-z]{1,3}$/.test(form.prefix)) e.prefix = "1 to 3 letters";
    if (!(Number(form.avgDurationMin) >= 1)) e.avgDurationMin = "At least 1";
    if (!(Number(form.dailyTokenLimit) >= 1)) e.dailyTokenLimit = "At least 1";
    if (!form.openTime || !form.closeTime || form.closeTime <= form.openTime) {
      e.closeTime = "Must be after the opening time";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const reset = () => {
    setForm(blank(offices[0]?._id || ""));
    setEditId(null);
    setErrors({});
  };

  const save = async (ev) => {
    ev.preventDefault();
    setMsg({});
    if (!validate()) return;
    setBusy(true);
    const wasEdit = !!editId;
    try {
      const body = {
        ...form,
        department: form.department.trim(),
        name: form.name.trim(),
        prefix: form.prefix.toUpperCase(),
        avgDurationMin: Number(form.avgDurationMin),
        dailyTokenLimit: Number(form.dailyTokenLimit),
      };
      if (wasEdit) await api.put(`/services/${editId}`, body);
      else await api.post("/services", body);
      reset();
      await load();
      setMsg({ type: "ok", text: wasEdit ? "Service updated." : "Service added." });
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const edit = (s) => {
    setEditId(s._id);
    setErrors({});
    setForm({
      officeId: s.officeId, department: s.department, name: s.name, prefix: s.prefix,
      avgDurationMin: s.avgDurationMin, dailyTokenLimit: s.dailyTokenLimit,
      openTime: s.openTime, closeTime: s.closeTime,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggle = async (s) => {
    if (s.isActive && !window.confirm(`Hide "${s.name}"? Citizens will no longer see it.`)) return;
    setMsg({});
    try {
      if (s.isActive) await api.delete(`/services/${s._id}`);
      else await api.put(`/services/${s._id}`, { isActive: true });
      await load();
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6">
      <Card title={editId ? "Edit service" : "Add a service"}>
        <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Office" htmlFor="s-office" error={errors.officeId}>
            <select id="s-office" value={form.officeId} onChange={(e) => set("officeId", e.target.value)} className={inputClass}>
              <option value="">Select</option>
              {offices.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
            </select>
          </Field>
          <Field label="Department" htmlFor="s-dept" error={errors.department}>
            <input id="s-dept" value={form.department} onChange={(e) => set("department", e.target.value)} className={inputClass} placeholder="Revenue" />
          </Field>
          <Field label="Service name" htmlFor="s-name" error={errors.name}>
            <input id="s-name" value={form.name} onChange={(e) => set("name", e.target.value)} className={inputClass} placeholder="Caste Certificate" />
          </Field>
          <Field label="Token prefix" htmlFor="s-prefix" hint="(letters)" error={errors.prefix}>
            <input id="s-prefix" value={form.prefix} maxLength={3} onChange={(e) => set("prefix", e.target.value.replace(/[^a-zA-Z]/g, ""))} className={`${inputClass} uppercase`} placeholder="C" />
          </Field>
          <Field label="Avg. minutes per person" htmlFor="s-avg" error={errors.avgDurationMin}>
            <input id="s-avg" type="number" min="1" value={form.avgDurationMin} onChange={(e) => set("avgDurationMin", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Daily token limit" htmlFor="s-limit" error={errors.dailyTokenLimit}>
            <input id="s-limit" type="number" min="1" value={form.dailyTokenLimit} onChange={(e) => set("dailyTokenLimit", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Opens at" htmlFor="s-open">
            <input id="s-open" type="time" value={form.openTime} onChange={(e) => set("openTime", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Closes at" htmlFor="s-close" error={errors.closeTime}>
            <input id="s-close" type="time" value={form.closeTime} onChange={(e) => set("closeTime", e.target.value)} className={inputClass} />
          </Field>

          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button type="submit" disabled={busy} className={primaryBtn}>
              {busy ? "Saving..." : editId ? "Save changes" : "Add service"}
            </button>
            {editId && <button type="button" onClick={reset} className={ghostBtn}>Cancel</button>}
          </div>
        </form>
        <div className="mt-3"><Message msg={msg} /></div>
      </Card>

      <Card title={`All services (${list.length})`}>
        {list.length === 0 ? (
          <p className="text-sm text-slate-500">No services yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="pb-2">Service</th>
                  <th className="pb-2">Hours</th>
                  <th className="pb-2">Avg</th>
                  <th className="pb-2">Daily limit</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody>
                {list.map((s) => (
                  <tr key={s._id} className={`border-t border-slate-100 ${s.isActive ? "" : "opacity-60"}`}>
                    <td className="py-3">
                      <p className="font-medium">
                        <span className="mr-2 rounded bg-brand-navy/10 px-1.5 text-xs font-bold text-brand-navy">{s.prefix}</span>
                        {s.name}
                        {!s.isActive && <span className="ml-2 text-xs text-red-600">Hidden</span>}
                      </p>
                      <p className="text-xs text-slate-500">{s.department} · {officeName(s.officeId)}</p>
                    </td>
                    <td className="py-3">{s.openTime} to {s.closeTime}</td>
                    <td className="py-3">{s.avgDurationMin} min</td>
                    <td className="py-3">{s.dailyTokenLimit}</td>
                    <td className="py-3">
                      <div className="flex justify-end gap-2">
                        <button className={smallBtn} onClick={() => edit(s)}>Edit</button>
                        <button className={s.isActive ? dangerBtn : smallBtn} onClick={() => toggle(s)}>
                          {s.isActive ? "Hide" : "Restore"}
                        </button>
                      </div>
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