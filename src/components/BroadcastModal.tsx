import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Languages,
  Loader2,
  MapPin,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Siren,
  Sparkles,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  ALERT_SEVERITIES,
  ALERT_SEVERITY_META,
  type AlertSeverity,
  type BroadcastConfigResponse,
  type BroadcastResponse,
  type SnsApiErrorBody,
} from "@/types/alerts";
import {
  formatSegmentLabel,
  getSmsSegmentInfo,
} from "@/utils/smsSegments";

const GOLD = "#F5C351";
const INK = "#060508";
const IVORY = "#F7F2E7";

function buildPreview(
  severity: AlertSeverity,
  english: string,
  region: string,
  expiresAt: string,
): string {
  const meta = ALERT_SEVERITY_META[severity];
  return [
    `[SUDARSHAN · ${meta.smsTag.en}]`,
    english.trim(),
    region.trim() ? `Region: ${region.trim()}` : "",
    expiresAt ? `Valid until: ${expiresAt}` : "",
    "Emergency: 112 · SUDARSHAN",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function resolveAdminToken(explicit?: string): string {
  if (explicit?.trim()) return explicit.trim();
  if (typeof window === "undefined") return "";
  return (
    window.localStorage.getItem("sudarshan_admin_token") ||
    window.sessionStorage.getItem("sudarshan_admin_token") ||
    window.localStorage.getItem("sudarshan_admin_jwt") ||
    ""
  );
}

async function parseApiError(response: Response): Promise<SnsApiErrorBody> {
  const payload: unknown = await response.json().catch(() => null);

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const error = record.error;

    if (error && typeof error === "object") {
      const detail = error as Record<string, unknown>;
      return {
        code:
          typeof detail.code === "string"
            ? detail.code
            : `HTTP_${response.status}`,
        message:
          typeof detail.message === "string"
            ? detail.message
            : "The request failed.",
        retryable: detail.retryable === true,
      };
    }

    if (typeof error === "string") {
      return {
        code: `HTTP_${response.status}`,
        message: error,
        retryable: false,
      };
    }
  }

  return {
    code: `HTTP_${response.status}`,
    message: response.statusText || "The request failed.",
    retryable: response.status >= 500,
  };
}

function toErrorBody(error: unknown): SnsApiErrorBody {
  if (error && typeof error === "object") {
    const candidate = error as Record<string, unknown>;
    if (typeof candidate.code === "string") {
      return {
        code: candidate.code,
        message:
          typeof candidate.message === "string"
            ? candidate.message
            : "The request failed.",
        retryable: candidate.retryable === true,
      };
    }
  }
  if (error instanceof Error) {
    return {
      code: "NETWORK_ERROR",
      message: error.message,
      retryable: true,
    };
  }
  return {
    code: "UNKNOWN_ERROR",
    message: "An unexpected error occurred.",
    retryable: true,
  };
}

export interface BroadcastModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Admin JWT or static ADMIN_API_TOKEN. Falls back to local/session storage. */
  adminToken?: string;
  /** Optional override; otherwise resolved from GET /api/admin/broadcast. */
  topicArn?: string;
  onDispatched?: (result: BroadcastResponse) => void;
}

type Step = "compose" | "confirm" | "result";

