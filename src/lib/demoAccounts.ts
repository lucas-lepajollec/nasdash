/** The fictional accounts of the public demo: what each may see, and one password that is written on the sign-in screen. */
export interface DemoUser { username: string; role: 'admin' | 'viewer'; allowedTabs: string[]; allowedWidgets: string[] }
/** The accounts a household usually ends up with. An empty list: everything. */
export const DEMO_USERS: readonly DemoUser[] = [
  { username: 'demo', role: 'admin', allowedTabs: [], allowedWidgets: [] },
  { username: 'viewer', role: 'viewer', allowedTabs: [], allowedWidgets: [] },
  { username: 'family', role: 'viewer', allowedTabs: ['media', 'music'], allowedWidgets: ['media'] },
];
export const DEMO_PASSWORD = 'demo';
/** Who the visitor pretends to be: a name, or `SIGNED_OUT`; nobody chosen yet is the administrator. */
export const DEMO_ACCOUNT_COOKIE = 'nasdash_demo_account';
export const SIGNED_OUT = '-';
/** The code of the first start, played again in the demo (`/login?setup`). */
export const DEMO_SETUP_CODE = 'DEMO-DEMO-DEMO';

export const demoAccount = (name: string | undefined): DemoUser | null => (name === SIGNED_OUT ? null : DEMO_USERS.find(user => user.username === name) ?? DEMO_USERS[0]);
export const demoSignIn = (username: string, password: string): DemoUser | null => (password.trim().toLowerCase() === DEMO_PASSWORD ? DEMO_USERS.find(user => user.username === username.trim().toLowerCase()) ?? null : null);
/** Kept for the browser session only, and read by nothing but the demo. */
export const demoAccountCookie = (value: string, secure: boolean) => ({ name: DEMO_ACCOUNT_COOKIE, value, httpOnly: true, secure, path: '/', sameSite: 'lax' as const });
