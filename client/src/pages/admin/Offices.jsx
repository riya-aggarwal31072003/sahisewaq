import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios.js";
import { Card, Field, Message, inputClass, primaryBtn, ghostBtn, dangerBtn, smallBtn } from "../../components/ui.jsx";

const blank = { name: "", address: "", city: "" };

export default function Offices() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/offices", { params: { all: true } });
      setList(data.data);
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const reset = () => {
    setForm(blank);
    setEditId(null);
    setError("");
  };

  const save = async (ev) => {
    ev.preventDefault();
    setMsg({});
    if (!form.name.trim()) return setError("Office name is required");
    setError("");
    setBusy(true);
    const wasEdit = !!editId;
    try {
      const body = { name: form.name.trim(), address: form.address.trim(), city: form.city.trim() };
      if (wasEdit) await api.put(`/offices/${editId}`, body);
      else await api.post("/offices", body);
      reset();
      await load();
      setMsg({ type: "ok", text: wasEdit ? "Office updated." : "Office added." });
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (o) => {
    if (o.isActive && !window.confirm(`Hide "${o.name}"? Citizens will no longer see it.`)) return;
    setMsg({});
    try {
      if (o.isActive) await api.delete(`/offices/${o._id}`);
      else await api.put(`/offices/${o._id}`, { isActive: true });
      await load();
    } catch (err) {
      setMsg({ type: "err", text: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6">
      <Card title={editId ? "Edit office" : "Add an office"}>
        <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-3">
          <Field label="Office name" htmlFor="o-name" error={error}>
            <input id="o-name" value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setError(""); }} className={inputClass} placeholder="Tehsil Office" />
          </Field>
          <Field label="Address" htmlFor="o-addr">
            <input id="o-addr" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={inputClass} />
          </Field>
          <Field label="City" htmlFor="o-city">
            <input id="o-city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className={inputClass} />
          </Field>
          <div className="flex gap-2 sm:col-span-3">
            <button type="submit" disabled={busy} className={primaryBtn}>
              {busy ? "Saving..." : editId ? "Save changes" : "Add office"}
            </button>
            {editId && <button type="button" onClick={reset} className={ghostBtn}>Cancel</button>}
          </div>
        </form>
        <div className="mt-3"><Message msg={msg} /></div>
      </Card>

      <Card title={`Offices (${list.length})`}>
        <ul className="divide-y divide-slate-100">
          {list.map((o) => (
            <li key={o._id} className={`flex flex-wrap items-center justify-between gap-2 py-3 ${o.isActive ? "" : "opacity-60"}`}>
              <div>
                <p className="font-medium">
                  {o.name}
                  {!o.isActive && <span className="ml-2 text-xs text-red-600">Hidden</span>}
                </p>
                <p className="text-xs text-slate-500">{[o.address, o.city].filter(Boolean).join(", ") || "No address"}</p>
              </div>
              <div className="flex gap-2">
                <button
                  className={smallBtn}
                  onClick={() => { setEditId(o._id); setForm({ name: o.name, address: o.address || "", city: o.city || "" }); setError(""); }}
                >
                  Edit
                </button>
                <button className={o.isActive ? dangerBtn : smallBtn} onClick={() => toggle(o)}>
                  {o.isActive ? "Hide" : "Restore"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}