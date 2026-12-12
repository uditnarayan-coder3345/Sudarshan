import React, { useCallback, useState } from "react";
import {
  Loader2,
  MapPin,
  MessageCircle,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import EmergencyContactsDialog from "@/components/EmergencyContactsDialog";
import type { Location } from "@/types";
import type { EmergencyContact } from "@/types/emergency";
import { readEmergencyContacts } from "@/utils/contacts";
import { readSavedLocation } from "@/utils/location";
import { normalizePhoneNumber } from "@/utils/phone";
import { queueOutbox } from "@/utils/offlineDisasterStore";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";

export interface ImSafeSmsButtonProps {
  userLocation?: Location | null;
  contacts?: EmergencyContact[];
  kind?: "safe" | "sos";
  status?: string;
  label?: string;
  className?: string;
  onSent?: () => void;
}

interface SnsBatchResponse {
  success?: boolean;
  sent?: number;
  skipped?: number;
  failed?: number;
  error?: { code?: string; message?: string };
}

function getUserName(): string {
  try {
    return localStorage.getItem("userName")?.trim() || "A SUDARSHAN user";
  } catch {
    return "A SUDARSHAN user";
  }
}

function getPosition(): Promise<{ lat: number; lng: number; name?: string }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("This device does not provide GPS location."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }),
      (error) => {
        const fallback = readSavedLocation();
        if (fallback) {
          resolve({
            lat: fallback.lat,
            lng: fallback.lng,
            name: fallback.name,
          });
          return;
        }
        const message =
          error.code === error.PERMISSION_DENIED
            ? "Location permission was denied. Enable it to share your GPS position."
            : "Could not get your GPS position. Move to an open area and retry.";
        reject(new Error(message));
      },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 12_000 },
    );
  });
}

const ImSafeSmsButton: React.FC<ImSafeSmsButtonProps> = ({
  userLocation,
  contacts: contactsProp,
  kind = "safe",
  status = "I am safe and unhurt.",
  label = "I'm Safe",
  className = "",
  onSent,
}) => {
  const online = useOnlineStatus();
  const [sending, setSending] = useState(false);
  const [contactsOpen, setContactsOpen] = useState(false);

  const buildMessage = useCallback(
    (location: { lat: number; lng: number; name?: string }) => {
      const mapsLink = `https://maps.google.com/?q=${location.lat},${location.lng}`;
      return [
        kind === "sos" ? "SUDARSHAN · EMERGENCY SOS" : "SUDARSHAN · I'M SAFE",
        `Name: ${getUserName()}`,
        `${kind === "sos" ? "SOS" : "Status"}: ${status}`,
        `Location: ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`,
        location.name ? `Area: ${location.name}` : "",
        `Map: ${mapsLink}`,
        `Time: ${new Date().toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
        })} IST`,
        kind === "sos" ? "Please call me or send help." : "",
      ]
        .filter(Boolean)
        .join("\n");
    },
    [kind, status],
  );

  const handleSend = useCallback(async () => {
    if (sending) return;

    const contacts = contactsProp ?? readEmergencyContacts();
    const phones = Array.from(
      new Set(
        contacts
          .map((contact) => normalizePhoneNumber(contact.phone ?? ""))
          .filter((phone) => phone.length > 0),
      ),
    );

    if (phones.length === 0) {
      toast.error("No emergency phone contacts saved", {
        description:
          "Add at least one family contact with a phone number before sending.",
      });
      setContactsOpen(true);
      return;
    }

    setSending(true);

    try {
      const location = userLocation ?? (await getPosition());
      const message = buildMessage(location);

      if (!online) {
        const smsUrl = `sms:${phones.join(",")}?body=${encodeURIComponent(message)}`;
        window.location.href = smsUrl;
        toast.info("Opening your SMS app", {
          description:
            "The message will send over the normal cellular SMS signal without mobile data.",
        });
        return;
      }

      const response = await fetch("/api/sns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phones, message }),
      });
      const payload = (await response.json().catch(() => null)) as
        | SnsBatchResponse
        | null;

      if (
        response.ok &&
        payload &&
        (payload.sent ?? 0) === 0 &&
        (payload.failed ?? 0) === 0 &&
        (payload.skipped ?? 0) > 0
      ) {
        toast.info("Recipient opted out of SMS alerts", {
          description:
            "This number has replied STOP. Choose another contact or call them directly.",
        });
        return;
      }

      if (!response.ok || !payload || (payload.sent ?? 0) === 0) {
        await queueOutbox("im_safe", { phones, message });
        toast.warning("SMS relay is unavailable — message queued", {
          description:
            payload?.error?.message ||
            "It will send automatically when the connection or SMS gateway recovers.",
        });
        return;
      }

      toast.success(
        kind === "sos"
          ? `SOS sent to ${payload.sent} contact${payload.sent === 1 ? "" : "s"}`
          : `Safe status sent to ${payload.sent} contact${payload.sent === 1 ? "" : "s"}`,
        {
          description:
            payload.failed && payload.failed > 0
              ? `${payload.failed} number${payload.failed === 1 ? "" : "s"} could not be reached.`
              : "Your family has your GPS location and status.",
        },
      );
      onSent?.();
    } catch (error) {
      console.error("Could not send the safe/SOS message:", error);
      toast.error("Could not send the message", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSending(false);
    }
  }, [
    buildMessage,
    contactsProp,
    kind,
    online,
    onSent,
    sending,
    userLocation,
  ]);

  const isSos = kind === "sos";

  return (
    <>
      <Button
        type="button"
        onClick={() => void handleSend()}
        disabled={sending}
        aria-label={`${label} — send GPS and status to emergency contacts`}
        className={`h-auto min-h-[56px] w-full justify-start gap-3 rounded-2xl px-4 py-3 text-left font-bold shadow-lg transition-all active:scale-[0.99] ${
          isSos
            ? "bg-gradient-to-r from-red-600 to-rose-600 text-white hover:from-red-500 hover:to-rose-500 shadow-red-500/25"
            : "bg-gradient-to-r from-emerald-600 to-green-600 text-white hover:from-emerald-500 hover:to-green-500 shadow-emerald-500/25"
        } ${className}`}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20">
          {sending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : isSos ? (
            <ShieldCheck className="h-5 w-5" />
          ) : (
            <MessageCircle className="h-5 w-5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold leading-tight">
            {sending ? "Sending…" : label}
          </span>
        </span>
        {!online && (
          <span className="flex items-center gap-1 rounded-full bg-black/20 px-2 py-1 text-[10px] font-semibold">
            <WifiOff className="h-3 w-3" />
            SMS
          </span>
        )}
        {online && (
          <span className="flex items-center gap-1 rounded-full bg-black/20 px-2 py-1 text-[10px] font-semibold">
            <MapPin className="h-3 w-3" />
            GPS
          </span>
        )}
      </Button>

      <EmergencyContactsDialog
        open={contactsOpen}
        onOpenChange={setContactsOpen}
      />
    </>
  );
};

export default ImSafeSmsButton;
