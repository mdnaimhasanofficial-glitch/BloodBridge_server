import mongoose from 'mongoose';

export async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    return mongoose;
  } catch (err) {
    console.dir(err);
  }
}
