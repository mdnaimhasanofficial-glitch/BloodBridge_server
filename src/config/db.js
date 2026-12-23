import mongoose from "mongoose";

const connectionOptions = {
  // Fail fast with a clear log when Atlas is unreachable instead of hanging
  // the deploy/health window for Mongoose's 30s default.
  serverSelectionTimeoutMS: 10000,
};

let connectPromise = null;

mongoose.connection.on("disconnected", () => {
  connectPromise = null;
});

/**
 * Vercel Functions reuse warm instances, so connect once per instance and
 * share the pending/established connection across concurrent requests.
 */
export async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose;

  if (!connectPromise) {
    connectPromise = mongoose
      .connect(process.env.MONGO_URI, connectionOptions)
      .catch((error) => {
        connectPromise = null;
        throw error;
      });
  }

  await connectPromise;
  return mongoose;
}
