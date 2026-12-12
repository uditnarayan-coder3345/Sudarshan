import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Droplets,
  MapPin,
  Phone,
  Pill,
  Plus,
  RefreshCcw,
  Tent,
  Truck,
  Users,
  UtensilsCrossed,
  WifiOff,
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
import {
  RELIEF_CATEGORY_LABELS,
  RELIEF_STATUS_LABELS,
  RELIEF_URGENCY_LABELS,
  type ReliefCategory,
  type ReliefRequestRecord,
  type ReliefStatus,
  type ReliefUrgency,
} from "@/types/recovery";
import { readSavedLocation } from "@/utils/location";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import {
  getOutboxCount,
  loadReliefRequests,
  OUTBOX_EVENT,
  RECOVERY_EVENT,
  saveReliefRequest,
  updateReliefStatus,
} from "@/utils/offlineDisasterStore";

interface ReliefForm {
  category: ReliefCategory;
  urgency: ReliefUrgency;
  household_count: string;
  location_label: string;
  lat: number | null;
  lng: number | null;
  details: string;
  contact_phone: string;
}

const EMPTY_FORM: ReliefForm = {
  category: "food",
  urgency: "normal",
  household_count: "1",
  location_label: "",
  lat: null,
  lng: null,
  details: "",
  contact_phone: "",
};

const CATEGORY_ICONS: Record<ReliefCategory, React.ReactNode> = {
  food: <UtensilsCrossed className="h-5 w-5" />,
  water: <Droplets className="h-5 w-5" />,
  medicine: <Pill className="h-5 w-5" />,
  shelter: <Tent className="h-5 w-5" />,
};

const URGENCY_CLASS: Record<ReliefUrgency, string> = {
  normal: "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  high: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  critical: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300",
};

