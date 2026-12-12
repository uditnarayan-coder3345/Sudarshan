import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Backpack,
  CalendarClock,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { GO_BAG_CATEGORIES } from "@/data/preparedness";
import type { MedicineInput, MedicineRecord } from "@/types/recovery";
import {
  deleteMedicine,
  getGoBagState,
  getMedicines,
  resetGoBagState,
  saveMedicine,
  setGoBagItem,
} from "@/utils/offlineDisasterStore";

const EMPTY_FORM: MedicineInput = {
  name: "",
  dosage: "",
  quantity: "",
  expiryDate: "",
  notes: "",
};

function daysRemaining(expiryDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(`${expiryDate}T00:00:00`);
  if (Number.isNaN(expiry.getTime())) return 0;
  return Math.round((expiry.getTime() - today.getTime()) / 86_400_000);
}

function ExpiryBadge({ days }: { days: number }) {
  if (days <= 0) {
    return (
      <Badge variant="destructive" className="gap-1">
        <AlertTriangle className="h-3 w-3" />
        Expired
      </Badge>
    );
  }
  if (days <= 30) {
    return (
      <Badge className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300">
        <CalendarClock className="h-3 w-3" />
        {days} day{days === 1 ? "" : "s"} left
      </Badge>
    );
  }
  return (
    <Badge className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300">
      <CheckCircle2 className="h-3 w-3" />
      {days} days left
    </Badge>
  );
}

