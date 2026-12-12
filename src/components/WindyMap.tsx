import { useMemo, useState } from 'react';
import { CloudRain, Gauge, MapPinned, Wind } from 'lucide-react';
import type { Location } from '@/types';

type WindyOverlay = 'wind' | 'rain' | 'radar' | 'clouds' | 'temp';

interface WindyMapProps {
  userLocation: Location | null;
}

const overlayOptions: Array<{ id: WindyOverlay; label: string }> = [
  { id: 'wind', label: 'Wind' },
  { id: 'rain', label: 'Rain' },
  { id: 'radar', label: 'Radar' },
  { id: 'clouds', label: 'Clouds' },
  { id: 'temp', label: 'Temp' },
];

const WindyMap = ({ userLocation }: WindyMapProps) => {
  const [overlay, setOverlay] = useState<WindyOverlay>('wind');
  const apiKey = import.meta.env.VITE_WINDY_API_KEY?.trim();
  const latitude = userLocation?.lat ?? 20.5937;
  const longitude = userLocation?.lng ?? 78.9629;

  const windyUrl = useMemo(() => {
    const params = new URLSearchParams({
      type: 'map',
      location: 'coordinates',
      metricRain: 'mm',
      metricTemp: '°C',
      metricWind: 'km/h',
      zoom: '5',
      overlay,
      product: 'ecmwf',
      level: 'surface',
      lat: latitude.toFixed(5),
      lon: longitude.toFixed(5),
      detailLat: latitude.toFixed(5),
      detailLon: longitude.toFixed(5),
      marker: 'true',
      pressure: 'true',
      menu: 'true',
      message: 'true',
    });
    if (apiKey) params.set('key', apiKey);
    return `https://embed.windy.com/embed.html?${params.toString()}`;
  }, [apiKey, latitude, longitude, overlay]);

  return (
    <div className="h-full w-full bg-background">
      <div className="absolute left-3 right-3 top-3 z-[500] mx-auto flex max-w-fit flex-wrap items-center justify-center gap-2 rounded-2xl border border-border/60 bg-background/90 p-2 shadow-xl backdrop-blur-md">
        {overlayOptions.map((option) => {
          const Icon =
            option.id === 'wind' ? Wind :
            option.id === 'rain' || option.id === 'radar' ? CloudRain :
            Gauge;
          const active = overlay === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setOverlay(option.id)}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-primary text-primary-foreground shadow-md'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
              aria-pressed={active}
            >
              <Icon className="h-3.5 w-3.5" />
              {option.label}
            </button>
          );
        })}
      </div>

      {apiKey ? (
        <iframe
          title="Windy live weather map"
          src={windyUrl}
          width="100%"
          height="100%"
          frameBorder="0"
          allowFullScreen
          className="h-full w-full"
        />
      ) : (
        <div className="flex h-full items-center justify-center p-6">
          <div className="max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-xl">
            <MapPinned className="mx-auto h-10 w-10 text-primary" />
            <h2 className="mt-3 text-xl font-bold">Windy Map API key required</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Add <code className="rounded bg-muted px-1.5 py-0.5">VITE_WINDY_API_KEY</code> to
              your <code>.env</code> file, authorize your local and production domains in Windy,
              then restart the app.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default WindyMap;
