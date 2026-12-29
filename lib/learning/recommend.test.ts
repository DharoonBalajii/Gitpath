import { describe, expect, it } from 'vitest';
import { PATTERNS, patternById } from '../logic/patterns/catalogue';
import { problemByNumber } from '../logic/patterns/problems';
import { problemsFor, suggestProblems, type Idea } from './recommend';

const idea = (id: Idea['id'], more: Partial<Idea> = {}): Idea => ({ id, score: 0.25, usedIn: null, missed: false, ...more });
const none = new Map();

describe('LeetCode suggestions', () => {
  it('start easy and get harder as someone learns', () => {
    const levels = [0.25, 0.8, 0.97].map((score) => suggestProblems([idea('lookup-table', { score })], none, 1)[0]!.difficulty);
    expect(levels[0]).toBe('Easy');
    expect(levels[1]).toBe('Medium');
    expect(levels[2]).not.toBe('Easy');
  });

  it('put ideas from their own code first, and say which function it is', () => {
    const [first] = suggestProblems([idea('counting'), idea('grouping', { usedIn: 'groupByDay' })], none, 1);
    expect(first).toMatchObject({ pattern: { id: 'grouping' }, reason: '`groupByDay` in your code uses the same idea.' });
  });

  it('put what they got wrong before what they got right', () => {
    const [first] = suggestProblems([idea('counting', { score: 0.8 }), idea('grouping', { missed: true, score: 0.2 })], none, 1);
    expect(first).toMatchObject({ pattern: { id: 'grouping' }, reason: 'You missed a question about this idea.' });
  });

  it('are about different ideas', () => {
    const picked = suggestProblems([idea('counting'), idea('grouping'), idea('stack')], none, 3);
    expect(new Set(picked.map((p) => p.pattern.id)).size).toBe(3);
  });

  it('leave out what is solved, and move on to something harder', () => {
    const [first] = suggestProblems([idea('counting')], none, 1);
    const [second] = suggestProblems([idea('counting')], new Map([[first!.number, 'SOLVED']]), 1);
    expect(second!.number).not.toBe(first!.number);
  });

  it('come back to a problem they got stuck on once they know the idea better', () => {
    const numbers = patternById('stack').problems.map(([number]) => number);
    const stuck = new Map(numbers.map((number) => [number, 'STUCK' as const]));
    expect(suggestProblems([idea('stack', { score: 0.4 })], stuck, 3)).toEqual([]);
    expect(suggestProblems([idea('stack', { score: 0.85 })], stuck, 1)).toHaveLength(1);
  });

  it('leave out ideas that nothing on LeetCode is about', () => {
    expect(problemsFor(idea('owner-check'), none)).toEqual([]);
    const picked = suggestProblems([idea('owner-check', { usedIn: 'readNote', missed: true }), idea('counting')], none, 2);
    expect(picked.map((p) => p.pattern.id)).toEqual(['counting', 'counting']);
  });

  it('never repeat a problem that belongs to several ideas', () => {
    const picked = suggestProblems(PATTERNS.map((p) => idea(p.id)), none, 60);
    expect(picked).toHaveLength(60);
    expect(new Set(picked.map((p) => p.number)).size).toBe(60);
  });

  it('list everything for one idea, with how it went', () => {
    const [number] = patternById('counting').problems[0]!;
    const all = problemsFor(idea('counting'), new Map([[number, 'SOLVED']]));
    expect(all[0]).toMatchObject({ number, status: 'SOLVED', title: problemByNumber(number)!.title });
    expect(all[0]!.url).toMatch(/^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/);
  });
});
