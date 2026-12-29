"use client";

import React, { useRef, useState } from "react";

interface MagneticButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
  children: React.ReactNode;
}

export function MagneticButton({
  strength = 0.28,
  className = "",
  children,
  onMouseMove,
  onMouseLeave,
  disabled,
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [glow, setGlow] = useState({ x: 50, y: 50, active: false });

  function handleMouseMove(e: React.MouseEvent<HTMLButtonElement>) {
    onMouseMove?.(e);
    if (disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    const dx = (relX - rect.width / 2) * strength;
    const dy = (relY - rect.height / 2) * strength;
    setOffset({ x: dx, y: dy });
    setGlow({
      x: (relX / rect.width) * 100,
      y: (relY / rect.height) * 100,
      active: true,
    });
  }

  function handleMouseLeave(e: React.MouseEvent<HTMLButtonElement>) {
    onMouseLeave?.(e);
    setOffset({ x: 0, y: 0 });
    setGlow((g) => ({ ...g, active: false }));
  }

  return (
    <button
      ref={ref}
      disabled={disabled}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`,
        transition: glow.active
          ? "transform 0.12s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease, filter 0.15s ease"
          : "transform 0.45s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease, filter 0.15s ease",
      }}
      className={`relative overflow-hidden ${className}`}
      {...rest}
    >
      {glow.active && !disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            background: `radial-gradient(circle 80px at ${glow.x}% ${glow.y}%, rgba(255,255,255,0.28), transparent 70%)`,
          }}
        />
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-2 w-full">
        {children}
      </span>
    </button>
  );
}
