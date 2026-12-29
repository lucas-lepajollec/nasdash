import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth', () => ({
  readUsers: vi.fn(),
  verifyPassword: vi.fn(),
  generateToken: vi.fn(),
  isSecureRequest: vi.fn(),
}));

import { generateToken, readUsers } from '@/lib/auth';
import { POST } from './route';

const originalDemoMode = process.env.NASDASH_DEMO_MODE;

afterEach(() => {
  if (originalDemoMode === undefined) delete process.env.NASDASH_DEMO_MODE;
  else process.env.NASDASH_DEMO_MODE = originalDemoMode;
});
describe('public demo login', () => {
  it('plays signing in without ever looking at a real account', async () => {
    process.env.NASDASH_DEMO_MODE = 'true';
    const signIn = (username: string, password: string) => POST(new Request('http://localhost/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) }) as never);
    expect((await signIn('admin', 'admin')).status).toBe(401);
    const response = await signIn('demo', 'demo');
    expect(response.status).toBe(200);
    // Who the visitor pretends to be, and no session.
    expect(response.headers.get('set-cookie')).toContain('nasdash_demo_account=demo');
    expect(response.headers.get('set-cookie')).not.toContain('nasdash_session');
    expect(readUsers).not.toHaveBeenCalled();
    expect(generateToken).not.toHaveBeenCalled();
  });
});
