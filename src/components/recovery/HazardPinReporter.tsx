import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Construction,
  MapPin,
  Plus,
  RefreshCcw,
  TreePine,
  Waves,
  WifiOff,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  HAZARD_SEVERITY_LABELS,
  HAZARD_TYPE_LABELS,
  type HazardReportRecord,
  type HazardSeverity,
  type HazardType,
} from "@/types/recovery";
import { compressImageFile } from "@/utils/imageCompression";
import { readSavedLocation } from "@/utils/location";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import {
  getOutboxCount,
  loadHazardReports,
  OUTBOX_EVENT,
  RECOVERY_EVENT,
  saveHazardReport,
  updateHazardStatus,
} from "@/utils/offlineDisasterStore";

interface HazardForm {
  hazard_type: HazardType;
  severity: HazardSeverity;
  location_label: string;
  lat: number | null;
  lng: number | null;
  notes: string;
  photo_url: string;
}

const EMPTY_FORM: HazardForm = {
  hazard_type: "road_block",
  severity: "high",
  location_label: "",
  lat: null,
  lng: null,
  notes: "",
  photo_url: "",
};

const HAZARD_ICONS: Record<HazardType, React.ReactNode> = {
  road_block: <Construction className="h-5 w-5" />,
  fallen_wire: <Zap className="h-5 w-5" />,
  flooded_road: <Waves className="h-5 w-5" />,
  tree_down: <TreePine className="h-5 w-5" />,
};

const SEVERITY_CLASS: Record<HazardSeverity, string> = {
  medium:
    "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  high: "border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  critical:
    "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300",
};

function getGps(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      const fallback = readSavedLocation();
      if (fallback) {
        resolve({ lat: fallback.lat, lng: fallback.lng });
        return;
      }
      reject(new Error("GPS is not available on this device."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }),
      () => {
        const fallback = readSavedLocation();
        if (fallback) {
          resolve({ lat: fallback.lat, lng: fallback.lng });
          return;
        }
        reject(new Error("Could not get GPS. Enable location permission."));
      },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 12_000 },
    );
  });
}

