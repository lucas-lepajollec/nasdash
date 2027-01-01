import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
const state = vi.hoisted(() => ({ admin: true, demo: false, settings: {} as Record<string, unknown>, written: [] as unknown[] }));
vi.mock('@/lib/config', () => ({ readConfig: () => ({ settings: { ...state.settings } }), writeConfig: (config: unknown) => { state.written.push(config); return true; } }));
vi.mock('@/lib/auth', () => ({ checkAdmin: () => state.admin ? null : NextResponse.json({ error: 'widgets.error.unauthorized' }, { status: 401 }) }));
vi.mock('@/lib/demoMode', () => ({ isDemoMode: () => state.demo }));
import { GET, POST } from './route';
import { normalizeSetupCode } from '@/components/welcome/WelcomeShell';

const post = (body: unknown) => new NextRequest('http://nasdash.example.com/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
beforeEach(() => { state.admin = true; state.demo = false; state.settings = {}; state.written = []; });

describe('setup route', () => {
  it('tells anyone whether the installation is new, and dresses the screen like the dashboard', async () => {
    const own = { id: 'custom-abcd', name: 'Mine', colors: { background: '#101010', card: '#181818', text: '#eeeeee', accent: '#ff8800', green: '#00aa55', yellow: '#ccaa00', orange: '#dd7700', red: '#cc3333', blue: '#3377cc', purple: '#8855cc' } };
    const look = { backgroundImage: '/wallpapers/nasdash-mist.jpg', theme: 'custom-abcd', mode: 'light', accentColor: '#ff8800', accentPresence: 'strong', cardOpacity: 0.7, surfaceBlur: 12, wallpaperDim: 0.3, borderRadius: 20, hideOutlines: true, interfaceFont: 'sans' };
    state.settings = { ...look, setupPending: true, uiLanguage: 'fr', title: 'Private title', customCss: 'body{}', customThemes: [own, { ...own, id: 'custom-other' }] };
    // Everything Appearance decides, and nothing else: not the title, nor the themes that are not worn.
    expect(await (await GET()).json()).toEqual({ pending: true, language: 'fr', look: { ...look, customThemes: [expect.objectContaining({ id: 'custom-abcd' })] } });
    // An uploaded wallpaper goes through its own route, which serves that single image.
    state.settings = { backgroundImage: '/api/logos/holiday.jpg', mobileWallpaper: '/api/logos/phone.png' };
    expect(await (await GET()).json()).toMatchObject({ pending: false, look: { backgroundImage: '/api/setup/wallpaper', mobileWallpaper: '/api/setup/wallpaper?screen=mobile' } });
    // No wallpaper on the dashboard: none on the sign-in screen either (the theme's background shows).
    state.settings = { theme: 'rose-pine-dark' };
    expect((await (await GET()).json()).look).toEqual({ theme: 'rose-pine-dark' });
    state.settings = { setupPending: true }; state.demo = true;
    expect((await (await GET()).json()).pending).toBe(false);
  });
  it('lets the administrator only complete the guide', async () => {
    state.admin = false;
    expect((await POST(post({ action: 'complete' }))).status).toBe(401);
    state.admin = true;
    expect((await POST(post({ action: 'other' }))).status).toBe(400);
    state.settings = { setupPending: true, title: 'kept' };
    expect(await (await POST(post({ action: 'complete' }))).json()).toEqual({ pending: false });
    expect(state.written).toEqual([{ settings: { title: 'kept', newsSeen: expect.stringMatching(/^\d+\.\d+\.\d+$/) } }]);
  });
});

describe('setup code', () => {
  it('accepts the code typed loosely and leaves a chosen password alone', () => {
    expect(normalizeSetupCode(' abcd efgh jkmn ')).toBe('ABCD-EFGH-JKMN');
    expect(normalizeSetupCode('ABCDEFGHJKMN')).toBe('ABCD-EFGH-JKMN');
    expect(normalizeSetupCode('my own long password')).toBe('my own long password');
  });
});
