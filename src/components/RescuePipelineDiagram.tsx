import * as React from "react"
import { animate, stagger } from "animejs"

interface RescuePipelineDiagramProps {
  activeStep: number
  onSelectStep: (idx: number) => void
}

const STAGES = [
  { id: "01", title: "SOS Logged", sub: "GPS + photos" },
  { id: "02", title: "Field Triage", sub: "First aid + van" },
  { id: "03", title: "Vet & Rehab", sub: "Audited bills" },
  { id: "04", title: "Safe Outcome", sub: "Adopt or release" },
]

export function RescuePipelineDiagram({
  activeStep,
  onSelectStep,
}: RescuePipelineDiagramProps) {
  const svgRef = React.useRef<SVGSVGElement>(null)

  React.useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    const lines = svg.querySelectorAll(".rp-pipe-line")
    const nodes = svg.querySelectorAll(".rp-pipe-node")

    animate(lines, {
      strokeDashoffset: [24, 0],
      opacity: [0.2, 1],
      duration: 600,
      delay: stagger(110),
      ease: "outQuad",
    })

    animate(nodes, {
      opacity: [0.5, 1],
      translateY: [6, 0],
      duration: 480,
      delay: stagger(80),
      ease: "outCubic",
    })
  }, [])

  return (
    <div className="w-full overflow-x-auto">
      <svg
        ref={svgRef}
        viewBox="0 0 680 96"
        className="w-full min-w-[480px] h-auto"
        role="img"
        aria-label="Four-stage street animal rescue pipeline diagram"
      >
        <defs>
          <marker
            id="rp-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(34,23,26,0.28)" />
          </marker>
        </defs>

        {/* Connectors */}
        {[0, 1, 2].map((i) => {
          const x1 = 152 + i * 172
          const x2 = 172 + i * 172
          return (
            <line
              key={i}
              className="rp-pipe-line"
              x1={x1}
              y1={48}
              x2={x2}
              y2={48}
              stroke="rgba(34,23,26,0.24)"
              strokeWidth="1.5"
              strokeDasharray="24"
              markerEnd="url(#rp-arrow)"
            />
          )
        })}

        {/* 4 Stage Nodes */}
        {STAGES.map((stage, idx) => {
          const x = 6 + idx * 172
          const isActive = activeStep === idx
          return (
            <g
              key={stage.id}
              className="rp-pipe-node"
              onClick={() => onSelectStep(idx)}
              style={{ cursor: "pointer" }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  onSelectStep(idx)
                }
              }}
              aria-label={`Stage ${stage.id}: ${stage.title}`}
            >
              <rect
                x={x}
                y={12}
                width={144}
                height={72}
                rx={12}
                fill={isActive ? "var(--ink)" : "var(--paper)"}
                stroke={isActive ? "var(--ink)" : "rgba(34,23,26,0.12)"}
                strokeWidth="1.25"
                style={{ transition: "fill 0.2s ease, stroke 0.2s ease" }}
              />
              <text
                x={x + 14}
                y={33}
                fontSize="10"
                fontWeight="600"
                fill={isActive ? "var(--lime)" : "var(--berry)"}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {stage.id}
              </text>
              <text
                x={x + 14}
                y={52}
                fontSize="13"
                fontWeight="500"
                fill={isActive ? "#fffcfb" : "var(--ink)"}
              >
                {stage.title}
              </text>
              <text
                x={x + 14}
                y={69}
                fontSize="11"
                fill={isActive ? "rgba(255,252,251,0.72)" : "var(--ink-2)"}
              >
                {stage.sub}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
