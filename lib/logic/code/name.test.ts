import { describe, expect, it } from 'vitest';
import { nameOf } from './name';

describe('nameOf', () => {
  it('uses the name of a function', () => {
    expect(nameOf({ name: 'addToCart', path: 'lib/cart.ts' })).toBe('addToCart');
    expect(nameOf({ name: '', path: 'script.py' })).toBe('');
  });

  it('adds the address to a route, which would only be called GET', () => {
    expect(nameOf({ name: 'GET', path: 'app/api/repositories/route.ts' })).toBe('GET /api/repositories');
    expect(nameOf({ name: 'POST', path: 'src/app/(shop)/api/cart/[id]/route.js' })).toBe('POST /api/cart/[id]');
  });

  it('leaves a function alone that just happens to be called that', () => {
    expect(nameOf({ name: 'GET', path: 'lib/http.ts' })).toBe('GET');
  });
});
