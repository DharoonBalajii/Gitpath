import type { LogicTarget } from './select';

const HTTP_METHOD = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/;

/** What to call a function in a sentence. In Next.js every route is a GET or a POST, so those get their address too. */
export function nameOf({ name, path }: Pick<LogicTarget, 'name' | 'path'>): string {
  const route = HTTP_METHOD.test(name) && /(?:^|\/)app\/(.+)\/route\.\w+$/.exec(path)?.[1];
  if (!route) return name;
  // A folder in brackets is only there to group things, and isn't part of the address
  return `${name} /${route.split('/').filter((part) => !/^\(.*\)$/.test(part)).join('/')}`;
}
