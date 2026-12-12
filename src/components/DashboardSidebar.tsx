import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Cloud,
  AlertTriangle,
  Bot,
  Camera,
  Menu,
  X,
  Hospital,
  Shield,
  Flame,
  Activity,
  ChevronRight,
  Download,
  BellRing,
  History,
  MessageSquare,
  Zap,
  Users,
  Brain,
  Tent,
  Satellite,
  Siren,
  ShieldCheck,
  ExternalLink,
  Wind,
  HeartHandshake,
} from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import SudarshanChakra from '@/components/SudarshanChakra';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { EmergencyFacility, Location } from '@/types';
import { getCurrentLocation } from '@/utils/api';
import OfflineSOS from '@/components/OfflineSOS';
import { readSavedLocation } from '@/utils/location';

interface DashboardSidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onFacilityClick: (facility: EmergencyFacility) => void;
  onLocationUpdate: (location: Location) => void;
  language: 'en' | 'hi';
  children?: React.ReactNode;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  activeTab,
  onTabChange,
  isCollapsed,
  onToggleCollapse,
  onFacilityClick,
  onLocationUpdate,
  language,
  children,
}) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [userLocation, setUserLocation] = useState<Location | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  const labels = {
    en: {
      overview: 'Live Heatmap',
      earlyAlerts: 'Early Warnings',
      weather: 'Weather Alerts',
      disasters: 'Active Disasters',
      emergencyHub: 'Emergency Hub',
      safetyGuide: 'Safety Guide',
      preparedness: 'Preparedness Hub',
      drillZone: 'Drill Zone',
      resourceCoordination: 'Volunteer Hub',
      recovery: 'Community Recovery',
      aiInsights: 'AI Copilot',
      imageAnalyzer: 'Image Analyzer',
      alertHistory: 'Alert History',
    },
    hi: {
      overview: 'लाइव हीटमैप',
      earlyAlerts: 'प्रारंभिक चेतावनी',
      weather: 'मौसम अलर्ट',
      disasters: 'सक्रिय आपदाएं',
      emergencyHub: 'आपातकालीन केंद्र',
      safetyGuide: 'सुरक्षा मार्गदर्शिका',
      preparedness: 'तैयारी केंद्र',
      drillZone: 'ड्रिल ज़ोन',
      resourceCoordination: 'स्वयंसेवक हब',
      recovery: 'सामुदायिक पुनर्प्राप्ति',
      aiInsights: 'AI कोपायलट',
      imageAnalyzer: 'छवि विश्लेषक',
      alertHistory: 'अलर्ट इतिहास',
    }
  };

  const navItems = [
    {
      id: 'overview',
      label: labels[language].overview,
      icon: Activity,
      gradient: 'from-primary to-teal-600',
      description: 'Real-time disaster tracking'
    },
    {
      id: 'windy-map',
      label: language === 'en' ? 'Windy Map' : 'Windy मैप',
      icon: Wind,
      gradient: 'from-sky-500 to-blue-700',
      description: language === 'en'
        ? 'Wind, rain, radar and weather'
        : 'हवा, बारिश, रडार और मौसम'
    },
    {
      id: 'early-alerts',
      label: labels[language].earlyAlerts,
      icon: BellRing,
      gradient: 'from-destructive to-amber-600',
      description: 'Flood & weather alerts'
    },
    {
      id: 'weather',
      label: labels[language].weather,
      icon: Cloud,
      gradient: 'from-primary to-emerald-500',
      description: 'AI-powered forecasts'
    },
    {
      id: 'disasters',
      label: labels[language].disasters,
      icon: AlertTriangle,
      gradient: 'from-amber-600 to-destructive',
      description: 'Live threat monitoring'
    },
    {
      id: 'emergency-services',
      label: labels[language].emergencyHub,
      icon: Hospital,
      gradient: 'from-success to-emerald-700',
      description: 'Nearest facilities'
    },
    {
      id: 'guidelines',
      label: labels[language].safetyGuide,
      icon: Shield,
      gradient: 'from-primary to-accent',
      description: 'Emergency protocols'
    },
    {
      id: 'preparedness',
      label: labels[language].preparedness,
      icon: ShieldCheck,
      gradient: 'from-emerald-600 to-lime-600',
      description: 'Household readiness'
    },
    {
      id: 'drills',
      label: labels[language].drillZone,
      icon: Siren,
      gradient: 'from-rose-500 to-orange-500',
      description: 'Timed practice'
    },
    {
      id: 'resource-coordination',
      label: labels[language].resourceCoordination,
      icon: Users,
      gradient: 'from-emerald-700 to-teal-700',
      description: 'Volunteer coordination'
    },
    {
      id: 'recovery',
      label: labels[language].recovery,
      icon: HeartHandshake,
      gradient: 'from-gold to-amber-700',
      description: 'Missing, hazards & relief'
    },
    {
      id: 'ai-insights',
      label: labels[language].aiInsights,
      icon: Bot,
      gradient: 'from-primary via-emerald-600 to-teal-500',
      description: 'Smart assistance'
    },
    {
      id: 'image-analyzer',
      label: labels[language].imageAnalyzer,
      icon: Camera,
      gradient: 'from-violet-500 to-fuchsia-600',
      description: 'AI damage assessment'
    },
    {
      id: 'alert-history',
      label: labels[language].alertHistory,
      icon: History,
      gradient: 'from-slate-400 to-primary',
      description: 'Past notifications'
    },
  ];

  useEffect(() => {
    const loadUserLocation = async () => {
      try {
        const location = await getCurrentLocation();
        setUserLocation(location);
        onLocationUpdate(location);
      } catch (error) {
        console.error('❌ [DashboardSidebar] Geolocation failed, using fallback:', error);
        // Fallback to New Delhi if geolocation is blocked or fails
        const fallback: Location = readSavedLocation() ?? { lat: 28.6139, lng: 77.2090, name: 'New Delhi, Delhi' };
        setUserLocation(fallback);
        onLocationUpdate(fallback);
      }
    };

    loadUserLocation();
  }, [onLocationUpdate]);

  // PWA Install prompt handling
  useEffect(() => {
    // Check if already installed
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) {
      // If no install prompt available, redirect to install page
      navigate('/install');
      return;
    }

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;

    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };



  const getFacilityIcon = (type: string) => {
    switch (type) {
      case 'hospital':
        return <Hospital className="h-4 w-4" />;
      case 'police':
        return <Shield className="h-4 w-4" />;
      case 'fire_station':
        return <AlertTriangle className="h-4 w-4" />;
      default:
        return <MapPin className="h-4 w-4" />;
    }
  };

  const getSeverityColor = (type: string) => {
    switch (type) {
      case 'hospital':
        return 'bg-success/10 text-success-foreground border-success/30';
      case 'police':
        return 'bg-ocean-blue/10 text-primary-foreground border-ocean-blue/30';
      case 'fire_station':
        return 'bg-destructive/10 text-destructive-foreground border-destructive/30';
      default:
        return 'bg-muted text-muted-foreground border-border';
    }
  };

  return (
    <aside
      className={`fixed md:relative left-0 top-0 bottom-0 z-[6000] md:z-10 flex flex-col transition-all duration-300 ease-out overflow-hidden border-r border-gold/15 shadow-2xl bg-gradient-to-br from-background/95 via-background/90 to-background/95 backdrop-blur-xl ${isCollapsed ? 'w-16 -translate-x-full md:translate-x-0' : 'w-72 translate-x-0'
        }`}
    >
      {/* Multi-layer glassmorphism */}
      <div className="absolute inset-0 bg-gradient-to-br from-gold/10 via-transparent to-primary/5 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-transparent via-transparent to-white/5 pointer-events-none" />

      {/* Refined dot pattern texture */}
      <div className="absolute inset-0 opacity-[0.08] pointer-events-none" style={{
        backgroundImage: 'radial-gradient(circle, hsl(var(--primary)) 0.5px, transparent 0.5px)',
        backgroundSize: '20px 20px'
      }} />

      {/* Content */}
      <div className="flex flex-col h-full relative z-10">
        {/* Header */}
        <div className="relative p-4 border-b border-gold/20 bg-gradient-to-r from-gold/10 via-transparent to-primary/5">
          <div className="gold-rule absolute inset-x-4 top-0" />
          <div className="flex items-center justify-between">
            {!isCollapsed && (
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative flex items-center justify-center w-11 h-11 shrink-0 rounded-full bg-gradient-to-br from-[hsl(210_45%_16%)] to-[hsl(210_48%_8%)] border border-gold/40 shadow-[0_0_26px_-8px_hsl(40_72%_46%/0.65)]">
                  <SudarshanChakra size={30} title="Sudarshan chakra" />
                </div>
                <div className="min-w-0">
                  <h2 className="brand-wordmark text-[15px] leading-tight text-foreground truncate">Sudarshan</h2>
                  <p className="brand-subtitle text-[8.5px] text-[hsl(36_72%_32%)] dark:text-gold/90 mt-0.5 truncate">Disaster Command</p>
                </div>
              </div>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={onToggleCollapse}
              className="h-9 w-9 p-0 hover:bg-gold/15 hover:text-gold transition-all duration-200 rounded-lg"
              aria-label={isCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            >
              {isCollapsed ? <Menu className="h-5 w-5" /> : <X className="h-5 w-5" />}
            </Button>
          </div>
        </div>

        {/* Navigation */}
        <TooltipProvider delayDuration={200}>
          <nav className="flex-1 p-3 space-y-2 overflow-y-auto scrollbar-thin scrollbar-thumb-primary/20 scrollbar-track-transparent">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              const buttonContent = (
                <button
                  key={item.id}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => { onTabChange(item.id); if (window.innerWidth < 768) onToggleCollapse(); }}
                  className={`
                    group w-full rounded-xl transition-all duration-200 relative overflow-hidden
                    ${isCollapsed ? 'p-2 flex items-center justify-center' : 'p-3.5'}
                    ${isActive
                      ? 'bg-gradient-to-r from-gold/20 via-gold/10 to-transparent text-foreground shadow-[0_1px_0_hsl(var(--gold)/0.25)_inset] border border-gold/30'
                      : 'hover:bg-gradient-to-r hover:from-gold/10 hover:to-transparent hover:border hover:border-gold/15'
                    }
                  `}
                >
                  {isActive && !isCollapsed && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-[3px] rounded-full bg-gold shadow-[0_0_10px_hsl(var(--gold)/0.6)]" />
                  )}
                  <div className={`flex items-center relative z-10 ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
                    <div className={`flex items-center justify-center rounded-lg transition-all duration-200 ${isActive && !isCollapsed ? 'bg-gold/15 p-1.5' : isCollapsed ? 'p-1.5' : 'p-0'} ${isActive && isCollapsed ? 'bg-gold/20' : ''}`}>
                      <Icon className={`h-5 w-5 flex-shrink-0 transition-all duration-200 ${isActive ? 'text-[hsl(36_72%_32%)] dark:text-gold' : 'text-muted-foreground group-hover:text-foreground'}`} />
                    </div>
                    {!isCollapsed && (
                      <div className="flex flex-col items-start flex-1">
                        <span className={`font-semibold text-sm ${isActive ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'}`}>{item.label}</span>
                        <span className="text-[10px] text-muted-foreground/70">{item.description}</span>
                      </div>
                    )}
                  </div>
                </button>
              );

              return isCollapsed ? (
                <Tooltip key={item.id}>
                  <TooltipTrigger asChild>
                    {buttonContent}
                  </TooltipTrigger>
                  <TooltipContent side="right" align="center" sideOffset={8} className="bg-popover/95 backdrop-blur-xl border-border/50">
                    <div className="flex flex-col gap-1">
                      <p className="font-semibold text-sm">{item.label}</p>
                      <p className="text-xs text-muted-foreground">{item.description}</p>
                    </div>
                  </TooltipContent>
                </Tooltip>
              ) : (
                buttonContent
              );
            })}
          </nav>
        </TooltipProvider>

        {/* Footer */}
        <div className="relative p-4 border-t border-gold/15 bg-gradient-to-r from-transparent to-gold/5 backdrop-blur-sm space-y-3 overflow-hidden">
          <div className="pointer-events-none absolute -bottom-12 -right-12 opacity-[0.06]" aria-hidden="true">
            <SudarshanChakra size={190} animated={false} />
          </div>
          {/* Offline SOS */}
          <div className="w-full">
            <OfflineSOS language={language} isCollapsed={isCollapsed} />
          </div>

          {/* Admin Panel */}
          {isCollapsed ? (
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    asChild
                    variant="outline"
                    size="icon"
                    className="h-10 w-full border-gold/30 bg-gradient-to-r from-gold/15 to-gold/5 hover:border-gold/50 hover:from-gold/25 hover:to-gold/10"
                  >
                    <a
                      href="https://admin-panel-82r6.netlify.app"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open Admin Panel"
                    >
                      <ShieldCheck className="h-4 w-4" />
                    </a>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right" align="center" sideOffset={8} className="border-border/50 bg-popover/95 backdrop-blur-xl">
                  <p className="text-sm font-semibold">Admin Panel</p>
                  <p className="text-xs text-muted-foreground">Open administrator website</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="w-full border-gold/30 bg-gradient-to-r from-gold/15 to-gold/5 hover:border-gold/50 hover:from-gold/25 hover:to-gold/10"
            >
              <a
                href="https://admin-panel-82r6.netlify.app"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-xs"
              >
                <ShieldCheck className="mr-2 h-4 w-4" />
                Admin Panel
                <ExternalLink className="ml-auto h-3.5 w-3.5 opacity-70" />
              </a>
            </Button>
          )}

          {/* Offline Indicator */}
          {children}

          {/* Install Button */}
          {!isInstalled && (
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    onClick={handleInstall}
                    variant="outline"
                    size={isCollapsed ? "icon" : "sm"}
                    className={`${isCollapsed ? 'w-full h-10' : 'w-full'} bg-gradient-to-r from-gold/15 to-gold/5 hover:from-gold/25 hover:to-gold/10 border-gold/30 hover:border-gold/50 transition-all duration-200`}
                  >
                    <Download className={`${isCollapsed ? 'h-4 w-4' : 'h-4 w-4 mr-2'}`} />
                    {!isCollapsed && <span className="font-semibold text-xs">Install App</span>}
                  </Button>
                </TooltipTrigger>
                {isCollapsed && (
                  <TooltipContent side="right" align="center" sideOffset={8} className="bg-popover/95 backdrop-blur-xl border-border/50">
                    <p className="font-semibold text-sm">Install App</p>
                    <p className="text-xs text-muted-foreground">Use offline</p>
                  </TooltipContent>
                )}
              </Tooltip>
            </TooltipProvider>
          )}

          {/* Theme Toggle */}
          <div className="w-full">
            <ThemeToggle isCollapsed={isCollapsed} language={language} />
          </div>

          {/* System Status */}
          {!isCollapsed && (
            <div className="flex items-center justify-between text-xs bg-gold/5 rounded-lg p-2.5 border border-gold/20">
              <span className="text-muted-foreground font-medium flex items-center gap-2">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-gold opacity-70 animate-ping" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-gold" />
                </span>
                System Status
              </span>
              <Badge variant="outline" className="text-success border-success/40 text-[10px] bg-success/10 px-2 uppercase tracking-widest font-bold">
                <Activity className="h-3 w-3 mr-1" />
                Active
              </Badge>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

export default DashboardSidebar;
