# Landing Page (Home) Plan

## Overview
Create a welcoming landing page at `/` that introduces the Mandarin Journey platform before requiring login. This page should showcase value proposition, features, and build trust to encourage user sign-up.

## Goals
- Explain what the platform is (Mandarin learning aligned with HSK 3.0)
- Showcase key features visually
- Build trust and credibility
- Provide clear CTA to start learning
- Improve conversion from anonymous visitors to registered users

## Page Structure

### Hero Section
- **Headline:** "Belajar Mandarin Setiap Hari, Satu Karakter Sekali Waktu"
- **Subheadline:** "Platform belajar Mandarin berbasis HSK 3.0 dengan spaced-repetition, video lessons, dan tracking progres lengkap"
- **CTA Button:** "Mulai Belajar Gratis" → `/auth/callback` (Google OAuth)
- **Secondary CTA:** "Pelajari Dulu" → scroll to features section
- **Visual:** Animated Hanzi character writing or carousel of learning activities
- **Background:** Dark theme with glowing green crystals (consistent with app aesthetic)

### Value Proposition (3-4 cards)
1. **Sistem Spaced-Repetition Cerdas**
   - Belajar efisien dengan algoritma SM-2
   - Review di waktu yang tepat agar tidak lupa
   - Icon: Brain/Flashcard

2. **6 Aktivitas Harian**
   - Modul, Flashcard, Kalimat, Membaca, Mendengarkan, Video
   - Variasi mencegah kebosanan
   - Icon: Grid/Calendar

3. **Track Progres Lengkap**
   - Streak harian, XP, level system
   - Badge pencapaian
   - Statistik belajar detail
   - Icon: Chart/Trophy

### Feature Showcase (Interactive Preview)
- **Flashcard Preview:** Show sample flashcard with pinyin, meaning, audio
- **Hanzi Writing:** Mini hanzi-writer demo
- **Video Lesson:** Thumbnail with transcript preview
- **Learning Path:** Visual roadmap showing HSK levels progression

### Social Proof / Trust
- **Stats banner:** "10,000+ kata kosakata", "100+ modul", "50+ video lessons"
- **Testimonials:** (mock data for now) quotes from learners
- **HSK Alignment:** Badge "Disusun sesuai kurikulum HSK 3.0"

### How It Works (Step by Step)
1. **Daftar dengan Google** - One-click OAuth
2. **Placement Test** - Tentukan level HSK awal
3. **Sesi Harian** - 6 aktivitas belajar
4. **Track Progress** - Lihat perkembangan setiap hari

### CTA Section (Bottom)
- **Headline:** "Siap memulai perjalanan Mandarin kamu?"
- **CTA Button:** "Daftar Sekarang, Gratis" → `/auth/callback`
- **Secondary:** "Sudah punya akun? Login" → `/auth/callback`

### Footer
- Links: About, Privacy Policy, Terms
- Social links (optional)
- Copyright notice

## Design Considerations

### Theme
- Dark theme (consistent with dashboard)
- Green primary color (glowing green crystals aesthetic)
- Traditional East Asian elements (subtle)

### Responsive
- Mobile-first approach
- Snap carousel for features on mobile
- Grid layout on desktop

### Animations
- Hanzi writing animation in hero
- Fade-in on scroll for sections
- Hover effects on feature cards
- Framer Motion for smooth transitions

## Technical Implementation

### File Structure
```
src/app/
├── page.tsx (new landing page)
├── layout.tsx (update to handle auth state for home vs dashboard)
└── components/
    └── landing/
        ├── hero-section.tsx
        ├── value-props.tsx
        ├── feature-showcase.tsx
        ├── how-it-works.tsx
        └── cta-section.tsx
```

### Routing Logic
- `/` → Landing page (public, no auth required)
- `/dashboard` → Protected route (requires auth)
- `src/proxy.ts` → Update redirect logic:
  - If user authenticated → `/dashboard`
  - If user not authenticated → `/` (landing page)
  - First-time users (`has_seen_onboarding = false`) → `/dashboard/placement`

### Content Data
- Create `src/lib/landing-content.ts` for:
  - Feature descriptions
  - Stats data
  - Testimonials (can start with mock data)
  - HSK level info

## Dependencies
- No new dependencies needed (use existing: Framer Motion, Lucide icons, shadcn/ui)

## Success Metrics
- Track conversion rate from landing page to sign-up
- Time on page
- Scroll depth
- Click-through rate on CTA buttons

## Phased Implementation

### Phase 1: Basic Structure
- Hero section with CTA
- Value proposition cards
- Basic routing logic

### Phase 2: Feature Showcase
- Interactive flashcard preview
- Hanzi writer demo
- Video lesson preview

### Phase 3: Polish
- Animations
- Social proof section
- How it works section
- Footer

### Phase 4: Optimization
- Analytics tracking
- A/B testing for CTAs
- Performance optimization

## Open Questions
- Should we allow guest/demo mode without login?
- Should we show some content preview (e.g., first few HSK 1 words)?
- Any existing branding assets to use (logos, illustrations)?

## Related Files
- `src/app/page.tsx` (currently redirects - will be new landing page)
- `src/proxy.ts` (update routing logic)
- `src/app/auth/callback/route.ts` (OAuth callback)
- `src/app/dashboard/page.tsx` (for reference on design system)