function timeLabel(value: string): string {
  try {
    return new Date(value).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
}

const HazardPinReporter: React.FC = () => {
  const online = useOnlineStatus();
  const [hazards, setHazards] = useState<HazardReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [form, setForm] = useState<HazardForm>(EMPTY_FORM);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setHazards(await loadHazardReports());
    } catch (error) {
      console.error("Could not load hazards:", error);
      toast.error("Could not load hazard reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshOutbox = useCallback(async () => {
    try {
      setQueuedCount(await getOutboxCount());
    } catch {
      setQueuedCount(0);
    }
  }, []);

  useEffect(() => {
    void load();
    void refreshOutbox();

    const handleRecovery = (event: Event) => {
      const detail = (event as CustomEvent<{ table?: string }>).detail;
      if (!detail?.table || detail.table === "hazard_reports") {
        void load();
      }
    };
    const handleOutbox = () => {
      void refreshOutbox();
      void load();
    };
    const handleOnline = () => {
      void load();
      void refreshOutbox();
    };

    window.addEventListener(RECOVERY_EVENT, handleRecovery);
    window.addEventListener(OUTBOX_EVENT, handleOutbox);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener(RECOVERY_EVENT, handleRecovery);
      window.removeEventListener(OUTBOX_EVENT, handleOutbox);
      window.removeEventListener("online", handleOnline);
    };
  }, [load, refreshOutbox]);

  const ordered = useMemo(
    () =>
      [...hazards].sort((a, b) => {
        if (a.status !== b.status) return a.status === "active" ? -1 : 1;
        return a.created_at < b.created_at ? 1 : -1;
      }),
    [hazards],
  );

  const activeCount = hazards.filter((hazard) => hazard.status === "active").length;

  const openForm = () => {
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const handlePhoto = async (file?: File) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 800,
        quality: 0.75,
      });
      setForm((prev) => ({ ...prev, photo_url: compressed }));
    } catch (error) {
      toast.error("Could not process the photo", {
        description:
          error instanceof Error ? error.message : "Try a JPG or PNG image.",
      });
    }
  };

  const attachGps = async () => {
    setLocating(true);
    try {
      const coords = await getGps();
      setForm((prev) => ({ ...prev, lat: coords.lat, lng: coords.lng }));
      toast.success("GPS coordinates attached");
    } catch (error) {
      toast.error("Could not get GPS", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setLocating(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.location_label.trim()) {
      toast.error("Add a road or landmark name.");
      return;
    }

    setSaving(true);
    try {
      const result = await saveHazardReport({
        hazard_type: form.hazard_type,
        severity: form.severity,
        location_label: form.location_label.trim(),
        lat: form.lat,
        lng: form.lng,
        notes: form.notes.trim() || null,
        photo_url: form.photo_url || null,
        status: "active",
      });

      setHazards((prev) => [
        result.record,
        ...prev.filter((hazard) => hazard.id !== result.record.id),
      ]);
      setFormOpen(false);
      setForm(EMPTY_FORM);
      void refreshOutbox();

      if (result.queued) {
        toast.warning("Hazard saved offline — will sync automatically", {
          description: result.error,
        });
      } else {
        toast.success("Hazard reported", {
          description: "The pin is now on the emergency map.",
        });
      }
    } catch (error) {
      toast.error("Could not save the hazard", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const markCleared = async (hazard: HazardReportRecord) => {
    try {
      const result = await updateHazardStatus(hazard.id, "cleared");
      setHazards((prev) =>
        prev.map((item) =>
          item.id === hazard.id ? { ...item, status: "cleared" } : item,
        ),
      );
      if (result.queued) {
        toast.warning("Cleared status saved offline", {
          description: "It will sync when the connection returns.",
        });
      } else {
        toast.success("Hazard marked as cleared");
      }
    } catch {
      toast.error("Could not update the hazard.");
    }
  };

  const showOnMap = (hazard: HazardReportRecord) => {
    if (typeof hazard.lat !== "number" || typeof hazard.lng !== "number") {
      toast.error("This hazard has no GPS coordinates.");
      return;
    }
    window.dispatchEvent(new CustomEvent("changeTab", { detail: "overview" }));
    window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("centerMap", {
          detail: { lat: hazard.lat, lng: hazard.lng },
        }),
      );
    }, 250);
  };

  return (
    <div className="space-y-4">
      <Card className="border-border/40 bg-card p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500/10">
              <Construction className="h-6 w-6 text-orange-600 dark:text-orange-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground md:text-xl">
                Road Blocks & Fallen Wires
              </h2>
              <p className="text-xs text-foreground/70 md:text-sm">
                Report hazards for the emergency map. Pins update live when you
                reconnect.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1">
              {activeCount} active
            </Badge>
            {!online && (
              <Badge
                variant="outline"
                className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              >
                <WifiOff className="h-3 w-3" />
                Offline
              </Badge>
            )}
            {queuedCount > 0 && (
              <Badge variant="secondary" className="gap-1">
                <RefreshCcw className="h-3 w-3" />
                {queuedCount} queued
              </Badge>
            )}
            <Button size="sm" onClick={openForm}>
              <Plus className="mr-1.5 h-4 w-4" />
              Report hazard
            </Button>
          </div>
        </div>
      </Card>

      {loading ? (
        <Card className="border-border/40 bg-card p-6 text-sm text-foreground/60">
          Loading hazard reports…
        </Card>
      ) : ordered.length === 0 ? (
        <Card className="border-border/40 bg-card p-8 text-center">
          <MapPin className="mx-auto h-10 w-10 text-foreground/30" />
          <p className="mt-2 text-sm font-semibold text-foreground">
            No hazards reported
          </p>
          <p className="text-xs text-foreground/60">
            Report a road block, fallen live wire, flooded road or fallen tree.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {ordered.map((hazard) => {
            const type = HAZARD_TYPE_LABELS[hazard.hazard_type];
            const severity = HAZARD_SEVERITY_LABELS[hazard.severity];
            const cleared = hazard.status === "cleared";
            return (
              <Card
                key={hazard.id}
                className={`border-border/40 bg-card p-3 ${
                  cleared ? "opacity-70" : ""
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      hazard.hazard_type === "fallen_wire"
                        ? "bg-red-500/10 text-red-600 dark:text-red-400"
                        : "bg-orange-500/10 text-orange-600 dark:text-orange-400"
                    }`}
                  >
                    {HAZARD_ICONS[hazard.hazard_type]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-bold text-foreground">
                        {type.en}
                      </p>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${SEVERITY_CLASS[hazard.severity]}`}
                      >
                        {severity.en}
                      </Badge>
                      <Badge
                        variant={cleared ? "secondary" : "destructive"}
                        className="text-[10px]"
                      >
                        {cleared ? "Cleared" : "Active"}
                      </Badge>
                    </div>
                    <p className="mt-1 flex items-start gap-1 text-xs text-foreground/75">
                      <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
                      {hazard.location_label}
                    </p>
                    {hazard.notes && (
                      <p className="mt-1 text-xs text-foreground/60">
                        {hazard.notes}
                      </p>
                    )}
                    {hazard.photo_url && (
                      <img
                        src={hazard.photo_url}
                        alt="Hazard evidence"
                        className="mt-2 h-28 w-full rounded-lg object-cover"
                        loading="lazy"
                      />
                    )}
                    <p className="mt-1 text-[10px] text-foreground/50">
                      {timeLabel(hazard.created_at)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {typeof hazard.lat === "number" &&
                        typeof hazard.lng === "number" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => showOnMap(hazard)}
                          >
                            <MapPin className="mr-1 h-3.5 w-3.5" />
                            Show on map
                          </Button>
                        )}
                      {!cleared && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void markCleared(hazard)}
                        >
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                          Mark cleared
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Report a road hazard</DialogTitle>
            <DialogDescription>
              Add GPS so responders can find it on the emergency map. Reports
              queue offline.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Hazard type *</Label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(HAZARD_TYPE_LABELS) as HazardType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, hazard_type: type }))
                    }
                    aria-pressed={form.hazard_type === type}
                    className={`flex min-h-[64px] items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                      form.hazard_type === type
                        ? "border-primary bg-primary/10"
                        : "border-border/50 bg-muted/20 hover:border-primary/40"
                    }`}
                  >
                    <span className="text-primary">
                      {HAZARD_ICONS[type]}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-foreground">
                        {HAZARD_TYPE_LABELS[type].en}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Severity *</Label>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(HAZARD_SEVERITY_LABELS) as HazardSeverity[]).map(
                  (severity) => (
                    <button
                      key={severity}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, severity }))
                      }
                      aria-pressed={form.severity === severity}
                      className={`min-h-[44px] rounded-xl border px-2 text-xs font-bold capitalize transition ${
                        form.severity === severity
                          ? `border-transparent ${SEVERITY_CLASS[severity]}`
                          : "border-border/50 bg-muted/20 text-foreground/70"
                      }`}
                    >
                      {HAZARD_SEVERITY_LABELS[severity].en}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hazard-location">Location / landmark *</Label>
              <div className="flex gap-2">
                <Input
                  id="hazard-location"
                  value={form.location_label}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      location_label: event.target.value,
                    }))
                  }
                  placeholder="e.g. Main road near Gandhi statue"
                  required
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => void attachGps()}
                  disabled={locating}
                  aria-label="Use current GPS"
                  title="Use current GPS"
                >
                  <MapPin className="h-4 w-4" />
                </Button>
              </div>
              {form.lat !== null && form.lng !== null ? (
                <p className="text-[11px] text-foreground/60">
                  GPS attached: {form.lat.toFixed(5)}, {form.lng.toFixed(5)}
                </p>
              ) : (
                <p className="text-[11px] text-foreground/50">
                  Add GPS to show this hazard as a pin on the map.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hazard-notes">Notes</Label>
              <Textarea
                id="hazard-notes"
                value={form.notes}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, notes: event.target.value }))
                }
                placeholder="Water depth, live wire status, safe detour…"
                rows={3}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Photo (optional)</Label>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  void handlePhoto(file);
                }}
              />
              {form.photo_url ? (
                <div className="relative overflow-hidden rounded-lg border border-border/40">
                  <img
                    src={form.photo_url}
                    alt="Hazard preview"
                    className="h-32 w-full object-cover"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="destructive"
                    className="absolute right-2 top-2 h-8 w-8"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, photo_url: "" }))
                    }
                    aria-label="Remove photo"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => fileRef.current?.click()}
                >
                  <Camera className="mr-2 h-4 w-4" />
                  Add a compressed photo
                </Button>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Report hazard"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default HazardPinReporter;
