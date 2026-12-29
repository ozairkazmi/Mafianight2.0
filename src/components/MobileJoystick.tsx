import { useCallback, useEffect, useRef, useState } from 'react';

interface MobileJoystickProps {
  onMove: (x: number, y: number) => void;
  size?: number;
}

export function MobileJoystick({ onMove, size = 120 }: MobileJoystickProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const [engaged, setEngaged] = useState(false);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });

  const knobSize = Math.round(size * 0.42);
  const maxTravel = (size - knobSize) * 0.5;

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    setEngaged(false);
    setKnobOffset({ x: 0, y: 0 });
    onMoveRef.current(0, 0);
  }, []);

  const updateStick = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxTravel);
      const angle = Math.atan2(dy, dx);
      const ox = Math.cos(angle) * clamped;
      const oy = Math.sin(angle) * clamped;
      setKnobOffset({ x: ox, y: oy });

      const deadzone = 0.08;
      const normMag = clamped / Math.max(1, maxTravel);
      if (normMag < deadzone) {
        onMoveRef.current(0, 0);
      } else {
        onMoveRef.current(ox / Math.max(1, maxTravel), oy / Math.max(1, maxTravel));
      }
    },
    [maxTravel]
  );

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      if (pointerIdRef.current === null || e.pointerId !== pointerIdRef.current) return;
      updateStick(e.clientX, e.clientY);
    };
    const onWinUp = (e: PointerEvent) => {
      if (pointerIdRef.current !== null && e.pointerId === pointerIdRef.current) {
        resetStick();
      }
    };
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    window.addEventListener('blur', resetStick);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
      window.removeEventListener('blur', resetStick);
    };
  }, [resetStick, updateStick]);

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Movement joystick"
      onPointerDown={(e) => {
        if (pointerIdRef.current !== null) return;
        e.stopPropagation();
        pointerIdRef.current = e.pointerId;
        setEngaged(true);
        try {
          baseRef.current?.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore
        }
        updateStick(e.clientX, e.clientY);
      }}
      className={`relative rounded-full flex items-center justify-center select-none touch-none transition-colors ${
        engaged
          ? 'bg-[#121a28]/90 border-2 border-[#f0be62] shadow-[0_0_24px_rgba(240,190,98,0.28)]'
          : 'bg-[#0e1522]/80 border-2 border-[#e0be76]/55 shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
      }`}
      style={{ width: size, height: size }}
    >
      <div
        className="absolute rounded-full border border-white/15 pointer-events-none"
        style={{ width: size * 0.66, height: size * 0.66 }}
      />
      <span className="absolute top-2 text-[10px] font-bold text-[#e0be76]/75 pointer-events-none leading-none">
        ▲
      </span>
      <span className="absolute bottom-2 text-[10px] font-bold text-[#e0be76]/75 pointer-events-none leading-none">
        ▼
      </span>
      <span className="absolute left-2 text-[10px] font-bold text-[#e0be76]/75 pointer-events-none leading-none">
        ◄
      </span>
      <span className="absolute right-2 text-[10px] font-bold text-[#e0be76]/75 pointer-events-none leading-none">
        ►
      </span>
      <div
        className={`rounded-full pointer-events-none flex items-center justify-center border-2 ${
          engaged
            ? 'bg-gradient-to-br from-[#f6d17c] to-[#c9963a] border-[#fff4d4]'
            : 'bg-gradient-to-br from-[#d9b263]/95 to-[#9c7230]/95 border-[#f6dfb0]/80'
        }`}
        style={{
          width: knobSize,
          height: knobSize,
          transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          transition: engaged ? 'none' : 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <div className="w-3 h-3 rounded-full bg-[#1a2232]/35 border border-white/40" />
      </div>
    </div>
  );
}
