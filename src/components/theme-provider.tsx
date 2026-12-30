"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"

export { useTheme }

export function ThemeProvider({
  children,
  forcedTheme,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  const pathname = usePathname()
  const activeForcedTheme =
    pathname === "/" || pathname === "/login" ? "light" : forcedTheme

  return (
    <NextThemesProvider forcedTheme={activeForcedTheme} {...props}>
      {children}
    </NextThemesProvider>
  )
}
