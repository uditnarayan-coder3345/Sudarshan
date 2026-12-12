import { beforeEach, describe, expect, it } from "vitest";
import {
  LOCATION_PRESETS,
  isLocation,
  locationLabel,
  readSavedLocation,
  saveLocation,
} from "@/utils/location";

const KEY = "predictaid-location-v1";

describe("location presets", () => {
  it("keeps every preset inside valid coordinate bounds", () => {
    expect(LOCATION_PRESETS.length).toBeGreaterThan(5);
    for (const preset of LOCATION_PRESETS) {
      expect(isLocation(preset)).toBe(true);
      expect(preset.name.length).toBeGreaterThan(2);
    }
  });
});

describe("saved location", () => {
  beforeEach(() => window.localStorage.clear());

  it("returns null when nothing is stored", () => {
    expect(readSavedLocation()).toBeNull();
  });

  it("round-trips a picked city", () => {
    const mumbai = LOCATION_PRESETS.find((preset) => preset.name.startsWith("Mumbai"))!;
    saveLocation(mumbai);

    expect(readSavedLocation()).toEqual(mumbai);
    expect(JSON.parse(window.localStorage.getItem(KEY) ?? "null")).toEqual(mumbai);
  });

  it("rejects corrupt or out-of-range values", () => {
    window.localStorage.setItem(KEY, "not json");
    expect(readSavedLocation()).toBeNull();

    window.localStorage.setItem(KEY, JSON.stringify({ lat: 200, lng: 0, name: "Nowhere" }));
    expect(readSavedLocation()).toBeNull();

    window.localStorage.setItem(KEY, JSON.stringify({ lat: 12, lng: 77, name: "   " }));
    expect(readSavedLocation()).toBeNull();
  });

  it("labels a missing location instead of printing null", () => {
    expect(locationLabel(null)).toBe("Location not set");
    expect(locationLabel({ lat: 0, lng: 0, name: "Null Island" })).toBe("Null Island");
  });
});
