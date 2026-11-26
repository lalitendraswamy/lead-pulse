import { businessNameContains } from './leads.repository';

/** Runs the generated pattern the way MongoDB would, against the stored lowercase name. */
function matches(q: string, businessName: string): boolean {
  return new RegExp(businessNameContains(q).$regex).test(businessName.toLowerCase());
}

describe('businessNameContains', () => {
  it('matches text anywhere in the name, not only at the start', () => {
    expect(matches('bakery', 'Anna Nagar Bakery')).toBe(true);
    expect(matches('nagar', 'Anna Nagar Bakery')).toBe(true);
    expect(matches('anna', 'Anna Nagar Bakery')).toBe(true);
  });

  it('ignores letter case', () => {
    expect(matches('BAKERY', 'Anna Nagar Bakery')).toBe(true);
    expect(matches('aNnA nAgAr', 'Anna Nagar Bakery')).toBe(true);
  });

  it('ignores extra spaces around and inside the search text', () => {
    expect(matches('  nagar    bakery ', 'Anna Nagar Bakery')).toBe(true);
  });

  it('does not match names that lack the text', () => {
    expect(matches('gym', 'Anna Nagar Bakery')).toBe(false);
  });

  it('treats regex characters literally', () => {
    expect(matches('.*', 'Anna Nagar Bakery')).toBe(false);
    expect(matches('paws & claws', 'Paws & Claws Pet Care')).toBe(true);
    expect(matches('(', 'Cafe (Main)')).toBe(true);
    expect(() => businessNameContains('[')).not.toThrow();
  });
});
