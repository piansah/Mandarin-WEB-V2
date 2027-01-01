"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Profile - User Account and Badges */

import { toast } from "sonner";
import { PageLoader } from "@/components/page-loader"

import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  fetchUserProfile,
  uploadAvatarPhoto,
  BADGES,
  BADGE_GROUPS,
  type BadgeKey,
  type UserProfile,
} from "@/lib/user-profile"
import { TIER_HSK, TIER_IMAGE, TIER_LABEL } from "@/lib/tier-unlock"
import { Trophy, Star, BookOpen, Target, Award, Camera, Loader2, FolderHeart, Settings } from "lucide-react"

async function compressAvatarImage(file: File): Promise<File> {
  let width = 0
  let height = 0
  let drawImage: (context: CanvasRenderingContext2D, width: number, height: number) => void
  let cleanup = () => {}

  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file)
    width = bitmap.width
    height = bitmap.height
    drawImage = (context, targetWidth, targetHeight) => context.drawImage(bitmap, 0, 0, targetWidth, targetHeight)
    cleanup = () => bitmap.close()
  } else {
    const objectUrl = URL.createObjectURL(file)
    const image = new window.Image()
    try {
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error("Foto tidak dapat dibaca oleh browser."))
        image.src = objectUrl
      })
      width = image.naturalWidth
      height = image.naturalHeight
      drawImage = (context, targetWidth, targetHeight) => context.drawImage(image, 0, 0, targetWidth, targetHeight)
    } catch (error) {
      URL.revokeObjectURL(objectUrl)
      throw error
    }
    cleanup = () => URL.revokeObjectURL(objectUrl)
  }

  try {
    const maxOutputSize = 300 * 1024
    for (const maxDimension of [512, 448, 384, 320]) {
      const scale = Math.min(1, maxDimension / Math.max(width, height))
      const targetWidth = Math.max(1, Math.round(width * scale))
      const targetHeight = Math.max(1, Math.round(height * scale))
      const canvas = document.createElement("canvas")
      canvas.width = targetWidth
      canvas.height = targetHeight
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Browser tidak dapat memproses foto.")

      // JPEG has no alpha channel; use a light background for transparent PNGs.
      context.fillStyle = "#ffffff"
      context.fillRect(0, 0, targetWidth, targetHeight)
      drawImage(context, targetWidth, targetHeight)

      for (const quality of [0.82, 0.72, 0.62, 0.52]) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality))
        if (blob && blob.size <= maxOutputSize) {
          return new File([blob], "profile.jpg", { type: "image/jpeg", lastModified: Date.now() })
        }
      }
    }
    throw new Error("Foto masih terlalu besar setelah dikompres. Coba pilih foto lain.")
  } finally {
    cleanup()
  }
}

