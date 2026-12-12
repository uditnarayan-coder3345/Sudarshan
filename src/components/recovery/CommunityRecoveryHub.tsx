import React from "react";
import { AlertTriangle, Construction, HeartHandshake, UserRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import MissingFoundBoard from "@/components/recovery/MissingFoundBoard";
import HazardPinReporter from "@/components/recovery/HazardPinReporter";
import ReliefNeedsBoard from "@/components/recovery/ReliefNeedsBoard";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";

const CommunityRecoveryHub: React.FC = () => {
  const online = useOnlineStatus();

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-3 pb-24 sm:p-6 md:pb-6">
      <Card className="border-border/40 bg-card p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold/20">
              <HeartHandshake className="h-6 w-6 text-gold" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground md:text-2xl">
                Community Recovery
              </h1>
              <p className="text-xs text-foreground/70 md:text-sm">
                Reunite families, mark road hazards and coordinate relief. Works
                offline and syncs automatically.
              </p>
            </div>
          </div>
          <Badge
            variant="outline"
            className={`gap-1.5 ${
              online
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                online ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            {online ? "Online · syncing" : "Offline · saving locally"}
          </Badge>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-xl border border-border/40 bg-muted/20 px-3 py-2 text-[11px] text-foreground/70">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          Reports are community-submitted. Verify before acting, and call 112 for
          life-threatening emergencies. Hazard pins appear on the Live Heatmap.
        </div>
      </Card>

      <Tabs defaultValue="missing" className="space-y-3">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 bg-muted/60 p-1">
          <TabsTrigger value="missing" className="gap-1.5 py-2 text-xs sm:text-sm">
            <UserRound className="h-4 w-4" />
            Missing & Found
          </TabsTrigger>
          <TabsTrigger value="hazards" className="gap-1.5 py-2 text-xs sm:text-sm">
            <Construction className="h-4 w-4" />
            Hazards
          </TabsTrigger>
          <TabsTrigger value="relief" className="gap-1.5 py-2 text-xs sm:text-sm">
            <HeartHandshake className="h-4 w-4" />
            Relief
          </TabsTrigger>
        </TabsList>

        <TabsContent value="missing">
          <MissingFoundBoard />
        </TabsContent>
        <TabsContent value="hazards">
          <HazardPinReporter />
        </TabsContent>
        <TabsContent value="relief">
          <ReliefNeedsBoard />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default CommunityRecoveryHub;
