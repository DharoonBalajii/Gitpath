/**
 * "owner/name" as part of an address. Whatever is in the name stays part of the name, so a request
 * can't end up anywhere else.
 */
export function repositoryPath(fullName: string): string {
  const [owner = '', name = ''] = fullName.split('/');
  return `${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
}

/**
 * Whether anyone can download this GitHub repository without signing in.
 *
 * Asks the way git does, and never with a token: the server's GITHUB_TOKEN can see
 * repositories that the person importing one can't. Throws when GitHub gives no
 * clear answer.
 */
export async function isPublicRepository(fullName: string): Promise<boolean> {
  const res = await fetch(`https://github.com/${repositoryPath(fullName)}.git/info/refs?service=git-upload-pack`, {
    // Keeps the answer short. Older versions of git's protocol list every branch and tag.
    headers: { 'Git-Protocol': 'version=2' },
    cache: 'no-store',
  });
  if (res.status === 429 || res.status >= 500) throw new Error(`GitHub answered ${res.status}`);
  return res.ok;
}
