import { useEffect, useState } from 'react';
import { animate, motion as Motion, useMotionValue, useReducedMotion } from 'motion/react';
import { MOTION_TOKENS } from './motionTokens.js';

export function PageTransition({ children, className = '' }) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <Motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: MOTION_TOKENS.pageDuration, ease: MOTION_TOKENS.ease }}
      className={className}
    >
      {children}
    </Motion.div>
  );
}

export function StaggerContainer({ children, className = '', delayChildren = 0.04 }) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <Motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: MOTION_TOKENS.staggerDelay,
            delayChildren,
          },
        },
      }}
      className={className}
    >
      {children}
    </Motion.div>
  );
}

export function StaggerItem({ children, className = '' }) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <Motion.div
      variants={{
        hidden: { opacity: 0, y: 12 },
        visible: {
          opacity: 1,
          y: 0,
          transition: {
            duration: MOTION_TOKENS.standardDuration,
            ease: MOTION_TOKENS.ease,
          },
        },
      }}
      className={className}
    >
      {children}
    </Motion.div>
  );
}

/**
 * Smoothly animates a numeric metric while preserving exact final values and decimal precision.
 * Renders immediately without animation when prefers-reduced-motion is enabled or in non-numeric states.
 */
export function AnimatedNumber({ value, decimals = 0, suffix = '', emptyFallback = '—' }) {
  const shouldReduceMotion = useReducedMotion();
  const numericValue = value === null || value === undefined ? null : Number(value);
  const isValidNumber = numericValue !== null && !Number.isNaN(numericValue);

  const motionValue = useMotionValue(isValidNumber ? numericValue : 0);
  const [displayValue, setDisplayValue] = useState(() =>
    isValidNumber ? numericValue.toFixed(decimals) : emptyFallback
  );

  useEffect(() => {
    if (!isValidNumber) {
      setDisplayValue(emptyFallback);
      return undefined;
    }

    if (shouldReduceMotion) {
      motionValue.set(numericValue);
      setDisplayValue(numericValue.toFixed(decimals));
      return undefined;
    }

    const controls = animate(motionValue, numericValue, {
      duration: 0.35,
      ease: MOTION_TOKENS.ease,
      onUpdate: (latest) => {
        setDisplayValue(latest.toFixed(decimals));
      },
      onComplete: () => {
        setDisplayValue(numericValue.toFixed(decimals));
      },
    });

    return () => controls.stop();
  }, [numericValue, isValidNumber, decimals, emptyFallback, shouldReduceMotion, motionValue]);

  return (
    <span className="tabular-nums">
      {isValidNumber ? `${displayValue}${suffix}` : emptyFallback}
    </span>
  );
}
