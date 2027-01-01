import { enter, refusal, words } from '@/lib/mcp/door';
import { keepPicture, PICTURE_BYTES } from '@/lib/mcp/pictures';
import { mayDo, actionOf } from '@/lib/mcp/areas';

/** A picture to have chosen (`ask_person`): the file as it is, its id as the answer. */
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  const entry = enter(request);
  if ('refused' in entry) return refusal(entry.refused);
  const { access } = entry.who;
  if (mayDo(access, actionOf('talk.ask')!) === 'never') return words('This access may not ask questions.', 403);
  const tooLong = () => words(`A picture is ${PICTURE_BYTES / 1024 / 1024} MB at most: make it smaller.`, 413);
  if (Number(request.headers.get('content-length') ?? 0) > PICTURE_BYTES) return tooLong();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (request.body ?? []) as unknown as AsyncIterable<Uint8Array>) { size += chunk.length; if (size > PICTURE_BYTES) return tooLong(); chunks.push(chunk); }
  const id = keepPicture(access.id, Buffer.concat(chunks));
  return id ? words(id) : words('Send a PNG, JPEG or WebP file.', 415);
}
