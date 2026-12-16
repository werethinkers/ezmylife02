import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { ROLES, CATEGORY_WORKFLOWS } from "@/apps/workflows";
import { CARD, BTN_PRIMARY, BTN_OUTLINE, pillClass } from "@/components/modern/styles";
import {
  Stepper,
  StepperItem,
  StepperIndicator,
  StepperSeparator,
  StepperTitle,
  StepperDescription,
} from "@/components/ui/stepper";
import { useToolsCatalog, type CatalogTool } from "@/hooks/useToolsCatalog";

/*
 * Interactive end-to-end workflow runner.
 * Shows all profession / category workflows. The person picks their category,
 * sees the full flow as a stepper, and can open each step's app.
 *
 * Uses the Origin UI Stepper from 21st.dev (id 769, adapted to our ember token).
 */

const ALL_CATEGORIES = [...ROLES, ...CATEGORY_WORKFLOWS];

export function WorkflowRunner() {
  const { data: tools = [] } = useToolsCatalog();
  const toolMap = new Map<string, CatalogTool>(tools.map((t) => [t.id, t]));

  // "?for=<id>" (links from the iPhone keyboard) opens that category's workflow.
  const [params] = useSearchParams();
  const wanted = params.get("for");
  const [activeId, setActiveId] = useState<string | null>(
    wanted && ALL_CATEGORIES.some((c) => c.id === wanted) ? wanted : null,
  );
  const [activeStep, setActiveStep] = useState(1);

  useEffect(() => {
    if (wanted && ALL_CATEGORIES.some((c) => c.id === wanted)) {
      document.getElementById("by-category")?.scrollIntoView({ block: "start" });
    }
  }, [wanted]);

  const active = ALL_CATEGORIES.find((c) => c.id === activeId);

  return (
    <div className="space-y-8">
      {/* Category selector */}
      <div
        className="flex flex-wrap gap-2"
        role="listbox"
        aria-label="Pick your profession or business type"
      >
        {ALL_CATEGORIES.map((c) => (
          <button
            key={c.id}
            role="option"
            aria-selected={c.id === activeId}
            onClick={() => {
              setActiveId(c.id === activeId ? null : c.id);
              setActiveStep(1);
            }}
            className={cn(
              pillClass,
              "gap-1.5 transition-colors",
              c.id === activeId
                ? "border-ember bg-ember/15 text-foreground"
                : "hover:border-ember/50",
            )}
          >
            <span aria-hidden>{c.emoji}</span>
            {c.label}
            <ChevronDown
              className={cn("h-3 w-3 transition-transform", c.id === activeId && "rotate-180")}
              aria-hidden
            />
          </button>
        ))}
      </div>

      {/* Workflow stepper */}
      {active && (
        <div className={cn(CARD, "overflow-hidden p-5 shadow-soft-sm sm:p-7")}>
          <div className="mb-6 space-y-1">
            <h3 className="font-display text-xl font-semibold tracking-tight">
              {active.emoji} {active.label}
            </h3>
            <p className="text-[15px] leading-relaxed text-muted-foreground">{active.goal}</p>
          </div>

          {/* Mobile: vertical stepper */}
          <div className="sm:hidden">
            <Stepper value={activeStep} onValueChange={setActiveStep} orientation="vertical">
              {active.steps.map((step, i) => {
                const tool = toolMap.get(step.toolId);
                const stepNum = i + 1;
                return (
                  <StepperItem key={step.toolId} step={stepNum} className="relative flex-col items-start gap-1 pb-6 last:pb-0">
                    <div className="flex items-center gap-3 w-full">
                      <StepperIndicator />
                      <div className="flex-1 min-w-0">
                        <StepperTitle
                          className={cn(
                            "font-medium transition-colors",
                            stepNum === activeStep ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          {tool?.name ?? step.toolId}
                        </StepperTitle>
                        <StepperDescription className="text-xs">{step.why}</StepperDescription>
                      </div>
                      {tool?.is_live && (
                        <Link
                          to={`/tool/${step.toolId}`}
                          className={cn(BTN_OUTLINE, "shrink-0 px-2.5 py-1 text-xs")}
                          aria-label={`Open ${tool.name}`}
                        >
                          Open <ArrowRight className="h-3 w-3" aria-hidden />
                        </Link>
                      )}
                    </div>
                    <StepperSeparator className="ml-3 mt-1" />
                  </StepperItem>
                );
              })}
            </Stepper>
          </div>

          {/* Desktop: horizontal progress + card */}
          <div className="hidden sm:block space-y-6">
            <Stepper value={activeStep} onValueChange={setActiveStep}>
              {active.steps.map((_, i) => {
                const stepNum = i + 1;
                return (
                  <StepperItem key={i} step={stepNum} className="flex-1">
                    <StepperIndicator
                      asChild
                      className="h-1.5 w-full rounded-none bg-muted"
                    >
                      <span className="sr-only">Step {stepNum}</span>
                    </StepperIndicator>
                    {i < active.steps.length - 1 && <StepperSeparator className="hidden" />}
                  </StepperItem>
                );
              })}
            </Stepper>

            {/* Active step detail */}
            {active.steps.map((step, i) => {
              if (i + 1 !== activeStep) return null;
              const tool = toolMap.get(step.toolId);
              return (
                <div key={step.toolId} className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        Step {activeStep} of {active.steps.length}
                      </p>
                      <h4 className="font-display text-lg font-semibold">
                        {tool?.name ?? step.toolId}
                      </h4>
                      <p className="text-sm text-muted-foreground">{step.why}</p>
                    </div>
                    {tool?.is_live && (
                      <Link
                        to={`/tool/${step.toolId}`}
                        className={cn(BTN_PRIMARY, "shrink-0 px-4 py-2 text-sm")}
                      >
                        Open app <ArrowRight className="h-4 w-4" aria-hidden />
                      </Link>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      className={cn(BTN_OUTLINE, "px-3 py-1.5 text-xs disabled:opacity-40")}
                      onClick={() => setActiveStep((p) => p - 1)}
                      disabled={activeStep === 1}
                    >
                      ← Previous
                    </button>
                    <button
                      className={cn(BTN_OUTLINE, "px-3 py-1.5 text-xs disabled:opacity-40")}
                      onClick={() => setActiveStep((p) => p + 1)}
                      disabled={activeStep === active.steps.length}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              );
            })}

            {/* All steps list */}
            <div className="grid gap-2">
              {active.steps.map((step, i) => {
                const tool = toolMap.get(step.toolId);
                const stepNum = i + 1;
                return (
                  <button
                    key={step.toolId}
                    onClick={() => setActiveStep(stepNum)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                      stepNum === activeStep
                        ? "border-ember/40 bg-ember/[0.08] text-foreground"
                        : "border-transparent hover:border-border hover:bg-secondary/50 text-muted-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                        stepNum < activeStep
                          ? "bg-ember text-background"
                          : stepNum === activeStep
                            ? "border-2 border-ember text-ember"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {stepNum}
                    </span>
                    <span className="font-medium">{tool?.name ?? step.toolId}</span>
                    <span className="ml-auto text-xs text-muted-foreground hidden lg:block">{step.why}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
