
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import { User, Session } from "./auth.model.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Register Service
export const registerUser = async ({ name, email, password }) => {
  if (!name || !email || !password) {
    throw createError("All fields are required", 400);
  }

  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({
    email: normalizedEmail,
  });

  if (existingUser) {
    throw createError("Email already exists", 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await User.create({
    name,
    email: normalizedEmail,
    passwordHash,
  });

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    status: user.status,
  };
};

// Login Service
export const loginUser = async ({ email, password }) => {
  if (!email || !password) {
    throw createError("Email and password are required", 400);
  }

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  }).select("+passwordHash");

  if (!user) {
    throw createError("Invalid email or password", 401);
  }

  if (user.status !== "active") {
    throw createError("Your account is not active", 403);
  }

  const isPasswordMatched = await bcrypt.compare(
    password,
    user.passwordHash
  );

  if (!isPasswordMatched) {
    throw createError("Invalid email or password", 401);
  }

  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  const session = await Session.create({
    userId: user._id,
    expiresAt,
  });

  const token = jwt.sign(
    {
      sub: user._id.toString(),
      sid: session._id.toString(),
    },
    process.env.JWT_SECRET,
    { expiresIn: "15m" }
  );
  return {
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
    },
    token,
  };
};
