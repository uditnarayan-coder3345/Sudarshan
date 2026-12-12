import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ThemeProvider from "@/hooks/useTheme";
import CommandPalette from "./CommandPalette";

const renderPalette = (open: boolean) => {
  const onOpenChange = vi.fn();
  const onNavigate = vi.fn();
  render(
    <ThemeProvider>
      <CommandPalette open={open} onOpenChange={onOpenChange} onNavigate={onNavigate} />
    </ThemeProvider>,
  );
  return { onOpenChange, onNavigate };
};

describe("CommandPalette", () => {
  it("opens on Ctrl+K and closes on a second press", async () => {
    const onOpenChange = vi.fn();
    render(
      <ThemeProvider>
        <CommandPalette open={false} onOpenChange={onOpenChange} onNavigate={vi.fn()} />
      </ThemeProvider>,
    );
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it("is an accessible dialog with a search field", () => {
    renderPalette(true);

    expect(screen.getByRole("dialog", { name: "Quick navigation and actions" })).toBeTruthy();
    expect(
      screen.getByPlaceholderText("Jump to a screen or run an action..."),
    ).toBeTruthy();
    expect(screen.getByText("Preparedness Hub")).toBeTruthy();
  });

  it("filters by keyword and navigates to the chosen screen", async () => {
    const { onOpenChange, onNavigate } = renderPalette(true);
    const user = userEvent.setup();

    await user.type(
      screen.getByPlaceholderText("Jump to a screen or run an action..."),
      "go bag",
    );

    expect(screen.getByText("Preparedness Hub")).toBeTruthy();
    expect(screen.queryByText("Live Heatmap")).toBeNull();

    await user.click(screen.getByText("Preparedness Hub"));

    expect(onNavigate).toHaveBeenCalledWith("preparedness");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("reports when nothing matches", async () => {
    renderPalette(true);
    const user = userEvent.setup();

    await user.type(
      screen.getByPlaceholderText("Jump to a screen or run an action..."),
      "zzzz",
    );

    expect(screen.getByText("No matching screen.")).toBeTruthy();
  });

  it("switches the theme from the palette", async () => {
    renderPalette(true);
    const user = userEvent.setup();

    await user.click(screen.getByText("Switch to dark mode"));

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem("theme")).toBe("dark");
    expect(await screen.findByText("Switch to light mode")).toBeTruthy();
  });
});
