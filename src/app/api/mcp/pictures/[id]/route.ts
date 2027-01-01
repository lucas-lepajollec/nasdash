import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { pictureOf } from '@/lib/mcp/pictures';

/** A picture an assistant sent with a question: administrators only, and never anything but a picture. */
export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = checkAdmin(request);
  if (denied) return denied;
  const picture = pictureOf((await params).id);
  if (!picture) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(picture.bytes), { headers: { 'Content-Type': picture.type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } });
}
