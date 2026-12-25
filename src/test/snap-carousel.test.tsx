import * as React from "react"
import { render, screen, fireEvent } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { SnapCarousel, projectCarouselIndex } from "@/components/ui/snap-carousel"

describe("projectCarouselIndex", () => {
  it("clamps safely at boundaries and when step is zero", () => {
    expect(projectCarouselIndex(0, 0, -500, 5, 0.14, 1, 2)).toBe(2)
    expect(projectCarouselIndex(120, 300, 800, 5)).toBe(0)
    expect(projectCarouselIndex(-1500, 300, -800, 5)).toBe(4)
  })

  it("projects one slide forward or back on swipe velocity", () => {
    expect(projectCarouselIndex(-40, 300, -1200, 5)).toBe(1)
    expect(projectCarouselIndex(-300, 300, 1200, 5)).toBe(0)
  })
})

describe("SnapCarousel", () => {
  it("renders slides, updates pill dots, and stops at first and last slide", () => {
    render(
      <SnapCarousel label="Sesi hari ini">
        <div>Kartu 1</div>
        <div>Kartu 2</div>
        <div>Kartu 3</div>
      </SnapCarousel>,
    )

    const tabs = screen.getAllByRole("tab")
    expect(tabs).toHaveLength(3)
    expect(tabs[0].getAttribute("aria-selected")).toBe("true")
    expect(tabs[0].getAttribute("data-bottom-accent")).toBe("off")

    const slide1 = screen.getByRole("group", { name: "Kartu 1 dari 3" })
    const slide2 = screen.getByRole("group", { name: "Kartu 2 dari 3" })
    const slide3 = screen.getByRole("group", { name: "Kartu 3 dari 3" })
    expect(slide1.getAttribute("data-active")).toBe("true")
    expect(slide2.getAttribute("data-active")).toBe("false")

    const viewport = screen.getByRole("group", { name: "Sesi hari ini" })
    // Clamped at the first card
    fireEvent.keyDown(viewport, { key: "ArrowLeft" })
    expect(tabs[0].getAttribute("aria-selected")).toBe("true")

    fireEvent.click(tabs[2])
    expect(tabs[2].getAttribute("aria-selected")).toBe("true")
    expect(slide1.getAttribute("data-active")).toBe("false")
    expect(slide3.getAttribute("data-active")).toBe("true")

    // Clamped at the last card; moving backward returns to previous slide
    fireEvent.keyDown(viewport, { key: "ArrowRight" })
    expect(tabs[2].getAttribute("aria-selected")).toBe("true")
    fireEvent.keyDown(viewport, { key: "ArrowLeft" })
    expect(tabs[1].getAttribute("aria-selected")).toBe("true")
    expect(slide2.getAttribute("data-active")).toBe("true")
  })
})
