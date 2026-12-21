import 'server-only'
import { getIP } from 'better-auth/api'
import { authOptions } from './auth/options.ts'
import { consume } from './db/queries/rate-limit.ts'

export const throttled = 'Too many attempts. Wait a minute and try again.'

export async function limitAttempts(requestHeaders: Headers, action: string, max = 5): Promise<boolean> {
  const client = getIP(requestHeaders, authOptions) ?? 'unknown'
  const { allowed } = await consume(`action:${action}:${client}`, { window: 60, max })
  return allowed
}
