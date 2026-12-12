import React, { Suspense, lazy, useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import DashboardSidebar from '@/components/DashboardSidebar';
import AnimatedBackground from '@/components/AnimatedBackground';
import OfflineIndicator from '@/components/OfflineIndicator';
import CommandPalette from '@/components/CommandPalette';
import SudarshanChakra from '@/components/SudarshanChakra';
import MobileBottomNav from '@/components/MobileBottomNav';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from '@/components/ui/collapsible';
import { Menu, Globe, TrendingUp, ChevronDown, ChevronUp, Database, Radio } from 'lucide-react';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { readSavedLocation, saveLocation } from '@/utils/location';
import {
  getCachedDisasters,
  getCachedFacilities,
  getCachedWeather
} from '@/utils/offlineStorage';
import {
  DisasterEvent,
  EmergencyFacility,
  EmergencyService,
  WeatherData,
  Location
} from '@/types';
import {
  fetchDisasterData,
  fetchWeatherData,
  getCurrentLocation,
  predictDisastersWithAI,
  calculateDistance,
  fetchEmergencyFacilities
} from '@/utils/api';

const WeatherWidget = lazy(() => import('@/components/WeatherWidget'));
const DisasterList = lazy(() => import('@/components/DisasterList'));
const CopilotChat = lazy(() => import('@/components/CopilotChat'));
const DisasterGuidelines = lazy(() => import('@/components/DisasterGuidelines'));
const EarlyAlerts = lazy(() => import('@/components/EarlyAlerts'));
const NotificationHistory = lazy(() => import('@/components/NotificationHistory'));
const HeatmapOverview = lazy(() => import('@/components/HeatmapOverview'));
const VolunteerHub = lazy(() => import('@/components/VolunteerHub'));
const EmergencyServicesMap = lazy(() => import('@/components/EmergencyServicesMap'));
const DisasterImageAnalyzer = lazy(() => import('@/components/DisasterImageAnalyzer'));
const PreparednessHub = lazy(() => import('@/components/PreparednessHub'));
const DrillZone = lazy(() => import('@/components/DrillZone'));
const CommunityRecoveryHub = lazy(() => import('@/components/recovery/CommunityRecoveryHub'));
const GoBagMedicineManager = lazy(() => import('@/components/preparedness/GoBagMedicineManager'));
const LivelihoodChecklists = lazy(() => import('@/components/preparedness/LivelihoodChecklists'));
const WindyMap = lazy(() => import('@/components/WindyMap'));

const TabFallback = () => (
  <div className="flex h-full min-h-[240px] items-center justify-center">
    <div
      className="h-8 w-8 animate-spin rounded-full border-2 border-gold/25 border-t-gold"
      role="status"
      aria-label="Loading section"
    />
  </div>
);


const Dashboard: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth < 768;
  });
  const [showIntelDetails, setShowIntelDetails] = useState(false);
  const [userLocation, setUserLocation] = useState<Location | null>(() => readSavedLocation());
  const [mapCenter, setMapCenter] = useState<Location>({ lat: 20.5937, lng: 78.9629 }); // Center of India
  const [disasters, setDisasters] = useState<DisasterEvent[]>([]);
  const [predictions, setPredictions] = useState<DisasterEvent[]>([]);
  const [facilities, setFacilities] = useState<EmergencyFacility[]>([]);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [loading, setLoading] = useState({
    disasters: false,
    predictions: false,
    facilities: false,
    weather: false,
  });

  const { cacheDataForOffline } = useOfflineSync();

  // Load initial data. TF.js is fetched after the dashboard shell is usable.
  useEffect(() => {
    loadDisasterData();
    const timer = window.setTimeout(() => {
      void import('@/utils/mlModels')
        .then(({ loadMLModels }) => loadMLModels())
        .catch((error) => {
          console.warn('ML model prefetch failed:', error);
        });
    }, 2000);
    return () => window.clearTimeout(timer);
  }, []);

  // Listen for tab change events from Dynamic Island
  useEffect(() => {
    const handleTabChange = (event: CustomEvent) => {
      setActiveTab(event.detail);
    };

    window.addEventListener('changeTab', handleTabChange as EventListener);
    return () => window.removeEventListener('changeTab', handleTabChange as EventListener);
  }, []);

  // 🛰️ Saarthi Ultimate: Centralized Event Bus for Agent Actions
  useEffect(() => {
    const handleLayerChange = (event: CustomEvent) => {
      const type = event.detail;
      console.log(`📡 Saarthi Agent: Switching Map Layer to ${type}`);
      // If we had a layer state in Dashboard, we'd update it here.
      // For now, we'll dispatch it to the HeatmapOverview/Map component.
      window.dispatchEvent(new CustomEvent('syncMapLayer', { detail: type }));
    };

    window.addEventListener('changeMapLayer', handleLayerChange as EventListener);
    return () => window.removeEventListener('changeMapLayer', handleLayerChange as EventListener);
  }, []);



  // Update data when user location changes
  useEffect(() => {
    if (userLocation) {
      setMapCenter(userLocation);
      loadWeatherData(userLocation);
      loadNearbyFacilities(userLocation);
      loadPredictions(userLocation);
    }
  }, [userLocation]);

  const loadDisasterData = async () => {
    setLoading(prev => ({ ...prev, disasters: true }));
    try {
      // Try to fetch from API
      const disasterData = await fetchDisasterData();
      setDisasters(disasterData);

      // Cache for offline use
      await cacheDataForOffline(disasterData);
    } catch (error) {
      console.error('Error loading disaster data:', error);

      // Fall back to cached data if offline
      if (!navigator.onLine) {
        const cached = await getCachedDisasters();
        if (cached.length > 0) {
          setDisasters(cached);
        }
      }
    }
    setLoading(prev => ({ ...prev, disasters: false }));
  };

  const loadWeatherData = async (location: Location) => {
    setLoading(prev => ({ ...prev, weather: true }));
    try {
      const weatherData = await fetchWeatherData(location);
      setWeather(weatherData);

      // Cache for offline use
      const locationKey = `${location.lat.toFixed(4)},${location.lng.toFixed(4)}`;
      if (weatherData) {
        await cacheDataForOffline(undefined, undefined, { location: locationKey, data: weatherData });
      }
    } catch (error) {
      console.error('Error loading weather data:', error);

      // Fall back to cached data if offline
      if (!navigator.onLine) {
        const locationKey = `${location.lat.toFixed(4)},${location.lng.toFixed(4)}`;
        const cached = await getCachedWeather(locationKey);
        if (cached) {
          setWeather(cached);
        }
      }
    }
    setLoading(prev => ({ ...prev, weather: false }));
  };

  const loadNearbyFacilities = async (location: Location) => {
    setLoading(prev => ({ ...prev, facilities: true }));
    try {
      const facilityData = await fetchEmergencyFacilities(location);
      setFacilities(facilityData);

      // Cache for offline use
      await cacheDataForOffline(undefined, facilityData);
    } catch (error) {
      console.error('Error loading facilities:', error);

      // Fall back to cached data if offline
      if (!navigator.onLine) {
        const cached = await getCachedFacilities();
        if (cached.length > 0) {
          setFacilities(cached);
        }
      }
    }
    setLoading(prev => ({ ...prev, facilities: false }));
  };

  const loadPredictions = async (location: Location) => {
    setLoading(prev => ({ ...prev, predictions: true }));
    try {
      const predictionData = await predictDisastersWithAI(location);
      setPredictions(predictionData);
    } catch (error) {
      console.error('Error loading predictions:', error);
      setPredictions([]);
    }
    setLoading(prev => ({ ...prev, predictions: false }));
  };

  const handleLocationUpdate = useCallback((location: Location) => {
    saveLocation(location);
    setUserLocation(location);
  }, []);

  const handlePickLocation = useCallback((location: Location) => {
    saveLocation(location);
    setUserLocation(location);
  }, []);

  const handleLocationSearch = useCallback((location: Location) => {
    setMapCenter(location);
    loadWeatherData(location);
    // NOTE: Do NOT call loadNearbyFacilities here — facilities must stay
    // tied to the user's real GPS location so the chatbot always shows
    // hospitals near the user, not near the searched city.
  }, []);

  const handleTabChange = useCallback((tab: string) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  }, [setSearchParams]);

  const handleDisasterClick = useCallback((disaster: DisasterEvent) => {
    // Navigate to overview and center on disaster
    handleTabChange('overview');

    // Brief timeout to ensure tab switch completes before centering
    setTimeout(() => {
      console.log("📡 Dispatching centerMap event for specialized telemetry:", disaster.location);
      const event = new CustomEvent('centerMap', { detail: disaster.location });
      window.dispatchEvent(event);
    }, 300);
  }, [handleTabChange]);

  const handleFacilityClick = useCallback((facility: EmergencyFacility | EmergencyService) => {
    // Handle both EmergencyService and EmergencyFacility types
    const location: Location =
      'lat' in facility
        ? { lat: facility.lat, lng: facility.lng }
        : facility.location;

    setMapCenter(location);
    handleTabChange('overview');
  }, [handleTabChange]);

  const renderTabContent = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <div className="h-full pb-14 md:pb-0">
            <HeatmapOverview
              disasters={disasters}
              userLocation={userLocation}
              onLocationChange={handlePickLocation}
              nearbyDisasters={disasters.filter(d => {
                if (!userLocation) return false;
                const distance = calculateDistance(userLocation, d.location);
                return distance < 1000;
              })}
            />
          </div>
        );

      case 'windy-map':
        return (
          <div className="h-full pb-14 md:pb-0">
            <WindyMap userLocation={userLocation} />
          </div>
        );

      case 'early-alerts':
        return (
          <div className="h-full overflow-y-auto p-3 pt-4 pb-20 md:pb-3 sm:p-6 md:pt-6">
            <EarlyAlerts userLocation={userLocation} language={language} />
          </div>
        );

      case 'weather':
        return (
          <div className="h-full overflow-y-auto p-3 pt-4 pb-20 md:pb-3 sm:p-6 md:pt-6">
            <WeatherWidget
              weather={weather}
              loading={loading.weather}
              onLocationChange={handleLocationSearch}
              userLocation={userLocation}
            />
          </div>
        );

      case 'disasters':
        return (
          <div className="h-full overflow-y-auto p-3 pt-4 pb-20 md:pb-3 sm:p-6 md:pt-6">
            <DisasterList
              disasters={[...disasters, ...predictions]}
              onDisasterClick={handleDisasterClick}
              loading={loading.disasters || loading.predictions}
              userLocation={userLocation}
            />
          </div>
        );

      case 'emergency-services':
        return (
          <div className="h-full pb-14 md:pb-0">
            <EmergencyServicesMap onFacilityClick={handleFacilityClick} userLocation={userLocation} disasters={disasters} />
          </div>
        );

      case 'resource-coordination':
        return (
          <div className="h-full overflow-y-auto p-3 pt-4 pb-20 md:pb-3 sm:p-6 md:pt-6">
            <VolunteerHub />
          </div>
        );

      case 'ai-insights':
        return (
          <div className="h-full pb-14 md:pb-0">
            <CopilotChat userLocation={userLocation} facilities={facilities} />
          </div>
        );

      case 'image-analyzer':
        return (
          <div className="h-full pb-14 md:pb-0">
            <DisasterImageAnalyzer />
          </div>
        );

      case 'guidelines':
        return (
          <div className="h-full overflow-y-auto p-3 pt-4 pb-20 md:pb-3 sm:p-6 md:pt-6">
            <DisasterGuidelines />
          </div>
        );

      case 'preparedness':
        return (
          <div className="h-full overflow-y-auto p-3 pt-4 pb-20 md:pb-3 sm:p-6 md:pt-6">
            <div className="mx-auto max-w-5xl space-y-4">
              <PreparednessHub />
              <GoBagMedicineManager />
              <LivelihoodChecklists />
            </div>
          </div>
        );

      case 'recovery':
        return (
          <div className="h-full overflow-y-auto">
            <CommunityRecoveryHub />
          </div>
        );

      case 'drills':
        return (
          <div className="h-full overflow-y-auto p-3 pt-4 pb-32 md:pb-3 sm:p-6 md:pt-6">
            <DrillZone />
          </div>
        );

      case 'alert-history':
        return (
          <div className="h-full overflow-y-auto p-3 pt-4 pb-20 md:pb-3 sm:p-6 md:pt-6">
            <NotificationHistory />
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-background relative">
      <AnimatedBackground />



      <div className="flex h-screen w-full">
        {/* Sidebar */}
        <DashboardSidebar
          activeTab={activeTab}
          onTabChange={handleTabChange}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
          onFacilityClick={handleFacilityClick}
          onLocationUpdate={handleLocationUpdate}
          language={language}
        >
          <OfflineIndicator isCollapsed={sidebarCollapsed} />
        </DashboardSidebar>

        {/* Mobile: Overlay when sidebar is open */}
        {!sidebarCollapsed && (
          <div
            className="fixed inset-0 bg-background/60 z-[5500] md:hidden backdrop-blur-sm transition-opacity"
            onClick={() => setSidebarCollapsed(true)}
          />
        )}

        {/* Main Content */}
        <main className="flex-1 w-full h-full overflow-hidden relative">
          {activeTab === 'overview' && (
            <div className="md:hidden absolute top-3 left-3 z-[999] flex items-center gap-2 rounded-full temple-glass px-3 py-1.5">
              <SudarshanChakra size={18} />
              <span className="brand-wordmark text-[10px] text-foreground">Sudarshan</span>
            </div>
          )}
          <div className="h-full w-full">
            <Suspense fallback={<TabFallback />}>
              {renderTabContent()}
            </Suspense>
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <MobileBottomNav
          activeTab={activeTab}
          onTabChange={handleTabChange}
          onOpenMenu={() => setSidebarCollapsed(false)}
          language={language}
        />

        <CommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          onNavigate={handleTabChange}
        />

      </div>

    </div>
  );
};

export default Dashboard;
