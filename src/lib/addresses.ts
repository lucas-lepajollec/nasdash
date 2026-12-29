/**
 * An address inside a text: a URL, an IP (v4 or v6) or a host name, with its port and path. Host names are told from a
 * word by their ending, so that "v2.1" or "docker-compose.yml" stay; the usual endings of a home network are known.
 */
export const ADDRESS = /\bhttps?:\/\/[^\s"'<>)]+|\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:\/[^\s"'<>)]*)?|\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f:]*[0-9a-f]\b|\b(?:[a-z0-9-]+\.)+(?:arpa|lan|local|home|internal|localdomain|invalid|example|test|ts\.net|com|net|org|io|dev|app|cloud|me|eu|fr|de|es|it|uk|us|be|ch|ca|co|xyz|info|site|online|tech|page|link|ovh|duckdns)\b(?::\d+)?(?:\/[^\s"'<>)]*)?/gi;
