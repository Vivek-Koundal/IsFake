import { useEffect, useState } from "react";

const chevron = Array.from({ length: 9 }, (_, index) => {
  const row = Math.floor(index / 3);
  const column = index % 3;
  return (column + Math.abs(row - 1)) * 90;
});

const ORBIT_ORDER = [0, 1, 2, 5, 8, 7, 6, 3];
const orbit = Array.from({ length: 9 }, (_, index) => {
  const position = ORBIT_ORDER.indexOf(index);
  return position === -1 ? null : position * 110;
});

const PATTERNS = {
  Drive: { delays: chevron, duration: 650, round: false },
  Dots: { delays: chevron, duration: 650, round: true },
  Orbit: { delays: orbit, duration: 950, round: false },
};

function formatElapsed(milliseconds) {
  const totalSeconds = milliseconds / 1000;
  if (totalSeconds < 60) return `${totalSeconds.toFixed(1)}s`;
  return `${Math.floor(totalSeconds / 60)}m ${(totalSeconds % 60).toFixed(1)}s`;
}

function useElapsed() {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const startedAt = performance.now();
    const timer = setInterval(() => {
      setElapsed(performance.now() - startedAt);
    }, 100);
    return () => clearInterval(timer);
  }, []);

  return formatElapsed(elapsed);
}

export default function LoadingState({ label = "Churning", variant = "Drive" }) {
  const elapsed = useElapsed();
  const { delays, duration, round } = PATTERNS[variant] || PATTERNS.Drive;

  return (
    <span className="loading-state" aria-live="off">
      <span className="loading-state__grid" aria-hidden="true">
        {delays.map((delay, index) => (
          <span
            key={index}
            className={`loading-state__pixel${round ? " loading-state__pixel--round" : ""}`}
            style={{
              opacity: delay === null ? 0.07 : 0.15,
              animation: delay === null
                ? "none"
                : `pixel-on ${duration}ms ease-in-out ${delay}ms infinite`,
            }}
          />
        ))}
      </span>
      <span className="loading-state__label">{label}</span>
      <span className="loading-state__elapsed">{elapsed}</span>
    </span>
  );
}
