import { describe, expect, it } from 'vitest';
import { radialLayout, treeLayout } from './concept-layout';

describe('radialLayout', () => {
  it('splits concepts across both sides, the extra one on the right', () => {
    const { nodes } = radialLayout(5, 700, 200);
    expect(nodes.filter((n) => n.side === 'right')).toHaveLength(3);
    expect(nodes.filter((n) => n.side === 'left')).toHaveLength(2);
  });

  it('starts every line at the centre and ends it at its node', () => {
    const { nodes, centre } = radialLayout(8, 700, 200);
    for (const node of nodes) {
      expect(node.points[0]).toEqual(centre);
      expect(node.points.at(-1)).toEqual(node.at);
    }
  });

  it('keeps nodes inside the drawing', () => {
    const { nodes, height } = radialLayout(8, 640, 200);
    for (const { at } of nodes) {
      expect(at[1]).toBeGreaterThanOrEqual(20);
      expect(at[1]).toBeLessThanOrEqual(height - 20);
    }
  });
});

describe('treeLayout', () => {
  it('keeps lines in order from top to bottom, so none cross', () => {
    const { nodes } = treeLayout(6, 700, 220);
    for (let i = 1; i < nodes.length; i++) {
      const above = nodes[i - 1]!.points;
      const below = nodes[i]!.points;
      expect(above[0]![1]).toBeLessThan(below[0]![1]);
      expect(above.at(-1)![1]).toBeLessThan(below.at(-1)![1]);
    }
  });

  it('runs a single concept straight across', () => {
    const { nodes, centre } = treeLayout(1, 700, 220);
    expect(nodes[0]!.points.every((p) => p[1] === centre[1])).toBe(true);
  });
});
