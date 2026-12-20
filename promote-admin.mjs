/**
 * TEMP helper for the Admin Dashboard integration run (task §7):
 * sign-up cannot set a role (server-set only), and Business Logic rule 2
 * says admins are made by editing the database — so the integration script
 * signs a user up normally, then runs this to promote that email to admin
 * before signing in as them.
 *
 * Usage (from the server directory): node promote-admin.mjs <email>
 */
import "dotenv/config";
import mongoose from "mongoose";

import { User } from "./src/modules/auth/auth.model.js";

const email = process.argv[2];
if (!email) {
  console.error("usage: node promote-admin.mjs <email>");
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URI);
const user = await User.findOneAndUpdate(
  { email: email.toLowerCase() },
  { $set: { role: "admin" } },
  { returnDocument: "after" }
).lean();

if (!user) {
  console.error(`PROMOTE_FAIL user not found: ${email}`);
  process.exit(1);
}
console.log(`PROMOTE_OK ${user.email} → ${user.role}`);
await mongoose.disconnect();
