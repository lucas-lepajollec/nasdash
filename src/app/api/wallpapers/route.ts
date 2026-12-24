import fs from 'node:fs';
import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { readConfig } from '@/lib/config';
import { listUploads, previewFile } from '@/lib/uploads';

/** The uploaded wallpapers, each with whether its small version exists. */
export async function GET(request: NextRequest) {
  const authError = checkAdmin(request);
  if (authError) return authError;
  try {
    readConfig(); // Separates the wallpapers of an older version first.
    return NextResponse.json({ files: listUploads('wallpapers').map(file => ({ ...file, preview: fs.existsSync(previewFile(file.name)) })) });
  } catch (error) {
    console.error('Failed to list wallpapers:', error);
    return NextResponse.json({ error: 'Failed to list files' }, { status: 500 });
  }
}
