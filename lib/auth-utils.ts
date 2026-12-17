import { hash, compare } from "bcrypt-ts"
import { randomBytes } from "crypto"

export async function hashPassword(password: string) {
  return hash(password, 10)
}

export async function verifyPassword(password: string, hashedPassword: string) {
  return compare(password, hashedPassword)
}

export async function generateSystemPasswordHash() {
  const systemPassword = randomBytes(24).toString("hex")
  return hashPassword(systemPassword)
}

export function generateDefaultUserPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"
  const bytes = randomBytes(6)
  let suffix = ""
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length]
  }
  return `TH@${suffix}`
}
