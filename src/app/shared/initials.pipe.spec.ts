import { InitialsPipe } from './initials.pipe';

describe('InitialsPipe', () => {
  const p = new InitialsPipe();
  it('uses the first letters of the last two words', () => {
    expect(p.transform('Mock Medical Rep 1')).toBe('R1');
    expect(p.transform('Karim Adel')).toBe('KA');
    expect(p.transform('  single ')).toBe('S');
    expect(p.transform(null)).toBe('');
  });
});
