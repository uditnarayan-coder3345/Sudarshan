import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  MapPin,
  Phone,
  Plus,
  RefreshCcw,
  Search,
  UserRound,
  WifiOff,
  X,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  MissingPersonRecord,
  MissingReportType,
} from "@/types/recovery";
import { compressImageFile } from "@/utils/imageCompression";
import { readSavedLocation } from "@/utils/location";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import {
  getOutboxCount,
  loadMissingPersons,
  OUTBOX_EVENT,
  RECOVERY_EVENT,
  saveMissingPerson,
  updateMissingPersonStatus,
} from "@/utils/offlineDisasterStore";

type BoardFilter = "all" | "missing" | "found" | "reunited";

interface ReportForm {
  report_type: MissingReportType;
  person_name: string;
  age: string;
  gender: string;
  last_seen_location: string;
  contact_phone: string;
  description: string;
  photo_url: string;
  lat: number | null;
  lng: number | null;
}

const EMPTY_FORM: ReportForm = {
  report_type: "missing",
  person_name: "",
  age: "",
  gender: "",
  last_seen_location: "",
  contact_phone: "",
  description: "",
  photo_url: "",
  lat: null,
  lng: null,
};

function getGps(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      const fallback = readSavedLocation();
      if (fallback) {
        resolve({ lat: fallback.lat, lng: fallback.lng });
        return;
      }
      reject(new Error("Location is not available on this device."));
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

function formatTime(value: string): string {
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

function statusBadge(record: MissingPersonRecord): {
  label: string;
  className: string;
} {
  if (record.status === "reunited") {
    return {
      label: "Reunited",
      className:
        "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }
  if (record.status === "archived") {
    return {
      label: "Archived",
      className: "border-border/60 bg-muted text-foreground/70",
    };
  }
  return {
    label: "Open",
    className:
      "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  };
}

const MissingFoundBoard: React.FC = () => {
  const online = useOnlineStatus();
  const [records, setRecords] = useState<MissingPersonRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<BoardFilter>("all");
  const [query, setQuery] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [form, setForm] = useState<ReportForm>(EMPTY_FORM);
  const [locating, setLocating] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRecords(await loadMissingPersons());
    } catch (error) {
      console.error("Could not load missing/found records:", error);
      toast.error("Could not load the board.");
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
      if (!detail?.table || detail.table === "missing_persons") {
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

  const counts = useMemo(
    () => ({
      all: records.length,
      missing: records.filter(
        (record) =>
          record.report_type === "missing" && record.status !== "reunited",
      ).length,
      found: records.filter(
        (record) =>
          record.report_type === "found" && record.status !== "reunited",
      ).length,
      reunited: records.filter((record) => record.status === "reunited").length,
    }),
    [records],
  );

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return records.filter((record) => {
      if (
        filter === "missing" &&
        (record.report_type !== "missing" || record.status === "reunited")
      ) {
        return false;
      }
      if (
        filter === "found" &&
        (record.report_type !== "found" || record.status === "reunited")
      ) {
        return false;
      }
      if (filter === "reunited" && record.status !== "reunited") return false;
      if (!text) return true;
      return [record.person_name, record.last_seen_location, record.description]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(text));
    });
  }, [filter, query, records]);

  const openReport = () => {
    setForm(EMPTY_FORM);
    setReportOpen(true);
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
    if (!form.person_name.trim() || !form.last_seen_location.trim()) {
      toast.error("Add the person's name and last-seen location.");
      return;
    }

    setSaving(true);
    try {
      const parsedAge = Number.parseInt(form.age, 10);
      const result = await saveMissingPerson({
        report_type: form.report_type,
        person_name: form.person_name.trim(),
        age: Number.isFinite(parsedAge) ? parsedAge : null,
        gender: form.gender.trim() || null,
        last_seen_location: form.last_seen_location.trim(),
        lat: form.lat,
        lng: form.lng,
        description: form.description.trim() || null,
        photo_url: form.photo_url || null,
        contact_phone: form.contact_phone.trim() || null,
        status: "open",
      });

      setRecords((prev) => [
        result.record,
        ...prev.filter((record) => record.id !== result.record.id),
      ]);
      setReportOpen(false);
      setForm(EMPTY_FORM);
      void refreshOutbox();

      if (result.queued) {
        toast.warning("Saved offline — will sync automatically", {
          description: result.error,
        });
      } else {
        toast.success(
          `${result.record.report_type === "missing" ? "Missing" : "Found"} report published`,
        );
      }
    } catch (error) {
      toast.error("Could not save the report", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const markReunited = async (record: MissingPersonRecord) => {
    try {
      const result = await updateMissingPersonStatus(record.id, "reunited");
      setRecords((prev) =>
        prev.map((item) =>
          item.id === record.id ? { ...item, status: "reunited" } : item,
        ),
      );
      if (result.queued) {
        toast.warning("Reunited status saved offline", {
          description: "It will sync when the connection returns.",
        });
      } else {
        toast.success(`${record.person_name} marked as reunited`);
      }
    } catch {
      toast.error("Could not update the status.");
    }
  };

  return (
    <div className="space-y-4">
      <Card className="border-border/40 bg-card p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
              <UserRound className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground md:text-xl">
                Missing & Found People
              </h2>
              <p className="text-xs text-foreground/70 md:text-sm">
                Community reunification board. Reports queue offline and sync
                automatically.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            <Button size="sm" onClick={openReport}>
              <Plus className="mr-1.5 h-4 w-4" />
              Report person
            </Button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/50" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, location or description"
              className="pl-8"
              aria-label="Search missing and found people"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {(["all", "missing", "found", "reunited"] as BoardFilter[]).map(
              (option) => (
                <Button
                  key={option}
                  type="button"
                  variant={filter === option ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFilter(option)}
                  className="capitalize"
                >
                  {option} ({counts[option]})
                </Button>
              ),
            )}
          </div>
        </div>
      </Card>

      {loading ? (
        <Card className="border-border/40 bg-card p-6 text-sm text-foreground/60">
          Loading the reunification board…
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="border-border/40 bg-card p-8 text-center">
          <UserRound className="mx-auto h-10 w-10 text-foreground/30" />
          <p className="mt-2 text-sm font-semibold text-foreground">
            No reports match this filter
          </p>
          <p className="text-xs text-foreground/60">
            Create a missing or found report, or clear the search.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((record) => {
            const badge = statusBadge(record);
            return (
              <Card
                key={record.id}
                className="flex flex-col overflow-hidden border-border/40 bg-card"
              >
                <div className="relative h-40 bg-muted/40">
                  {record.photo_url ? (
                    <img
                      src={record.photo_url}
                      alt={`Photo of ${record.person_name}`}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <UserRound className="h-14 w-14 text-foreground/20" />
                    </div>
                  )}
                  <div className="absolute left-2 top-2 flex gap-1">
                    <Badge
                      className={
                        record.report_type === "missing"
                          ? "border-red-500/40 bg-red-600 text-white"
                          : "border-sky-500/40 bg-sky-600 text-white"
                      }
                    >
                      {record.report_type === "missing" ? "Missing" : "Found"}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={`border ${badge.className}`}
                    >
                      {badge.label}
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div>
                    <h3 className="text-base font-bold text-foreground">
                      {record.person_name}
                    </h3>
                    <p className="text-xs text-foreground/60">
                      {[
                        record.age ? `${record.age} yrs` : "",
                        record.gender || "",
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Age/gender not recorded"}
                    </p>
                  </div>
                  <p className="flex items-start gap-1.5 text-xs text-foreground/75">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>{record.last_seen_location}</span>
                  </p>
                  {record.description && (
                    <p className="line-clamp-2 text-xs text-foreground/60">
                      {record.description}
                    </p>
                  )}
                  <p className="text-[10px] text-foreground/50">
                    {formatTime(record.created_at)}
                  </p>

                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    {record.contact_phone && (
                      <Button asChild size="sm" variant="outline">
                        <a href={`tel:${record.contact_phone.replace(/\s+/g, "")}`}>
                          <Phone className="mr-1.5 h-3.5 w-3.5" />
                          Call contact
                        </a>
                      </Button>
                    )}
                    {record.status !== "reunited" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void markReunited(record)}
                      >
                        Mark reunited
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Report a missing or found person</DialogTitle>
            <DialogDescription>
              Reports are saved on this device first and sync automatically
              when you reconnect.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="report-type">Report type *</Label>
                <Select
                  value={form.report_type}
                  onValueChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      report_type: value as MissingReportType,
                    }))
                  }
                >
                  <SelectTrigger id="report-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[1200]">
                    <SelectItem value="missing">Missing person</SelectItem>
                    <SelectItem value="found">Found person</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="person-age">Age</Label>
                <Input
                  id="person-age"
                  type="number"
                  min={0}
                  max={120}
                  value={form.age}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, age: event.target.value }))
                  }
                  placeholder="e.g. 34"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="person-name">Person's name *</Label>
              <Input
                id="person-name"
                value={form.person_name}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    person_name: event.target.value,
                  }))
                }
                placeholder="Full name"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="person-gender">Gender</Label>
                <Select
                  value={form.gender || "unknown"}
                  onValueChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      gender: value === "unknown" ? "" : value,
                    }))
                  }
                >
                  <SelectTrigger id="person-gender">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[1200]">
                    <SelectItem value="unknown">Not recorded</SelectItem>
                    <SelectItem value="female">Female</SelectItem>
                    <SelectItem value="male">Male</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="person-phone">Contact phone</Label>
                <Input
                  id="person-phone"
                  type="tel"
                  value={form.contact_phone}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      contact_phone: event.target.value,
                    }))
                  }
                  placeholder="+91…"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="person-location">Last seen location *</Label>
              <div className="flex gap-2">
                <Input
                  id="person-location"
                  value={form.last_seen_location}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      last_seen_location: event.target.value,
                    }))
                  }
                  placeholder="Village, landmark or shelter name"
                  required
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => void attachGps()}
                  disabled={locating}
                  aria-label="Attach current GPS coordinates"
                  title="Use current GPS"
                >
                  <MapPin className="h-4 w-4" />
                </Button>
              </div>
              {form.lat !== null && form.lng !== null && (
                <p className="text-[11px] text-foreground/60">
                  GPS attached: {form.lat.toFixed(5)}, {form.lng.toFixed(5)}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="person-description">Description</Label>
              <Textarea
                id="person-description"
                value={form.description}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    description: event.target.value,
                  }))
                }
                placeholder="Clothing, distinguishing marks, circumstances…"
                rows={3}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Photo</Label>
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
                    alt="Report preview"
                    className="h-40 w-full object-cover"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="destructive"
                    className="absolute right-2 top-2 h-8 w-8"
                    onClick={() => setForm((prev) => ({ ...prev, photo_url: "" }))}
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
                onClick={() => setReportOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Publish report"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MissingFoundBoard;
