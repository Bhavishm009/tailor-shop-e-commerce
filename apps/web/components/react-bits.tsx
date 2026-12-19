"use client"

import type React from "react"
import { useRef, useState } from "react"
import { cn } from "@/lib/utils"

type SpotlightCardProps = React.HTMLAttributes<HTMLDivElement> & {
  spotlightColor?: string
}

export function SpotlightCard({
  children,
  className,
  spotlightColor = "color-mix(in oklab, var(--accent) 18%, transparent)",
  onMouseMove,
  onMouseLeave,
  ...props
}: SpotlightCardProps) {
  const divRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [opacity, setOpacity] = useState(0)

  return (
    <div
      ref={divRef}
      onMouseMove={(e) => {
        if (divRef.current) {
          const rect = divRef.current.getBoundingClientRect()
          setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top })
          setOpacity(1)
        }
        onMouseMove?.(e)
      }}
      onMouseLeave={(e) => {
        setOpacity(0)
        onMouseLeave?.(e)
      }}
      className={cn(
        "relative overflow-hidden rounded-xl border border-border/80 bg-card text-card-foreground transition-shadow duration-200 hover:shadow-md",
        className,
      )}
      {...props}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px transition-opacity duration-300"
        style={{
          opacity,
          background: `radial-gradient(380px circle at ${pos.x}px ${pos.y}px, ${spotlightColor}, transparent 75%)`,
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  )
}

export function BlurText({
  text,
  className,
  delayStepMs = 45,
}: {
  text: string
  className?: string
  delayStepMs?: number
}) {
  const words = text.split(" ")
  return (
    <span className={cn("inline-flex flex-wrap justify-center gap-x-[0.28em]", className)}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          className="inline-block animate-[rb-blur-in_0.55s_cubic-bezier(0.22,1,0.36,1)_both]"
          style={{ animationDelay: `${idx * delayStepMs}ms` }}
        >
          {word}
        </span>
      ))}
    </span>
  )
}

export function ShinyText({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-block bg-[linear-gradient(120deg,currentColor_35%,var(--accent)_50%,currentColor_65%)] bg-[length:220%_100%] bg-clip-text text-transparent animate-[rb-shine_4.5s_linear_infinite]",
        className,
      )}
    >
      {text}
    </span>
  )
}

export function AnimatedContent({
  children,
  className,
  delayMs = 0,
}: {
  children: React.ReactNode
  className?: string
  delayMs?: number
}) {
  return (
    <div
      className={cn("animate-[rb-fade-up_0.5s_cubic-bezier(0.22,1,0.36,1)_both]", className)}
      style={delayMs ? { animationDelay: `${delayMs}ms` } : undefined}
    >
      {children}
    </div>
  )
}
