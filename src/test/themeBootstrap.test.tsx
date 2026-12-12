import React from "react";
import indexHtml from "../../index.html?raw";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import ThemeProvider from "@/hooks/useTheme";
import { useTheme } from "@/hooks/themeContext";
import { media } from "@/test/setup";

/**
 * The inline script in index.html runs before React and must paint the same
 * theme the app resolves, otherwise a dark-mode user sees a light flash.
 */
const html = indexHtml;

const bootstrapScript = (() => {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const blocking = scripts.find((script) => script.includes("prefers-color-scheme"));
  if (!blocking) throw new Error("index.html no longer has a blocking theme script");
  return blocking;
})();

const Probe: React.FC = () => {
  const { resolvedTheme } = useTheme();
  return <span data-testid="resolved">{resolvedTheme}</span>;
};

beforeEach(() => {
  document.documentElement.className = "";
  media.prefersDark = false;
  window.localStorage.clear();
});

describe("theme bootstrap before first paint", () => {
  const cases: Array<{ stored: string | null; osDark: boolean; expected: "light" | "dark" }> = [
    { stored: null, osDark: true, expected: "dark" },
    { stored: null, osDark: false, expected: "light" },
    { stored: "dark", osDark: false, expected: "dark" },
    { stored: "light", osDark: true, expected: "light" },
    { stored: "system", osDark: true, expected: "dark" },
    { stored: "system", osDark: false, expected: "light" },
  ];

  it.each(cases)(
    "stored=$stored with OS dark=$osDark paints $expected",
    ({ stored, osDark, expected }) => {
      if (stored) window.localStorage.setItem("theme", stored);
      media.prefersDark = osDark;

      new Function(bootstrapScript)();

      const painted = document.documentElement.classList.contains("dark") ? "dark" : "light";
      expect(painted).toBe(expected);
    },
  );

  it.each(cases)(
    "agrees with the app for stored=$stored and OS dark=$osDark",
    ({ stored, osDark }) => {
      if (stored) window.localStorage.setItem("theme", stored);
      media.prefersDark = osDark;

      new Function(bootstrapScript)();
      const painted = document.documentElement.classList.contains("dark");

      document.documentElement.className = "";
      const { getByTestId } = render(
        <ThemeProvider>
          <Probe />
        </ThemeProvider>,
      );
      const resolved = getByTestId("resolved").textContent;

      expect(painted).toBe(resolved === "dark");
    },
  );
});
