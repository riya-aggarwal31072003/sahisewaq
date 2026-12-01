import "dotenv/config";
import mongoose from "mongoose";
import Office from "./models/Office.js";
import Service from "./models/Service.js";
import Counter from "./models/Counter.js";
import User from "./models/User.js";

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Admin@123";
const STAFF_PASSWORD = process.env.STAFF_PASSWORD || "Staff@123";

const getOrCreate = async (Model, query, data = {}) =>
  (await Model.findOne(query)) || Model.create({ ...query, ...data });

await mongoose.connect(process.env.MONGO_URI);
console.log(`Seeding database: ${mongoose.connection.name}`);

const office = await getOrCreate(Office, { name: "Demo Tehsil Office" }, { address: "Main Road", city: "Bareilly" });

const defs = [
  { department: "Revenue", name: "Income Certificate", prefix: "I", avgDurationMin: 12, dailyTokenLimit: 80 },
  { department: "Revenue", name: "Caste Certificate", prefix: "C", avgDurationMin: 10, dailyTokenLimit: 60 },
  { department: "Revenue", name: "Domicile Certificate", prefix: "D", avgDurationMin: 8, dailyTokenLimit: 60 },
];
const services = [];
for (const d of defs) {
  // Open all day so the live demo works at any hour
  services.push(
    await getOrCreate(Service, { officeId: office._id, name: d.name }, { ...d, openTime: "00:00", closeTime: "23:59" })
  );
}

const counter1 = await getOrCreate(Counter, { officeId: office._id, name: "Counter 1" }, {
  serviceIds: [services[0]._id, services[1]._id],
});
const counter2 = await getOrCreate(Counter, { officeId: office._id, name: "Counter 2" }, {
  serviceIds: [services[2]._id],
});

await getOrCreate(User, { email: "admin@sahisewaq.com" }, {
  name: "System Admin", password: ADMIN_PASSWORD, role: "admin", officeId: office._id,
});
const ravi = await getOrCreate(User, { email: "ravi@sahisewaq.com" }, {
  name: "Ravi Kumar", password: STAFF_PASSWORD, role: "staff", officeId: office._id,
});
const meena = await getOrCreate(User, { email: "meena@sahisewaq.com" }, {
  name: "Meena Singh", password: STAFF_PASSWORD, role: "staff", officeId: office._id,
});

const link = async (counter, user) => {
  counter.staffId = user._id;
  await counter.save();
  user.counterId = counter._id;
  await user.save();
};
await link(counter1, ravi);
await link(counter2, meena);

console.log("\nDone. Demo logins:");
console.log("  admin@sahisewaq.com  (admin)");
console.log("  ravi@sahisewaq.com   (staff, Counter 1)");
console.log("  meena@sahisewaq.com  (staff, Counter 2)");
await mongoose.disconnect();