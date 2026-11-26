import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { signSession, setSessionCookie, clearSessionCookie, verifyAdminPassword, authMiddleware } from "../auth.js";
import { env } from "../../env.js";

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  message: { error: { code: "RATE_LIMITED", message: "Too many login attempts, please try again later" } },
  standardHeaders: true,
  legacyHeaders: false
});

const loginSchema = z.object({
  username: z.string(),
  password: z.string()
});

authRouter.post("/login", loginLimiter, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: "BAD_REQUEST", message: "Invalid username or password" } });
  }

  const { username, password } = parsed.data;
  const isUserValid = username === env.ADMIN_USERNAME;
  const isPassValid = verifyAdminPassword(password);

  if (!isUserValid || !isPassValid) {
    return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Invalid username or password" } });
  }

  const token = signSession(username);
  setSessionCookie(res, token);
  return res.json({ ok: true, username });
});

authRouter.post("/logout", (req, res) => {
  clearSessionCookie(res);
  return res.json({ ok: true });
});

authRouter.get("/me", authMiddleware, (req, res) => {
  return res.json({ ok: true, user: (req as any).user });
});
