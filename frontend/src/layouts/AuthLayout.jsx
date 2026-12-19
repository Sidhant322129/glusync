import { motion as Motion } from 'motion/react';
import { BrandLogo } from '../components/common/BrandLogo.jsx';
import { ThemeSelector } from '../components/common/ThemeSelector.jsx';
import { StaggerContainer, StaggerItem } from '../components/motion/MotionPrimitives.jsx';
import { MOTION_TOKENS } from '../components/motion/motionTokens.js';
import { APP_DISCLAIMER } from '../utils/constants.js';

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="glu-page-bg min-h-screen lg:grid lg:grid-cols-2">
      <aside className="glu-auth-brand-panel hidden flex-col justify-between p-12 lg:flex">
        <StaggerContainer className="flex h-full flex-col justify-between">
          <StaggerItem>
            <BrandLogo inverted />
          </StaggerItem>

          <StaggerItem className="max-w-md space-y-6">
            <div className="space-y-4">
              <h2 className="text-3xl font-bold tracking-tight text-white">
                Track daily glucose readings with clarity.
              </h2>
              <p className="text-base leading-relaxed text-teal-50">
                Record morning, breakfast, lunch, and dinner readings in mg/dl and review
                daily, month-to-date, and previous-month summaries in one organized workspace.
              </p>
            </div>

            {/* Restrained decorative pulse illustration — purely visual, non-diagnostic */}
            <div
              aria-hidden="true"
              className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-[2px]"
            >
              <svg
                viewBox="0 0 320 64"
                className="h-12 w-full text-teal-100"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M0 36 H58 L72 22 L84 48 L98 14 L112 52 L124 36 H184 L196 26 L208 42 L220 18 L234 46 L246 36 H320"
                  stroke="currentColor"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity="0.9"
                />
              </svg>
              <p className="mt-1 text-xs font-medium text-teal-100/85">
                Structured daily slots • Morning, breakfast, lunch &amp; dinner
              </p>
            </div>
          </StaggerItem>

          <StaggerItem>
            <p className="text-xs text-teal-100/90">{APP_DISCLAIMER}</p>
          </StaggerItem>
        </StaggerContainer>
      </aside>

      <main className="flex min-h-screen flex-col justify-between px-4 py-6 sm:px-8 lg:px-12">
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <BrandLogo compact />
          </div>
          <div className="ml-auto">
            <ThemeSelector />
          </div>
        </div>

        <div className="mx-auto my-6 w-full max-w-md">
          <Motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: MOTION_TOKENS.pageDuration, ease: MOTION_TOKENS.ease }}
            className="glu-card p-6 sm:p-8"
          >
            <div className="mb-6">
              <h1 className="glu-h1 glu-text-primary">{title}</h1>
              {subtitle && <p className="glu-text-muted mt-1.5 text-sm">{subtitle}</p>}
            </div>
            {children}
          </Motion.div>
        </div>

        <p className="glu-text-muted text-center text-xs lg:hidden">{APP_DISCLAIMER}</p>
        <div className="hidden lg:block" />
      </main>
    </div>
  );
}
