export type AlertSeverity = "advisory" | "watch" | "warning" | "emergency";

export type AlertTrend = "rising" | "easing";

const SEVERITY_ORDER: Record<AlertSeverity, number> = {
  advisory: 0,
  watch: 1,
  warning: 2,
  emergency: 3,
};

/** Severity order helper, used to compare the same alert type across refreshes. */
export const severityRank = (severity: string): number =>
  SEVERITY_ORDER[severity as AlertSeverity] ?? 0;

/** Stable key for cross-run comparison: the same disaster type counts as the same alert. */
export const alertTypeKey = (alert: { type: string }): string => alert.type;

/** Snapshot of the alert types currently active and their severities. */
export const snapshotAlerts = <S extends string>(
  alerts: { type: string; severity: S }[],
): Map<string, S> => new Map(alerts.map((a) => [alertTypeKey(a), a.severity]));

/**
 * Compare this refresh against the previous one and report, per alert type,
 * whether the threat is escalating ("rising") or de-escalating ("easing").
 * Types that were not active before, or whose severity did not move, get no trend.
 */
export const computeAlertTrends = (
  previous: Map<string, string>,
  current: { type: string; severity: string }[],
): Map<string, AlertTrend> => {
  const trends = new Map<string, AlertTrend>();
  for (const alert of current) {
    const key = alertTypeKey(alert);
    if (trends.has(key)) continue;
    const previousSeverity = previous.get(key);
    if (previousSeverity === undefined) continue;
    const delta = severityRank(alert.severity) - severityRank(previousSeverity);
    if (delta > 0) trends.set(key, "rising");
    else if (delta < 0) trends.set(key, "easing");
  }
  return trends;
};
