/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   page.tsx -- Always-light interactive Landing Page
*/

import { MotionConfig } from "framer-motion"
import { HeroSection } from "@/components/landing/hero-section"
import { LandingSections } from "@/components/landing/landing-sections"

export default function Home() {
  return (
    <MotionConfig reducedMotion="user">
      <main className="min-h-screen bg-background text-foreground">
        <HeroSection />
        <LandingSections />
      </main>
    </MotionConfig>
  )
}
