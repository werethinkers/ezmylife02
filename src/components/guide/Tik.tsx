import { cn } from "@/lib/utils";

/**
 * Tik, the website guide: an original alarm-clock character in the EZYOURLIFE colours (yellow face,
 * pink bells and cheeks, ink outline). Its two hands make the → of "Think it → Done".
 * `mood` "wave" lifts a hand; "think" closes the eyes while the agent works.
 */
export function Tik({ className, mood = "idle" }: { className?: string; mood?: "idle" | "wave" | "think" }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={cn("h-14 w-14 overflow-visible", className)}>
      <g className={cn(mood === "idle" && "motion-safe:animate-[tik-bob_3.2s_ease-in-out_infinite]", mood === "think" && "motion-safe:animate-[tik-shake_0.9s_ease-in-out_infinite]")} style={{ transformOrigin: "60px 70px" }}>
        {/* bells */}
        <g stroke="#111111" strokeWidth="4" strokeLinejoin="round">
          <path d="M22 30 a16 16 0 0 1 24 -14 z" fill="#F472D0" />
          <path d="M98 30 a16 16 0 0 0 -24 -14 z" fill="#F472D0" />
        </g>
        <path d="M60 14 v8" stroke="#111111" strokeWidth="4" strokeLinecap="round" />
        <circle cx="60" cy="12" r="4" fill="#111111" />
        {/* feet */}
        <path d="M36 104 l-8 10 M84 104 l8 10" stroke="#111111" strokeWidth="5" strokeLinecap="round" />
        {/* face */}
        <circle cx="60" cy="64" r="42" fill="#FACC15" stroke="#111111" strokeWidth="4.5" />
        <circle cx="60" cy="64" r="34" fill="#FFF6CC" />
        {/* hour ticks */}
        <g stroke="#111111" strokeWidth="3" strokeLinecap="round" opacity="0.85">
          <path d="M60 33 v5 M60 90 v5 M29 64 h5 M86 64 h5" />
        </g>
        {/* eyes */}
        {mood === "think" ? (
          <g stroke="#111111" strokeWidth="3.5" strokeLinecap="round" fill="none">
            <path d="M42 54 q5 4 10 0" />
            <path d="M68 54 q5 4 10 0" />
          </g>
        ) : (
          <g fill="#111111">
            <ellipse cx="47" cy="54" rx="4.2" ry="5.4" className="motion-safe:animate-[tik-blink_5s_infinite]" style={{ transformOrigin: "47px 54px" }} />
            <ellipse cx="73" cy="54" rx="4.2" ry="5.4" className="motion-safe:animate-[tik-blink_5s_infinite]" style={{ transformOrigin: "73px 54px" }} />
          </g>
        )}
        {/* cheeks */}
        <circle cx="38" cy="66" r="5" fill="#F472D0" opacity="0.55" />
        <circle cx="82" cy="66" r="5" fill="#F472D0" opacity="0.55" />
        {/* the hands make an arrow → from the centre */}
        <g stroke="#111111" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M54 76 H76" />
          <path d="M70 70 L76 76 L70 82" />
        </g>
        <circle cx="54" cy="76" r="3.5" fill="#F472D0" stroke="#111111" strokeWidth="2.5" />
        {/* smile above the hands */}
        <path d="M53 63 q7 6 14 0" stroke="#111111" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      </g>
      {mood === "wave" && (
        <g className="motion-safe:animate-[tik-wave_1s_ease-in-out_infinite]" style={{ transformOrigin: "100px 70px" }}>
          <path d="M100 70 q10 -10 12 -22" stroke="#111111" strokeWidth="5" strokeLinecap="round" fill="none" />
          <circle cx="112" cy="46" r="6" fill="#FFFFFF" stroke="#111111" strokeWidth="3.5" />
        </g>
      )}
    </svg>
  );
}
