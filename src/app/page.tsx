/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   page.tsx -- Landing Page
*/

import { HeroSection } from "@/components/landing/hero-section"
import { ValueProps } from "@/components/landing/value-props"

export default function Home() {
  return (
    <main className="min-h-screen">
      <HeroSection />
      <ValueProps />
    </main>
  )
}

