import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { env } from '../config/env.js'

const BCRYPT_ROUNDS = 12

export const hashPassword = (plain: string) => bcrypt.hash(plain, BCRYPT_ROUNDS)
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash)

/** Opaque session token: random secret to the client, SHA-256 digest at rest. */
export const createSessionToken = () => randomBytes(32).toString('base64url')

export const hashSessionToken = (token: string) =>
  createHash('sha256').update(`${token}${env.SESSION_SECRET}`).digest('hex')

/** One-way, salted digest so logs can correlate addresses without storing them. */
export const hashIp = (ip: string | undefined) =>
  ip ? createHash('sha256').update(`${ip}${env.SESSION_SECRET}`).digest('hex').slice(0, 32) : null

export function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB)
}
