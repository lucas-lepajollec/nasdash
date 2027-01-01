import { version as productVersion } from '../../package.json';

/**
 * What a new version brings, said once to administrators when they open the
 * dashboard after an update, and again from Settings → Help. One entry per
 * version worth a word: a few things one can go and see, newest first. Its
 * texts are `news.<id>.title` and `.text`. Fixes belong to the changelog.
 */
export interface NewsItem { id: string; /** `lucide:` name. */ icon: string; /** The page of the settings that holds it. */ settings?: string }
export interface News { version: string; items: readonly NewsItem[] }
export const NEWS: readonly News[] = [
  { version: '0.6.0', items: [
    { id: 'agents', icon: 'Bot', settings: 'ai-access' },
    { id: 'aiPages', icon: 'LayoutDashboard', settings: 'ai-access' },
    { id: 'lock', icon: 'Lock' },
    { id: 'tidy', icon: 'Puzzle', settings: 'integrations' },
    { id: 'icons', icon: 'Sun', settings: 'media' },
  ] },
];
/** What is being thought about: `news.next.<id>`, a few words each. Nothing dated, nothing promised. */
export const COMING = ['localAi', 'quotas', 'mobile'] as const;

const REPOSITORY = 'https://github.com/lucas-lepajollec/nasdash';
/** Where the project is talked about. */
export const COMMUNITY = {
  repository: REPOSITORY,
  /** Questions, ideas, dashboards to show. */
  forum: `${REPOSITORY}/discussions`,
  bug: `${REPOSITORY}/issues/new?template=bug_report.md`,
  issues: `${REPOSITORY}/issues`,
  changes: `${REPOSITORY}/releases`,
} as const;

const numbers = (version: string) => (/^(\d+)\.(\d+)\.(\d+)/.exec(version)?.slice(1).map(Number) ?? [0, 0, 0]);
export function isNewer(a: string, b: string): boolean {
  const one = numbers(a), other = numbers(b), at = one.findIndex((part, index) => part !== other[index]);
  return at >= 0 && one[at] > other[at];
}
/** What to say after an update: the newest entry of the versions installed since the last one read. */
export const newsSince = (seen: string | undefined, current = productVersion): News | undefined => NEWS.find(entry => !isNewer(entry.version, current) && isNewer(entry.version, seen ?? '0.0.0'));
