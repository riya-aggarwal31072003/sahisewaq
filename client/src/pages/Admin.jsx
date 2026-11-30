import { useEffect, useState } from "react";
import { socket } from "../api/socket.js";
import Monitor from "./admin/Monitor.jsx";
import Reports from "./admin/Reports.jsx";
import Priority from "./admin/Priority.jsx";
import Services from "./admin/Services.jsx";
import Counters from "./admin/Counters.jsx";
import StaffUsers from "./admin/StaffUsers.jsx";
import Offices from "./admin/Offices.jsx";

const TABS = [
  { id: "monitor", label: "Live monitor", Component: Monitor },
  { id: "reports", label: "Reports", Component: Reports },
  { id: "priority", label: "Priority tokens", Component: Priority },
  { id: "services", label: "Services", Component: Services },
  { id: "counters", label: "Counters", Component: Counters },
  { id: "staff", label: "Staff", Component: StaffUsers },
  { id: "offices", label: "Offices", Component: Offices },
];

export default function Admin() {
  const [tab, setTab] = useState("monitor");
  useEffect(() => () => socket.disconnect(), []);
  const Active = TABS.find((t) => t.id === tab).Component;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-bold text-brand-navy">Admin dashboard</h1>

      <div role="tablist" className="mt-4 flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition ${
              tab === t.id
                ? "border-brand-teal text-brand-navy"
                : "border-transparent text-slate-500 hover:text-brand-navy"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        <Active />
      </div>
    </div>
  );
}