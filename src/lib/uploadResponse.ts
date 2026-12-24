import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { resolveAccessPrincipal } from './access';
import { checkAdmin } from './auth';
import { readConfig } from './config';
import { isDemoMode } from './demoMode';
import { deleteUpload, previewFile, uploadFile, type UploadKind } from './uploads';

const TYPES: Record<string, string> = {
  '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
};

/**
 * An uploaded picture, for whoever may open the dashboard. The browser keeps it but asks every time (`no-cache` and a
 * tag): signed out, it gets a refusal and never its copy; signed in, "not modified" instead of megabytes.
 */
export function serveUpload(request: NextRequest, kind: UploadKind, name: string, preview = false): NextResponse {
  if (!resolveAccessPrincipal(request, readConfig().settings?.securityMode || 'public')) {
    return NextResponse.json({ error: 'Accès non autorisé.' }, { status: 401 });
  }
  const original = uploadFile(kind, name);
  if (!original) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const small = preview ? previewFile(name) : null;
  const file = small && fs.existsSync(small) ? small : original;
  const stat = fs.statSync(file);
  const extension = path.extname(file).toLowerCase();
  const headers = {
    'Cache-Control': 'private, no-cache',
    'ETag': `"${stat.size.toString(36)}-${Math.round(stat.mtimeMs).toString(36)}"`,
    'Vary': 'Cookie',
    'X-Content-Type-Options': 'nosniff',
    ...(extension === '.svg' ? { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {}),
  };
  if (request.headers.get('if-none-match')?.replace(/^W\//, '') === headers.ETag) return new NextResponse(null, { status: 304, headers });
  return new NextResponse(new Uint8Array(fs.readFileSync(file)), { headers: { ...headers, 'Content-Type': TYPES[extension] ?? 'application/octet-stream' } });
}

/** Refuses what changes the files: in the demo, and to anyone but an administrator. */
export function refuseChange(request: NextRequest, demoMessage: string): NextResponse | null {
  return isDemoMode() ? NextResponse.json({ error: demoMessage }, { status: 403 }) : checkAdmin(request);
}

export function removeUpload(request: NextRequest, kind: UploadKind, name: string): NextResponse {
  const refused = refuseChange(request, 'La suppression de fichiers est désactivée dans le bac à sable.');
  if (refused) return refused;
  try {
    return deleteUpload(kind, name) ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (error) {
    console.error('Failed to delete file:', error);
    return NextResponse.json({ error: 'Failed to delete file' }, { status: 500 });
  }
}
