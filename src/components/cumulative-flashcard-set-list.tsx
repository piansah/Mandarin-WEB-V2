"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { HskLevelFilter } from "@/components/hsk-level-filter";
import { useUnlockedHSK, clampToUnlockedLevel, lockedLevelMessage } from "@/lib/tier-unlock";
import { getHanziReadProgressBySet, getUserScoresByType } from "@/lib/user-scores";
import { toast } from "sonner";
import { useDeveloperMode } from "@/components/developer-mode-provider";
import { GuestLimitBanner, GuestLoginPrompt } from "@/components/guest-login-prompt";
import { useGuest } from "@/contexts/guest-context";
import { getGuestAllowedHanziSetKeys } from "@/lib/guest-access";

export type CumulativeFlashcardSet = {
  key: string;
  title: string;
  description: string | null;
  badge: string;
  hsk_level: number;
  itemCount: number;
  unlock_after: number;
};

export function CumulativeFlashcardSetList({
  sets,
}: {
  sets: CumulativeFlashcardSet[];
}) {
  const unlockedHSK = useUnlockedHSK();
  const developerMode = useDeveloperMode();
  const { isGuest } = useGuest();
  const [guestPromptOpen, setGuestPromptOpen] = React.useState(false);
  const guestModeActive = isGuest && !developerMode.enabled;
  const guestAllowedKeys = React.useMemo(() => getGuestAllowedHanziSetKeys(sets), [sets]);
  const effectiveUnlockedHSK = guestModeActive ? [1] : unlockedHSK;
  const levels = [...new Set(sets.map((set) => set.hsk_level))].sort(
    (a, b) => a - b,
  );
  const [selectedLevel, setSelectedLevel] = React.useState(
    levels.includes(1) ? 1 : levels[0],
  );
  const effectiveLevel = effectiveUnlockedHSK ? clampToUnlockedLevel(selectedLevel, effectiveUnlockedHSK) : selectedLevel;
  const isLevelLocked = !!effectiveUnlockedHSK && !effectiveUnlockedHSK.includes(effectiveLevel);
  const visibleSets = sets.filter((set) => set.hsk_level === effectiveLevel);

  const { data: quizScores = {} } = useQuery({
    queryKey: ["user-scores", "quiz"],
    queryFn: () => getUserScoresByType("quiz"),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });

  const { data: hanziProgress } = useQuery({
    queryKey: ["hanzi-read-progress"],
    queryFn: getHanziReadProgressBySet,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });

  const readCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    sets.forEach(set => {
      let localIds: number[] = [];
      if (typeof window !== "undefined") {
        try {
          const stored = window.localStorage.getItem(`hanzi_read_progress:${set.key}`);
          localIds = stored ? JSON.parse(stored) : [];
        } catch {
          localIds = [];
        }
      }

      const dbRecord = hanziProgress?.bySet[set.key];
      const progressIds = hanziProgress?.synced
        ? (dbRecord?.readIds ?? [])
        : localIds;

      if (hanziProgress?.synced && dbRecord?.score === 100 && set.itemCount > 0) {
        counts[set.key] = set.itemCount;
      } else {
        counts[set.key] = progressIds.length;
      }
    });
    return counts;
  }, [sets, hanziProgress]);

  React.useEffect(() => {
    if (!hanziProgress?.synced) return;
    sets.forEach(set => {
      const dbRecord = hanziProgress.bySet[set.key];
      const progressIds = dbRecord?.readIds ?? [];
      if (progressIds.length > 0) {
        window.localStorage.setItem(`hanzi_read_progress:${set.key}`, JSON.stringify(progressIds));
      } else {
        window.localStorage.removeItem(`hanzi_read_progress:${set.key}`);
      }
    });
  }, [sets, hanziProgress]);

  return (
    <section className="flex flex-col gap-5">
      {guestModeActive && (
        <GuestLimitBanner message="Mode tamu: 3 sesi pertama kalimat HSK 1 terbuka. Masuk gratis untuk membuka semua sesi." />
      )}
      <HskLevelFilter
        levels={levels}
        selectedLevel={effectiveLevel}
        onChange={setSelectedLevel}
        unlockedLevels={effectiveUnlockedHSK ?? undefined}
      />

      {isLevelLocked ? (
        <p className="py-12 text-center text-sm text-muted-foreground">{lockedLevelMessage(effectiveLevel)}</p>
      ) : visibleSets.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Belum ada set kalimat untuk HSK {effectiveLevel}.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleSets.map((set, index) => {
            // Unlock logic: cek deck dengan ID = unlock_after memiliki score quiz >= 80%
            const isUnlockedByQuiz = set.unlock_after === 0
              ? true
              : (quizScores[String(set.unlock_after)] ?? 0) >= 80;

            const isLocked = developerMode.enabled
              ? false
              : guestModeActive
                ? !guestAllowedKeys.has(set.key)
                : !isUnlockedByQuiz;

            const cardInner = (
              <Card className={`flex h-full flex-col border-border/50 bg-card/50 backdrop-blur-sm transition-all ${isLocked ? "opacity-55" : "hover:border-primary/40 hover:shadow-md hover:shadow-primary/5"}`}>
                <CardContent className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-3">
                    <Badge
                      variant="outline"
                      className="border-primary/30 bg-primary/10 text-[10px] text-primary"
                    >
                      {set.badge || `HSK ${set.hsk_level}`}
                    </Badge>
                    {isLocked ? (
                      <Badge variant="secondary" className="gap-1 border-transparent bg-muted text-[10px] uppercase text-muted-foreground">
                        <Lock className="h-3 w-3" />
                        Kunci
                      </Badge>
                    ) : readCounts[set.key] >= set.itemCount &&
                      set.itemCount > 0 ? (
                      <Badge
                        variant="outline"
                        className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
                      >
                        Selesai
                      </Badge>
                    ) : readCounts[set.key] > 0 ? (
                      <Badge
                        variant="secondary"
                        className="bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400"
                      >
                        {readCounts[set.key]}/{set.itemCount}
                      </Badge>
                    ) : null}
                  </div>
                  <h3 className="mb-1 mt-3 text-sm font-bold leading-tight transition-colors group-hover:text-primary">
                    {set.title}
                  </h3>
                  <p className="mt-3 mb-4 min-h-10 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {set.description ?? ""}
                  </p>
                  <span data-slot="button" data-bottom-accent={isLocked ? "off" : "on"} className={buttonVariants({ className: `mt-auto w-full whitespace-nowrap px-1.5 text-xs ${isLocked ? "bg-muted text-muted-foreground" : ""}` })}>
                    {isLocked ? "Terkunci" : "Buka"}
                  </span>
                </CardContent>
              </Card>
            );

            if (isLocked) {
              return (
                <div
                  key={set.key}
                  className="block cursor-pointer"
                  onClick={() => {
                    if (guestModeActive) {
                      setGuestPromptOpen(true);
                      return;
                    }
                    const requiredDeckId = set.unlock_after;
                    const deckScore = quizScores[String(requiredDeckId)];
                    if (deckScore !== undefined && deckScore < 80) {
                      toast.error(
                        <>
                          Selesaikan <strong>Deck {requiredDeckId}</strong> dengan nilai <strong>minimal 80%</strong> untuk membuka set Membaca ini. Nilai Anda: {deckScore}%
                        </>
                      )
                    } else {
                      toast.error(
                        <>
                          Selesaikan <strong>Deck {requiredDeckId}</strong> dengan nilai <strong>minimal 80%</strong> untuk membuka set Membaca ini.
                        </>
                      )
                    }
                  }}
                >
                  {cardInner}
                </div>
              );
            }

            return (
              <Link
                key={set.key}
                href={`/dashboard/flashcard/cumulative/${set.key}`}
                className="group block"
              >
                {cardInner}
              </Link>
            );
          })}
        </div>
      )}

      {guestPromptOpen && (
        <GuestLoginPrompt
          mode="locked"
          description="Tanpa akun, kamu bisa mencoba 3 sesi kalimat pertama HSK 1. Masuk gratis untuk membuka seluruh latihan kalimat dan menyimpan progresmu."
          onBack={() => setGuestPromptOpen(false)}
        />
      )}
    </section>
  );
}
