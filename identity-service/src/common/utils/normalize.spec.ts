import {
  areaKey,
  cleanText,
  emailDomain,
  normalizeEmail,
  normalizeIndianPhone,
  truncate,
} from './normalize';

describe('normalize', () => {
  it.each([
    ['+91 98765 43210', '+919876543210'],
    ['098765-43210', '+919876543210'],
    ['919876543210', '+919876543210'],
    ['9876543210', '+919876543210'],
    ['(+91) 98765-43210', '+919876543210'],
  ])('normalises phone %s', (input, expected) => {
    expect(normalizeIndianPhone(input)).toBe(expected);
  });

  it.each(['12345', '5876543210', '+1 415 555 0100', 'abcdefghij'])('rejects phone %s', (input) => {
    expect(normalizeIndianPhone(input)).toBeNull();
  });

  it('normalises emails and domains', () => {
    expect(normalizeEmail('  Ravi@Kynhood.COM ')).toBe('ravi@kynhood.com');
    expect(emailDomain('Ravi@Kynhood.com')).toBe('kynhood.com');
  });

  it('builds a stable area key', () => {
    expect(areaKey('  Anna   Nagar ')).toBe('anna nagar');
  });

  it('strips control characters and truncates', () => {
    expect(cleanText(' hi\u0007 there ')).toBe('hi there');
    expect(truncate('abcdefghij', 5)).toBe('abcd…');
  });
});
