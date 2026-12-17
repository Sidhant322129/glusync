import { useEffect } from 'react';
import { animate, createScope, stagger } from 'animejs';

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Runs a scoped staggered entrance animation for matching elements under rootRef.
 * Respects prefers-reduced-motion and cleans up cleanly on unmount / Strict Mode.
 */
export function useStaggerEntrance(rootRef, selector, deps = []) {
  useEffect(() => {
    if (!rootRef.current || prefersReducedMotion()) {
      return undefined;
    }

    const scope = createScope({ root: rootRef.current }).add(() => {
      animate(selector, {
        opacity: [0, 1],
        translateY: [14, 0],
        delay: stagger(55),
        duration: 320,
        ease: 'outQuad',
      });
    });

    return () => {
      scope.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Animates a progress bar's width smoothly using Anime.js.
 */
export function useProgressBarAnimation(barRef, percentage) {
  useEffect(() => {
    if (!barRef.current) return undefined;

    const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
    if (prefersReducedMotion()) {
      barRef.current.style.width = `${clamped}%`;
      return undefined;
    }

    const anim = animate(barRef.current, {
      width: `${clamped}%`,
      duration: 420,
      ease: 'outQuad',
    });

    return () => {
      anim.pause();
    };
  }, [barRef, percentage]);
}
