import * as React from "react"
import { motion, AnimatePresence } from "motion/react"

export type AuthPrivacyMode = "idle" | "hiding" | "peeking" | "celebrate"

interface AuthCrewStageProps {
  mode: "login" | "register" | "forgot"
  privacyMode: AuthPrivacyMode
  compact?: boolean
}

const DOODLES = [
  { id: 0, kind: "heart", x: 14, y: 20, size: 22, delay: 0 },
  { id: 1, kind: "star", x: 82, y: 16, size: 24, delay: 0.4 },
  { id: 2, kind: "sparkle", x: 26, y: 42, size: 18, delay: 0.8 },
  { id: 3, kind: "heart", x: 74, y: 38, size: 20, delay: 1.2 },
  { id: 4, kind: "bolt", x: 50, y: 14, size: 20, delay: 1.6 },
  { id: 5, kind: "star", x: 90, y: 48, size: 18, delay: 0.6 },
] as const

const CREW_INFO = [
  {
    id: "dog",
    name: "Bruno",
    x: 115,
    y: 230,
    scale: 1.08,
    says: [
      "Ready for Raipur patrol!",
      "Spotted an injured pup? Tap SOS!",
      "Good human! Thanks for helping.",
    ],
    eyes: [
      { cx: -11, cy: -79, r: 7.2, max: 2.9 },
      { cx: 11, cy: -81, r: 7.2, max: 2.9 },
    ],
  },
  {
    id: "kid",
    name: "Juno",
    x: 240,
    y: 215,
    scale: 1.15,
    says: [
      "Every rupee is 100% audited!",
      "Raipur rescue ledger is live.",
      "Volunteers get instant alerts!",
    ],
    eyes: [
      { cx: -6, cy: -58, r: 4.2, max: 1.8 },
      { cx: 6.5, cy: -58, r: 4.2, max: 1.8 },
    ],
  },
  {
    id: "cat",
    name: "Patch",
    x: 365,
    y: 230,
    scale: 1.02,
    says: [
      "Arr. Checking the vet bills.",
      "24/7 dispatch, zero middlemen.",
      "Nice cursor. Very pettable.",
    ],
    eyes: [{ cx: 10, cy: -76, r: 6, max: 2.5 }],
  },
] as const

function MiniDoodle({ kind }: { kind: string }) {
  switch (kind) {
    case "heart":
      return (
        <path
          fill="#ff5c7a"
          d="M0 11 C-6 6 -13 1 -13 -5 C-13 -10 -8 -13 -4 -11 C-2 -10 -1 -8 0 -6 C1 -8 2 -10 4 -11 C8 -13 13 -10 13 -5 C13 1 6 6 0 11 Z"
        />
      )
    case "star":
      return (
        <path
          fill="#ffd23f"
          d="M0 -13 L3.6 -4.4 L13 -4 L5.8 2.2 L8.2 12 L0 6.6 L-8.2 12 L-5.8 2.2 L-13 -4 L-3.6 -4.4 Z"
        />
      )
    case "bolt":
      return <path fill="#e3f04a" d="M3 -14 L-8 2 L-1 2 L-4 14 L8 -3 L1 -3 Z" />
    case "sparkle":
      return (
        <path
          fill="#8fdcff"
          d="M0 -13 C1 -4 4 -1 13 0 C4 1 1 4 0 13 C-1 4 -4 1 -13 0 C-4 -1 -1 -4 0 -13 Z"
        />
      )
    default:
      return null
  }
}

