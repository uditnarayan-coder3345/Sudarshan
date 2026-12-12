import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach } from "vitest";
import { cleanup } from "@testing-library/react";

/**
 * Controllable stand-in for `window.matchMedia`, so tests can flip the OS
 * colour-scheme preference deterministically instead of relying on jsdom's
 * "never matches" default.
 */
export const media = {
  prefersDark: false,
  listeners: new Set<() => void>(),
  set(prefersDark: boolean) {
    media.prefersDark = prefersDark;
    media.listeners.forEach((listener) => listener());
  },
};

const createMediaQueryList = (query: string) => ({
  get matches() {
    return media.prefersDark;
  },
  media: query,
  onchange: null,
  addEventListener: (_type: string, listener: () => void) => {
    media.listeners.add(listener);
  },
  removeEventListener: (_type: string, listener: () => void) => {
    media.listeners.delete(listener);
  },
  addListener: (listener: () => void) => {
    media.listeners.add(listener);
  },
  removeListener: (listener: () => void) => {
    media.listeners.delete(listener);
  },
  dispatchEvent: () => false,
});

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  media.prefersDark = false;
  media.listeners.clear();
  window.localStorage.clear();
  document.documentElement.className = "";
  document.documentElement.style.colorScheme = "";
  window.matchMedia = createMediaQueryList as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = () => {};
});

afterEach(() => {
  cleanup();
});