const GoBagMedicineManager: React.FC = () => {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MedicineRecord | null>(null);
  const [form, setForm] = useState<MedicineInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [notified, setNotified] = useState(false);

  const totalItems = useMemo(
    () => GO_BAG_CATEGORIES.reduce((sum, category) => sum + category.items.length, 0),
    [],
  );
  const doneItems = useMemo(
    () => Object.values(checked).filter(Boolean).length,
    [checked],
  );
  const completion = totalItems
    ? Math.round((doneItems / totalItems) * 100)
    : 0;

  const expiryInfo = useMemo(
    () =>
      medicines.map((medicine) => ({
        medicine,
        days: daysRemaining(medicine.expiryDate),
      })),
    [medicines],
  );
  const expired = expiryInfo.filter((item) => item.days <= 0);
  const expiringSoon = expiryInfo.filter(
    (item) => item.days > 0 && item.days <= 30,
  );

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const [savedChecks, savedMedicines] = await Promise.all([
          getGoBagState(),
          getMedicines(),
        ]);
        if (cancelled) return;
        setChecked(savedChecks);
        setMedicines(savedMedicines);
      } catch (error) {
        console.error("Could not load go-bag data:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (notified || expiringSoon.length === 0) return;
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      Notification.permission !== "granted"
    ) {
      return;
    }

    try {
      new Notification("SUDARSHAN medicine reminder", {
        body: `${expiringSoon
          .map((item) => item.medicine.name)
          .join(", ")} expire${expiringSoon.length === 1 ? "s" : ""} within 30 days.`,
        icon: "/icon-192x192.png",
      });
      setNotified(true);
    } catch (error) {
      console.warn("Could not show the medicine expiry notification:", error);
    }
  }, [expiringSoon, notified]);

  const toggleItem = async (itemId: string, value: boolean) => {
    setChecked((prev) => ({ ...prev, [itemId]: value }));
    try {
      await setGoBagItem(itemId, value);
    } catch (error) {
      console.error("Could not save go-bag item:", error);
      toast.error("Could not save this checklist item offline.");
    }
  };

  const resetChecklist = async () => {
    setChecked({});
    try {
      await resetGoBagState();
      toast.success("Go-bag checklist reset");
    } catch {
      toast.error("Could not reset the checklist.");
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (medicine: MedicineRecord) => {
    setEditing(medicine);
    setForm({
      name: medicine.name,
      dosage: medicine.dosage,
      quantity: medicine.quantity,
      expiryDate: medicine.expiryDate,
      notes: medicine.notes,
    });
    setFormOpen(true);
  };

  const submitMedicine = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim() || !form.expiryDate) {
      toast.error("Add a medicine name and expiry date.");
      return;
    }

    setSaving(true);
    try {
      const saved = await saveMedicine(
        {
          name: form.name.trim(),
          dosage: form.dosage.trim(),
          quantity: form.quantity.trim(),
          expiryDate: form.expiryDate,
          notes: form.notes.trim(),
        },
        editing?.id,
      );
      setMedicines((prev) => {
        const next = prev.filter((item) => item.id !== saved.id);
        return [...next, saved].sort((a, b) =>
          a.expiryDate.localeCompare(b.expiryDate),
        );
      });
      setFormOpen(false);
      toast.success(editing ? "Medicine updated" : "Medicine added");
    } catch (error) {
      console.error("Could not save medicine:", error);
      toast.error("Could not save the medicine offline.");
    } finally {
      setSaving(false);
    }
  };

  const removeMedicine = async (medicine: MedicineRecord) => {
    try {
      await deleteMedicine(medicine.id);
      setMedicines((prev) => prev.filter((item) => item.id !== medicine.id));
      toast.success(`${medicine.name} removed`);
    } catch {
      toast.error("Could not remove the medicine.");
    }
  };

  const requestNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      toast.error("This browser does not support medicine reminders.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        toast.success("Medicine expiry reminders enabled");
        setNotified(false);
      } else {
        toast.error("Notifications were not enabled.");
      }
    } catch {
      toast.error("Could not request notification permission.");
    }
  };

  return (
    <Card className="p-4 md:p-6 border-border/40 bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
            <Backpack className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground md:text-xl">
              Go-Bag & Medicine Manager
            </h2>
            <p className="text-xs text-foreground/70 md:text-sm">
              Offline checklist for documents, water, first aid, tools and cash.
              Saves on this device.
            </p>
          </div>
        </div>
        <Badge variant="outline" className="gap-1.5 border-border/60">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          {completion}% packed
        </Badge>
      </div>

      <div className="mt-4 space-y-1.5">
        <Progress value={completion} className="h-2" aria-label={`Go-bag ${completion}% complete`} />
        <p className="text-xs text-foreground/70">
          {doneItems} of {totalItems} go-bag items ready
        </p>
      </div>

      {expired.length > 0 && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div>
            <p className="text-sm font-bold text-destructive">
              {expired.length} expired medicine{expired.length === 1 ? "" : "s"} in your go-bag
            </p>
            <p className="text-xs text-foreground/70">
              Replace {expired.map((item) => item.medicine.name).join(", ")} before an emergency.
            </p>
          </div>
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {GO_BAG_CATEGORIES.map((category) => {
          const done = category.items.filter((item) => checked[item.id]).length;
          return (
            <div
              key={category.id}
              className="rounded-xl border border-border/40 bg-muted/20 p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true">{category.emoji}</span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{category.en}</p>
                  </div>
                </div>
                <Badge variant="secondary" className="text-[10px]">
                  {done}/{category.items.length}
                </Badge>
              </div>
              <ul className="space-y-1">
                {category.items.map((item) => (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-start gap-2 rounded-md p-1.5 hover:bg-background/70">
                      <Checkbox
                        checked={Boolean(checked[item.id])}
                        onCheckedChange={(value) =>
                          void toggleItem(item.id, value === true)
                        }
                        className="mt-0.5"
                        aria-label={item.en}
                      />
                      <span
                        className={`block text-xs leading-snug ${
                          checked[item.id]
                            ? "text-foreground/60 line-through"
                            : "text-foreground"
                        }`}
                      >
                        {item.en}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => void resetChecklist()}>
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          Reset checklist
        </Button>
      </div>

      <div className="mt-6 border-t border-border/40 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-primary" />
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Emergency medicines
              </h3>
              <p className="text-[11px] text-foreground/60">
                Expiry reminders are stored offline.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            {typeof window !== "undefined" &&
              "Notification" in window &&
              Notification.permission !== "granted" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void requestNotifications()}
                >
                  Enable reminders
                </Button>
              )}
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-1.5 h-4 w-4" />
              Add medicine
            </Button>
          </div>
        </div>

        {loading ? (
          <p className="mt-3 text-sm text-foreground/60">Loading medicines…</p>
        ) : medicines.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-border/50 p-4 text-sm text-foreground/60">
            No emergency medicines saved yet. Add prescriptions, ORS and daily
            medicines so you can track their expiry offline.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {expiryInfo.map(({ medicine, days }) => (
              <li
                key={medicine.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border/40 bg-muted/20 p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {medicine.name}
                    </p>
                    <ExpiryBadge days={days} />
                  </div>
                  <p className="mt-0.5 text-xs text-foreground/70">
                    {[medicine.dosage, medicine.quantity].filter(Boolean).join(" · ") ||
                      "No dosage recorded"}
                  </p>
                  <p className="text-[11px] text-foreground/60">
                    Expires {medicine.expiryDate}
                    {medicine.notes ? ` · ${medicine.notes}` : ""}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label={`Edit ${medicine.name}`}
                    onClick={() => openEdit(medicine)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        aria-label={`Delete ${medicine.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Remove {medicine.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This removes the medicine and its expiry reminder from
                          this device.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => void removeMedicine(medicine)}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Remove
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit medicine" : "Add emergency medicine"}</DialogTitle>
            <DialogDescription>
              Store dosage and expiry offline so you can check it without a signal.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitMedicine} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="med-name">Medicine name *</Label>
              <Input
                id="med-name"
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
                placeholder="e.g. Insulin, ORS, Amoxicillin"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="med-dosage">Dosage</Label>
                <Input
                  id="med-dosage"
                  value={form.dosage}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, dosage: event.target.value }))
                  }
                  placeholder="e.g. 500 mg"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-quantity">Quantity</Label>
                <Input
                  id="med-quantity"
                  value={form.quantity}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, quantity: event.target.value }))
                  }
                  placeholder="e.g. 10 tablets"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="med-expiry">Expiry date *</Label>
              <Input
                id="med-expiry"
                type="date"
                value={form.expiryDate}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, expiryDate: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="med-notes">Notes</Label>
              <Textarea
                id="med-notes"
                value={form.notes}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, notes: event.target.value }))
                }
                placeholder="Storage instructions, prescriber, allergies…"
                rows={2}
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
                {saving ? "Saving…" : editing ? "Save changes" : "Add medicine"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default GoBagMedicineManager;