export function AuthCrewStage({ mode, privacyMode, compact = false }: AuthCrewStageProps) {
  const svgRef = React.useRef<SVGSVGElement | null>(null)
  const pupilRefs = React.useRef<Record<string, SVGCircleElement | null>>({})
  const [activeBubble, setActiveBubble] = React.useState<{
    id: string
    text: string
    xPct: number
  } | null>(null)
  const [hoppingId, setHoppingId] = React.useState<string | null>(null)
  const [popped, setPopped] = React.useState<Record<number, boolean>>({})
  const [blinking, setBlinking] = React.useState(false)
  const bubbleTimer = React.useRef<number>(0)

  // Natural periodic blink
  React.useEffect(() => {
    const id = window.setInterval(() => {
      setBlinking(true)
      window.setTimeout(() => setBlinking(false), 150)
    }, 3800)
    return () => window.clearInterval(id)
  }, [])

  // React to password focus / reveal / celebrate
  React.useEffect(() => {
    if (privacyMode === "hiding") {
      setActiveBubble({
        id: "dog",
        text: "Eyes closed! Your password is safe.",
        xPct: 24,
      })
    } else if (privacyMode === "peeking") {
      setActiveBubble({
        id: "cat",
        text: "Ooh, peeking at the secret!",
        xPct: 76,
      })
    } else if (privacyMode === "celebrate") {
      setHoppingId("all")
      setActiveBubble({
        id: "kid",
        text: "Welcome to RescuePulse Raipur!",
        xPct: 50,
      })
      const t = window.setTimeout(() => setHoppingId(null), 900)
      return () => window.clearTimeout(t)
    }
  }, [privacyMode])

  // Track pointer across the whole window so eyes follow while typing
  React.useEffect(() => {
    if (typeof window === "undefined") return
    const onMove = (e: PointerEvent) => {
      const svg = svgRef.current
      if (!svg) return
      const m = svg.getScreenCTM()
      if (!m) return
      const inv = m.inverse()
      const ptX = inv.a * e.clientX + inv.c * e.clientY + inv.e
      const ptY = inv.b * e.clientX + inv.d * e.clientY + inv.f

      for (const member of CREW_INFO) {
        member.eyes.forEach((eye, idx) => {
          const el = pupilRefs.current[`${member.id}-${idx}`]
          if (!el) return
          if (privacyMode === "hiding") {
            el.setAttribute("transform", "translate(0 -2.5)")
            return
          }
          const ex = member.x + eye.cx * member.scale
          const ey = member.y + eye.cy * member.scale
          const dx = ptX - ex
          const dy = ptY - ey
          const dist = Math.hypot(dx, dy) || 1
          const k = (eye.max * Math.min(1, dist / 180)) / dist
          const ox = dx * k
          const oy = dy * k
          el.setAttribute("transform", `translate(${ox.toFixed(2)} ${oy.toFixed(2)})`)
        })
      }
    }
    window.addEventListener("pointermove", onMove, { passive: true })
    return () => window.removeEventListener("pointermove", onMove)
  }, [privacyMode])

  React.useEffect(() => () => window.clearTimeout(bubbleTimer.current), [])

  const handleCharacterClick = (member: (typeof CREW_INFO)[number]) => {
    const line = member.says[Math.floor(Math.random() * member.says.length)]
    const xPct = member.id === "dog" ? 24 : member.id === "kid" ? 50 : 76
    setActiveBubble({ id: member.id, text: line, xPct })
    setHoppingId(member.id)
    window.clearTimeout(bubbleTimer.current)
    bubbleTimer.current = window.setTimeout(() => {
      setHoppingId(null)
      setActiveBubble(null)
    }, 2600)
  }

  const handlePopDoodle = (id: number) => {
    setPopped((prev) => ({ ...prev, [id]: true }))
    window.setTimeout(() => {
      setPopped((prev) => ({ ...prev, [id]: false }))
    }, 1500)
  }

  const headline =
    mode === "login"
      ? "Welcome back to the dispatch."
      : mode === "register"
        ? "Join Raipur’s rescue network."
        : "Let’s get you back in."

  const subcopy =
    mode === "login"
      ? "Sign in to report GPS emergencies, review verified vet bills, and coordinate street rescues."
      : mode === "register"
        ? "Create your RescuePulse account to report SOS cases, volunteer on-ground, or sponsor care."
        : "Enter your registered email or phone and our dispatch system will send a recovery link."

  return (
    <div
      className={`relative overflow-hidden rounded-[26px] bg-[var(--plum)] text-[var(--plum-ink)] border border-[rgba(247,233,231,0.12)] flex flex-col justify-between ${
        compact ? "p-5" : "p-7 lg:p-9 min-h-[560px]"
      }`}
    >
      {/* Subtle radial sketchbook glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-20 blur-3xl"
        style={{ background: "radial-gradient(circle, var(--lime), transparent 70%)" }}
      />

      {/* Top Status & Copy */}
      <div className="relative z-10 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-medium tracking-[0.06em] uppercase bg-[rgba(247,233,231,0.08)] border border-[rgba(247,233,231,0.14)] text-[var(--plum-ink)]">
            <span className="w-2 h-2 rounded-full bg-[var(--lime)] animate-pulse" />
            RescuePulse · Raipur
          </span>
          {!compact && (
            <span className="text-[11px] text-[rgba(247,233,231,0.6)]">
              Click a friend · Move cursor
            </span>
          )}
        </div>

        <div>
          <h2
            className={`font-medium tracking-tight text-[var(--plum-ink)] ${
              compact ? "text-xl" : "text-2xl sm:text-[28px] leading-[1.15]"
            }`}
          >
            {headline}
          </h2>
          {!compact && (
            <p className="mt-2 text-sm text-[rgba(247,233,231,0.72)] leading-relaxed max-w-md">
              {subcopy}
            </p>
          )}
        </div>
      </div>

      {/* Interactive Sketchbook Crew Stage */}
      <div className={`relative z-10 select-none ${compact ? "mt-3 -mb-2" : "my-4"}`}>
        {/* Floating Interactive Doodles */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {DOODLES.slice(0, compact ? 3 : 6).map((d) => (
            <motion.button
              key={d.id}
              type="button"
              aria-label={`Pop ${d.kind} doodle`}
              onClick={() => handlePopDoodle(d.id)}
              animate={
                popped[d.id]
                  ? { scale: [1, 1.7, 0], opacity: [1, 1, 0], y: -16 }
                  : { y: [0, -7, 0], rotate: [-6, 6, -6], scale: 1, opacity: 0.85 }
              }
              transition={
                popped[d.id]
                  ? { duration: 0.3 }
                  : {
                      duration: 3.4 + d.delay,
                      repeat: Infinity,
                      ease: "easeInOut",
                      delay: d.delay,
                    }
              }
              className="pointer-events-auto absolute cursor-pointer focus:outline-none"
              style={{ left: `${d.x}%`, top: `${d.y}%` }}
            >
              <svg viewBox="-16 -16 32 32" width={d.size} height={d.size}>
                <MiniDoodle kind={d.kind} />
              </svg>
            </motion.button>
          ))}
        </div>

        {/* Speech Bubble */}
        <AnimatePresence>
          {activeBubble && (
            <motion.div
              key={activeBubble.text}
              initial={{ opacity: 0, y: 8, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 360, damping: 24 }}
              className="absolute -top-2 z-20 -translate-x-1/2 px-3.5 py-2 rounded-2xl bg-[var(--lime)] text-[var(--ink)] text-xs font-medium shadow-lg whitespace-nowrap pointer-events-none"
              style={{ left: `${activeBubble.xPct}%` }}
            >
              {activeBubble.text}
              <span
                aria-hidden="true"
                className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-3 h-3 rotate-45 bg-[var(--lime)]"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Hand-drawn SVG Crew */}
        <svg
          ref={svgRef}
          viewBox="0 85 480 175"
          className={`w-full overflow-visible ${compact ? "max-h-[155px]" : "max-h-[240px]"}`}
          role="img"
          aria-label="Interactive RescuePulse illustrated crew: Bruno the dog, Juno, and Patch the cat"
        >
          <defs>
            <pattern
              id="auth-hatch"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(35)"
            >
              <line x1="0" y1="0" x2="0" y2="6" stroke="#f7e9e7" strokeOpacity="0.16" strokeWidth="1.4" />
            </pattern>
          </defs>

          {/* Hand-drawn ground line & tufts */}
          <path
            d="M20 236 Q120 232 240 236 T460 236"
            fill="none"
            stroke="#f7e9e7"
            strokeOpacity="0.55"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M55 236 l3 -8 M59 236 l1 -11 M63 236 l-2 -7 M298 236 l2 -9 M302 236 l0 -12 M415 236 l3 -8 M419 236 l-1 -10"
            fill="none"
            stroke="#f7e9e7"
            strokeOpacity="0.45"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="88" cy="244" r="2.2" fill="#f7e9e7" fillOpacity="0.35" />
          <circle cx="195" cy="246" r="2.6" fill="#f7e9e7" fillOpacity="0.3" />
          <circle cx="332" cy="244" r="2" fill="#f7e9e7" fillOpacity="0.35" />

          {/* 1. BRUNO THE PUPPY */}
          <g transform="translate(115 230) scale(1.08)">
            <motion.g
              className="cursor-pointer"
              style={{ pointerEvents: "all" }}
              onClick={() => handleCharacterClick(CREW_INFO[0])}
              animate={
                hoppingId === "dog" || hoppingId === "all"
                  ? { y: [0, -18, 0] }
                  : { y: 0 }
              }
              transition={{ type: "spring", stiffness: 420, damping: 16 }}
              whileHover={{ scale: 1.04 }}
            >
            <g
              fill="#2a181c"
              stroke="#f7e9e7"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <ellipse cx="2" cy="2" rx="38" ry="4.5" fill="#f7e9e7" fillOpacity="0.12" stroke="none" />
              {/* Wagging tail */}
              <motion.g
                animate={{ rotate: [-6, 10, -6] }}
                transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
                style={{ originX: "20px", originY: "-16px" }}
              >
                <path d="M22 -14 C38 -20 46 -36 42 -52 C38 -56 32 -51 34 -44 C31 -46 28 -42 30 -37 C32 -28 28 -20 18 -18 Z" />
                <path d="M46 -44 C49 -38 49 -31 46 -26" fill="none" strokeWidth="1.4" />
              </motion.g>
              {/* Hind legs */}
              <path d="M-20 -40 C-33 -34 -37 -16 -30 -1 C-24 2 -16 2 -12 0 Z" />
              <path d="M20 -40 C33 -34 37 -16 30 -1 C24 2 16 2 12 0 Z" />
              {/* Torso */}
              <path d="M-20 -2 C-24 -22 -22 -44 -14 -54 L14 -54 C22 -44 24 -22 20 -2 C8 2 -8 2 -20 -2 Z" />
              <path d="M12 -48 C20 -36 22 -16 18 0 C14 1 11 1 9 1 C13 -16 13 -34 8 -48 Z" fill="url(#auth-hatch)" stroke="none" />
              <path d="M-9 -34 L-10 -2 M9 -34 L10 -2" fill="none" />
              <path d="M-21 1 C-22 -6 -6 -6 -5 1 Z M5 1 C6 -6 22 -6 21 1 Z" />
              {/* Lime collar & tag */}
              <path d="M-17 -56 C-6 -49 6 -49 17 -56 L16 -46 C6 -40 -6 -40 -16 -46 Z" fill="#e3f04a" />
              <circle cx="0" cy="-39" r="6" fill="#e3f04a" />
              {/* Tilted Puppy Head */}
              <g transform="rotate(-4 0 -76)">
                <path d="M-23 -88 C-34 -96 -43 -84 -42 -66 C-41 -56 -32 -54 -25 -62 Z" />
                <path d="M22 -90 C32 -102 45 -90 44 -70 C43 -58 34 -56 26 -64 Z" />
                <path d="M-26 -72 C-28 -91 -19 -103 -8 -106 L-4 -113 L1 -107 L7 -114 L10 -106 C20 -102 28 -90 26 -72 C24 -56 13 -50 0 -50 C-13 -50 -24 -56 -26 -72 Z" />
                <ellipse cx="0" cy="-67" rx="6.5" ry="4.5" fill="#f7e9e7" stroke="none" />
                <path d="M0 -62.5 L0 -59 M-11 -63 C-7 -56 -1 -57 0 -60 C1 -57 7 -56 11 -63" fill="none" />
                <path d="M-5 -58 C-5 -49 5 -49 5 -58 Z" fill="#ff5c7a" />
                <path d="M-16 -91 C-12 -94 -8 -94 -5 -92 M5 -93 C9 -95 13 -95 16 -92" fill="none" strokeWidth="1.6" />
              </g>
              {/* Eyes */}
              {CREW_INFO[0].eyes.map((eye, idx) => (
                <g key={idx}>
                  {privacyMode === "hiding" || blinking ? (
                    <path
                      d={`M${eye.cx - 6} ${eye.cy} Q${eye.cx} ${eye.cy + 4} ${eye.cx + 6} ${eye.cy}`}
                      fill="none"
                      stroke="#f7e9e7"
                      strokeWidth="2.4"
                    />
                  ) : (
                    <>
                      <circle cx={eye.cx} cy={eye.cy} r={eye.r} fill="#2a181c" stroke="#f7e9e7" />
                      <circle
                        ref={(el) => {
                          pupilRefs.current[`dog-${idx}`] = el
                        }}
                        cx={eye.cx}
                        cy={eye.cy}
                        r={3.2}
                        fill="#f7e9e7"
                        stroke="none"
                      />
                    </>
                  )}
                </g>
              ))}
            </g>
            </motion.g>
          </g>

          {/* 2. JUNO THE KID */}
          <g transform="translate(240 215) scale(1.15)">
            <motion.g
              className="cursor-pointer"
              style={{ pointerEvents: "all" }}
              onClick={() => handleCharacterClick(CREW_INFO[1])}
              animate={
                hoppingId === "kid" || hoppingId === "all"
                  ? { y: [0, -18, 0] }
                  : { y: 0 }
              }
              transition={{ type: "spring", stiffness: 420, damping: 16 }}
              whileHover={{ scale: 1.04 }}
            >
            <g
              fill="#2a181c"
              stroke="#f7e9e7"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M-15 -6 L-3 -6 C-3 8 -5 16 -6 22 L-15 22 C-15 14 -16 6 -15 -6 Z" />
              <path d="M3 -6 L15 -6 C17 6 19 14 20 22 L11 22 C10 14 6 6 3 -6 Z" />
              <path d="M-20 -4 C-22 -20 -18 -38 -10 -44 L10 -44 C18 -38 22 -20 20 -4 Z" />
              <path d="M-19.5 -14 L19.5 -14 M-18.5 -26 L18.5 -26 M-14 -36 L14 -36" fill="none" strokeWidth="2.6" />
              <path d="M-18 -36 C-28 -28 -30 -14 -26 -5" fill="none" />
              <circle cx="-26" cy="-3" r="4" />
              <path d="M18 -36 C27 -30 30 -18 28 -7" fill="none" />
              <circle cx="28" cy="-4" r="4" />
              <circle cx="-17" cy="-58" r="4" />
              <circle cx="17" cy="-58" r="4" />
              <circle cx="0" cy="-60" r="17" />
              <path d="M-5 -50 C-2 -47 2 -47 5 -50" fill="none" />
              <path d="M-15 -70 C-14 -87 14 -87 15 -70 Z" />
              <path d="M-27 -68 C-16 -75 16 -75 27 -68 C18 -63 -18 -63 -27 -68 Z" />
              {/* Eyes */}
              {CREW_INFO[1].eyes.map((eye, idx) => (
                <g key={idx}>
                  {privacyMode === "hiding" || blinking ? (
                    <path
                      d={`M${eye.cx - 3.5} ${eye.cy} Q${eye.cx} ${eye.cy + 3} ${eye.cx + 3.5} ${eye.cy}`}
                      fill="none"
                      stroke="#f7e9e7"
                      strokeWidth="2"
                    />
                  ) : (
                    <circle
                      ref={(el) => {
                        pupilRefs.current[`kid-${idx}`] = el
                      }}
                      cx={eye.cx}
                      cy={eye.cy}
                      r={2.6}
                      fill="#f7e9e7"
                      stroke="none"
                    />
                  )}
                </g>
              ))}
            </g>
            </motion.g>
          </g>

          {/* 3. PATCH THE CAT */}
          <g transform="translate(365 230) scale(1.02)">
            <motion.g
              className="cursor-pointer"
              style={{ pointerEvents: "all" }}
              onClick={() => handleCharacterClick(CREW_INFO[2])}
              animate={
                hoppingId === "cat" || hoppingId === "all"
                  ? { y: [0, -18, 0] }
                  : { y: 0 }
              }
              transition={{ type: "spring", stiffness: 420, damping: 16 }}
              whileHover={{ scale: 1.04 }}
            >
            <g
              fill="#2a181c"
              stroke="#f7e9e7"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <ellipse cx="4" cy="2" rx="32" ry="4" fill="#f7e9e7" fillOpacity="0.12" stroke="none" />
              <motion.path
                animate={{ rotate: [-4, 6, -4] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                style={{ originX: "18px", originY: "-10px" }}
                d="M18 -4 C42 -4 52 -24 46 -44 C44 -51 36 -53 34 -46 C40 -30 34 -16 16 -14 Z"
              />
              <path d="M-22 0 C-28 -18 -24 -42 -14 -52 L14 -52 C24 -42 28 -18 22 0 C10 3 -10 3 -22 0 Z" />
              <path d="M-8 -30 L-9 -1 M8 -30 L9 -1" fill="none" />
              <path d="M-16 1 C-16 -5 -3 -5 -3 1 Z M3 1 C3 -5 16 -5 16 1 Z" />
              <path d="M-18 -55 C-6 -49 6 -49 18 -55 L17 -46 C6 -40 -6 -40 -17 -46 Z" fill="#e3f04a" />
              <path d="M-22 -86 L-25 -107 L-7 -96 Z M8 -96 L23 -108 L22 -86 Z" />
              <path d="M-26 -70 C-28 -88 -16 -98 0 -98 C16 -98 28 -88 26 -70 C24 -56 12 -50 0 -50 C-12 -50 -24 -56 -26 -70 Z" />
              {/* Eyepatch */}
              <path d="M-26 -80 C-14 -83 4 -87 25 -93" fill="none" />
              <ellipse cx="-10" cy="-76" rx="7.5" ry="6.5" fill="#f7e9e7" stroke="none" />
              <path d="M-2.5 -68 L2.5 -68 L0 -64.5 Z" fill="#f7e9e7" stroke="none" />
              <path d="M0 -64.5 C-1 -60.5 -5 -60.5 -6 -62.5 M0 -64.5 C1 -60.5 5 -60.5 6 -62.5" fill="none" />
              <path d="M-15 -66 L-29 -68 M-15 -63 L-28 -59 M15 -66 L29 -68 M15 -63 L28 -59" fill="none" strokeWidth="1.4" />
              {/* Right Eye */}
              {privacyMode === "hiding" || blinking ? (
                <path
                  d="M4 -76 Q10 -72 16 -76"
                  fill="none"
                  stroke="#f7e9e7"
                  strokeWidth="2.4"
                />
              ) : (
                <>
                  <circle cx={10} cy={-76} r={6} fill="#2a181c" stroke="#f7e9e7" />
                  <circle
                    ref={(el) => {
                      pupilRefs.current["cat-0"] = el
                    }}
                    cx={10}
                    cy={-76}
                    r={2.8}
                    fill="#f7e9e7"
                    stroke="none"
                  />
                </>
              )}
            </g>
            </motion.g>
          </g>
        </svg>
      </div>

      {/* Bottom Trust Pills (Desktop only) */}
      {!compact && (
        <div className="relative z-10 pt-4 border-t border-[rgba(247,233,231,0.12)] flex flex-wrap items-center justify-between gap-3 text-xs text-[rgba(247,233,231,0.72)]">
          <span>Every rupee audited on our medical ledger</span>
          <div className="flex flex-wrap gap-2">
            <span className="px-2.5 py-1 rounded-full bg-[rgba(247,233,231,0.08)] text-[var(--plum-ink)]">
              24/7 GPS SOS
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[rgba(247,233,231,0.08)] text-[var(--plum-ink)]">
              100% Verified Bills
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
