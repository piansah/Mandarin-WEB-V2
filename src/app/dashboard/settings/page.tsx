"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Settings - User Preferences */

import { toast } from "sonner";

import * as React from "react"
import { useRouter } from "next/navigation"
import Image from "next/image"
import { PageLoader } from "@/components/page-loader"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { BugReportDialog } from "@/components/bug-report-dialog"
import { fetchUserSettings, updateDisplayName, updateHanziMode, updateHanziFont, signOut, type UserSettings } from "@/lib/user-settings"
import type { HanziMode } from "@/lib/placement"
import { User, Mic, LogOut, Save, Check, Type, Smartphone, Download, Share, Bug, Volume2, Shuffle } from "lucide-react"
import { usePwaInstall } from "@/hooks/use-pwa-install"
import { getAvailableVoices, getSelectedVoice, setSelectedVoice, getRotateVoices, setRotateVoices, previewEdgeVoice, cancelTTS } from "@/lib/tts"
import type { TtsVoice } from "@/lib/tts"
import { LISTENING_CHARACTERS_BY_VOICE } from "@/lib/listening-characters"

const TTS_PREVIEW_SENTENCES: Record<string, string> = {
  "zh-CN-XiaoxiaoNeural": "我今天要去学校，放学后和朋友一起吃饭。",
  "zh-CN-YunxiNeural": "我周末想去图书馆看书。",
  "zh-CN-YunyangNeural": "医院今天很忙，我要晚一点回家。",
  "zh-CN-XiaoyiNeural": "你晚上有空吗？我们一起去买东西吧。",
  "zh-CN-YunjianNeural": "今天的天气很好，我们出去散步吧。",
  "zh-CN-XiaoxuanNeural": "我妹妹喜欢画画，也喜欢听音乐。",
  "zh-CN-liaoning-XiaobeiNeural": "你先坐一会儿，我马上给你倒杯茶。",
  "zh-CN-shaanxi-XiaoniNeural": "这家店的面很好吃，下次我们再来吧。",
}

