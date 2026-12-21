import assert from 'node:assert/strict'
import { after, beforeEach, describe, it } from 'node:test'
import { betterAuth } from 'better-auth'
import { authOptions } from './auth/options.ts'
import { pool } from './db/pool.ts'
import { resetDatabase } from './db/test-support.ts'
import { limitAttempts } from './rate-limit.ts'

after(() => pool.end())
beforeEach(resetDatabase)

const from = (clientHeaders: Record<string, string>) => new Headers(clientHeaders)

describe('limitAttempts', () => {
  it('gives each client IP its own budget', async () => {
    assert.equal(await limitAttempts(from({ 'x-real-ip': '203.0.113.1' }), 'test', 1), true)
    assert.equal(await limitAttempts(from({ 'x-real-ip': '203.0.113.1' }), 'test', 1), false)
    assert.equal(await limitAttempts(from({ 'x-real-ip': '203.0.113.2' }), 'test', 1), true)
  })

  it('ignores a forwarded-for value the client chose', async () => {
    const first = from({ 'x-real-ip': '203.0.113.1', 'x-forwarded-for': '198.51.100.1' })
    const forged = from({ 'x-real-ip': '203.0.113.1', 'x-forwarded-for': '198.51.100.2' })

    assert.equal(await limitAttempts(first, 'test', 1), true)
    assert.equal(await limitAttempts(forged, 'test', 1), false)
  })

  it('keys on the same client as Better Auth', async () => {
    const client = { 'x-real-ip': '2001:db8:0:0:1::7' }
    await limitAttempts(from(client), 'test')
    await betterAuth(authOptions).handler(
      new Request(new URL('/api/auth/sign-in/email', authOptions.baseURL), {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...client },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'a-long-enough-password' }),
      }),
    )

    const { rows } = await pool.query<{ key: string }>('SELECT key FROM rate_limits ORDER BY key')
    assert.deepEqual(
      rows.map((row) => row.key),
      ['2001:0db8:0000:0000:0000:0000:0000:0000|/sign-in/email', 'action:test:2001:0db8:0000:0000:0000:0000:0000:0000'],
    )
  })
})
