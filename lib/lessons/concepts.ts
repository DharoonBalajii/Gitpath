import type { Prisma } from '@prisma/client';
import { patternById, type PatternId } from '../logic/patterns/catalogue';

/** Progress on an idea is kept like progress on any other concept, which needs a row to refer to. */
export async function ensureConcepts(client: Prisma.TransactionClient, patterns: PatternId[]): Promise<void> {
  if (!patterns.length) return;
  await client.concept.createMany({
    data: patterns.map((id) => {
      const pattern = patternById(id);
      return { slug: id, name: pattern.name, category: 'logic', description: pattern.what, difficulty: 'INTERMEDIATE' as const };
    }),
    skipDuplicates: true,
  });
}
