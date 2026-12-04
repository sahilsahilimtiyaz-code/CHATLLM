import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface AppLaunchSplashProps {
  visible: boolean;
  ready: boolean;
  onComplete: () => void;
}

const MIN_CHOREOGRAPHY_MS = 1480;
const REDUCED_CHOREOGRAPHY_MS = 420;
const SAFETY_TIMEOUT_MS = 2800;

export const AppLaunchSplash: React.FC<AppLaunchSplashProps> = ({
  visible,
  ready,
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [minElapsed, setMinElapsed] = React.useState(false);

  useEffect(() => {
    if (!visible) {
      setMinElapsed(false);
      return;
    }

    const minDuration = prefersReducedMotion ? REDUCED_CHOREOGRAPHY_MS : MIN_CHOREOGRAPHY_MS;
    const minTimer = window.setTimeout(() => setMinElapsed(true), minDuration);
    const safetyTimer = window.setTimeout(() => onComplete(), SAFETY_TIMEOUT_MS);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onComplete();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(safetyTimer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, prefersReducedMotion, onComplete]);

  useEffect(() => {
    if (visible && minElapsed && ready) {
      onComplete();
    }
  }, [visible, minElapsed, ready, onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="pocketllm-launch-splash"
          data-testid="app-launch-splash"
          role="status"
          aria-live="polite"
          aria-label="Launching PocketLLM"
          onClick={onComplete}
          initial={{ opacity: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0, transition: { duration: 0.22, ease: 'easeOut' } }
              : {
                  opacity: 0,
                  scale: 1.035,
                  filter: 'blur(8px)',
                  transition: { duration: 0.44, ease: [0.16, 1, 0.3, 1] },
                }
          }
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          {/* Ambient radial studio lightfield (respects active theme accent) */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.72 }}
            animate={
              prefersReducedMotion
                ? { opacity: 0.65, scale: 1 }
                : { opacity: [0, 0.9, 0.75], scale: [0.72, 1.06, 1] }
            }
            transition={{ duration: 1.35, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute w-[min(92vw,540px)] h-[min(92vw,540px)] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(var(--accent-rgb), 0.16) 0%, rgba(var(--accent-rgb), 0.05) 38%, transparent 72%)',
              filter: 'blur(24px)',
            }}
          />

          {/* Center Spatial Focal Stage */}
          <div className="relative flex flex-col items-center">
            {/* Precision Orbital Ring + Icon Container */}
            <div className="relative flex items-center justify-center w-40 h-40 sm:w-44 sm:h-44">
              {/* Architectural concentric hairline & animated light-arc */}
              <svg
                viewBox="0 0 180 180"
                className="pointer-events-none absolute inset-0 w-full h-full"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="launchArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.95" />
                    <stop offset="55%" stopColor="var(--accent)" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Outer static whisper-thin ring */}
                <motion.circle
                  cx="90"
                  cy="90"
                  r="82"
                  stroke="var(--border-default)"
                  strokeWidth="1"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 0.65, scale: 1 }}
                  transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                />

                {/* Inner precision halo ring */}
                <motion.circle
                  cx="90"
                  cy="90"
                  r="66"
                  stroke="var(--border-subtle)"
                  strokeWidth="1"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 0.85, scale: 1 }}
                  transition={{ duration: 0.65, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                />

                {/* Animated precision light-arc sweeping clockwise */}
                {!prefersReducedMotion && (
                  <motion.circle
                    cx="90"
                    cy="90"
                    r="66"
                    stroke="url(#launchArcGrad)"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    initial={{ pathLength: 0.02, rotate: -110, opacity: 0 }}
                    animate={{
                      pathLength: [0.02, 0.42, 0.88],
                      rotate: [-110, 65, 250],
                      opacity: [0, 1, 0.4],
                    }}
                    transition={{ duration: 1.38, ease: [0.22, 1, 0.36, 1] }}
                    style={{ transformOrigin: '90px 90px' }}
                  />
                )}
              </svg>

              {/* Apple-grade Continuous-Curvature Squircle Logo Tile */}
              <motion.div
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.82, y: 8, filter: 'blur(8px)' }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }
                }
                transition={{ duration: 0.68, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-24 h-24 sm:w-[104px] sm:h-[104px] rounded-[26px] sm:rounded-[28px] overflow-hidden border border-[var(--border-strong)]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  boxShadow:
                    '0 24px 60px -16px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--specular-edge) inset, 0 0 36px -10px rgba(var(--accent-rgb), 0.32)',
                }}
              >
                <img
                  src="/assets/aistudio/1796384405765_4ee70815.png"
                  alt="PocketLLM icon"
                  className="w-full h-full object-cover scale-[1.07]"
                />

                {/* Single machined-glass specular light sweep across the icon */}
                {!prefersReducedMotion && (
                  <motion.div
                    aria-hidden="true"
                    initial={{ x: '-140%', opacity: 0 }}
                    animate={{ x: '175%', opacity: [0, 0.65, 0] }}
                    transition={{ duration: 0.82, delay: 0.34, ease: [0.22, 1, 0.36, 1] }}
                    className="pointer-events-none absolute inset-y-0 -left-1/2 w-2/3 -skew-x-[24deg]"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.42) 50%, transparent 100%)',
                    }}
                  />
                )}
              </motion.div>
            </div>

            {/* Editorial Wordmark Reveal */}
            <div className="mt-5 overflow-hidden text-center">
              <motion.h1
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 20, letterSpacing: '0.06em' }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 1, y: 0, letterSpacing: '-0.025em' }
                }
                transition={{ duration: 0.62, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="font-display text-2xl sm:text-[28px] font-semibold leading-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                PocketLLM
              </motion.h1>
            </div>

            <div className="mt-1.5 overflow-hidden text-center">
              <motion.p
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.56, delay: 0.38, ease: [0.16, 1, 0.3, 1] }}
                className="text-xs sm:text-[13px] font-medium tracking-wide"
                style={{ color: 'var(--text-muted)' }}
              >
                Offline Local Intelligence
              </motion.p>
            </div>

            {/* Whisper-thin Apple/SaaS Linear Progress Hairline */}
            <motion.div
              initial={{ opacity: 0, scaleX: 0.85 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={{ duration: 0.45, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="mt-7 w-36 sm:w-44 h-[2.5px] rounded-full overflow-hidden"
              style={{ backgroundColor: 'var(--border-default)' }}
              aria-hidden="true"
            >
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: prefersReducedMotion ? 0.32 : 1.02,
                  delay: prefersReducedMotion ? 0.05 : 0.36,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="h-full w-full rounded-full origin-left"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(var(--accent-rgb), 0.55) 0%, var(--accent) 100%)',
                }}
              />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
