import express from "express";
import cors from "cors";
import router from "./src/modules/auth/auth.routes.js";
// import authRoutes from "./modules/auth/auth.routes.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/v1/auth", router);
app.get("/", (req, res) => {
  res.send("Your server is work fine!");
});

export default app;
