/**
 * Whether anyone can download this GitHub repository without signing in.
 *
 * Asks the way git does, and never with a token: the server's GITHUB_TOKEN can see
 * repositories that the person importing one can't. Throws when GitHub gives no
 * clear answer.
 */
export async function isPublicRepository(fullName: string): Promise<boolean> {
  const res = await fetch(`https://github.com/${fullName}.git/info/refs?service=git-upload-pack`, {
    // Keeps the answer short. Older versions of git's protocol list every branch and tag.
    headers: { 'Git-Protocol': 'version=2' },
    cache: 'no-store',
  });
  if (res.status === 429 || res.status >= 500) throw new Error(`GitHub answered ${res.status}`);
  return res.ok;
}
