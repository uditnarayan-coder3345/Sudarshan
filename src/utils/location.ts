import type { Location } from '@/types';

const LOCATION_KEY = 'predictaid-location-v1';

/**
 * The browser only allows geolocation on https or localhost, and many desktops
 * have no GPS at all. These presets keep the map usable when that permission is
 * denied, and are the fallback the map suggests instead of silently moving to Delhi.
 */
export type LocationPreset = Location & { name: string };

export const LOCATION_PRESETS: LocationPreset[] = [
  { lat: 28.6139, lng: 77.209, name: 'New Delhi, Delhi' },
  { lat: 19.076, lng: 72.8777, name: 'Mumbai, Maharashtra' },
  { lat: 12.9716, lng: 77.5946, name: 'Bengaluru, Karnataka' },
  { lat: 13.0827, lng: 80.2707, name: 'Chennai, Tamil Nadu' },
  { lat: 22.5726, lng: 88.3639, name: 'Kolkata, West Bengal' },
  { lat: 17.385, lng: 78.4867, name: 'Hyderabad, Telangana' },
  { lat: 23.0225, lng: 72.5714, name: 'Ahmedabad, Gujarat' },
  { lat: 18.5204, lng: 73.8567, name: 'Pune, Maharashtra' },
  { lat: 26.9124, lng: 75.7873, name: 'Jaipur, Rajasthan' },
  { lat: 25.5941, lng: 85.1376, name: 'Patna, Bihar' },
  { lat: 26.8467, lng: 80.9462, name: 'Lucknow, Uttar Pradesh' },
  { lat: 11.0168, lng: 76.9558, name: 'Coimbatore, Tamil Nadu' },
  { lat: 15.2993, lng: 74.124, name: 'Goa' },
  { lat: 27.7172, lng: 85.324, name: 'Kathmandu, Nepal' },
  { lat: 6.9271, lng: 79.8612, name: 'Colombo, Sri Lanka' },
  { lat: 23.8103, lng: 90.4125, name: 'Dhaka, Bangladesh' },
];

export const isLocation = (value: unknown): value is Location => {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.lat === 'number' &&
    Number.isFinite(record.lat) &&
    Math.abs(record.lat) <= 90 &&
    typeof record.lng === 'number' &&
    Number.isFinite(record.lng) &&
    Math.abs(record.lng) <= 180 &&
    typeof record.name === 'string' &&
    record.name.trim().length > 0
  );
};

export const readSavedLocation = (): Location | null => {
  try {
    const raw = window.localStorage.getItem(LOCATION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isLocation(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const saveLocation = (location: Location) => {
  try {
    window.localStorage.setItem(LOCATION_KEY, JSON.stringify(location));
  } catch {
    // storage blocked: the session still uses the picked location
  }
};

export const locationLabel = (location: Location | null): string =>
  location?.name?.trim() || 'Location not set';
