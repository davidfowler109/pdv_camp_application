/** Match browser origins against server-configured public addresses behind a reverse proxy. */
export function hasApprovedOrigin(request: Request, configured = process.env.PDV_PUBLIC_ORIGINS): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.origin !== origin) return false;
    if (configured !== undefined) {
      const allowed = configured.split(',').map(value => value.trim()).filter(Boolean);
      // A typo must fail closed, rather than silently allowing the internal host.
      if (!allowed.length || allowed.some(value => {
        const url = new URL(value);
        return url.protocol !== 'https:' || url.origin !== value;
      })) return false;
      return allowed.includes(origin);
    }
    return origin === new URL(request.url).origin;
  } catch { return false; }
}
