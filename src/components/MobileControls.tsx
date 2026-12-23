import { useRef, useState } from 'react';

interface MobileControlsProps {
  onMove: (x: number, y: number) => void;
}

const MAX_RADIUS = 34;

export function MobileControls({ onMove }: MobileControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_RADIUS, dist);
    const ang = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(ang) * clamped : 0;
    const ky = dist > 0 ? Math.sin(ang) * clamped : 0;
    setKnob({ x: kx, y: ky, active: true });
    onMove(kx / MAX_RADIUS, ky / MAX_RADIUS);
  };

  const reset = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onMove(0, 0);
  };

  return (
    <div
      className="pointer-events-auto fixed bottom-3 left-3 z-20 flex items-center justify-center sm:bottom-5 sm:left-5 md:hidden"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
      }}
    >
      <div
        ref={baseRef}
        role="application"
        aria-label="Cần điều khiển di chuyển"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          pointerIdRef.current = e.pointerId;
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          reset();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          reset();
        }}
        className="relative flex h-[96px] w-[96px] touch-none items-center justify-center rounded-full border-2 border-slate-300/35 bg-[#0c1524]/72 shadow-lg sm:h-[112px] sm:w-[112px]"
      >
        {/* Crosshair ticks */}
        <div className="pointer-events-none absolute top-2 h-2 w-0.5 bg-slate-300/40" />
        <div className="pointer-events-none absolute bottom-2 h-2 w-0.5 bg-slate-300/40" />
        <div className="pointer-events-none absolute left-2 h-0.5 w-2 bg-slate-300/40" />
        <div className="pointer-events-none absolute right-2 h-0.5 w-2 bg-slate-300/40" />

        {/* Thumb knob */}
        <div
          className={`pointer-events-none h-10 w-10 rounded-full border-2 transition-colors sm:h-12 sm:w-12 ${
            knob.active
              ? 'border-sky-200 bg-sky-400/80 shadow-[0_0_16px_rgba(56,189,248,0.45)]'
              : 'border-slate-200/60 bg-slate-300/35'
          }`}
          style={{
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
        />
      </div>
    </div>
  );
}
