import "dotenv/config";
import mongoose from "mongoose";
import Service from "../models/Service.js";
import Counter from "../models/Counter.js";
import Token from "../models/Token.js";
import TokenSequence from "../models/TokenSequence.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";

const API = process.env.API_URL || "http://localhost:5000/api";
const timings = [];
let passed = 0;
let failed = 0;

const call = async (method, path, { token, body } = {}) => {
  const started = performance.now();
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const ms = Math.round(performance.now() - started);
  timings.push({ label: `${method} ${path.split("?")[0]}`, ms });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, ms };
};

const why = (r) => `${r.status} ${r.data?.message || ""}`.trim();
const check = (name, ok, detail = "") => {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? "  -> " + detail : ""}`);
  }
};

const scenario = async (ctx) => {
  // ----- Admin setup -----
  const login = await call("POST", "/auth/login", {
    body: { email: "admin@sahisewaq.com", password: "Admin@123" },
  });
  check("admin can log in", login.status === 200 && !!login.data.token, why(login));
  if (!login.data.token) throw new Error("Admin login failed. Run `npm run seed` first.");
  const A = login.data.token;

  const office = (await call("GET", "/offices")).data.data?.[0];
  check("offices are public", !!office);

  const svc = await call("POST", "/services", {
    token: A,
    body: {
      officeId: office._id, department: "Smoke", name: "Smoke Test Service", prefix: "Z",
      avgDurationMin: 5, dailyTokenLimit: 3, openTime: "00:00", closeTime: "23:59",
    },
  });
  check("admin can create a service", svc.status === 201, why(svc));
  ctx.serviceId = svc.data.data._id;
  const serviceId = ctx.serviceId;

  const cnt = await call("POST", "/counters", {
    token: A,
    body: { officeId: office._id, name: "Smoke Counter", serviceIds: [serviceId] },
  });
  check("admin can create a counter", cnt.status === 201, why(cnt));
  ctx.counterId = cnt.data.data._id;

  const staffEmail = "smoke.staff@sahisewaq.test";
  await call("POST", "/auth/register", {
    token: A,
    body: { name: "Smoke Staff", email: staffEmail, password: "Staff@123", role: "staff" },
  }); // fine if the account already exists
  const sl = await call("POST", "/auth/login", { body: { email: staffEmail, password: "Staff@123" } });
  check("staff can log in", sl.status === 200, why(sl));
  const S = sl.data.token;
  ctx.staffId = sl.data.user._id;

  const as = await call("PUT", `/counters/${ctx.counterId}/assign`, { token: A, body: { staffId: ctx.staffId } });
  check("admin can assign staff to the counter", as.status === 200, why(as));

  // ----- Citizen booking -----
  const stamp = String(Date.now()).slice(-6);
  const mobile = (n) => `9${stamp}${String(n).padStart(3, "0")}`;
  const book = (n, extra = {}) =>
    call("POST", "/tokens", { body: { serviceId, citizenName: `Smoke ${n}`, mobile: mobile(n), ...extra } });

  const t1 = await book(1);
  const t2 = await book(2);
  const t3 = await book(3);
  check("token numbers are Z-001, Z-002, Z-003",
    [t1, t2, t3].every((t) => t.status === 201) &&
      t1.data.data.tokenNo === "Z-001" && t2.data.data.tokenNo === "Z-002" && t3.data.data.tokenNo === "Z-003",
    [t1, t2, t3].map(why).join(" | "));
  check("booking returns queue position", t3.data.queue?.position === 3, `position ${t3.data.queue?.position}`);

  const dup = await book(1);
  check("same mobile cannot hold two active tokens", dup.status === 409, why(dup));
  const bad = await call("POST", "/tokens", { body: { serviceId, citizenName: "Bad", mobile: "123" } });
  check("invalid mobile is rejected", bad.status === 400, why(bad));
  const over = await book(4);
  check("daily token limit is enforced", over.status === 409 && /limit/i.test(over.data.message || ""), why(over));

  const lk = await call("GET", `/tokens/lookup?tokenNo=Z-001&mobile=${mobile(1)}`);
  check("lookup works with the right mobile", lk.status === 200, why(lk));
  const lkBad = await call("GET", `/tokens/lookup?tokenNo=Z-001&mobile=9000000000`);
  check("lookup hides tokens from the wrong mobile", lkBad.status === 404, why(lkBad));

  const summary = await call("GET", `/queue/service/${serviceId}`);
  check("public queue summary shows 3 waiting", summary.status === 200 && summary.data.data.waiting === 3, why(summary));

  // ----- Priority and staff operations -----
  const pr = await call("PUT", `/tokens/${t3.data.data._id}/priority`, {
    token: A, body: { priority: true, reason: "Senior citizen" },
  });
  check("admin can make a token priority (moves to position 1)", pr.status === 200 && pr.data.queue?.position === 1, why(pr));
  const prNoAuth = await call("PUT", `/tokens/${t2.data.data._id}/priority`, { body: { priority: true } });
  check("priority needs an admin login", prNoAuth.status === 401, why(prNoAuth));

  const sc = await call("GET", "/staff/counter", { token: S });
  check("staff can see their counter", sc.status === 200 && sc.data.counter?.name === "Smoke Counter", why(sc));
  const open = await call("PUT", "/staff/counter/status", { token: S, body: { status: "open" } });
  check("staff can open the counter", open.status === 200, why(open));

  const c1 = await call("POST", "/staff/counter/call-next", { token: S });
  check("call-next serves the priority token first", c1.data.data?.tokenNo === "Z-003", why(c1));
  const c1b = await call("POST", "/staff/counter/call-next", { token: S });
  check("cannot call next while a token is in progress", c1b.status === 400, why(c1b));
  const pauseBusy = await call("PUT", "/staff/counter/status", { token: S, body: { status: "paused" } });
  check("cannot pause while serving", pauseBusy.status === 400, why(pauseBusy));

  const done = await call("PUT", `/staff/tokens/${c1.data.data._id}/complete`, { token: S });
  check("staff can complete a token", done.status === 200 && done.data.data.status === "completed", why(done));

  const c2 = await call("POST", "/staff/counter/call-next", { token: S });
  check("next in line is Z-001", c2.data.data?.tokenNo === "Z-001", why(c2));
  const skipped = await call("PUT", `/staff/tokens/${c2.data.data._id}/skip`, { token: S });
  check("staff can skip a token", skipped.status === 200 && skipped.data.data.status === "skipped", why(skipped));

  const cancel = await call("PUT", `/tokens/${t2.data.data._id}/cancel`, { body: { mobile: mobile(2) } });
  check("citizen can cancel their token", cancel.status === 200 && cancel.data.data.status === "cancelled", why(cancel));
  const empty = await call("POST", "/staff/counter/call-next", { token: S });
  check("call-next reports an empty queue", empty.status === 200 && empty.data.data === null, why(empty));

  const pause = await call("PUT", "/staff/counter/status", { token: S, body: { status: "paused" } });
  check("staff can pause the counter", pause.status === 200, why(pause));
  const paused = await call("POST", "/staff/counter/call-next", { token: S });
  check("paused counter cannot call tokens", paused.status === 400, why(paused));

  // ----- Access control -----
  const adminOnStaff = await call("GET", "/staff/counter", { token: A });
  check("admin is blocked from staff routes", adminOnStaff.status === 403, why(adminOnStaff));
  const noAuth = await call("GET", "/admin/monitor");
  check("admin routes need a login", noAuth.status === 401, why(noAuth));
  const staffOnAdmin = await call("GET", "/admin/monitor", { token: S });
  check("staff are blocked from admin routes", staffOnAdmin.status === 403, why(staffOnAdmin));

  // ----- The heavy admin endpoints (also part of the speed check) -----
  const mon = await call("GET", "/admin/monitor", { token: A });
  check("admin monitor loads", mon.status === 200, why(mon));
  const rep = await call("GET", "/admin/reports?from=2000-01-01", { token: A });
  check("reports reject an out-of-range period", rep.status === 400, why(rep));
  const rep2 = await call("GET", "/admin/reports", { token: A });
  check("reports load", rep2.status === 200, why(rep2));
};

const cleanup = async ({ serviceId, counterId, staffId }) => {
  if (staffId) await User.updateOne({ _id: staffId }, { counterId: null });
  if (serviceId) {
    const ids = (await Token.find({ serviceId }).select("_id")).map((t) => t._id);
    await Notification.deleteMany({ tokenId: { $in: ids } });
    await Token.deleteMany({ serviceId });
    await TokenSequence.deleteMany({ serviceId });
    await Service.deleteOne({ _id: serviceId });
  }
  if (counterId) await Counter.deleteOne({ _id: counterId });
};

const ctx = {};
try {
  await mongoose.connect(process.env.MONGO_URI);
  console.log(`Smoke test against ${API}\n`);
  await scenario(ctx);
} catch (err) {
  failed++;
  console.log(`\n  ERROR  ${err.message}`);
  if (err.cause?.code === "ECONNREFUSED") console.log("         Is the server running (npm run dev)?");
} finally {
  await new Promise((r) => setTimeout(r, 1500)); // let background notifications finish
  await cleanup(ctx).catch((e) => console.log("  cleanup problem:", e.message));
  await mongoose.disconnect();
}

console.log(`\n${passed} passed, ${failed} failed`);
console.log("\nSlowest calls (requirement: under 2000 ms)");
[...timings].sort((a, b) => b.ms - a.ms).slice(0, 5).forEach((t) => console.log(`  ${String(t.ms).padStart(5)} ms  ${t.label}`));
const slow = timings.filter((t) => t.ms > 2000);
console.log(slow.length ? `\n${slow.length} call(s) took longer than 2 seconds` : "\nEvery call finished in under 2 seconds");
process.exit(failed ? 1 : 0);