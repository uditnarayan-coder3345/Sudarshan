import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ThemeProvider from "@/hooks/useTheme";
import { useTheme } from "@/hooks/themeContext";
import ThemeToggle from "@/components/ThemeToggle";
import { media } from "@/test/setup";

const Probe: React.FC = () => {
  const { theme, resolvedTheme } = useTheme();
  return (
    <span data-testid="probe">
      {theme}/{resolvedTheme}
    </span>
  );
};

describe("theme system", () => {
  it("follows the OS preference when nothing is stored", () => {
    media.prefersDark = true;
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId("probe").textContent).toBe("system/dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("applies and persists an explicit choice", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
        <Probe />
      </ThemeProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Change theme" }));
    await user.click(screen.getByRole("menuitem", { name: "Dark" }));

    expect(window.localStorage.getItem("theme")).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(screen.getByTestId("probe").textContent).toBe("dark/dark");

    await user.click(screen.getByRole("button", { name: "Change theme" }));
    await user.click(screen.getByRole("menuitem", { name: "Light" }));

    expect(window.localStorage.getItem("theme")).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("starts from a stored choice over the OS preference", () => {
    media.prefersDark = false;
    window.localStorage.setItem("theme", "dark");

    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId("probe").textContent).toBe("dark/dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("ignores an invalid stored value", () => {
    window.localStorage.setItem("theme", "neon");
    media.prefersDark = true;

    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId("probe").textContent).toBe("system/dark");
  });

  it("reacts to the OS switching to dark while the theme is system", async () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    expect(document.documentElement.classList.contains("dark")).toBe(false);
    media.set(true);

    await waitFor(() => {
      expect(screen.getByTestId("probe").textContent).toBe("system/dark");
    });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
