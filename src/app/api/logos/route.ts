import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { readConfig } from '@/lib/config';
import { refuseChange } from '@/lib/uploadResponse';
import { deleteUpload, listUploads, usedUploads } from '@/lib/uploads';

/** The logos and icons, each with whether something saved still uses it. */
export async function GET(request: NextRequest) {
  const authError = checkAdmin(request);
  if (authError) return authError;
  try {
    const files = listUploads('logos');
    const used = usedUploads(files.map(file => file.name), readConfig());
    return NextResponse.json({ files: files.map(file => ({ ...file, used: used.has(file.name) })) });
  } catch (error) {
    console.error('Failed to list logos:', error);
    return NextResponse.json({ error: 'Failed to list files' }, { status: 500 });
  }
}

/** Deletes the logos of `names` that nothing uses any more: checked here again, whatever the page believed. */
export async function DELETE(request: NextRequest) {
  const refused = refuseChange(request, 'La suppression de fichiers est désactivée dans le bac à sable.');
  if (refused) return refused;
  const body = await request.json().catch(() => null) as { names?: unknown } | null;
  if (!Array.isArray(body?.names) || !body.names.every(name => typeof name === 'string')) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  try {
    const asked = new Set<string>(body.names);
    const files = listUploads('logos').map(file => file.name).filter(name => asked.has(name));
    const used = usedUploads(files, readConfig());
    const deleted = files.filter(name => !used.has(name) && deleteUpload('logos', name));
    return NextResponse.json({ deleted });
  } catch (error) {
    console.error('Failed to delete unused logos:', error);
    return NextResponse.json({ error: 'Failed to delete files' }, { status: 500 });
  }
}
