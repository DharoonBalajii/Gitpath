/** Extract a session token from an `Authorization: Bearer <token>` header (mobile app). */
export function bearerToken(authorization: string | null | undefined): string | null {
  if (!authorization?.startsWith('Bearer ')) return null;
  const token = authorization.slice(7).trim();
  return token.length >= 32 && token.length <= 128 ? token : null;
}
