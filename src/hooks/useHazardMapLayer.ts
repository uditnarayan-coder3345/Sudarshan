import {
  useCallback,
  useEffect,
  useRef,
  type MutableRefObject,
} from "react";
import L from "leaflet";
import {
  loadHazardReports,
  RECOVERY_EVENT,
} from "@/utils/offlineDisasterStore";
import {
  HAZARD_SEVERITY_LABELS,
  HAZARD_TYPE_LABELS,
  type HazardReportRecord,
  type HazardType,
} from "@/types/recovery";
import { escapeHtml } from "@/utils/sanitize";

const HAZARD_COLORS: Record<HazardType, string> = {
  road_block: "#f97316",
  fallen_wire: "#dc2626",
  flooded_road: "#0284c7",
  tree_down: "#15803d",
};

function hazardSvg(type: HazardType): string {
  if (type === "fallen_wire") {
    return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z"/></svg>';
  }
  if (type === "road_block") {
    return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20 10 4h4l6 16"/><path d="M7.5 13h9"/><path d="M6 17h12"/></svg>';
  }
  if (type === "flooded_road") {
    return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M2 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-6"/><path d="M12 16 7 11"/><path d="M12 13l4-4"/><path d="M12 8 8 4"/><path d="M12 6l3-3"/></svg>';
}

function markerHtml(hazard: HazardReportRecord): string {
  const color = HAZARD_COLORS[hazard.hazard_type];
  return `<div style="width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${color};border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.35);color:#fff;">${hazardSvg(hazard.hazard_type)}</div>`;
}

function popupHtml(hazard: HazardReportRecord): string {
  const type = HAZARD_TYPE_LABELS[hazard.hazard_type];
  const severity = HAZARD_SEVERITY_LABELS[hazard.severity];
  const created = new Date(hazard.created_at).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
  });
  return `
    <div style="min-width:190px;font-family:inherit;">
      <strong style="font-size:13px;">${escapeHtml(type.en)}</strong>
      <div style="margin-top:4px;font-size:11px;opacity:0.8;">Severity: <strong>${escapeHtml(severity.en)}</strong></div>
      <div style="margin-top:2px;font-size:11px;">${escapeHtml(hazard.location_label)}</div>
      ${hazard.notes ? `<div style="margin-top:6px;font-size:11px;opacity:0.85;">${escapeHtml(hazard.notes)}</div>` : ""}
      <div style="margin-top:6px;font-size:10px;opacity:0.6;">${escapeHtml(created)}</div>
    </div>
  `;
}

function renderHazards(
  map: L.Map,
  hazards: HazardReportRecord[],
  layerRef: MutableRefObject<L.LayerGroup | null>,
): void {
  if (layerRef.current) {
    map.removeLayer(layerRef.current);
  }

  const group = L.layerGroup();
  const active = hazards.filter(
    (hazard) =>
      hazard.status === "active" &&
      typeof hazard.lat === "number" &&
      Number.isFinite(hazard.lat) &&
      typeof hazard.lng === "number" &&
      Number.isFinite(hazard.lng),
  );

  for (const hazard of active) {
    const marker = L.marker([hazard.lat as number, hazard.lng as number], {
      icon: L.divIcon({
        html: markerHtml(hazard),
        className: "sudarshan-hazard-icon",
        iconSize: [38, 38],
        iconAnchor: [19, 19],
        popupAnchor: [0, -20],
      }),
      title: `${HAZARD_TYPE_LABELS[hazard.hazard_type].en} — ${hazard.location_label}`,
    });
    marker.bindPopup(popupHtml(hazard), { maxWidth: 260 });
    marker.addTo(group);
  }

  group.addTo(map);
  layerRef.current = group;
}

/**
 * Adds the Community Recovery hazard pins to an existing imperative Leaflet
 * map. Re-renders when the recovery store broadcasts an update or the device
 * reconnects.
 */
export function useHazardMapLayer(
  mapRef: MutableRefObject<L.Map | null>,
  ready: boolean,
): void {
  const layerRef = useRef<L.LayerGroup | null>(null);

  const refresh = useCallback(async () => {
    const map = mapRef.current;
    if (!map) return;
    try {
      const hazards = await loadHazardReports();
      renderHazards(map, hazards, layerRef);
    } catch (error) {
      console.error("Could not render hazard pins:", error);
    }
  }, [mapRef]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;

    void refresh();

    const handleRecovery = (event: Event) => {
      const detail = (event as CustomEvent<{ table?: string }>).detail;
      if (!detail?.table || detail.table === "hazard_reports") {
        void refresh();
      }
    };
    const handleOnline = () => void refresh();

    window.addEventListener(RECOVERY_EVENT, handleRecovery);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener(RECOVERY_EVENT, handleRecovery);
      window.removeEventListener("online", handleOnline);
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
    };
  }, [ready, mapRef, refresh]);
}