const BroadcastModal: React.FC<BroadcastModalProps> = ({
  open,
  onOpenChange,
  adminToken,
  topicArn,
  onDispatched,
}) => {
  const [step, setStep] = useState<Step>("compose");
  const [severity, setSeverity] = useState<AlertSeverity>("advisory");
  const [english, setEnglish] = useState("");
  const [region, setRegion] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [subject, setSubject] = useState("");
  const [config, setConfig] = useState<
    BroadcastConfigResponse["config"] | null
  >(null);
  const [configArn, setConfigArn] = useState(topicArn ?? "");
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [result, setResult] = useState<BroadcastResponse | null>(null);
  const [error, setError] = useState<SnsApiErrorBody | null>(null);
  const [copied, setCopied] = useState(false);

  const severityMeta = ALERT_SEVERITY_META[severity];
  const englishInfo = useMemo(() => getSmsSegmentInfo(english), [english]);

  const preview = useMemo(
    () => buildPreview(severity, english, region, expiresAt),
    [severity, english, region, expiresAt],
  );
  const previewInfo = useMemo(
    () => getSmsSegmentInfo(preview),
    [preview],
  );

  const canReview =
    english.trim().length > 0 &&
    configArn.trim().length > 0 &&
    !dispatching;

  const loadConfig = useCallback(async () => {
    const token = resolveAdminToken(adminToken);
    if (!token) {
      setError({
        code: "ADMIN_TOKEN_MISSING",
        message:
          "No admin session token found. Sign in to the Admin Command Dashboard first.",
        retryable: false,
      });
      return;
    }

    setLoadingConfig(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/broadcast", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "omit",
      });

      if (!response.ok) {
        throw await parseApiError(response);
      }

      const payload = (await response.json()) as BroadcastConfigResponse;
      setConfig(payload.config);
      setConfigArn(payload.config.topicArn);
    } catch (caught) {
      setError(toErrorBody(caught));
      if (topicArn) setConfigArn(topicArn);
    } finally {
      setLoadingConfig(false);
    }
  }, [adminToken, topicArn]);

  useEffect(() => {
    if (!open) return;

    setStep("compose");
    setResult(null);
    setError(null);
    setCopied(false);
    setConfigArn(topicArn ?? "");
    void loadConfig();
  }, [open, topicArn, loadConfig]);

  const handleCopy = useCallback(async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy to the clipboard.");
    }
  }, []);

  const handleDispatch = useCallback(async () => {
    const token = resolveAdminToken(adminToken);
    if (!token) {
      setError({
        code: "ADMIN_TOKEN_MISSING",
        message:
          "Your admin session expired. Sign in again before broadcasting.",
        retryable: false,
      });
      setStep("compose");
      return;
    }

    setDispatching(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        credentials: "omit",
        body: JSON.stringify({
          severity,
          english: english.trim(),
          ...(subject.trim() ? { subject: subject.trim() } : {}),
          ...(region.trim() ? { region: region.trim() } : {}),
          ...(expiresAt
            ? { expiresAt: new Date(expiresAt).toISOString() }
            : {}),
        }),
      });

      if (!response.ok) {
        throw await parseApiError(response);
      }

      const payload = (await response.json()) as BroadcastResponse;
      setResult(payload);
      setStep("result");
      onDispatched?.(payload);
      toast.success("Disaster alert dispatched", {
        description: payload.messageId
          ? `SNS MessageId ${payload.messageId}`
          : "SNS accepted the broadcast.",
      });
    } catch (caught) {
      const body = toErrorBody(caught);
      setError(body);
      toast.error("Broadcast failed", { description: body.message });
    } finally {
      setDispatching(false);
    }
  }, [
    adminToken,
    severity,
    english,
    subject,
    region,
    expiresAt,
    onDispatched,
  ]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-3xl w-[calc(100vw-1.5rem)] max-h-[92vh] overflow-y-auto border-0 bg-transparent p-0 shadow-2xl [&>button]:text-[#F5C351]/60 [&>button]:hover:text-[#F5C351]"
        aria-describedby="broadcast-modal-description"
      >
        <div
          className="overflow-hidden rounded-2xl border shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]"
          style={{
            backgroundColor: INK,
            borderColor: "rgba(245, 195, 81, 0.24)",
            color: IVORY,
            fontFamily: "'Mukta', system-ui, sans-serif",
          }}
        >
          <div
            className="relative border-b px-5 py-4 sm:px-7 sm:py-5"
            style={{
              borderColor: "rgba(245, 195, 81, 0.18)",
              background:
                "radial-gradient(circle at top right, rgba(245,195,81,0.18), transparent 55%)",
            }}
          >
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border"
                style={{
                  borderColor: "rgba(245, 195, 81, 0.4)",
                  backgroundColor: "rgba(245, 195, 81, 0.1)",
                  color: GOLD,
                  boxShadow: "0 0 30px -10px rgba(245,195,81,0.8)",
                }}
              >
                <Siren className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <DialogTitle
                  className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-wide sm:text-xl"
                  style={{
                    color: IVORY,
                    fontFamily: "'Marcellus', Georgia, serif",
                  }}
                >
                  Disaster Broadcast
                  <Badge
                    variant="outline"
                    className="border-[#F5C351]/40 bg-[#F5C351]/10 text-[10px] uppercase tracking-widest text-[#F5C351]"
                  >
                    SNS fan-out
                  </Badge>
                </DialogTitle>
                <DialogDescription
                  id="broadcast-modal-description"
                  className="mt-1 text-xs sm:text-sm"
                  style={{ color: "rgba(247, 242, 231, 0.62)" }}
                >
                  Publish one verified advisory to every SMS and email
                  subscriber of the regional alert topic.
                </DialogDescription>
              </div>
              <div className="hidden shrink-0 items-center gap-2 sm:flex">
                {loadingConfig ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    style={{ color: GOLD }}
                  />
                ) : (
                  <Radio className="h-4 w-4" style={{ color: GOLD }} />
                )}
                <span className="text-[10px] uppercase tracking-widest text-[#F5C351]/70">
                  {config?.region ?? "AWS"}
                </span>
              </div>
            </div>

            <div
              className="mt-4 h-1 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: "rgba(245, 195, 81, 0.12)" }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width:
                    step === "compose"
                      ? "34%"
                      : step === "confirm"
                        ? "67%"
                        : "100%",
                  background:
                    "linear-gradient(90deg, #F5C351, #FB923C)",
                }}
              />
            </div>
          </div>

          <div className="px-5 py-5 sm:px-7 sm:py-6">
            {error && (
              <div
                role="alert"
                aria-live="polite"
                className="mb-5 flex items-start gap-3 rounded-xl border px-4 py-3"
                style={{
                  borderColor: "rgba(239, 68, 68, 0.4)",
                  backgroundColor: "rgba(239, 68, 68, 0.1)",
                }}
              >
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-widest text-red-300">
                    {error.code.replace(/_/g, " ")}
                  </p>
                  <p className="mt-1 text-sm text-red-100/90">
                    {error.message}
                  </p>
                  {error.code === "SNS_SANDBOX_UNVERIFIED" && (
                    <p className="mt-2 text-xs text-red-100/70">
                      Add the number to the SNS SMS sandbox destinations or
                      request production access in AWS.
                    </p>
                  )}
                </div>
                {error.code !== "ADMIN_TOKEN_MISSING" && (
                  <button
                    type="button"
                    onClick={() => void loadConfig()}
                    className="flex items-center gap-1 rounded-lg border border-red-300/30 px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-red-200 transition hover:bg-red-400/10"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                )}
              </div>
            )}

            {step === "compose" && (
              <div className="space-y-5">
                <fieldset>
                  <legend
                    className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em]"
                    style={{ color: "rgba(245, 195, 81, 0.8)" }}
                  >
                    Severity
                  </legend>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {ALERT_SEVERITIES.map((option) => {
                      const meta = ALERT_SEVERITY_META[option];
                      const selected = severity === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSeverity(option)}
                          className="rounded-xl border px-3 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C351]"
                          style={{
                            borderColor: selected
                              ? meta.accent
                              : "rgba(245, 195, 81, 0.16)",
                            backgroundColor: selected
                              ? meta.accentSoft
                              : "rgba(255, 255, 255, 0.02)",
                            boxShadow: selected
                              ? `inset 0 0 0 1px ${meta.accent}`
                              : "none",
                          }}
                        >
                          <span
                            className="flex items-center gap-2 text-sm font-bold"
                            style={{ color: selected ? meta.accent : IVORY }}
                          >
                            {option === "red-alert" ? (
                              <ShieldAlert className="h-4 w-4" />
                            ) : option === "advisory" ? (
                              <Sparkles className="h-4 w-4" />
                            ) : (
                              <AlertTriangle className="h-4 w-4" />
                            )}
                            {meta.label.en}
                          </span>
                          <span
                            className="mt-1 block text-[11px] leading-snug"
                            style={{ color: "rgba(247, 242, 231, 0.55)" }}
                          >
                            {meta.description.en}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="broadcast-english"
                        className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em]"
                        style={{ color: "rgba(245, 195, 81, 0.85)" }}
                      >
                        <Languages className="h-3.5 w-3.5" />
                        English message
                      </label>
                      <span
                        className="text-[10px] tabular-nums"
                        style={{ color: "rgba(247, 242, 231, 0.5)" }}
                      >
                        {formatSegmentLabel(englishInfo)}
                      </span>
                    </div>
                    <Textarea
                      id="broadcast-english"
                      value={english}
                      onChange={(event) => setEnglish(event.target.value)}
                      placeholder="Cyclone Biparjoy is 180 km off the coast. Move to the nearest shelter at Government High School, Veraval."
                      rows={5}
                      maxLength={1600}
                      className="resize-y border text-sm placeholder:text-white/25 focus-visible:ring-[#F5C351]"
                      style={{
                        borderColor: "rgba(245, 195, 81, 0.22)",
                        backgroundColor: "rgba(255, 255, 255, 0.035)",
                        color: IVORY,
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="broadcast-region"
                      className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em]"
                      style={{ color: "rgba(245, 195, 81, 0.75)" }}
                    >
                      <MapPin className="h-3 w-3" />
                      Region
                    </label>
                    <Input
                      id="broadcast-region"
                      value={region}
                      onChange={(event) => setRegion(event.target.value)}
                      placeholder="Saurashtra coast"
                      maxLength={80}
                      className="border text-sm placeholder:text-white/25 focus-visible:ring-[#F5C351]"
                      style={{
                        borderColor: "rgba(245, 195, 81, 0.2)",
                        backgroundColor: "rgba(255, 255, 255, 0.035)",
                        color: IVORY,
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="broadcast-expires"
                      className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em]"
                      style={{ color: "rgba(245, 195, 81, 0.75)" }}
                    >
                      <Clock className="h-3 w-3" />
                      Valid until
                    </label>
                    <Input
                      id="broadcast-expires"
                      type="datetime-local"
                      value={expiresAt}
                      onChange={(event) => setExpiresAt(event.target.value)}
                      className="border text-sm focus-visible:ring-[#F5C351] [color-scheme:dark]"
                      style={{
                        borderColor: "rgba(245, 195, 81, 0.2)",
                        backgroundColor: "rgba(255, 255, 255, 0.035)",
                        color: IVORY,
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="broadcast-subject"
                      className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em]"
                      style={{ color: "rgba(245, 195, 81, 0.75)" }}
                    >
                      <Send className="h-3 w-3" />
                      Email subject
                    </label>
                    <Input
                      id="broadcast-subject"
                      value={subject}
                      onChange={(event) => setSubject(event.target.value)}
                      placeholder="Auto from severity"
                      maxLength={120}
                      className="border text-sm placeholder:text-white/25 focus-visible:ring-[#F5C351]"
                      style={{
                        borderColor: "rgba(245, 195, 81, 0.2)",
                        backgroundColor: "rgba(255, 255, 255, 0.035)",
                        color: IVORY,
                      }}
                    />
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                  style={{
                    borderColor: "rgba(245, 195, 81, 0.18)",
                    backgroundColor: "rgba(245, 195, 81, 0.05)",
                  }}
                >
                  <div className="flex items-center gap-2 text-xs">
                    <Radio className="h-4 w-4" style={{ color: GOLD }} />
                    <span style={{ color: "rgba(247, 242, 231, 0.7)" }}>
                      Combined message
                    </span>
                    <span
                      className="font-bold tabular-nums"
                      style={{ color: GOLD }}
                    >
                      {previewInfo.segments} SMS segment
                      {previewInfo.segments === 1 ? "" : "s"}
                    </span>
                    <span style={{ color: "rgba(247, 242, 231, 0.4)" }}>
                      · {previewInfo.encoding}
                    </span>
                  </div>
                  {previewInfo.units > 1600 && (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-red-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Too long for SNS topic SMS fan-out
                    </span>
                  )}
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onOpenChange(false)}
                    className="text-[#F7F2E7]/70 hover:bg-white/5 hover:text-[#F7F2E7]"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    disabled={!canReview}
                    onClick={() => setStep("confirm")}
                    className="font-bold"
                    style={{
                      backgroundColor: GOLD,
                      color: INK,
                    }}
                  >
                    <Send className="mr-2 h-4 w-4" />
                    Review broadcast
                  </Button>
                </div>
              </div>
            )}

            {step === "confirm" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-transparent text-[10px] font-bold uppercase tracking-widest"
                    style={{
                      backgroundColor: severityMeta.accentSoft,
                      color: severityMeta.accent,
                    }}
                  >
                    {severityMeta.label.en}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="border-[#F5C351]/30 text-[10px] uppercase tracking-widest text-[#F5C351]/80"
                  >
                    {previewInfo.segments} SMS segment
                    {previewInfo.segments === 1 ? "" : "s"}
                  </Badge>
                </div>

                <div>
                  <p
                    className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em]"
                    style={{ color: "rgba(245, 195, 81, 0.75)" }}
                  >
                    Target topic ARN
                  </p>
                  <div
                    className="flex items-start gap-2 rounded-xl border px-3 py-2.5"
                    style={{
                      borderColor: "rgba(245, 195, 81, 0.22)",
                      backgroundColor: "rgba(255, 255, 255, 0.04)",
                    }}
                  >
                    <code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-relaxed text-[#F5C351]/90">
                      {configArn || "Resolving topic ARN…"}
                    </code>
                    <button
                      type="button"
                      aria-label="Copy topic ARN"
                      onClick={() => void handleCopy(configArn)}
                      className="shrink-0 rounded-md p-1 text-[#F5C351]/70 transition hover:bg-[#F5C351]/10 hover:text-[#F5C351]"
                    >
                      {copied ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <p
                    className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em]"
                    style={{ color: "rgba(245, 195, 81, 0.75)" }}
                  >
                    Message preview
                  </p>
                  <pre
                    className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border px-4 py-3 font-sans text-sm leading-relaxed"
                    style={{
                      borderColor: "rgba(245, 195, 81, 0.18)",
                      backgroundColor: "rgba(255, 255, 255, 0.035)",
                      color: "rgba(247, 242, 231, 0.9)",
                    }}
                  >
                    {preview}
                  </pre>
                </div>

                <div
                  className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs"
                  style={{
                    borderColor:
                      severity === "red-alert"
                        ? "rgba(239, 68, 68, 0.4)"
                        : "rgba(245, 195, 81, 0.22)",
                    backgroundColor:
                      severity === "red-alert"
                        ? "rgba(239, 68, 68, 0.1)"
                        : "rgba(245, 195, 81, 0.06)",
                  }}
                >
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{
                      color:
                        severity === "red-alert" ? "#F87171" : GOLD,
                    }}
                  />
                  <p style={{ color: "rgba(247, 242, 231, 0.72)" }}>
                    This dispatch is irreversible. Every subscribed phone and
                    email on the topic receives it immediately. The broadcast
                    is written to the audit trail with your admin identity.
                  </p>
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={dispatching}
                    onClick={() => setStep("compose")}
                    className="text-[#F7F2E7]/70 hover:bg-white/5 hover:text-[#F7F2E7]"
                  >
                    Back to edit
                  </Button>
                  <Button
                    type="button"
                    disabled={dispatching}
                    onClick={() => void handleDispatch()}
                    className="font-bold"
                    style={{
                      backgroundColor:
                        severity === "red-alert" ? "#EF4444" : GOLD,
                      color: severity === "red-alert" ? IVORY : INK,
                    }}
                  >
                    {dispatching ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Dispatching…
                      </>
                    ) : (
                      <>
                        <Siren className="mr-2 h-4 w-4" />
                        Dispatch now
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {step === "result" && result && (
              <div className="space-y-5">
                <div className="flex items-start gap-3">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border"
                    style={{
                      borderColor: "rgba(45, 212, 191, 0.45)",
                      backgroundColor: "rgba(45, 212, 191, 0.12)",
                      color: "#2DD4BF",
                    }}
                  >
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                  <div>
                    <h3
                      className="text-lg font-bold"
                      style={{
                        color: IVORY,
                        fontFamily: "'Marcellus', Georgia, serif",
                      }}
                    >
                      Broadcast accepted by SNS
                    </h3>
                    <p
                      className="mt-0.5 text-xs"
                      style={{ color: "rgba(247, 242, 231, 0.6)" }}
                    >
                      SNS is fanning the {severityMeta.label.en.toLowerCase()}{" "}
                      out to all subscribers.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div
                    className="rounded-xl border px-3 py-3"
                    style={{
                      borderColor: "rgba(245, 195, 81, 0.2)",
                      backgroundColor: "rgba(255, 255, 255, 0.035)",
                    }}
                  >
                    <p
                      className="text-[10px] font-bold uppercase tracking-[0.18em]"
                      style={{ color: "rgba(245, 195, 81, 0.7)" }}
                    >
                      MessageId
                    </p>
                    <div className="mt-1 flex items-start gap-2">
                      <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-[#F5C351]">
                        {result.messageId ?? "Accepted without a MessageId"}
                      </code>
                      {result.messageId && (
                        <button
                          type="button"
                          aria-label="Copy MessageId"
                          onClick={() => void handleCopy(result.messageId ?? "")}
                          className="shrink-0 rounded p-1 text-[#F5C351]/70 transition hover:bg-[#F5C351]/10 hover:text-[#F5C351]"
                        >
                          {copied ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    className="rounded-xl border px-3 py-3"
                    style={{
                      borderColor: "rgba(245, 195, 81, 0.2)",
                      backgroundColor: "rgba(255, 255, 255, 0.035)",
                    }}
                  >
                    <p
                      className="text-[10px] font-bold uppercase tracking-[0.18em]"
                      style={{ color: "rgba(245, 195, 81, 0.7)" }}
                    >
                      Audit ID
                    </p>
                    <code className="mt-1 block break-all font-mono text-[11px] text-[#F5C351]/85">
                      {result.auditId}
                    </code>
                  </div>
                </div>

                <div
                  className="rounded-xl border px-3 py-3"
                  style={{
                    borderColor: "rgba(245, 195, 81, 0.18)",
                    backgroundColor: "rgba(245, 195, 81, 0.05)",
                  }}
                >
                  <p
                    className="text-[10px] font-bold uppercase tracking-[0.18em]"
                    style={{ color: "rgba(245, 195, 81, 0.7)" }}
                  >
                    Topic
                  </p>
                  <code className="mt-1 block break-all font-mono text-[11px] text-[#F5C351]/85">
                    {result.topicArn}
                  </code>
                  <p
                    className="mt-2 text-[11px]"
                    style={{ color: "rgba(247, 242, 231, 0.5)" }}
                  >
                    Dispatched {new Date(result.dispatchedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setStep("compose");
                      setResult(null);
                      setEnglish("");
                      setSubject("");
                      setRegion("");
                      setExpiresAt("");
                    }}
                    className="text-[#F7F2E7]/70 hover:bg-white/5 hover:text-[#F7F2E7]"
                  >
                    Broadcast another
                  </Button>
                  <Button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    className="font-bold"
                    style={{ backgroundColor: GOLD, color: INK }}
                  >
                    Close
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default BroadcastModal;
