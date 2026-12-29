import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { isDemoMode } from '@/lib/demoMode';
import { classifyDockerError, DockerApiHttpError, dockerFailureStatus, validateDockerHostUrl } from '@/lib/dockerClient';
import { listEnvironments } from '@/lib/dockerEnvironments';
import { readBoolean, readEnum, readJsonObject, readString, RequestValidationError } from '@/lib/requestValidation';

export const dynamic = 'force-dynamic';

/**
 * POST /api/docker/environments { connection, url, token, allowSelfSigned? }:
 * the Docker engines a Portainer or Dockhand server manages, to add them as
 * hosts. Administrators only; nothing is stored, and only the key typed is
 * used (a saved one is never sent to an address given here).
 */
export async function POST(request: NextRequest) {
  const denied = checkAdmin(request);
  if (denied) return denied;
  let server: Parameters<typeof listEnvironments>[0];
  try {
    const body = await readJsonObject(request, 16_384);
    const type = readEnum(body, 'connection', ['portainer', 'dockhand'] as const, true)!;
    server = { type, url: readString(body, 'url', { maxLength: 4_096 }) || '', token: readString(body, 'token', { maxLength: 4_096, trim: false }), allowSelfSigned: readBoolean(body, 'allowSelfSigned') };
  } catch (error) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: error instanceof RequestValidationError ? error.status : 400 });
  }
  if (isDemoMode()) return NextResponse.json({ environments: [{ id: '1', name: 'nas' }, { id: '2', name: 'media-server' }, { id: '3', name: 'raspberry' }] });
  try {
    validateDockerHostUrl(server.url);
    return NextResponse.json({ environments: await listEnvironments(server) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const failure = classifyDockerError(error);
    // A refused key is to be typed again; one that may not list the hosts can still reach the one it is told.
    if (error instanceof DockerApiHttpError && error.status === 401) failure.hint = 'docker.environments.badKey';
    if (error instanceof DockerApiHttpError && error.status === 403) failure.hint = 'docker.environments.notTold';
    return NextResponse.json(failure, { status: dockerFailureStatus(failure) });
  }
}