export default function ProfilePage() {
  const queryClient = useQueryClient()
  const [uploading, setUploading] = React.useState(false)
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
  const [selectedBadge, setSelectedBadge] = React.useState<BadgeKey | null>(null)
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const router = useRouter()

  const { data: profile = null, isLoading: loading } = useQuery({
    queryKey: ["user-profile"],
    queryFn: fetchUserProfile,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
  })

  const handleAvatarClick = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Validasi tipe & ukuran
    if (!file.type.startsWith("image/")) {
      toast.error("Hanya file gambar yang diizinkan.")
      return
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Ukuran foto maksimal 20 MB agar bisa diproses di perangkat.")
      return
    }

    setUploading(true)
    try {
      const compressedFile = await compressAvatarImage(file)
      // Preview memakai file yang sama dengan yang dikirim ke storage.
      setPreviewUrl(URL.createObjectURL(compressedFile))

      const result = await uploadAvatarPhoto(compressedFile)
      if (result.error) {
        toast.error("Gagal upload: " + result.error)
        setPreviewUrl(null)
      } else {
        queryClient.setQueryData<UserProfile | null>(["user-profile"], (prev) =>
          prev ? { ...prev, customAvatarUrl: result.url } : prev,
        )
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Foto gagal diproses.")
      setPreviewUrl(null)
    } finally {
      setUploading(false)
      e.target.value = ""
    }
  }

  const getLevelProgress = (level: number): number => {
    if (level < 10) return ((level - 1) / 9) * 100
    if (level < 20) return ((level - 11) / 9) * 100
    if (level < 30) return ((level - 21) / 9) * 100
    if (level < 40) return ((level - 31) / 9) * 100
    if (level < 100) return ((level - 41) / 59) * 100
    if (level < 300) return ((level - 101) / 199) * 100
    if (level < 500) return ((level - 301) / 199) * 100
    if (level < 700) return ((level - 501) / 199) * 100
    return Math.min(100, ((level - 701) / 298) * 100)
  }

  const getXPForNextLevel = (level: number): number => {
    if (level < 10) return level * 100
    if (level < 20) return 1000 + (level - 11) * 400
    if (level < 30) return 5000 + (level - 21) * 1000
    if (level < 40) return 15000 + (level - 31) * 3500
    if (level < 100) return 50000 + (level - 41) * 10000
    if (level < 300) return 150000 + (level - 101) * 5000
    if (level < 500) return 500000 + (level - 301) * 2500
    if (level < 700) return 1500000 + (level - 501) * 1000
    return 5000000 + (level - 701) * 500
  }

  if (loading) {
    return <PageLoader />
  }

  if (!profile) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <p className="text-sm text-muted-foreground">Kamu belum login.</p>
      </div>
    )
  }

  // Prioritas tampilan: preview lokal → foto profil tersimpan → inisial.
  const displaySrc = previewUrl ?? profile.customAvatarUrl ?? undefined

  return (
    <div className="flex flex-col gap-6 p-6 max-w-6xl mx-auto">
      {/* Profile Card */}
      <Card className="relative isolate rounded-2xl border-border/60 bg-[#dff0e6] text-slate-900 dark:border-white/20 dark:bg-[#0b1d2c] dark:text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 rounded-2xl overflow-hidden">
          <Image
            src="/banner_profile/backround%20profile_light.webp"
            alt=""
            fill
            priority
            sizes="(max-width: 768px) 100vw, 1152px"
            unoptimized
            className="object-cover object-right dark:hidden"
          />
          <Image
            src="/banner_profile/backround%20profile_dark.webp"
            alt=""
            fill
            priority
            sizes="(max-width: 768px) 100vw, 1152px"
            unoptimized
            className="hidden object-cover object-right dark:block"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#e6f3ec]/80 via-[#e6f3ec]/40 to-transparent md:hidden dark:from-[#07151f]/75 dark:via-[#07151f]/35 dark:to-transparent" />
        </div>
        <CardContent className="relative z-10 p-6 text-slate-900 dark:text-white">
          <div className="flex flex-col md:flex-row gap-6 items-center md:items-start text-center md:text-left">
            {/* Avatar with upload button */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-bottom-accent="off"
                onClick={handleAvatarClick}
                disabled={uploading}
                className="relative group rounded-full focus:outline-none"
                title="Klik untuk ganti foto profil"
              >
                <Avatar className="h-24 w-24 border-4 border-primary">
                  <AvatarImage src={displaySrc} alt={profile.displayName} />
                  <AvatarFallback className="text-3xl">
                    {profile.displayName.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>

                {/* Overlay kamera */}
                <div className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  {uploading ? (
                    <Loader2 className="h-6 w-6 text-white animate-spin" />
                  ) : (
                    <Camera className="h-6 w-6 text-white" />
                  )}
                </div>
              </button>

              <Badge className="absolute bottom-0 right-0 bg-primary">
                Lvl {profile.level}
              </Badge>

              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>

            <div className="flex-1 flex flex-col items-center md:items-start space-y-2">
              <h2 className="text-2xl font-medium truncate">{profile.displayName}</h2>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="border border-amber-600/20 bg-amber-500/10 text-amber-800 dark:border-amber-300/20 dark:bg-amber-500/15 dark:text-amber-300">
                  <Award className="h-3 w-3 mr-1" />
                  {profile.title}
                </Badge>
              </div>
              {/* Upload hint */}
            </div>
          </div>

          {/* Level Progress */}
          <div className="mt-8 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-slate-600 dark:text-white/75">Level {profile.level}</span>
              <span className="text-slate-600 dark:text-white/75">Level {profile.level + 1}</span>
            </div>
            <Progress value={getLevelProgress(profile.level)} className="h-2" />
            <div className="text-xs text-slate-600 dark:text-white/75 text-center md:text-left">
              {getXPForNextLevel(profile.level + 1) - profile.totalScore} XP ke level berikutnya
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total XP</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Star className="h-5 w-5 text-primary" />
              <span className="text-2xl font-bold">{profile.totalScore.toLocaleString()}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Streak Terbaik</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-yellow-500" />
              <span className="text-2xl font-bold">{profile.bestStreak}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Kata Dipelajari</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-blue-500" />
              <span className="text-2xl font-bold">{profile.wordsLearned}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Quiz Selesai</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-green-500" />
              <span className="text-2xl font-bold">{profile.quizCompleted}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Koleksi pribadi */}
      <Card>
        <CardHeader>
          <CardTitle>Koleksi pribadi</CardTitle>
          <CardDescription>Akses kosakata dan deck yang kamu simpan.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/dashboard/favorit"
            data-bottom-accent="off"
            className="flex min-h-16 items-center gap-3 rounded-xl border border-border/60 bg-card px-4 py-3 transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
              <Star className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">Favorit</span>
              <span className="block truncate text-sm text-muted-foreground">Kosakata yang kamu simpan</span>
            </span>
          </Link>
          <Link
            href="/dashboard/personal-cards"
            data-bottom-accent="off"
            className="flex min-h-16 items-center gap-3 rounded-xl border border-border/60 bg-card px-4 py-3 transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FolderHeart className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">Deck Saya</span>
              <span className="block truncate text-sm text-muted-foreground">Deck kosakata buatanmu</span>
            </span>
          </Link>
        </CardContent>
      </Card>

      {/* Unlocked Tiers */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Star className="h-5 w-5" />
            Tier Terbuka
          </CardTitle>
          <CardDescription>Tier konten HSK yang sudah kamu buka</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-3">
            {profile.unlockedTiers.map((tier) => (
              <div key={tier} className="flex flex-col items-center gap-1">
                <span aria-label={TIER_LABEL[tier]} title={TIER_LABEL[tier]} className="block h-12 w-36 sm:h-14 sm:w-44">
                  <Image
                    src={TIER_IMAGE[tier]}
                    alt={TIER_LABEL[tier]}
                    width={320}
                    height={100}
                    className="h-full w-full object-contain"
                  />
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  HSK {TIER_HSK[tier].join(" & ")}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Koleksi badge: ikon saja, detail muncul saat dipilih. */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <Award className="h-5 w-5" />
            Badge Pencapaian
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 p-3 sm:p-5">
          {BADGE_GROUPS.map((group) => {
            const ownedBadges = group.badges.filter((key) => profile.badges.includes(key))
            if (ownedBadges.length === 0) return null
            return (
              <section key={group.title} aria-label={group.title} className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {group.title}
                  </h3>
                  <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary tabular-nums">
                    {ownedBadges.length}/{group.badges.length}
                  </span>
                </div>
                <div className="grid grid-cols-3 items-start justify-items-center gap-x-2 gap-y-3 sm:grid-cols-6">
                  {ownedBadges.map((badgeKey) => {
                    const badge = BADGES[badgeKey]
                    return (
                      <button
                        key={badgeKey}
                        type="button"
                        data-bottom-accent="off"
                        aria-label={`Lihat badge ${badge.name}`}
                        onClick={() => setSelectedBadge(badgeKey)}
                        className="flex w-full flex-col items-center gap-1 rounded-xl px-1 pb-1 text-center transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                      >
                        <span className="relative block h-20 w-20 sm:h-24 sm:w-24 lg:h-28 lg:w-28">
                          <Image
                            src={badge.image}
                            alt=""
                            fill
                            sizes="(max-width: 640px) 80px, (max-width: 1024px) 96px, 112px"
                            className="object-contain drop-shadow-sm"
                          />
                        </span>
                        <span className="max-w-full text-[11px] font-semibold leading-tight text-foreground sm:text-xs">
                          {badge.name}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          })}
          {profile.badges.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Belum ada badge yang terbuka. Terus belajar untuk mengumpulkan badge pertamamu!
            </p>
          )}
        </CardContent>
      </Card>

      <Dialog open={selectedBadge !== null} onOpenChange={(open) => { if (!open) setSelectedBadge(null) }}>
        <DialogContent
          showCloseButton={false}
          className="max-w-xs border-0 bg-transparent p-6 text-center text-white shadow-none ring-0 sm:max-w-sm"
          overlayClassName="bg-black/60 backdrop-blur-md supports-backdrop-filter:backdrop-blur-md"
        >
          {selectedBadge && (() => {
            const badge = BADGES[selectedBadge]
            return (
              <>
                <DialogHeader className="items-center text-center">
                  <div className="relative mb-2 h-56 w-56">
                    <Image src={badge.image} alt={badge.name} fill sizes="224px" className="object-contain drop-shadow-md" />
                    <span
                      aria-hidden="true"
                      className="badge-coin-shine"
                      style={{ maskImage: `url("${badge.image}")`, WebkitMaskImage: `url("${badge.image}")` }}
                    />
                  </div>
                  <DialogTitle className="text-2xl font-semibold tracking-tight text-white drop-shadow-sm">
                    {badge.name}
                  </DialogTitle>
                  <DialogDescription className="text-sm text-white/80">
                    {badge.description}
                  </DialogDescription>
                </DialogHeader>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>

      <div className="flex justify-end border-t border-border/50 pt-4 md:hidden">
        <Button
          type="button"
          variant="outline"
          className="w-full justify-center sm:w-auto"
          onClick={() => router.push("/dashboard/settings")}
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          Pengaturan
        </Button>
      </div>
    </div>
  )
}
