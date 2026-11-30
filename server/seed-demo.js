import "dotenv/config";
import mongoose from "mongoose";
import Service from "./models/Service.js";
import Counter from "./models/Counter.js";
import Token from "./models/Token.js";
import { todayIST } from "./utils/time.js";

const DAYS = 14;
const NAMES = [
  "Aarav Sharma", "Priya Verma", "Rohan Gupta", "Sneha Singh", "Vikram Yadav", "Anjali Mishra",
  "Rahul Saxena", "Pooja Agarwal", "Amit Kumar", "Neha Pandey", "Suresh Chauhan", "Kavita Rani",
  "Manoj Tiwari", "Sunita Devi", "Deepak Joshi", "Ritu Maurya", "Ajay Rathore", "Meena Kumari",
];
const REASONS = ["Senior citizen", "Person with disability", "Pregnant woman"];

const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const at = (date, minutes) => new Date(new Date(`${date}T00:00:00+05:30`).getTime() + minutes * 60000);

// Booking times with two rush hours (about 11:00 and 14:30)
const bookingMinute = () => {
  const r = Math.random();
  if (r < 0.35) return clamp(Math.round(660 + gauss() * 50), 540, 990);
  if (r < 0.65) return clamp(Math.round(870 + gauss() * 50), 540, 990);
  return randInt(540, 990);
};

await mongoose.connect(process.env.MONGO_URI);

const removed = await Token.collection.deleteMany({ isDemo: true });
console.log(`Removed ${removed.deletedCount} old demo tokens`);

if (process.argv.includes("--clear")) {
  await mongoose.disconnect();
  console.log("Demo data cleared.");
  process.exit(0);
}

const services = await Service.find({ isActive: true, name: { $ne: "Limit Test" } });
const docs = [];

for (const service of services) {
  const counters = await Counter.find({ serviceIds: service._id });
  const counterIds = counters.length ? counters.map((c) => c._id) : [null];

  for (let back = DAYS; back >= 1; back--) {
    const date = todayIST(-back);
    const isSunday = new Date(`${date}T00:00:00Z`).getUTCDay() === 0;
    const n = Math.round(randInt(18, 42) * (isSunday ? 0.4 : 1));
    const minutes = Array.from({ length: n }, bookingMinute).sort((a, b) => a - b);
    const free = counterIds.map(() => 540); // each counter is free from 09:00

    minutes.forEach((m, i) => {
      const seq = i + 1;
      const created = at(date, m);
      const priority = Math.random() < 0.08;
      const doc = {
        tokenNo: `${service.prefix}-${String(seq).padStart(3, "0")}`,
        seq,
        date,
        citizenName: pick(NAMES),
        mobile: `80${randInt(10000000, 99999999)}`,
        officeId: service.officeId,
        serviceId: service._id,
        counterId: null,
        status: "cancelled",
        priority,
        priorityReason: priority ? pick(REASONS) : "",
        nearNotified: false,
        delayNotifiedAt: null,
        isDemo: true,
        createdAt: created,
        updatedAt: created,
        __v: 0,
      };

      if (Math.random() >= 0.06) {
        // Served by whichever counter frees up first
        const c = free.indexOf(Math.min(...free));
        const calledMin = Math.max(m, free[c]);
        if (calledMin <= 1020) {
          const skipped = Math.random() < 0.06;
          const duration = skipped ? randInt(1, 3) : Math.max(3, Math.round(service.avgDurationMin * (0.6 + Math.random() * 0.7)));
          doc.status = skipped ? "skipped" : "completed";
          doc.counterId = counterIds[c];
          doc.calledAt = at(date, calledMin);
          doc.completedAt = at(date, calledMin + duration);
          doc.updatedAt = doc.completedAt;
          free[c] = calledMin + duration;
        }
      }
      docs.push(doc);
    });
  }
}

if (docs.length) await Token.collection.insertMany(docs);
console.log(`Created ${docs.length} demo tokens for ${services.length} service(s) over ${DAYS} days.`);
console.log('Remove them any time with: npm run seed:demo -- --clear');
await mongoose.disconnect();