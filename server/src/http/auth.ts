import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { env } from "../env.js";
import { logger } from "../logger.js";

const COOKIE_NAME = "companion_session";

export interface SessionPayload {
  username: string;
}

export function signSession(username: string): string {
  return jwt.sign({ username }, env.JWT_SECRET, {
    expiresIn: `${env.SESSION_TTL_HOURS}h`
  });
}

export function setSessionCookie(res: Response, token: string) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: "strict",
    maxAge: env.SESSION_TTL_HOURS * 3600 * 1000
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: "strict"
  });
}

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies[COOKIE_NAME];
  if (!token) {
    return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentication required" } });
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as SessionPayload;
    (req as any).user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: { code: "INVALID_TOKEN", message: "Session expired or invalid" } });
  }
}

export function verifyAdminPassword(password: string): boolean {
  try {
    return bcrypt.compareSync(password, env.ADMIN_PASSWORD_HASH);
  } catch (err) {
    logger.error({ err }, "Error verifying password hash");
    return false;
  }
}
