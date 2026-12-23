/** "1 lesson", "6 lessons" */
export function countLessons(n: number): string {
  return `${n} ${n === 1 ? 'lesson' : 'lessons'}`;
}
