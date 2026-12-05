'use client'

import { useEffect, useState } from 'react'
import Navigation from '@/components/Navigation'
import Footer from '@/components/Footer'
import CookieConsent from '@/components/CookieConsent'
import CombinedCtaSection from '@/components/CombinedCtaSection'
import ScrollToTop from '@/components/ScrollToTop'
import CoordinationTeamContent from '@/components/CoordinationTeamContent'
import { AccessibilityButton } from '@/components/AccessibilityMenu'
import { CoolAboutRoute } from '@/components/about-cool/AboutCoolPage'
import { useNavMode } from '@/components/nav/useNavMode'
import { HeroSmallButton } from '@/components/HeroSmall'
import AboutFamilyNav from '@/components/AboutFamilyNav'

export default function CoordinationTeamPage() {
  const { mode } = useNavMode()
  const [accessibilityButtonScale, setAccessibilityButtonScale] = useState(1)

  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY
      const fadeStart = 50
      const fadeEnd = 150

      if (scrollPosition <= fadeStart) {
        setAccessibilityButtonScale(1)
      } else if (scrollPosition >= fadeEnd) {
        setAccessibilityButtonScale(0)
      } else {
        const progress = (scrollPosition - fadeStart) / (fadeEnd - fadeStart)
        setAccessibilityButtonScale(1 - progress)
      }
    }

    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // Cool: η όψη «Ομάδα Συντονισμού» του ενιαίου Σχετικά (χωρίς redirect)
  if (mode === 'cool') {
    return <CoolAboutRoute section="team" />
  }

  return (
    <div className="min-h-screen dark:bg-gray-900">
      <Navigation />
      <main id="main-content">
        {/* Hero Section */}
        <section className="relative -bottom-20">
          <div className="bg-coral dark:bg-gradient-to-r dark:from-gray-800 dark:to-gray-900 site-hero h-[25vh] flex items-center rounded-b-3xl relative z-10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
              <div className="hero-title-row flex items-baseline gap-3 flex-wrap">
                <HeroSmallButton />
              <h1 className="text-4xl md:text-5xl lg:text-7xl font-bold leading-none dark:text-coral">
                ΟΜΑΔΑ ΣΥΝΤΟΝΙΣΜΟΥ
              </h1>
              <AboutFamilyNav />
              </div>
            </div>

            {/* Accessibility Menu Trigger Button */}
            <div
              className="absolute right-6 lg:right-12 top-1/2 -translate-y-1/2 transition-all duration-200"
              style={{
                transform: `translateY(-50%) scale(${accessibilityButtonScale})`,
                opacity: accessibilityButtonScale,
                pointerEvents: accessibilityButtonScale < 0.1 ? 'none' : 'auto'
              }}
            >
              <AccessibilityButton />
            </div>
          </div>
        </section>

        {/* Content */}
        <section className="pt-32 pb-8">
          <CoordinationTeamContent />
        </section>

        <CombinedCtaSection />
      </main>
      <Footer />
      <CookieConsent />
      <ScrollToTop />
    </div>
  )
}
