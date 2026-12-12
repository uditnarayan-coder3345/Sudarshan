import { describe, expect, it } from 'vitest';
import {
  alertTypeKey,
  computeAlertTrends,
  severityRank,
  snapshotAlerts,
} from '@/utils/alertTrend';

describe('alertTrend', () => {
  it('orders severities from advisory to emergency', () => {
    expect(severityRank('advisory')).toBe(0);
    expect(severityRank('watch')).toBe(1);
    expect(severityRank('warning')).toBe(2);
    expect(severityRank('emergency')).toBe(3);
  });

  it('treats unknown severities as the lowest rank', () => {
    expect(severityRank('unknown')).toBe(0);
  });

  it('uses the disaster type as the stable comparison key', () => {
    expect(alertTypeKey({ type: 'flood' })).toBe('flood');
  });

  it('marks an escalating alert as rising', () => {
    const previous = snapshotAlerts([{ type: 'flood', severity: 'watch' }]);
    const trends = computeAlertTrends(previous, [{ type: 'flood', severity: 'warning' }]);

    expect(trends.get('flood')).toBe('rising');
  });

  it('marks a de-escalating alert as easing', () => {
    const previous = snapshotAlerts([{ type: 'cyclone', severity: 'emergency' }]);
    const trends = computeAlertTrends(previous, [{ type: 'cyclone', severity: 'warning' }]);

    expect(trends.get('cyclone')).toBe('easing');
  });

  it('gives no trend to new or unchanged alert types', () => {
    const previous = snapshotAlerts([{ type: 'flood', severity: 'warning' }]);
    const trends = computeAlertTrends(previous, [
      { type: 'flood', severity: 'warning' },
      { type: 'heatwave', severity: 'emergency' },
    ]);

    expect(trends.has('flood')).toBe(false);
    expect(trends.has('heatwave')).toBe(false);
  });
});
