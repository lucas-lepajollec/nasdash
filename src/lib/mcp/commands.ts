/**
 * What an agent is told to run on its own computer (`agentPage.ts`). Its key
 * stays in a file named after it, out of its conversation: two agents of the
 * same computer each keep theirs.
 */
export const handleOf = (name: string) => name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'agent';
export const keyFile = (handle: string) => `~/.config/nasdash/${handle}`;
export const withKey = (handle: string) => `-H "Authorization: Bearer $(cat ${keyFile(handle)})"`;
export const pictureCommand = (address: string, handle: string) => `curl -sS ${withKey(handle)} --data-binary @picture.png ${address}/api/agent/picture`;
export const waitCommand = (address: string, handle: string, id: string) => `curl -sSN ${withKey(handle)} "${address}/api/agent/wait?id=${id}"`;
