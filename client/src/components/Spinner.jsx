export default function Spinner({ label = "Loading..." }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-24 text-slate-500">
      <span
        className="h-6 w-6 animate-spin rounded-full border-4 border-slate-200 border-t-brand-teal"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}