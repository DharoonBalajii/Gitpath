import { z } from 'zod';

const ADDRESS = /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])?([\w-]+)\/([\w.-]+)(?:[/?#].*)?$/i;

/**
 * "owner/name" from whatever someone typed or copied: the address of any page of a project, with or
 * without https://, or the address that git uses. Null if it's something else.
 */
export function readRepositoryName(text: string): string | null {
  const [, owner, repo] = ADDRESS.exec(text.trim()) ?? [];
  const name = repo?.replace(/\.git$/i, '');
  return owner && name && !/^\.+$/.test(name) ? `${owner}/${name}` : null;
}

export const importRepositorySchema = z
  .object({ url: z.string().max(500, 'That address is too long.') })
  .transform(({ url }, ctx) => {
    const fullName = readRepositoryName(url);
    if (fullName) return { fullName };
    ctx.addIssue({ code: 'custom', message: 'That isn’t a GitHub repository. Its address looks like github.com/owner/repo.' });
    return z.NEVER;
  });

export type ImportRepositoryInput = z.infer<typeof importRepositorySchema>;

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