export default function SettingsPage() {
  const router = useRouter()
  const [settings, setSettings] = React.useState<UserSettings | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [editingName, setEditingName] = React.useState(false)
  const [newName, setNewName] = React.useState("")
  const [selectedHanziMode, setSelectedHanziMode] = React.useState<HanziMode | null>(null)
  const [selectedHanziFont, setSelectedHanziFont] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [saveSuccess, setSaveSuccess] = React.useState(false)
  const [bugReportOpen, setBugReportOpen] = React.useState(false)
  const { status: pwaStatus, installing: pwaInstalling, installPwa } = usePwaInstall()
  const [ttsVoices, setTtsVoices] = React.useState<TtsVoice[]>([])
  const [selectedTtsVoice, setSelectedTtsVoice] = React.useState<TtsVoice | null>(getSelectedVoice())
  const [rotateVoices, setRotateVoicesState] = React.useState(getRotateVoices())
  const [playingVoiceId, setPlayingVoiceId] = React.useState<string | null>(null)
  const previewRunRef = React.useRef(0)

  React.useEffect(() => {
    return () => {
      previewRunRef.current += 1
      cancelTTS()
    }
  }, [])

  async function handlePreviewVoice(voiceId: string, text: string) {
    if (playingVoiceId === voiceId) {
      previewRunRef.current += 1
      cancelTTS()
      setPlayingVoiceId(null)
      return
    }
    const runId = ++previewRunRef.current
    setPlayingVoiceId(voiceId)
    try {
      await previewEdgeVoice(voiceId, text)
    } finally {
      if (previewRunRef.current === runId) {
        setPlayingVoiceId(null)
      }
    }
  }

  React.useEffect(() => {
    // Load voices after a short delay to ensure browser voices are loaded
    setTimeout(() => {
      setTtsVoices(getAvailableVoices())
    }, 500)
  }, [])

  React.useEffect(() => {
    loadSettings()
  }, [])

  async function loadSettings() {
    setLoading(true)
    const data = await fetchUserSettings()
    setSettings(data)
    if (data) {
      setNewName(data.displayName)
      setSelectedHanziMode(data.hanziMode)
      setSelectedHanziFont(data.hanziFont)
    }
    setLoading(false)
  }

  async function handleSaveName() {
    if (!newName.trim()) return
    setSaving(true)
    const result = await updateDisplayName(newName.trim())
    setSaving(false)
    if (!result.error) {
      setEditingName(false)
      showSaveSuccess()
      loadSettings()
    } else {
      toast.error(result.error)
    }
  }

  async function handleSaveHanziMode() {
    if (!selectedHanziMode) return
    setSaving(true)
    const result = await updateHanziMode(selectedHanziMode)
    setSaving(false)
    if (!result.error) {
      showSaveSuccess()
      loadSettings()
    } else {
      toast.error(result.error)
    }
  }

  async function handleSaveHanziFont() {
    if (!selectedHanziFont) return
    setSaving(true)
    const result = await updateHanziFont(selectedHanziFont)
    setSaving(false)
    if (!result.error) {
      window.localStorage.setItem("mandarin:hanzi-font", selectedHanziFont)
      showSaveSuccess()
      loadSettings()
      // Force page reload to apply new font
      setTimeout(() => {
        window.location.reload()
      }, 1000)
    } else {
      toast.error(result.error)
    }
  }

  function showSaveSuccess() {
    setSaveSuccess(true)
    setTimeout(() => setSaveSuccess(false), 2000)
  }

  function handleTtsVoiceChange(voice: TtsVoice | null) {
    setSelectedTtsVoice(voice)
    setSelectedVoice(voice)
    // Voice selection is just a preference, doesn't disable rotation
    showSaveSuccess()
  }

  function handleRotateVoicesChange(enabled: boolean) {
    setRotateVoicesState(enabled)
    setRotateVoices(enabled)
    showSaveSuccess()
  }

  async function handleSignOut() {
    if (!confirm("Yakin ingin keluar?")) return
    await signOut()
    router.push("/login")
    router.refresh()
  }

  const HANZI_MODES: { value: HanziMode; label: string; description: string }[] = [
    { value: 0, label: "Simplified", description: "汉字简体 - Hanzi versi sederhana" },
    { value: 1, label: "Traditional", description: "漢字繁體 - Hanzi versi tradisional" },
  ]

  const HANZI_FONTS: { value: string; label: string; description: string; sample: string }[] = [
    { value: "noto-sans-sc", label: "Noto Sans SC", description: "Font modern dan clean", sample: "你好" },
    { value: "ma-shan-zheng", label: "Ma Shan Zheng", description: "Font brush style tradisional", sample: "你好" },
    { value: "noto-serif-sc", label: "Noto Serif SC", description: "Font elegan bergaya klasik", sample: "你好" },
    { value: "long-cang", label: "Long Cang", description: "Font elegant dan artistic", sample: "你好" },
  ]

  const FONT_FAMILY_VALUES: Record<string, string> = {
    "noto-sans-sc": "var(--font-noto-sans-sc), 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif",
    "ma-shan-zheng": "var(--font-ma-shan-zheng), 'Ma Shan Zheng', 'Noto Sans SC', sans-serif",
    "noto-serif-sc": "var(--font-noto-serif-sc), 'Noto Serif SC', 'Noto Sans SC', sans-serif",
    "long-cang": "var(--font-long-cang), 'Long Cang', 'Noto Sans SC', sans-serif",
  }

  if (loading) {
    return <PageLoader />
  }

  if (!settings) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <p className="text-sm text-muted-foreground">Kamu belum login.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Pengaturan</h1>
        <p className="text-sm text-muted-foreground">Kelola preferensi akun dan aplikasi</p>
      </div>

      {/* Profile Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Profil
          </CardTitle>
          <CardDescription>Informasi akun dan nama tampilan</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium mb-2 block">Email</label>
            <div className="px-3 py-2 rounded-md border bg-muted/50 text-muted-foreground">
              {settings.email}
            </div>
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Nama Tampilan</label>
            {editingName ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-md border bg-background"
                  maxLength={30}
                />
                <Button onClick={handleSaveName} disabled={saving}>
                  {saving ? "Menyimpan..." : <Save className="h-4 w-4" />}
                </Button>
                <Button variant="outline" onClick={() => { setEditingName(false); setNewName(settings.displayName) }}>
                  Batal
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div className="px-3 py-2 rounded-md border bg-muted/50">
                  {settings.displayName}
                </div>
                <Button variant="outline" size="sm" onClick={() => setEditingName(true)}>
                  Edit
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Hanzi Font Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Type className="h-5 w-5" />
            Font Hanzi
          </CardTitle>
          <CardDescription>Pilih font untuk tampilan karakter Mandarin</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3">
            {HANZI_FONTS.map((font) => (
              <div
                key={font.value}
                className={`flex items-center justify-between p-4 rounded-lg border-2 cursor-pointer transition-all ${selectedHanziFont === font.value
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/50"
                  }`}
                onClick={() => setSelectedHanziFont(font.value)}
              >
                <div className="flex items-center gap-4">
                  <div className="text-3xl font-normal" style={{
                    fontFamily: FONT_FAMILY_VALUES[font.value as keyof typeof FONT_FAMILY_VALUES]
                  }}>
                    {font.sample}
                  </div>
                  <div>
                    <div className="font-medium">{font.label}</div>
                    <div className="text-sm text-muted-foreground">{font.description}</div>
                  </div>
                </div>
                {selectedHanziFont === font.value && (
                  <Check className="h-5 w-5 text-primary" />
                )}
              </div>
            ))}
          </div>
          {selectedHanziFont !== settings.hanziFont && (
            <div className="flex justify-end">
              <Button onClick={handleSaveHanziFont} disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* TTS Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Volume2 className="h-5 w-5" />
            Suara TTS (Text-to-Speech)
          </CardTitle>
          <CardDescription>Pilih suara untuk pengucapan Mandarin</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-lg border bg-muted/30">
            <div>
              <div className="font-medium">Rotasi Suara (Default)</div>
              <div className="text-sm text-muted-foreground">Rotasi memakai 6 suara Mandarin standar; suara dialek dapat dipilih manual saat rotasi nonaktif</div>
            </div>
            <Button
              variant={rotateVoices ? "default" : "outline"}
              onClick={() => handleRotateVoicesChange(!rotateVoices)}
            >
              {rotateVoices ? <Shuffle className="h-4 w-4 mr-2" /> : null}
              {rotateVoices ? "Aktif" : "Nonaktif"}
            </Button>
          </div>

          {ttsVoices.length === 0 ? (
            <div className="p-4 rounded-lg border bg-muted/30">
              <div className="text-sm text-muted-foreground">
                Suara Edge Neural tidak tersedia.
              </div>
            </div>
          ) : (
            <div className="grid gap-3">
              <div className="text-sm text-muted-foreground mb-2">
                {rotateVoices ? "Pilihan suara (rotasi aktif - pilihan di-nonaktifkan):" : "Pilih suara:"}
              </div>
              {ttsVoices.map((voice) => {
                const character = Object.values(LISTENING_CHARACTERS_BY_VOICE).find(item => item.voice_id === voice.id)
                const voiceLabel = character ? `${character.label} · ${character.pinyin}` : voice.name
                const previewSentence = TTS_PREVIEW_SENTENCES[voice.id] ?? "今天天气很好，我们一起去公园吧。"
                const voiceDetails = character
                  ? `${voice.id} · ${voice.gender === "male" ? "Pria" : voice.gender === "female" ? "Wanita" : "Suara Mandarin"}`
                  : voice.gender
                const dialect = voice.id === "zh-CN-liaoning-XiaobeiNeural"
                  ? "Dialek Liaoning"
                  : voice.id === "zh-CN-shaanxi-XiaoniNeural"
                    ? "Dialek Shaanxi"
                    : null

                return (
                  <div
                    key={voice.id}
                    className={`flex items-center justify-between p-4 rounded-lg border-2 transition-all ${rotateVoices
                        ? "border-border opacity-50 cursor-not-allowed"
                        : selectedTtsVoice?.id === voice.id
                          ? "border-primary bg-primary/5 cursor-pointer"
                          : "border-border hover:border-primary/50 cursor-pointer"
                      }`}
                    onClick={() => !rotateVoices && handleTtsVoiceChange(voice)}
                  >
                    <div className="flex items-center gap-4">
                      {character ? (
                        <Image
                          src={character.avatar}
                          alt={`Foto ${character.label} (${character.pinyin})`}
                          width={44}
                          height={44}
                          className="h-11 w-11 flex-shrink-0 rounded-full border border-primary object-cover"
                        />
                      ) : (
                        <div className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-full bg-primary/10">
                          <Mic className="h-5 w-5 text-primary" />
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2 font-medium">
                          {voiceLabel}
                          {dialect && <Badge variant="outline" className="text-[10px]">{dialect}</Badge>}
                        </div>
                        <div className="text-sm text-muted-foreground capitalize">{voiceDetails}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        data-bottom-accent="off"
                        className={`rounded-full ${playingVoiceId === voice.id ? "bg-primary/15 text-primary hover:bg-primary/25 hover:text-primary" : ""}`}
                        aria-label={playingVoiceId === voice.id ? `Hentikan contoh suara ${voiceLabel}` : `Putar contoh suara ${voiceLabel}: ${previewSentence}`}
                        aria-pressed={playingVoiceId === voice.id}
                        title={playingVoiceId === voice.id ? "Hentikan contoh suara" : `Putar contoh: ${previewSentence}`}
                        onClick={event => { event.stopPropagation(); void handlePreviewVoice(voice.id, previewSentence) }}
                      >
                        <Volume2 className="h-4 w-4" />
                      </Button>
                      {!rotateVoices && selectedTtsVoice?.id === voice.id && (
                        <Check className="h-5 w-5 text-primary" />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {rotateVoices && (
            <div className="p-4 rounded-lg border bg-muted/30">
              <div className="flex items-center gap-3">
                <Shuffle className="h-5 w-5 text-primary" />
                <div className="text-sm text-muted-foreground">
                  Suara akan bergantian di antara enam suara Mandarin standar Edge Neural.
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* PWA Install Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5" />
            Download PWA
          </CardTitle>
          <CardDescription>
            Pasang Journey Learning di perangkat kamu untuk akses lebih cepat, offline, dan tampilan layar penuh
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pwaStatus === "loading" && (
            <p className="text-sm text-muted-foreground">Memeriksa dukungan instalasi di perangkat ini...</p>
          )}

          {pwaStatus === "installed" && (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
              <div className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-emerald-500/20">
                <Check className="h-5 w-5 text-emerald-500" />
              </div>
              <div>
                <p className="font-semibold text-emerald-600 dark:text-emerald-400">Aplikasi sudah terpasang</p>
                <p className="text-sm text-muted-foreground">Buka dari layar utama perangkat kamu</p>
              </div>
            </div>
          )}

          {pwaStatus === "installable" && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-2xl bg-primary/10">
                  <Download className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="font-medium">Journey Learning</p>
                  <p className="text-sm text-muted-foreground">Gratis • Tidak perlu App Store</p>
                </div>
              </div>
              <Button
                onClick={installPwa}
                disabled={pwaInstalling}
                className="w-full sm:w-auto"
              >
                {pwaInstalling ? (
                  <>
                    <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Menginstall...
                  </>
                ) : (
                  <>
                    <Download className="mr-2 h-4 w-4" />
                    Download / Install
                  </>
                )}
              </Button>
            </div>
          )}

          {pwaStatus === "ios" && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Ikuti langkah berikut di Safari:</p>
              <ol className="space-y-2">
                {[
                  { icon: <Share className="h-4 w-4 flex-shrink-0 text-blue-500" />, text: 'Ketuk tombol "Bagikan" (ikon kotak dengan panah ke atas) di toolbar Safari' },
                  { icon: <span className="text-base">📋</span>, text: 'Scroll ke bawah dan pilih "Tambah ke Layar Utama"' },
                  { icon: <Check className="h-4 w-4 flex-shrink-0 text-emerald-500" />, text: 'Ketuk "Tambah" di pojok kanan atas — selesai!' },
                ].map((step, i) => (
                  <li key={i} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                    <span className="mt-0.5 grid h-6 w-6 flex-shrink-0 place-items-center rounded-full bg-background">
                      {step.icon}
                    </span>
                    <span className="text-sm">{step.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {pwaStatus === "unsupported" && (
            <div className="space-y-3">
              <div className="flex items-center gap-3 p-4 rounded-lg border bg-muted/40">
                <div className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-2xl bg-primary/10">
                  <Download className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="font-medium">Install dari menu browser</p>
                  <p className="text-sm text-muted-foreground">
                    Browser ini tidak menampilkan tombol instal otomatis. Kamu tetap bisa memasang PWA secara manual.
                  </p>
                </div>
              </div>
              <ol className="space-y-2">
                {[
                  "Buka situs ini di Chrome atau Edge (Android / desktop).",
                  'Buka menu browser (ikon titik tiga), lalu pilih "Install app" / "Install halaman sebagai aplikasi".',
                  "Konfirmasi instal — ikon Journey Learning akan muncul di layar utama atau daftar aplikasi.",
                ].map((text, i) => (
                  <li key={i} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                    <span className="mt-0.5 grid h-6 w-6 flex-shrink-0 place-items-center rounded-full bg-background text-xs font-bold">
                      {i + 1}
                    </span>
                    <span className="text-sm">{text}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Laporkan Bug</CardTitle>
          <CardDescription>Laporkan masalah atau kesalahan teknis.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" className="w-full justify-center sm:w-auto" onClick={() => setBugReportOpen(true)}>
            <Bug className="h-4 w-4" />
            Laporkan Bug
          </Button>
        </CardContent>
      </Card>

      {/* Account Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Akun</CardTitle>
          <CardDescription>Tindakan terkait akun</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" className="w-full justify-center sm:w-auto" onClick={handleSignOut}>
            <LogOut className="h-4 w-4 mr-2" />
            Keluar dari akun
          </Button>
        </CardContent>
      </Card>

      {/* Save Success Toast */}
      {saveSuccess && (
        <div className="fixed bottom-4 right-4 bg-green-500 text-white px-4 py-2 rounded-lg shadow-lg flex items-center gap-2">
          <Check className="h-4 w-4" />
          Perubahan disimpan
        </div>
      )}
      <BugReportDialog open={bugReportOpen} onOpenChange={setBugReportOpen} />
    </div>
  )
}
