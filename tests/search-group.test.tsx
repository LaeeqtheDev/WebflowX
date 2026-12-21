// @vitest-environment jsdom
/// <reference types="vite/client" />
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { Command, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "../src/components/ui/command"

// The search box lists server-matched messages under their own group. The box's own text filter must not hide them, whatever
// the typed text is (their value is just an id). This guards that, with the group force-mounted and with only the items.
beforeAll(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  Element.prototype.scrollIntoView = () => {}
})
afterEach(cleanup)

const box = (groupForceMount: boolean) => (
  <Command>
    <CommandInput value="roadmap" onValueChange={() => {}} />
    <CommandList>
      <CommandGroup heading="Channels"><CommandItem value="channel general">general</CommandItem></CommandGroup>
      <CommandSeparator alwaysRender />
      <CommandGroup heading="Messages" forceMount={groupForceMount}>
        <CommandItem forceMount value="message abc">Olivia: the open quarterly roadmap</CommandItem>
      </CommandGroup>
    </CommandList>
  </Command>
)

describe("search box message results", () => {
  it("shows server-matched messages even though their value never matches the typed text", () => {
    render(box(true))
    expect(screen.getByText("Messages")).toBeTruthy()
    expect(screen.getByText(/the open quarterly roadmap/)).toBeTruthy()
    expect(screen.queryByText("general")).toBeNull() // local items are still filtered by what was typed
  })

  it("also shows them when only the items are force-mounted (the group is not relied on to stay visible)", () => {
    render(box(false))
    expect(screen.getByText(/the open quarterly roadmap/)).toBeTruthy()
  })
})
