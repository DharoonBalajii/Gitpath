/** Words that are written in their own way wherever they appear */
const SPELLINGS: Record<string, string> = {
  ai: 'AI', api: 'API', cd: 'CD', ci: 'CI', cli: 'CLI', cors: 'CORS', crud: 'CRUD', css: 'CSS', db: 'DB',
  dns: 'DNS', docker: 'Docker', dom: 'DOM', github: 'GitHub', graphql: 'GraphQL', html: 'HTML', http: 'HTTP',
  https: 'HTTPS', javascript: 'JavaScript', json: 'JSON', jsx: 'JSX', jwt: 'JWT', nextjs: 'Next.js',
  nodejs: 'Node.js', oauth: 'OAuth', orm: 'ORM', postgresql: 'PostgreSQL', prisma: 'Prisma', python: 'Python',
  react: 'React', redis: 'Redis', rest: 'REST', sql: 'SQL', sse: 'SSE', ssr: 'SSR', typescript: 'TypeScript',
  ui: 'UI', url: 'URL', zod: 'Zod',
};

/** A concept's name in the middle of a sentence: "rest-api" becomes "REST API", "job-queue" becomes "job queue". */
export function conceptPhrase(slug: string): string {
  return slug
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => SPELLINGS[word.toLowerCase()] ?? word.toLowerCase())
    .join(' ');
}

/** Turns a concept's slug into a name: "rest-api" becomes "REST API", "job-queue" becomes "Job queue". */
export function conceptName(slug: string): string {
  const phrase = conceptPhrase(slug);
  const [first = ''] = phrase.split(' ');
  // Leave a known spelling alone, otherwise start with a capital
  return SPELLINGS[first.toLowerCase()] ? phrase : phrase.charAt(0).toUpperCase() + phrase.slice(1);
}
