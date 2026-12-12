import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Fish,
  PawPrint,
  RotateCcw,
  Sprout,
  Tractor,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  LIVELIHOOD_PROFILES,
  type LivelihoodProfile,
} from "@/data/preparedness";
import {
  getLivelihoodState,
  resetLivelihoodState,
  setLivelihoodItem,
} from "@/utils/offlineDisasterStore";

const PROFILE_ICONS: Record<LivelihoodProfile, React.ReactNode> = {
  farmer: <Tractor className="h-4 w-4" />,
  fisher: <Fish className="h-4 w-4" />,
  cattle: <PawPrint className="h-4 w-4" />,
};

const LivelihoodChecklists: React.FC = () => {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getLivelihoodState()
      .then((state) => {
        if (!cancelled) setChecked(state);
      })
      .catch((error) => {
        console.error("Could not load livelihood checklists:", error);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const totals = useMemo(() => {
    return Object.fromEntries(
      LIVELIHOOD_PROFILES.map((profile) => {
        const done = profile.items.filter(
          (item) => checked[`${profile.id}:${item.id}`],
        ).length;
        return [
          profile.id,
          {
            done,
            total: profile.items.length,
            critical: profile.items.filter((item) => item.critical).length,
            percent: profile.items.length
              ? Math.round((done / profile.items.length) * 100)
              : 0,
          },
        ];
      }),
    ) as Record<
      LivelihoodProfile,
      { done: number; total: number; critical: number; percent: number }
    >;
  }, [checked]);

  const toggleItem = async (
    profile: LivelihoodProfile,
    itemId: string,
    value: boolean,
  ) => {
    const key = `${profile}:${itemId}`;
    setChecked((prev) => ({ ...prev, [key]: value }));
    try {
      await setLivelihoodItem(profile, itemId, value);
    } catch (error) {
      console.error("Could not save livelihood item:", error);
      toast.error("Could not save this checklist offline.");
    }
  };

  const resetProfile = async (profile: LivelihoodProfile) => {
    setChecked((prev) => {
      const next = { ...prev };
      Object.keys(next)
        .filter((key) => key.startsWith(`${profile}:`))
        .forEach((key) => delete next[key]);
      return next;
    });
    try {
      await resetLivelihoodState(profile);
      toast.success("Checklist reset");
    } catch {
      toast.error("Could not reset this checklist.");
    }
  };

  return (
    <Card className="p-4 md:p-6 border-border/40 bg-card">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10">
          <Sprout className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-foreground md:text-xl">
            Livelihood Checklists
          </h2>
          <p className="text-xs text-foreground/70 md:text-sm">
            Farmer, fisher and livestock actions for before, during and after a
            disaster. Saved offline on this device.
          </p>
        </div>
      </div>

      <Tabs defaultValue="farmer" className="mt-4">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 bg-muted/60 p-1">
          {LIVELIHOOD_PROFILES.map((profile) => (
            <TabsTrigger
              key={profile.id}
              value={profile.id}
              className="flex min-h-[52px] flex-col gap-0.5 px-2 py-2 text-center"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                {PROFILE_ICONS[profile.id]}
                {profile.en}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>

        {LIVELIHOOD_PROFILES.map((profile) => {
          const stats = totals[profile.id];
          return (
            <TabsContent key={profile.id} value={profile.id} className="mt-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm text-foreground/75">
                    {profile.summary.en}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="gap-1">
                    <AlertTriangle className="h-3 w-3 text-amber-600" />
                    {stats.critical} critical
                  </Badge>
                  <Badge variant="secondary">
                    {stats.done}/{stats.total}
                  </Badge>
                </div>
              </div>

              <div className="mt-3 space-y-1.5">
                <Progress
                  value={stats.percent}
                  className="h-1.5"
                  aria-label={`${profile.en} checklist ${stats.percent}% complete`}
                />
                <p className="text-[11px] text-foreground/60">
                  {stats.percent}% complete
                </p>
              </div>

              <ul className="mt-3 space-y-1">
                {profile.items.map((item) => {
                  const key = `${profile.id}:${item.id}`;
                  const isDone = Boolean(checked[key]);
                  return (
                    <li key={item.id}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-lg p-2.5 transition-colors hover:bg-muted/40">
                        <Checkbox
                          checked={isDone}
                          onCheckedChange={(value) =>
                            void toggleItem(profile.id, item.id, value === true)
                          }
                          className="mt-0.5"
                          aria-label={item.en}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-sm leading-snug ${
                                isDone
                                  ? "text-foreground/60 line-through"
                                  : "text-foreground"
                              }`}
                            >
                              {item.en}
                            </span>
                            {item.critical && (
                              <Badge
                                variant="outline"
                                className="gap-1 border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                Critical
                              </Badge>
                            )}
                          </span>
                        </span>
                        {isDone && (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-2 flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void resetProfile(profile.id)}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Reset {profile.en} checklist
                </Button>
              </div>
            </TabsContent>
          );
        })}
      </Tabs>

      {loading && (
        <p className="mt-2 text-xs text-foreground/60">
          Loading saved checklists…
        </p>
      )}
    </Card>
  );
};

export default LivelihoodChecklists;
