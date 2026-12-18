import * as React from "react"
import { cn } from "@/lib/utils"

interface LiquidGlassShellProps {
  children: React.ReactNode
  className?: string
}

export function LiquidGlassShell({ children, className }: LiquidGlassShellProps) {
  return (
    <div className={cn("min-h-[100dvh] relative bg-[var(--bg)] text-[var(--text)]", className)}>
      <div className="rp-grain" aria-hidden="true" />
      {children}
    </div>
  )
}

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> { }

export function GlassCard({ className, children, ...props }: GlassCardProps) {
  return (
    <div className={cn("rp-card", className)} {...props}>
      {children}
    </div>
  )
}

interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "lime" | "glass"
  size?: "sm" | "md" | "lg"
}

export function GlassButton({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: GlassButtonProps) {
  const sizeStyles = {
    sm: "min-h-[36px] px-4 py-1.5 text-xs",
    md: "min-h-[42px] px-5 py-2 text-sm",
    lg: "min-h-[46px] px-6 py-2.5 text-sm",
  }[size]

  const variantStyles = {
    primary:
      "bg-[var(--text)] text-white font-medium hover:opacity-90",
    lime:
      "bg-[var(--lime)] text-[var(--text)] font-medium hover:bg-[var(--lime-hover)]",
    glass:
      "bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] font-medium hover:border-[var(--border-hi)]",
  }[variant]

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2.5 rounded-full whitespace-nowrap cursor-pointer transition-[opacity,background-color,border-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[var(--text)] focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed",
        sizeStyles,
        variantStyles,
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}
