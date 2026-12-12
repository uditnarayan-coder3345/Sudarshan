import React, { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  ArrowRight,
  CheckCircle2,
  Play,
  RotateCcw,
  Siren,
  Sparkles,
  Timer,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  SCENARIOS,
  STEP_SECONDS,
  rankFor,
  scoreRun,
  type DrillAnswer,
  type DrillScenario,
  type DrillScenarioId,
} from '@/utils/drillLogic';

const BEST_KEY = 'predictaid-drill-best-v1';

type Phase = 'brief' | 'playing' | 'done';

const readBest = (): Partial<Record<DrillScenarioId, number>> => {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Partial<Record<DrillScenarioId, number>> = {};
    for (const scenario of SCENARIOS) {
      const value = (parsed as Record<string, unknown>)[scenario.id];
      if (typeof value === 'number' && Number.isFinite(value)) out[scenario.id] = value;
    }
    return out;
  } catch {
    return {};
  }
};

const DrillZone: React.FC = () => {
  const [scenarioId, setScenarioId] = useState<DrillScenarioId>('flood');
  const [phase, setPhase] = useState<Phase>('brief');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, DrillAnswer>>({});
  const [seconds, setSeconds] = useState(STEP_SECONDS);
  const [best, setBest] = useState(readBest);

  const scenario = useMemo<DrillScenario>(
    () => SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0],
    [scenarioId],
  );
  const step = scenario.steps[index];
  const answer = step ? answers[step.id] : undefined;
  const answered = answer !== undefined;
  const chosen = step?.options.find((option) => option.id === answer);
  const timedOut = answer === 'timeout';

  const result = useMemo(() => scoreRun(scenario, answers), [scenario, answers]);
  const rank = rankFor(result.percent);

  useEffect(() => {
    if (phase !== 'playing' || answered || !step) return;
    if (seconds <= 0) {
      setAnswers((prev) => ({ ...prev, [step.id]: 'timeout' }));
      return;
    }
    const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [answered, phase, seconds, step]);

  const start = (id: DrillScenarioId) => {
    setScenarioId(id);
    setAnswers({});
    setIndex(0);
    setSeconds(STEP_SECONDS);
    setPhase('playing');
  };

  const next = () => {
    if (index + 1 >= scenario.steps.length) {
      setPhase('done');
      const final = scoreRun(scenario, answers);
      if (final.percent > (best[scenario.id] ?? 0)) {
        const updated = { ...best, [scenario.id]: final.percent };
        setBest(updated);
        try {
          window.localStorage.setItem(BEST_KEY, JSON.stringify(updated));
        } catch {
          // storage may be blocked; the run still scores in this session
        }
      }
      return;
    }
    setIndex((value) => value + 1);
    setSeconds(STEP_SECONDS);
  };

  const restart = () => start(scenario.id);

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <Card className="p-4 md:p-6 border-border/40 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-destructive/10 flex items-center justify-center">
              <Siren className="w-6 h-6 text-destructive" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-foreground">Drill Zone</h1>
              <p className="text-sm text-foreground/70">
                Scenario drills with a clock — the closest thing to practice without the disaster.
              </p>
            </div>
          </div>
          <Badge variant="outline" className="gap-1">
            <Timer className="w-3.5 h-3.5" />
            {STEP_SECONDS}s per decision
          </Badge>
        </div>
      </Card>

      {phase === 'brief' && (
        <div className="grid gap-4 md:grid-cols-3">
          {SCENARIOS.map((item) => (
            <Card key={item.id} className="p-4 flex flex-col gap-3 border-border/40 bg-card">
              <div className="flex items-center justify-between">
                <span className="text-2xl" aria-hidden="true">{item.emoji}</span>
                {best[item.id] !== undefined && (
                  <Badge variant="secondary" className="gap-1">
                    <Trophy className="w-3 h-3" />
                    Best {best[item.id]}%
                  </Badge>
                )}
              </div>
              <div>
                <h2 className="font-semibold text-foreground">{item.label}</h2>
                <p className="text-sm text-foreground/70 mt-1 hidden sm:block">{item.brief}</p>
              </div>
              <p className="text-xs text-foreground/70">
                {item.steps.length} decisions · up to {item.steps.length * 2} points
              </p>
              <Button className="mt-auto gap-2" onClick={() => start(item.id)}>
                <Play className="w-4 h-4" />
                Start {item.label.toLowerCase()} drill
              </Button>
            </Card>
          ))}
        </div>
      )}

      {phase === 'playing' && step && (
        <Card className="p-4 md:p-6 border-border/40 bg-card space-y-4">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold text-foreground">
              {scenario.emoji} {scenario.label} · decision {index + 1} of {scenario.steps.length}
            </span>
            <span
              className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                seconds <= 7 && !answered ? 'text-destructive' : 'text-foreground/70'
              }`}
            >
              <Timer className="w-4 h-4" />
              {answered ? '--' : `${seconds}s`}
            </span>
          </div>
          <Progress
            value={((index + (answered ? 1 : 0)) / scenario.steps.length) * 100}
            aria-label="Drill progress"
          />

          <h2 className="text-lg font-semibold text-foreground">{step.prompt}</h2>

          <div className="space-y-2" role="group" aria-label="Choose the safest action">
            {step.options.map((option) => {
              const isChosen = answer === option.id;
              const showState = answered && isChosen;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={answered}
                  onClick={() => setAnswers((prev) => ({ ...prev, [step.id]: option.id }))}
                  className={`w-full text-left rounded-xl border p-3 transition-colors disabled:cursor-default ${
                    showState && option.score === 2
                      ? 'border-primary bg-primary/10'
                      : showState && option.score === 1
                        ? 'border-amber-500 bg-amber-500/10'
                        : showState
                          ? 'border-destructive bg-destructive/10'
                          : answered
                            ? 'border-border/40 opacity-60'
                            : 'border-border/60 hover:border-primary/60 hover:bg-primary/5'
                  }`}
                >
                  <span className="text-sm text-foreground">{option.text}</span>
                </button>
              );
            })}
          </div>

          <div aria-live="polite">
            {answered && (
              <div
                className={`rounded-xl border p-3 text-sm ${
                  timedOut
                    ? 'border-amber-500/40 bg-amber-500/10 text-foreground'
                    : chosen?.score === 2
                      ? 'border-primary/40 bg-primary/10 text-foreground'
                      : chosen?.score === 1
                        ? 'border-amber-500/40 bg-amber-500/10 text-foreground'
                        : 'border-destructive/40 bg-destructive/10 text-foreground'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {timedOut ? (
                    <>
                      <Timer className="w-4 h-4" /> Time up — no points
                    </>
                  ) : chosen?.score === 2 ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> Best choice · +2
                    </>
                  ) : chosen?.score === 1 ? (
                    <>
                      <XCircle className="w-4 h-4" /> Risky · +1
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4" /> Unsafe · 0
                    </>
                  )}
                </div>
                <p className="mt-1 text-foreground/80">
                  {timedOut
                    ? 'In an emergency the clock decides for you. Read the best answer below, then move on.'
                    : chosen?.feedback}
                </p>
                {timedOut && (
                  <p className="mt-2 text-foreground/70">
                    Best answer: {step.options.find((o) => o.score === 2)?.text}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button variant="ghost" onClick={() => setPhase('brief')}>
              Quit drill
            </Button>
            <Button onClick={next} disabled={!answered} className="gap-2">
              {index + 1 >= scenario.steps.length ? 'See result' : 'Next decision'}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      )}

      {phase === 'done' && (
        <Card className="p-4 md:p-6 border-border/40 bg-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-foreground/70">{scenario.label} drill complete</p>
              <h2 className="text-2xl font-bold text-foreground">{rank.title}</h2>
            </div>
            <div className="text-right">
              <p className="text-3xl font-bold tabular-nums text-foreground">{result.percent}%</p>
              <p className="text-sm text-foreground/70">
                {result.score} of {result.maxScore} points
              </p>
            </div>
          </div>
          <Progress value={result.percent} aria-label="Drill score" />
          <p className="text-sm text-foreground/80">{rank.note}</p>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-primary/10 p-2">
              <p className="text-lg font-bold text-foreground">{result.bestChoices}</p>
              <p className="text-xs text-foreground/70">Best choices</p>
            </div>
            <div className="rounded-lg bg-amber-500/10 p-2">
              <p className="text-lg font-bold text-foreground">{result.riskyChoices}</p>
              <p className="text-xs text-foreground/70">Risky</p>
            </div>
            <div className="rounded-lg bg-destructive/10 p-2">
              <p className="text-lg font-bold text-foreground">{result.unsafeChoices + result.missed}</p>
              <p className="text-xs text-foreground/70">Unsafe or missed</p>
            </div>
          </div>

          {result.missedPrompts.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-2">Revisit these moments</h3>
              <ul className="space-y-1 text-sm text-foreground/80 list-disc pl-5">
                {result.missedPrompts.map((prompt) => (
                  <li key={prompt}>{prompt}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button onClick={restart} className="gap-2">
              <RotateCcw className="w-4 h-4" />
              Run it again
            </Button>
            <Button variant="outline" onClick={() => setPhase('brief')} className="gap-2">
              <Sparkles className="w-4 h-4" />
              Try another scenario
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
};

export default DrillZone;
