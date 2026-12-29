export function clientOrigin(env: NodeJS.ProcessEnv): string {
  const production = env.NODE_ENV === 'production';
  const raw = env.CLIENT_URL?.trim() || (production ? '' : 'http://localhost:5173');
  const invalid = new Error('CLIENT_URL must be a single frontend origin with HTTPS in production');
  if (!URL.canParse(raw)) throw invalid;
  const url = new URL(raw);
  if ((url.protocol !== 'https:' && (production || url.protocol !== 'http:')) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      url.hostname.includes('*')) throw invalid;
  return url.origin;
}
