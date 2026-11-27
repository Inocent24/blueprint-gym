import { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config';
import { pool } from './db';
import { nowMs } from './clock';
import { HttpError } from './util';

export type Role = 'owner' | 'manager';
export type Account = { id: string; full_name: string; phone: string; email: string | null; role: Role };

declare global {
  namespace Express {
    interface Request {
      owner?: Account;
      tokenExp?: number;
    }
  }
}

export const COOKIE = 'bg_token';
const COOKIE_OPTS = { httpOnly: true, sameSite: 'lax' as const, secure: config.cookieSecure, path: '/' };

// Compared against when the account does not exist, so a miss takes as long as a hit.
export const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

export function signToken(o: { id: string; role: string; token_version: number }): string {
  const iat = Math.floor(nowMs() / 1000);
  return jwt.sign({ sub: o.id, role: o.role, tv: o.token_version, iat, exp: iat + config.tokenTtlSec }, config.jwtSecret, { algorithm: 'HS256' });
}

export function setSessionCookie(res: Response, token: string) {
  res.cookie(COOKIE, token, { ...COOKIE_OPTS, maxAge: config.tokenTtlSec * 1000 });
}
export function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE, COOKIE_OPTS);
}

/** Verifies the cookie, checks the account is active and the token version matches. Re-issues the cookie when < 6h are left. */
export async function authenticate(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[COOKIE];
    if (!token) throw new HttpError(401, 'Not logged in');
    let p: { sub: string; role: string; tv: number; exp: number };
    try {
      p = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], clockTimestamp: Math.floor(nowMs() / 1000) }) as any;
    } catch {
      throw new HttpError(401, 'Session expired');
    }
    const r = await pool.query(
      'SELECT id, full_name, phone, email, role, is_active, token_version FROM owners WHERE id = $1', [p.sub]);
    const o = r.rows[0];
    if (!o || !o.is_active) throw new HttpError(401, 'Account disabled');
    if (o.token_version !== p.tv || o.role !== p.role) throw new HttpError(401, 'Session expired');
    req.owner = { id: o.id, full_name: o.full_name, phone: o.phone, email: o.email, role: o.role };
    req.tokenExp = p.exp;
    if (p.exp - Math.floor(nowMs() / 1000) < config.tokenRenewBelowSec) {
      setSessionCookie(res, signToken({ id: o.id, role: o.role, token_version: o.token_version }));
    }
    next();
  } catch (e) {
    next(e);
  }
}

export const requireOwner = (req: Request, _res: Response, next: NextFunction) =>
  next(req.owner?.role === 'owner' ? undefined : new HttpError(403, 'Only the owner can do this'));
