export const inputClass =
  "w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/30";
export const primaryBtn =
  "rounded-lg bg-brand-navy px-4 py-2 font-semibold text-white hover:bg-brand-navy/90 disabled:opacity-60";
export const ghostBtn =
  "rounded-lg border border-slate-300 px-4 py-2 font-medium hover:bg-slate-100 disabled:opacity-60";
export const dangerBtn =
  "rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60";
export const smallBtn =
  "rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:opacity-60";

export function Field({ label, htmlFor, hint, error, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium">
        {label}
        {hint && <span className="font-normal text-slate-500"> {hint}</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}

export function Message({ msg }) {
  if (!msg?.text) return null;
  const err = msg.type === "err";
  return (
    <p
      role={err ? "alert" : "status"}
      className={`rounded-lg px-3 py-2 text-sm ${err ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"}`}
    >
      {msg.text}
    </p>
  );
}

export function Card({ title, children, action }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}