const STATUS_CLASS: Record<ReliefStatus, string> = {
  needed: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  dispatched:
    "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  fulfilled:
    "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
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

const ReliefNeedsBoard: React.FC = () => {
  const online = useOnlineStatus();
  const [requests, setRequests] = useState<ReliefRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState<"all" | ReliefCategory>(
    "all",
  );
  const [statusFilter, setStatusFilter] = useState<"all" | ReliefStatus>("all");
  const [form, setForm] = useState<ReliefForm>(EMPTY_FORM);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRequests(await loadReliefRequests());
    } catch (error) {
      console.error("Could not load relief requests:", error);
      toast.error("Could not load the relief board.");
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
      if (!detail?.table || detail.table === "relief_requests") {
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

  const filtered = useMemo(
    () =>
      requests.filter((request) => {
        if (
          categoryFilter !== "all" &&
          request.category !== categoryFilter
        ) {
          return false;
        }
        if (statusFilter !== "all" && request.status !== statusFilter) {
          return false;
        }
        return true;
      }),
    [categoryFilter, requests, statusFilter],
  );

  const counts = useMemo(
    () => ({
      needed: requests.filter((request) => request.status === "needed").length,
      dispatched: requests.filter((request) => request.status === "dispatched")
        .length,
      fulfilled: requests.filter((request) => request.status === "fulfilled")
        .length,
    }),
    [requests],
  );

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
      toast.error("Add a shelter, village or landmark name.");
      return;
    }

    setSaving(true);
    try {
      const household = Number.parseInt(form.household_count, 10);
      const result = await saveReliefRequest({
        category: form.category,
        urgency: form.urgency,
        household_count:
          Number.isFinite(household) && household > 0 ? household : 1,
        location_label: form.location_label.trim(),
        lat: form.lat,
        lng: form.lng,
        details: form.details.trim() || null,
        contact_phone: form.contact_phone.trim() || null,
        status: "needed",
      });

      setRequests((prev) => [
        result.record,
        ...prev.filter((request) => request.id !== result.record.id),
      ]);
      setFormOpen(false);
      setForm(EMPTY_FORM);
      void refreshOutbox();

      if (result.queued) {
        toast.warning("Relief request saved offline — will sync automatically", {
          description: result.error,
        });
      } else {
        toast.success("Relief request posted");
      }
    } catch (error) {
      toast.error("Could not save the relief request", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (
    request: ReliefRequestRecord,
    status: ReliefStatus,
  ) => {
    try {
      const result = await updateReliefStatus(request.id, status);
      setRequests((prev) =>
        prev.map((item) =>
          item.id === request.id ? { ...item, status } : item,
        ),
      );
      if (result.queued) {
        toast.warning(`${RELIEF_STATUS_LABELS[status].en} saved offline`, {
          description: "It will sync when the connection returns.",
        });
      } else {
        toast.success(`Marked ${RELIEF_STATUS_LABELS[status].en.toLowerCase()}`);
      }
    } catch {
      toast.error("Could not update the relief request.");
    }
  };

  return (
    <div className="space-y-4">
      <Card className="border-border/40 bg-card p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/10">
              <Truck className="h-6 w-6 text-sky-600 dark:text-sky-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground md:text-xl">
                Relief Needs Board
              </h2>
              <p className="text-xs text-foreground/70 md:text-sm">
                Food, water, medicine and shelter requests for volunteers and
                responders.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1">
              {counts.needed} needed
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
            <Button size="sm" onClick={() => setFormOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Request relief
            </Button>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant={categoryFilter === "all" ? "default" : "outline"}
              onClick={() => setCategoryFilter("all")}
            >
              All needs
            </Button>
            {(Object.keys(RELIEF_CATEGORY_LABELS) as ReliefCategory[]).map(
              (category) => (
                <Button
                  key={category}
                  type="button"
                  size="sm"
                  variant={categoryFilter === category ? "default" : "outline"}
                  onClick={() => setCategoryFilter(category)}
                >
                  {CATEGORY_ICONS[category]}
                  <span className="ml-1.5">
                    {RELIEF_CATEGORY_LABELS[category].en}
                  </span>
                </Button>
              ),
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant={statusFilter === "all" ? "secondary" : "ghost"}
              onClick={() => setStatusFilter("all")}
            >
              All status
            </Button>
            {(Object.keys(RELIEF_STATUS_LABELS) as ReliefStatus[]).map(
              (status) => (
                <Button
                  key={status}
                  type="button"
                  size="sm"
                  variant={statusFilter === status ? "secondary" : "ghost"}
                  onClick={() => setStatusFilter(status)}
                >
                  {RELIEF_STATUS_LABELS[status].en} ({counts[status]})
                </Button>
              ),
            )}
          </div>
        </div>
      </Card>

      {loading ? (
        <Card className="border-border/40 bg-card p-6 text-sm text-foreground/60">
          Loading relief requests…
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="border-border/40 bg-card p-8 text-center">
          <Users className="mx-auto h-10 w-10 text-foreground/30" />
          <p className="mt-2 text-sm font-semibold text-foreground">
            No relief requests match this filter
          </p>
          <p className="text-xs text-foreground/60">
            Post a community need or clear the filters.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((request) => {
            const category = RELIEF_CATEGORY_LABELS[request.category];
            const urgency = RELIEF_URGENCY_LABELS[request.urgency];
            const status = RELIEF_STATUS_LABELS[request.status];
            return (
              <Card
                key={request.id}
                className="border-border/40 bg-card p-3"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    {CATEGORY_ICONS[request.category]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-bold text-foreground">
                        {category.en}
                      </p>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${URGENCY_CLASS[request.urgency]}`}
                      >
                        {urgency.en}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${STATUS_CLASS[request.status]}`}
                      >
                        {status.en}
                      </Badge>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-xs text-foreground/75">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      {request.household_count} household
                      {request.household_count === 1 ? "" : "s"}
                    </p>
                    <p className="mt-1 flex items-start gap-1 text-xs text-foreground/75">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      {request.location_label}
                    </p>
                    {request.details && (
                      <p className="mt-1 text-xs text-foreground/60">
                        {request.details}
                      </p>
                    )}
                    <p className="mt-1 text-[10px] text-foreground/50">
                      {timeLabel(request.created_at)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {request.contact_phone && (
                        <Button asChild size="sm" variant="outline">
                          <a
                            href={`tel:${request.contact_phone.replace(/\s+/g, "")}`}
                          >
                            <Phone className="mr-1 h-3.5 w-3.5" />
                            Contact
                          </a>
                        </Button>
                      )}
                      {request.status === "needed" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            void changeStatus(request, "dispatched")
                          }
                        >
                          <Truck className="mr-1 h-3.5 w-3.5" />
                          Mark dispatched
                        </Button>
                      )}
                      {request.status !== "fulfilled" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void changeStatus(request, "fulfilled")}
                        >
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                          Mark fulfilled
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
            <DialogTitle>Request relief</DialogTitle>
            <DialogDescription>
              Post a food, water, medicine or shelter need. It is saved offline
              first and syncs automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Category *</Label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(RELIEF_CATEGORY_LABELS) as ReliefCategory[]).map(
                  (category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, category }))
                      }
                      aria-pressed={form.category === category}
                      className={`flex min-h-[56px] items-center gap-2 rounded-xl border px-3 text-left transition ${
                        form.category === category
                          ? "border-primary bg-primary/10"
                          : "border-border/50 bg-muted/20 hover:border-primary/40"
                      }`}
                    >
                      <span className="text-primary">
                        {CATEGORY_ICONS[category]}
                      </span>
                      <span>
                        <span className="block text-xs font-bold text-foreground">
                          {RELIEF_CATEGORY_LABELS[category].en}
                        </span>
                      </span>
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="relief-urgency">Urgency *</Label>
                <Select
                  value={form.urgency}
                  onValueChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      urgency: value as ReliefUrgency,
                    }))
                  }
                >
                  <SelectTrigger id="relief-urgency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[1200]">
                    {(Object.keys(RELIEF_URGENCY_LABELS) as ReliefUrgency[]).map(
                      (urgency) => (
                        <SelectItem key={urgency} value={urgency}>
                          {RELIEF_URGENCY_LABELS[urgency].en}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="relief-households">Households *</Label>
                <Input
                  id="relief-households"
                  type="number"
                  min={1}
                  max={500}
                  value={form.household_count}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      household_count: event.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="relief-location">Shelter, village or landmark *</Label>
              <div className="flex gap-2">
                <Input
                  id="relief-location"
                  value={form.location_label}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      location_label: event.target.value,
                    }))
                  }
                  placeholder="e.g. Ward 4 community hall"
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
              {form.lat !== null && form.lng !== null && (
                <p className="text-[11px] text-foreground/60">
                  GPS attached: {form.lat.toFixed(5)}, {form.lng.toFixed(5)}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="relief-details">Details</Label>
              <Textarea
                id="relief-details"
                value={form.details}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, details: event.target.value }))
                }
                placeholder="Number of children, elderly, medical needs, access notes…"
                rows={3}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="relief-phone">Contact phone</Label>
              <Input
                id="relief-phone"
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
                {saving ? "Saving…" : "Post request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ReliefNeedsBoard;
