import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DrillZone from "./DrillZone";
import { SCENARIOS, STEP_SECONDS } from "@/utils/drillLogic";

const flood = SCENARIOS.find((s) => s.id === "flood")!;
const BEST_KEY = "predictaid-drill-best-v1";

describe("DrillZone", () => {
  it("lists the drills and the time limit", () => {
    render(<DrillZone />);

    expect(screen.getByRole("heading", { name: "Drill Zone" })).toBeTruthy();
    for (const scenario of SCENARIOS) {
      expect(
        screen.getByRole("button", { name: `Start ${scenario.label.toLowerCase()} drill` }),
      ).toBeTruthy();
    }
    expect(screen.getByText(`${STEP_SECONDS}s per decision`)).toBeTruthy();
  });

  it("scores the best choice and advances to the next decision", async () => {
    const user = userEvent.setup();
    render(<DrillZone />);

    await user.click(screen.getByRole("button", { name: "Start flood drill" }));
    const first = flood.steps[0];
    expect(screen.getByText(first.prompt)).toBeTruthy();

    const best = first.options.find((option) => option.score === 2)!;
    await user.click(screen.getByRole("button", { name: best.text }));

    expect(screen.getByText("Best choice · +2")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /Next decision/ }));
    expect(screen.getByText(flood.steps[1].prompt)).toBeTruthy();
    expect(screen.getByText(/decision 2 of 6/)).toBeTruthy();
  });

  it("records a perfect run and stores the best score", async () => {
    const user = userEvent.setup();
    render(<DrillZone />);

    await user.click(screen.getByRole("button", { name: "Start flood drill" }));
    for (const step of flood.steps) {
      const best = step.options.find((option) => option.score === 2)!;
      await user.click(screen.getByRole("button", { name: best.text }));
      await user.click(screen.getByRole("button", { name: /Next decision|See result/ }));
    }

    expect(screen.getByText("100%")).toBeTruthy();
    expect(screen.getByText("Drill master")).toBeTruthy();
    expect(screen.getByText(/12 of 12 points/)).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem(BEST_KEY) ?? "null")).toEqual({
      flood: 100,
    });
  });

  it("ignores a corrupt stored best-score value", () => {
    window.localStorage.setItem(BEST_KEY, "not json");
    render(<DrillZone />);

    expect(screen.queryByText(/Best \d+%/)).toBeNull();
    expect(screen.getByRole("button", { name: "Start flood drill" })).toBeTruthy();
  });

  it("offers a restart after a run", async () => {
    const user = userEvent.setup();
    render(<DrillZone />);

    await user.click(screen.getByRole("button", { name: "Start cyclone drill" }));
    for (const step of SCENARIOS.find((s) => s.id === "cyclone")!.steps) {
      const best = step.options.find((option) => option.score === 2)!;
      await user.click(screen.getByRole("button", { name: best.text }));
      await user.click(screen.getByRole("button", { name: /Next decision|See result/ }));
    }

    await user.click(screen.getByRole("button", { name: /Run it again/ }));
    expect(screen.getByText(/decision 1 of 6/)).toBeTruthy();
  });
});

describe("DrillZone timer", () => {
  it("marks an unanswered decision as timed out when the clock runs out", async () => {
    vi.useFakeTimers();
    try {
      render(<DrillZone />);
      fireEvent.click(screen.getByRole("button", { name: "Start flood drill" }));

      for (let tick = 0; tick <= STEP_SECONDS; tick += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1000);
        });
      }

      expect(screen.getByText(/Time up/)).toBeTruthy();
      const next = screen.getByRole("button", { name: /Next decision/ }) as HTMLButtonElement;
      expect(next.disabled).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
