import { NextResponse } from 'next/server';
import { readConfig } from '@/lib/config';
import { checkReadAccess, READ_ACCESS } from '@/lib/access';
import { isDemoMode } from '@/lib/demoMode';
import { latestInstance } from '@/integrations/instances';
import { MESH_TYPES } from '@/lib/widgetData/contracts';
import { resolveWidgetSettings } from '@/lib/widgetData/resolve';
import { queryDraft } from '@/lib/widgetData/services';
import { fetchHeadscaleDevices } from '@/integrations/headscale/collect';
import { fetchTailscaleDevices, TailscaleError } from '@/integrations/tailscale/collect';

/**
 * The devices of a private network (Tailscale or Headscale): the one the widget
 * asking chose, looked up in its saved settings (`widgetId`; an administrator
 * may preview unsaved ones), else the connection saved last.
 */
export async function GET(request: Request) {
  try {
    const config = readConfig();
    const access = checkReadAccess(
      request,
      config.settings?.securityMode || 'public',
      READ_ACCESS.tailscale
    );
    if (access.error) return access.error;

    if (isDemoMode()) {
      return NextResponse.json({
        simulated: true,
        tailnet: 'nasdash-demo',
        clientId: '',
        devices: [
          { id: 'demo-ts-1', hostname: 'atlas-nas', os: 'linux', ip: '100.64.0.10', online: true, isSelf: true },
          { id: 'demo-ts-2', hostname: 'orion-compute', os: 'linux', ip: '100.64.0.20', online: true, isSelf: false },
          { id: 'demo-ts-3', hostname: 'travel-laptop', os: 'windows', ip: '100.64.0.30', online: false, lastSeen: '2026-08-10T18:20:00.000Z', isSelf: false },
          { id: 'demo-ts-4', hostname: 'pocket-phone', os: 'iOS', ip: '100.64.0.40', online: true, isSelf: false },
          { id: 'demo-ts-5', hostname: 'studio-mac', os: 'macOS', ip: '100.64.0.50', online: true, isSelf: false },
          { id: 'demo-ts-6', hostname: 'edge-pi', os: 'linux', ip: '100.64.0.60', online: true, isSelf: false },
          { id: 'demo-ts-7', hostname: 'family-tablet', os: 'android', ip: '100.64.0.70', online: false, lastSeen: '2026-08-12T09:05:00.000Z', isSelf: false },
        ],
      });
    }

    const url = new URL(request.url), widgetId = url.searchParams.get('widgetId');
    let chosen: unknown;
    if (widgetId) {
      const lookup = resolveWidgetSettings(request, widgetId, 'tailscale', queryDraft(url));
      if (!lookup.ok) return NextResponse.json({ error: lookup.error }, { status: lookup.status });
      chosen = lookup.settings.integrationId;
    }
    // Secrets are decrypted server-side. A chosen connection removed since is not replaced by another.
    const instance = chosen == null ? latestInstance(config, MESH_TYPES) : config.integrations?.find(item => item.id === chosen && (MESH_TYPES as readonly string[]).includes(item.type));
    if (chosen != null && !instance) return NextResponse.json({ unconfigured: true, gone: true });
    try {
      if (instance?.type === 'headscale') {
        const url = instance.settings.url ?? '';
        const apiKey = instance.secrets?.apiKey ?? '';
        const tailnet = url ? new URL(url).host : '';
        if (!url || !apiKey) return NextResponse.json({ unconfigured: true, provider: 'headscale', tailnet, clientId: '' });
        const devices = await fetchHeadscaleDevices({ url, apiKey });
        return NextResponse.json({ provider: 'headscale', devices, tailnet, clientId: '' });
      }
      const tailnet = instance?.settings.tailnet ?? '';
      const clientId = instance?.settings.clientId ?? '';
      const clientSecret = instance?.secrets?.clientSecret ?? '';
      if (!tailnet || !clientId || !clientSecret) {
        return NextResponse.json({ unconfigured: true, provider: 'tailscale', tailnet, clientId });
      }
      const devices = await fetchTailscaleDevices({ tailnet, clientId, clientSecret });
      return NextResponse.json({ provider: 'tailscale', devices, tailnet, clientId });
    } catch (error) {
      if (error instanceof TailscaleError && error.credentialsProblem) {
        return NextResponse.json({ unconfigured: true, error: error.message, provider: instance?.type ?? 'tailscale', tailnet: instance?.settings.tailnet ?? '', clientId: instance?.settings.clientId ?? '' });
      }
      throw error;
    }
  } catch (error) {
    console.error('Tailscale API Error:', error);
    return NextResponse.json({ error: 'Erreur lors de la connexion à Tailscale' }, { status: 500 });
  }
}
