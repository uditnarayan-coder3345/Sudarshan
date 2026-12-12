import React, { useState, useRef, useCallback } from 'react';
import { Camera, Upload, X, AlertTriangle, CheckCircle, Loader2, ImageIcon, RotateCcw, Zap, Shield, ChevronDown, ChevronUp } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface AnalysisResult {
  label: string;
  score: number;
}

interface DamageReport {
  overallSeverity: 'none' | 'minor' | 'moderate' | 'severe' | 'catastrophic';
  confidence: number;
  categories: AnalysisResult[];
  summary: string;
  recommendations: string[];
}

interface VisionReportPayload {
  severity: DamageReport['overallSeverity'];
  confidence: number;
  disaster_type: string;
  description: string;
  details: AnalysisResult[];
  recommendations: string[];
}

interface VisionAnalyzeResponse {
  success: true;
  model: string;
  report: VisionReportPayload;
}

interface VisionErrorResponse {
  error?: {
    code?: string;
    message?: string;
  };
}

const MAX_IMAGE_DIMENSION = 1280;
const JPEG_QUALITY = 0.85;

async function prepareImageForAnalysis(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(
          new Error(
            'This image format could not be read. Try a JPG, PNG, or WebP photo.',
          ),
        );
      element.src = objectUrl;
    });

    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(sourceWidth, sourceHeight),
    );
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('This browser could not prepare the image.');
    }

    context.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}



