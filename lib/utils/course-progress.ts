interface WithLessons {
  lessons: readonly unknown[];
}
type LessonOf<M extends WithLessons> = M['lessons'][number];

export interface CourseProgress<M extends WithLessons> {
  total: number;
  done: number;
  /** Whole percent, 0 to 100 */
  pct: number;
  /** The first lesson not done yet, in course order. Null once everything is done. */
  next: { lesson: LessonOf<M>; module: M; moduleIndex: number } | null;
}

/** How far through a course someone is, worked out from the lessons they've finished. */
export function courseProgress<M extends WithLessons>(
  modules: readonly M[],
  isDone: (lesson: LessonOf<M>) => boolean,
): CourseProgress<M> {
  let total = 0;
  let done = 0;
  let next: CourseProgress<M>['next'] = null;

  modules.forEach((module, moduleIndex) => {
    for (const lesson of module.lessons) {
      total++;
      if (isDone(lesson)) done++;
      else next ??= { lesson, module, moduleIndex };
    }
  });

  return { total, done, pct: total === 0 ? 0 : Math.round((done / total) * 100), next };
}

/**
 * Where to go after a lesson: the next one still to do, or failing that an
 * earlier one that was skipped. Null when every other lesson is done.
 */
export function lessonAfter<L extends { id: string; done: boolean }>(
  lessons: readonly L[],
  currentId: string,
): L | null {
  const index = lessons.findIndex((lesson) => lesson.id === currentId);
  const later = lessons.slice(index + 1);
  const earlier = lessons.slice(0, Math.max(0, index));
  return [...later, ...earlier].find((lesson) => !lesson.done) ?? null;
}
