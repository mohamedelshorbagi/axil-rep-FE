import { Allocation, DistrictDashboard, changedRows, forecast, forecastShare, laggingLine, lowestDay, overAllocated, parseUnits, pct, previousMonth, quarterOf, shareTone, syncStale, totalFor, validateDecision, validatePharmacy, weakestClass, weekCounts } from './district.api';

const allocation = (): Allocation => ({
  month: '2026-12',
  products: [{ id: 'p1', code: 'P1', name: 'One' }, { id: 'p2', code: 'P2', name: 'Two' }],
  reps: [{ repId: 'r1', repName: 'Rep 1', units: { p1: 10, p2: 5 } }, { repId: 'r2', repName: 'Rep 2', units: { p1: 20 } }],
  batches: [{ productId: 'p1', batch: 'B1', expiry: '2027-01-01', available: 30 }, { productId: 'p2', batch: 'B2', expiry: '2027-01-01', available: 4 }],
});

describe('district helpers', () => {
  it('turns a part and a whole into a whole-number percentage', () => {
    expect(pct(3, 4)).toBe(75);
    expect(pct(1, 3)).toBe(33);
    expect(pct(5, 0)).toBeNull();
  });

  it('carries sales at the current daily rate to the end of the period', () => {
    expect(forecast(550, 55, 92)).toBeCloseTo(920);
    expect(forecast(100, 0, 92)).toBe(0);
    expect(forecastShare(550, 1000, 55, 92)).toBeCloseTo(0.92);
    expect(forecastShare(550, 0, 55, 92)).toBeNull();
  });

  it('colours a share of target: on target, within 10%, further behind', () => {
    expect(shareTone(1.02)).toBe('ok');
    expect(shareTone(0.95)).toBe('warn');
    expect(shareTone(0.7)).toBe('bad');
    expect(shareTone(null)).toBe('none');
  });

  it('finds the product line furthest behind its target', () => {
    const d = { sales: { elapsedDays: 50, periodDays: 100, lines: [{ name: 'A', actual: 40, target: 100 }, { name: 'B', actual: 60, target: 100 }, { name: 'C', actual: 10, target: 0 }] } } as DistrictDashboard;
    expect(laggingLine(d)).toEqual({ name: 'A', share: 0.8 });
    expect(laggingLine({ sales: { elapsedDays: 50, periodDays: 100, lines: [] } } as unknown as DistrictDashboard)).toBeNull();
  });

  it('accepts whole numbers of 0 or more as units and nothing else', () => {
    expect(parseUnits('0')).toBe(0);
    expect(parseUnits(' 120 ')).toBe(120);
    expect(parseUnits(7)).toBe(7);
    for (const bad of ['', '-1', '1.5', 'abc', '1e3', '1234567']) expect(parseUnits(bad)).toBeNull();
  });

  it('totals a rep and finds products allocated beyond the warehouse', () => {
    const a = allocation();
    expect(totalFor(a.reps[0], a.products)).toBe(15);
    expect(overAllocated(a)).toEqual(['p2']);
    a.reps[1].units['p1'] = 25;
    expect(overAllocated(a)).toEqual(['p1', 'p2']);
  });

  it('lists only the cells that changed', () => {
    const a = allocation();
    expect(changedRows(a, {})).toEqual([]);
    expect(changedRows(a, { r1: { p1: 10, p2: 6 }, r2: { p2: 0 } })).toEqual([{ repId: 'r1', productId: 'p2', units: 6 }]);
    expect(changedRows(a, { r2: { p2: 3 } })).toEqual([{ repId: 'r2', productId: 'p2', units: 3 }]);
  });

  it('needs a reason only to reject, and not too long a one', () => {
    expect(validateDecision(true, '')).toBeNull();
    expect(validateDecision(false, '  ')).toBe('district.err.reason');
    expect(validateDecision(false, 'x'.repeat(501))).toBe('district.err.reasonLong');
    expect(validateDecision(false, 'no stock')).toBeNull();
  });

  it('calls a sync stale after a day, or when there never was one', () => {
    const now = Date.parse('2026-12-10T12:00:00Z');
    expect(syncStale('2026-12-10T08:00:00Z', now)).toBe(false);
    expect(syncStale('2026-12-08T08:00:00Z', now)).toBe(true);
    expect(syncStale(null, now)).toBe(true);
  });
});

describe('district dashboard helpers', () => {
  it('finds the quarter and the month before', () => {
    expect(quarterOf('2026-12')).toBe(4);
    expect(quarterOf('2026-01')).toBe(1);
    expect(quarterOf('2026-07')).toBe(3);
    expect(previousMonth('2026-12')).toBe('2026-11');
    expect(previousMonth('2026-01')).toBe('2025-12');
  });

  it('counts a week of plans by status', () => {
    const rows = [{ status: 'approved' }, { status: 'waiting' }, { status: 'waiting' }, { status: 'sent_back' }, { status: 'not_sent' }].map((r, i) => ({ repId: `r${i}`, repName: 'x', visits: 1, status: r.status as 'approved' }));
    expect(weekCounts(rows)).toEqual({ approved: 1, waiting: 2, notSent: 1 });
  });

  it('finds the weakest day, leaving out the last one, and the weakest class', () => {
    expect(lowestDay([{ done: 5 }, { done: 2 }, { done: 6 }, { done: 0 }])).toBe(1);
    expect(lowestDay([{ done: 3 }])).toBe(-1);
    expect(weakestClass([{ classCode: 'A', covered: 9, total: 10 }, { classCode: 'C', covered: 4, total: 10 }])).toEqual({ classCode: 'C', missed: 6, total: 10 });
    expect(weakestClass([])).toBeNull();
  });
});

describe('validatePharmacy', () => {
  const ok = { name: 'Al Salam', areaId: 'a1', address: '9 Street', phone: '' };
  it('accepts a complete form, with or without a phone', () => {
    expect(validatePharmacy(ok)).toBeNull();
    expect(validatePharmacy({ ...ok, phone: '+20 100 000 0001' })).toBeNull();
  });
  it('names what is missing or wrong', () => {
    expect(validatePharmacy({ ...ok, name: ' ' })).toBe('district.pharm.errName');
    expect(validatePharmacy({ ...ok, name: 'x'.repeat(121) })).toBe('district.pharm.errName');
    expect(validatePharmacy({ ...ok, areaId: '' })).toBe('district.pharm.errArea');
    expect(validatePharmacy({ ...ok, address: '' })).toBe('district.pharm.errAddress');
    expect(validatePharmacy({ ...ok, phone: 'call me' })).toBe('district.pharm.errPhone');
  });
});
