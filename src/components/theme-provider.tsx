"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"

export { useTheme }

const PUBLIC_LIGHT_ROUTES = new Set(["/", "/login", "/terms", "/privacy"])

export function ThemeProvider({
  children,
  forcedTheme,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  const pathname = usePathname()
  const activeForcedTheme = PUBLIC_LIGHT_ROUTES.has(pathname)
    ? "light"
    : forcedTheme

  return (
    <NextThemesProvider forcedTheme={activeForcedTheme} {...props}>
      {children}
    </NextThemesProvider>
  )
}