const SEVERITY_CONFIG = {
  none:         { color: 'from-emerald-500 to-green-600',  bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', text: 'text-emerald-600', label: 'No Damage', emoji: '✅' },
  minor:        { color: 'from-sky-500 to-blue-600',       bg: 'bg-sky-500/10',     border: 'border-sky-500/30',     text: 'text-sky-600',     label: 'Minor',     emoji: '🔵' },
  moderate:     { color: 'from-amber-500 to-orange-600',   bg: 'bg-amber-500/10',   border: 'border-amber-500/30',   text: 'text-amber-600',   label: 'Moderate',  emoji: '🟠' },
  severe:       { color: 'from-red-500 to-rose-600',       bg: 'bg-red-500/10',     border: 'border-red-500/30',     text: 'text-red-600',     label: 'Severe',    emoji: '🔴' },
  catastrophic: { color: 'from-purple-600 to-red-700',     bg: 'bg-purple-500/10',  border: 'border-purple-500/30',  text: 'text-purple-600',  label: 'Catastrophic', emoji: '⚠️' },
};

const DisasterImageAnalyzer: React.FC = () => {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [report, setReport] = useState<DamageReport | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file', description: 'Please upload an image file (JPG, PNG, WebP).', variant: 'destructive' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: 'File too large', description: 'Maximum file size is 10MB.', variant: 'destructive' });
      return;
    }
    setImageFile(file);
    setReport(null);
    const reader = new FileReader();
    reader.onload = (e) => setImagePreview(e.target?.result as string);
    reader.readAsDataURL(file);
  }, [toast]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const analyzeImage = async () => {
    if (!imageFile) return;
    setAnalyzing(true);
    setReport(null);

    try {
      const imageData = await prepareImageForAnalysis(imageFile);

      const response = await fetch('/api/vision/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageData }),
      });

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as
          | VisionErrorResponse
          | null;
        const error = new Error(
          errorBody?.error?.message || `Vision API error: ${response.status}`,
        ) as Error & { code?: string };
        error.code = errorBody?.error?.code;
        throw error;
      }

      const payload = (await response.json()) as VisionAnalyzeResponse;
      if (!payload?.report) {
        throw new Error(
          'The vision model returned an empty assessment. Please retry.',
        );
      }

      processResults(payload.report);
    } catch (err) {
      console.error('Analysis failed:', err);
      const code = (err as { code?: string }).code;
      const description =
        err instanceof Error
          ? err.message
          : 'Could not analyze the image. Please try again.';

      toast({
        title:
          code === 'VISION_TOKEN_PERMISSION'
            ? 'Vision provider setup needed'
            : code === 'VISION_MODEL_NOT_FOUND'
              ? 'Vision model unavailable'
              : 'Analysis failed',
        description,
        variant: 'destructive',
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const processResults = (data: VisionReportPayload) => {
    const severity = (
      ['none', 'minor', 'moderate', 'severe', 'catastrophic'].includes(
        data.severity,
      )
        ? data.severity
        : 'none'
    ) as DamageReport['overallSeverity'];
    const confidence = Math.min(Math.max(data.confidence || 0.5, 0), 1);
    const details = Array.isArray(data.details) ? data.details : [];
    const description = data.description || '';
    const disasterType = data.disaster_type || '';

    const confidencePct = Math.round(confidence * 100);
    const summary =
      severity === 'none'
        ? `The image appears to show a normal scene with no visible disaster damage (${confidencePct}% confidence).`
        : `AI vision detected **${severity} ${disasterType} damage** — ${description} (${confidencePct}% confidence).`;

    const recommendations =
      Array.isArray(data.recommendations) && data.recommendations.length > 0
        ? data.recommendations
        : getRecommendations(severity, disasterType);

    setReport({
      overallSeverity: severity,
      confidence,
      categories: details.slice(0, 6),
      summary,
      recommendations,
    });
  };

  const getRecommendations = (severity: DamageReport['overallSeverity'], label: string): string[] => {
    const base: string[] = [];
    if (severity === 'none') {
      return ['No immediate action required.', 'Continue monitoring local alerts via the Early Warnings tab.'];
    }
    base.push('Document the damage with multiple photos from different angles.');
    if (severity === 'severe' || severity === 'catastrophic') {
      base.push('🚨 EVACUATE the area immediately if you are nearby.');
      base.push('Call emergency services: 112 (National) or 1078 (Disaster Mgmt).');
      base.push('Do NOT enter damaged structures — risk of collapse.');
    }
    if (severity === 'moderate') {
      base.push('Avoid the affected area until authorities confirm safety.');
      base.push('Report damage to local disaster management authority.');
    }
    if (label.includes('flood')) {
      base.push('Move to higher ground. Avoid walking through floodwater.');
      base.push('Turn off electricity at the main switch if water is rising.');
    }
    if (label.includes('collapsed')) {
      base.push('Check for gas leaks. DO NOT use open flames.');
    }
    if (label.includes('fire')) {
      base.push('Call fire brigade: 101. Stay upwind from smoke.');
      base.push('Do not attempt to re-enter burned structures.');
    }
    if (severity === 'minor') {
      base.push('Assess structural integrity before re-entering.');
      base.push('Report damage to your local municipal office.');
    }
    return base;
  };

  const reset = () => {
    setImageFile(null);
    setImagePreview(null);
    setReport(null);
    setShowDetails(false);
  };

  const sev = report ? SEVERITY_CONFIG[report.overallSeverity] : null;

  return (
    <div className="h-full overflow-y-auto p-3 pt-4 pb-20 md:pb-3 sm:p-6 md:pt-6">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="h-10 w-10 rounded-xl bg-[#1f2a4d]/10 dark:bg-[#e3bf6a]/10 flex items-center justify-center border border-[#1f2a4d]/20 dark:border-[#e3bf6a]/20">
            <Camera className="h-5 w-5 text-[#1f2a4d] dark:text-[#e3bf6a]" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[#1f2a4d] dark:text-[#e3bf6a]">Disaster Image Analyzer</h2>
            <p className="text-xs text-[#4a5570] dark:text-[#b8bfd2]">AI-powered damage assessment via Qwen3-VL</p>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#1f2a4d]/8 dark:bg-[#e3bf6a]/10 text-[#1f2a4d] dark:text-[#e3bf6a] text-[10px] font-semibold rounded-full border border-[#1f2a4d]/15 dark:border-[#e3bf6a]/20">
            👁️ Qwen3-VL Vision
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#a87b1f]/8 dark:bg-[#e0c98c]/10 text-[#a87b1f] dark:text-[#e0c98c] text-[10px] font-semibold rounded-full border border-[#a87b1f]/15 dark:border-[#e0c98c]/20">
            ☁️ Server-side Hugging Face
          </span>
        </div>
      </div>

      {/* Upload Area */}
      {!imagePreview ? (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`relative border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center transition-all duration-300 cursor-pointer group ${
            dragOver
              ? 'border-[#1f2a4d] dark:border-[#e3bf6a] bg-[#1f2a4d]/5 dark:bg-[#e3bf6a]/10 scale-[1.01]'
              : 'border-[#d6c7a0]/60 dark:border-[#4a5570]/40 hover:border-[#1f2a4d]/40 dark:hover:border-[#e3bf6a]/40 hover:bg-[#f8f2e4]/50 dark:hover:bg-[#e3bf6a]/5'
          }`}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />

          <div className="flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#1f2a4d]/8 dark:bg-[#e3bf6a]/10 flex items-center justify-center border border-[#1f2a4d]/15 dark:border-[#e3bf6a]/20 group-hover:scale-105 transition-transform duration-300">
              <ImageIcon className="w-7 h-7 text-[#1f2a4d]/70 dark:text-[#e3bf6a]/70" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground mb-1">Upload disaster image</p>
              <p className="text-xs text-muted-foreground">Drag & drop or tap to select • JPG, PNG, WebP • Max 10MB</p>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 mt-6">
            <button
              onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
              className="flex items-center gap-2 px-4 py-2.5 bg-white/70 dark:bg-white/10 border border-[#d6c7a0]/40 dark:border-[#4a5570]/40 rounded-xl text-xs font-semibold text-foreground hover:bg-white dark:hover:bg-white/20 transition-all active:scale-95"
            >
              <Upload className="w-4 h-4" /> Gallery
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); cameraInputRef.current?.click(); }}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#1f2a4d] dark:bg-[#2f3d66] rounded-xl text-xs font-semibold text-white hover:bg-[#27355c] dark:hover:bg-[#3a4a78] transition-all active:scale-95"
            >
              <Camera className="w-4 h-4" /> Camera
            </button>
          </div>
        </div>
      ) : (
        /* Image Preview + Analysis */
        <div className="space-y-4">
          {/* Preview */}
          <div className="relative rounded-2xl overflow-hidden border border-[#d6c7a0]/30 shadow-sm">
            <img
              src={imagePreview}
              alt="Upload preview"
              className="w-full max-h-[300px] sm:max-h-[400px] object-cover"
            />
            <button
              onClick={reset}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/60 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            {analyzing && (
              <div className="absolute inset-0 bg-black/30 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-white animate-spin" />
                <p className="text-white text-sm font-semibold">Analyzing image...</p>
                <p className="text-white/60 text-xs">Running the vision model</p>
              </div>
            )}
          </div>

          {/* Analyze Button */}
          {!report && !analyzing && (
            <button
              onClick={analyzeImage}
              className="w-full py-3.5 bg-[#1f2a4d] dark:bg-[#2f3d66] rounded-xl text-white font-semibold text-sm hover:bg-[#27355c] dark:hover:bg-[#3a4a78] transition-all active:scale-[0.98] flex items-center justify-center gap-2"
            >
              <Zap className="w-4 h-4" /> Analyze Damage
            </button>
          )}

          {/* Results */}
          {report && sev && (
            <div className="space-y-3">
              {/* Severity Badge */}
              <div className={`p-4 rounded-2xl border ${sev.border} ${sev.bg}`}>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{sev.emoji}</span>
                    <div>
                      <h3 className={`text-base font-bold ${sev.text}`}>{sev.label} Damage</h3>
                      <p className="text-xs text-muted-foreground">Confidence: {Math.round(report.confidence * 100)}%</p>
                    </div>
                  </div>
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center bg-gradient-to-br ${sev.color} text-white font-bold text-sm`}>
                    {Math.round(report.confidence * 100)}%
                  </div>
                </div>
                <div className="w-full bg-black/5 dark:bg-white/5 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full bg-gradient-to-r ${sev.color} rounded-full transition-all duration-1000`}
                    style={{ width: `${report.confidence * 100}%` }}
                  />
                </div>
              </div>

              {/* Summary */}
              <div className="p-4 rounded-2xl bg-[#f8f2e4]/50 dark:bg-card/50 border border-[#d6c7a0]/20 dark:border-white/10">
                <h4 className="text-xs font-semibold text-[#4a5570] dark:text-[#b8bfd2] uppercase tracking-wider mb-2">AI Assessment</h4>
                <p className="text-sm text-foreground leading-relaxed">
                  {report.summary.split('**').map((part, i) =>
                    i % 2 === 1 ? <strong key={i} className={sev.text}>{part}</strong> : part
                  )}
                </p>
              </div>

              {/* Recommendations */}
              <div className="p-4 rounded-2xl bg-[#f8f2e4]/50 dark:bg-card/50 border border-[#d6c7a0]/20 dark:border-white/10">
                <h4 className="text-xs font-semibold text-[#4a5570] dark:text-[#b8bfd2] uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> Recommended Actions
                </h4>
                <ul className="space-y-2">
                  {report.recommendations.map((rec, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                      <CheckCircle className={`w-4 h-4 mt-0.5 shrink-0 ${sev.text}`} />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Detailed Scores */}
              <div className="rounded-2xl bg-[#f8f2e4]/50 dark:bg-card/50 border border-[#d6c7a0]/20 dark:border-white/10 overflow-hidden">
                <button
                  onClick={() => setShowDetails(!showDetails)}
                  className="w-full p-4 flex items-center justify-between text-xs font-semibold text-[#4a5570] dark:text-[#b8bfd2] uppercase tracking-wider hover:bg-[#1f2a4d]/5 dark:hover:bg-white/5 transition-colors"
                >
                  <span>Classification Details ({report.categories.length})</span>
                  {showDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showDetails && (
                  <div className="px-4 pb-4 space-y-2.5">
                    {report.categories.map((cat, i) => (
                      <div key={i}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs text-foreground truncate pr-2">{cat.label}</span>
                          <span className="text-xs font-semibold text-muted-foreground shrink-0">{Math.round(cat.score * 100)}%</span>
                        </div>
                        <div className="w-full bg-[#1f2a4d]/8 dark:bg-white/5 rounded-full h-1.5">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${i === 0 ? `bg-gradient-to-r ${sev.color}` : 'bg-[#a87b1f]/30'}`}
                            style={{ width: `${cat.score * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Reset */}
              <button
                onClick={reset}
                className="w-full py-3 border border-[#d6c7a0]/40 rounded-xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-[#f8f2e4]/50 transition-all flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Analyze Another Image
              </button>
            </div>
          )}
        </div>
      )}

      {/* Info Footer */}
      <div className="mt-6 p-3 rounded-xl bg-[#f8f2e4]/40 dark:bg-[#e0c98c]/5 border border-[#d6c7a0]/15 dark:border-[#e0c98c]/15">
        <div className="flex items-start gap-2">
          <Shield className="w-4 h-4 text-[#a87b1f] dark:text-[#e0c98c] mt-0.5 shrink-0" />
          <p className="text-[10px] text-[#a87b1f] dark:text-[#e0c98c] leading-relaxed">
            <strong>Powered by Qwen3-VL via Hugging Face Inference Providers.</strong> Images are sent to the vision provider for analysis and are not stored by SUDARSHAN. For emergencies, call <strong>112</strong>.
          </p>
        </div>
      </div>
    </div>
  );
};

export default DisasterImageAnalyzer;
