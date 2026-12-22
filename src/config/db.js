import mongoose from 'mongoose';

export async function connectDB() {
  await mongoose.connect(process.env.MONGO_URI, {
    // Fail fast with a clear log when Atlas is unreachable instead of hanging
    // the deploy/health window for Mongoose's 30s default.
    serverSelectionTimeoutMS: 10000,
  });
  return mongoose;
}
