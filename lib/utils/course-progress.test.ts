import { describe, expect, it } from 'vitest';
import { courseProgress, lessonAfter } from './course-progress';

const course = [
  { title: 'A', lessons: ['a1', 'a2'] },
  { title: 'B', lessons: ['b1', 'b2', 'b3'] },
];
const after = (...done: string[]) => courseProgress(course, (l) => done.includes(l));

describe('courseProgress', () => {
  it('starts at the first lesson', () => {
    const p = after();
    expect(p).toMatchObject({ total: 5, done: 0, pct: 0 });
    expect(p.next).toMatchObject({ lesson: 'a1', moduleIndex: 0 });
  });

  it('moves on to the next module', () => {
    const p = after('a1', 'a2');
    expect(p).toMatchObject({ done: 2, pct: 40 });
    expect(p.next).toMatchObject({ lesson: 'b1', moduleIndex: 1, module: { title: 'B' } });
  });

  it('goes back for a skipped lesson', () => {
    expect(after('a1', 'b1', 'b2').next?.lesson).toBe('a2');
  });

  it('has nothing next once finished', () => {
    expect(after('a1', 'a2', 'b1', 'b2', 'b3')).toMatchObject({ pct: 100, next: null });
  });

  it('copes with an empty course', () => {
    expect(courseProgress([], () => true)).toEqual({ total: 0, done: 0, pct: 0, next: null });
  });
});

describe('lessonAfter', () => {
  const lesson = (id: string, done = false) => ({ id, done });

  it('gives the next lesson still to do', () => {
    expect(lessonAfter([lesson('a'), lesson('b'), lesson('c')], 'a')?.id).toBe('b');
    expect(lessonAfter([lesson('a'), lesson('b', true), lesson('c')], 'a')?.id).toBe('c');
  });

  it('goes back to a skipped lesson after the last one', () => {
    expect(lessonAfter([lesson('a', true), lesson('b'), lesson('c')], 'c')?.id).toBe('b');
  });

  it('gives nothing when everything else is done, wherever you are in the course', () => {
    expect(lessonAfter([lesson('a', true), lesson('b')], 'b')).toBeNull();
    expect(lessonAfter([lesson('a', true), lesson('b'), lesson('c', true)], 'b')).toBeNull();
  });

  it('gives nothing in a course with one lesson', () => {
    expect(lessonAfter([lesson('a')], 'a')).toBeNull();
  });
});
