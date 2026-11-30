import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios.js";
import { Card, Field, Message, inputClass, primaryBtn } from "../../components/ui.jsx";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function StaffUsers() {
  const [offices, setOffices] = useState([]);
  const [staff, setStaff] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", password: "", officeId: "" });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [o, s] = await Promise.all([
        api.get("/offices"),
        api.get("/auth/users", { params: { role: "staff" } }),
      ]);
      setOffices(o.data.data);
      setStaff(s.data.data);
      setForm((f) => (f.officeId || !o.data.data[0] ? f : { ...f, officeId: o.data.data[0]._id }));
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const set = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: "" }));
  };

  const save = async (ev) => {
    ev.preventDefault();
    setMsg({});
    const e = {};
    if (form.name.trim().length < 2) e.name = "Enter the full name";
    if (!EMAIL_RE.test(form.email)) e.email = "Enter a valid email";
    if (form.password.length < 6) e.password = "At least 6 characters";
    setErrors(e);
    if (Object.keys(e).length) return;

    setBusy(true);
    try {
      await api.post("/auth/register", {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: "staff",
        officeId: form.officeId || null,
      });
      setForm((f) => ({ ...f, name: "", email: "", password: "" }));
      await load();
      setMsg({ type: "ok", text: "Staff account created. Assign them to a counter in the Counters tab." });
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card title="Add a staff member">
        <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Full name" htmlFor="u-name" error={errors.name}>
            <input id="u-name" value={form.name} onChange={(e) => set("name", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Email" htmlFor="u-email" error={errors.email}>
            <input id="u-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Temporary password" htmlFor="u-pass" error={errors.password}>
            <input id="u-pass" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set("password", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Office" htmlFor="u-office">
            <select id="u-office" value={form.officeId} onChange={(e) => set("officeId", e.target.value)} className={inputClass}>
              <option value="">None</option>
              {offices.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
            </select>
          </Field>
          <div className="sm:col-span-2 lg:col-span-4">
            <button type="submit" disabled={busy} className={primaryBtn}>
              {busy ? "Creating..." : "Create staff account"}
            </button>
          </div>
        </form>
        <div className="mt-3"><Message msg={msg} /></div>
      </Card>

      <Card title={`Staff (${staff.length})`}>
        {staff.length === 0 ? (
          <p className="text-sm text-slate-500">No staff accounts yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {staff.map((s) => (
              <li key={s._id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs text-slate-500">{s.email}</p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    s.counterId ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {s.counterId ? s.counterId.name : "No counter"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}