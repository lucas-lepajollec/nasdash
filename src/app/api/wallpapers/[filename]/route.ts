import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { refuseChange, removeUpload, serveUpload } from '@/lib/uploadResponse';
import { previewFile, uploadFile } from '@/lib/uploads';

type Context = { params: Promise<{ filename: string }> };
const PREVIEW_MAX_BYTES = 300 * 1024;

/** `?preview=1`: its small version when there is one, for the gallery. */
export async function GET(request: NextRequest, { params }: Context) {
  return serveUpload(request, 'wallpapers', (await params).filename, request.nextUrl.searchParams.get('preview') === '1');
}

/** Keeps the small version (JPEG) the administrator's browser drew: the server has no image library. */
export async function PUT(request: NextRequest, { params }: Context) {
  const refused = refuseChange(request, 'Les téléversements sont désactivés dans le bac à sable.');
  if (refused) return refused;
  const { filename } = await params;
  if (!uploadFile('wallpapers', filename)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (Number(request.headers.get('content-length')) > PREVIEW_MAX_BYTES) return NextResponse.json({ error: 'Too large' }, { status: 413 });
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > PREVIEW_MAX_BYTES) return NextResponse.json({ error: 'Too large' }, { status: 413 });
  if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) return NextResponse.json({ error: 'File type not allowed' }, { status: 400 });
  try {
    const target = previewFile(filename);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes, { mode: 0o600 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to save a wallpaper preview:', error);
    return NextResponse.json({ error: 'Failed to save' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  return removeUpload(request, 'wallpapers', (await params).filename);
}
