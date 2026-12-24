/** Working out badges from what a learner has actually done. */

export type BadgeKind = 'lessons' | 'streak' | 'repos' | 'level';

/** What a learner has so far, for each kind of badge */
export type BadgeStats = Record<BadgeKind, number>;

interface BadgeRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  /** { type: "lessons" | "streak" | "repos", value: number }, stored as JSON */
  condition: unknown;
}

export interface BadgeStop {
  id: string;
  slug: string;
  name: string;
  description: string;
  target: number;
  unlocked: boolean;
  /** How much of the stretch leading up to this badge is covered, from 0 to 1 */
  fill: number;
}

export interface BadgeLine {
  kind: BadgeKind;
  value: number;
  stops: BadgeStop[];
}

const KINDS: readonly BadgeKind[] = ['lessons', 'repos', 'streak', 'level'];

/**
 * What a badge asks for. Level badges are read from their slug ("level-5")
 * because the XP stored with them comes from an older level formula.
 */
export function badgeGoal(badge: Pick<BadgeRow, 'slug' | 'condition'>): { kind: BadgeKind; target: number } | null {
  const level = /^level-(\d+)$/.exec(badge.slug);
  if (level) return { kind: 'level', target: Number(level[1]) };

  const { type, value } = (badge.condition ?? {}) as { type?: unknown; value?: unknown };
  const kind = KINDS.find((k) => k === type);
  if (!kind || typeof value !== 'number' || value <= 0) return null;
  return { kind, target: value };
}

/**
 * Groups badges into one line per kind, in order of how much they ask for.
 * A badge counts as unlocked once it has been awarded or its target is met.
 */
export function badgeLines(
  badges: readonly BadgeRow[],
  stats: BadgeStats,
  awardedIds: ReadonlySet<string>,
): BadgeLine[] {
  return KINDS.map((kind) => {
    const value = stats[kind];
    const goals = badges
      .flatMap((badge) => {
        const goal = badgeGoal(badge);
        return goal?.kind === kind ? [{ badge, target: goal.target }] : [];
      })
      .sort((a, b) => a.target - b.target);

    // Everyone starts at level 1 and at nothing of everything else
    let from = kind === 'level' ? 1 : 0;
    const stops = goals.map(({ badge: { id, slug, name, description }, target }) => {
      const unlocked = awardedIds.has(id) || value >= target;
      const covered = target > from ? (value - from) / (target - from) : 0;
      from = target;
      return { id, slug, name, description, target, unlocked, fill: unlocked ? 1 : Math.max(0, covered) };
    });
    return { kind, value, stops };
  }).filter((line) => line.stops.length > 0);
}
