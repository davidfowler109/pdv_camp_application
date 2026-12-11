/** Match browser origins against server-configured public addresses behind a reverse proxy. */
export function hasApprovedOrigin(request: Request, configured = process.env.PDV_PUBLIC_ORIGINS, localDemo = process.env.PDV_LOCAL_DEMO === '1'): boolean {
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
    const internal = new URL(request.url);
    if (origin === internal.origin) return true;
    // next dev may build its URL with 127.0.0.1 while the browser uses localhost.
    // Only accept that alias in the local fictional demo, on the exact same port.
    const loopback = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
    return localDemo && loopback(internal.hostname) && loopback(parsed.hostname)
      && internal.protocol === parsed.protocol && internal.port === parsed.port
      && request.headers.get('host')?.toLowerCase() === parsed.host;
  } catch { return false; }
}
