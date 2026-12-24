import type { NextRequest } from 'next/server';
import { removeUpload, serveUpload } from '@/lib/uploadResponse';

type Context = { params: Promise<{ filename: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  return serveUpload(request, 'logos', (await params).filename);
}

export async function DELETE(request: NextRequest, { params }: Context) {
  return removeUpload(request, 'logos', (await params).filename);
}
