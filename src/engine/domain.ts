import { PUBLIC_DNS_HOSTNAMES } from '../constants/defaults';

const IPV4_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function isIPv4(raw: string): boolean {
  const value = raw.trim();
  const match = value.match(IPV4_REGEX);
  if (!match) return false;
  for (let i = 1; i <= 4; i++) {
    const octet = Number(match[i]);
    if (octet < 0 || octet > 255) return false;
  }
  return true;
}

export function isIPv6(raw: string): boolean {
  let value = raw.trim();
  if (value.startsWith('[') && value.endsWith(']')) {
    value = value.slice(1, -1);
  }
  if (!value.includes(':')) return false;
  if (/[^0-9a-fA-F:.]/.test(value)) return false;
  // Reject triple colons or more than one "::"
  if (value.includes(':::')) return false;
  if (value.split('::').length > 2) return false;
  const parts = value.split(':').filter((p) => p.length > 0);
  if (parts.length === 0 || parts.length > 8) return false;
  return true;
}

export function isIpAddress(raw: string): boolean {
  return isIPv4(raw) || isIPv6(raw);
}

export function normalizeDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/\.+$/, '');
}

/**
 * Checks whether a value is a non-IP domain name (including Mihomo wildcard domains
 * like *.example.com or +.example.com). Excludes pure IPv4/IPv6 and localhost.
 */
export function isDomainName(raw: string): boolean {
  const normalized = normalizeDomain(raw);
  if (!normalized) return false;
  if (normalized === 'localhost') return false;
  if (isIpAddress(normalized)) return false;
  if (/[\s/:@#?]/.test(normalized)) return false;
  if (!normalized.includes('.')) return false;

  // Allow optional Mihomo wildcard prefixes: "+.", "*.", "."
  const stripped = normalized.replace(/^(\+\.|\*\.|\.)/, '');
  if (!stripped || stripped.startsWith('.') || stripped.includes('..')) return false;

  // Must contain valid hostname characters (or wildcard *)
  if (!/^[a-z0-9*.-]+$/.test(stripped)) return false;
  // Reject strings that are just IP after wildcard stripping
  if (isIpAddress(stripped)) return false;

  return true;
}

export interface ParsedDnsUrl {
  scheme: 'https' | 'tls' | 'quic';
  hostname: string;
  raw: string;
}

/**
 * Parses Mihomo encrypted DNS entries starting with https://, tls://, or quic://.
 * Normalizes the protocol temporarily to https:// so WHATWG URL parsing handles
 * ports, IPv6 brackets, paths, and #fragments consistently across all JS engines.
 */
export function parseEncryptedDnsUrl(entry: string): ParsedDnsUrl | null {
  const trimmed = entry.trim();
  const schemeMatch = trimmed.match(/^(https|tls|quic):\/\//i);
  if (!schemeMatch) return null;

  const scheme = schemeMatch[1].toLowerCase() as 'https' | 'tls' | 'quic';
  const normalizedForUrl = `https://${trimmed.slice(schemeMatch[0].length)}`;

  try {
    const parsed = new URL(normalizedForUrl);
    let hostname = parsed.hostname.toLowerCase();
    if (hostname.startsWith('[') && hostname.endsWith(']')) {
      hostname = hostname.slice(1, -1);
    }
    if (!hostname) return null;
    return { scheme, hostname, raw: trimmed };
  } catch {
    return null;
  }
}

/**
 * Returns true if the DNS nameserver entry is a dedicated encrypted DNS server
 * (https://, tls://, quic://) whose hostname is NOT in the public DNS list.
 */
export function isDedicatedDohEntry(entry: string): boolean {
  const parsed = parseEncryptedDnsUrl(entry);
  if (!parsed) return false;
  return !PUBLIC_DNS_HOSTNAMES.has(parsed.hostname);
}
