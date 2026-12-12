import { describe, expect, it } from "vitest";
import {
  MAX_STEP_SCORE,
  SCENARIOS,
  STEP_SECONDS,
  rankFor,
  scenarioMaxScore,
  scoreRun,
} from "@/utils/drillLogic";

const flood = SCENARIOS.find((s) => s.id === "flood")!;

describe("drill content", () => {
  it("gives every scenario six decisions with exactly one best answer", () => {
    expect(SCENARIOS).toHaveLength(4);
    for (const scenario of SCENARIOS) {
      expect(scenario.steps).toHaveLength(6);
      for (const step of scenario.steps) {
        const best = step.options.filter((option) => option.score === MAX_STEP_SCORE);
        expect(best).toHaveLength(1);
        expect(step.options.length).toBeGreaterThanOrEqual(3);
        expect(new Set(step.options.map((o) => o.id)).size).toBe(step.options.length);
      }
    }
  });

  it("keeps a per-step time limit that matches the documented rule", () => {
    expect(STEP_SECONDS).toBe(25);
    expect(scenarioMaxScore(flood)).toBe(flood.steps.length * MAX_STEP_SCORE);
  });
});

describe("scoreRun", () => {
  const bestAnswers = Object.fromEntries(
    flood.steps.map((step) => [step.id, step.options.find((o) => o.score === 2)!.id]),
  );

  it("scores a perfect run as 100 percent", () => {
    const result = scoreRun(flood, bestAnswers);

    expect(result.score).toBe(12);
    expect(result.maxScore).toBe(12);
    expect(result.percent).toBe(100);
    expect(result.bestChoices).toBe(6);
    expect(result.missedPrompts).toEqual([]);
  });

  it("counts risky, unsafe, timed-out and unanswered steps separately", () => {
    const risky = flood.steps[1];
    const unsafe = flood.steps[2];
    const timeout = flood.steps[3];
    const answers = {
      ...bestAnswers,
      [risky.id]: risky.options.find((o) => o.score === 1)!.id,
      [unsafe.id]: unsafe.options.find((o) => o.score === 0)!.id,
      [timeout.id]: "timeout" as const,
    };
    delete (answers as Record<string, string>)[flood.steps[4].id];

    const result = scoreRun(flood, answers);

    expect(result.riskyChoices).toBe(1);
    expect(result.unsafeChoices).toBe(1);
    expect(result.missed).toBe(2);
    expect(result.bestChoices).toBe(2);
    expect(result.score).toBe(5);
    expect(result.percent).toBe(42);
    expect(result.missedPrompts).toHaveLength(4);
  });

  it("scores an empty run as zero without dividing by zero", () => {
    const result = scoreRun(flood, {});

    expect(result.score).toBe(0);
    expect(result.percent).toBe(0);
    expect(result.missed).toBe(6);
  });
});

describe("rankFor", () => {
  it("buckets the score into the documented ranks", () => {
    expect(rankFor(100).title).toBe("Drill master");
    expect(rankFor(90).title).toBe("Drill master");
    expect(rankFor(89).title).toBe("Ready responder");
    expect(rankFor(70).title).toBe("Ready responder");
    expect(rankFor(69).title).toBe("Needs practice");
    expect(rankFor(45).title).toBe("Needs practice");
    expect(rankFor(44).title).toBe("High risk");
    expect(rankFor(0).tone).toBe("danger");
  });
});
