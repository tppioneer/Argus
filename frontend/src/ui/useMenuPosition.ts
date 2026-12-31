import { useLayoutEffect, type RefObject } from 'react'

const edge = 8
const gap = 6

// Keep DOM ancestry (theme, dialog focus, nested menus) while escaping overflow clips.
export function useMenuPosition(
  open: boolean,
  trigger: RefObject<HTMLElement | null>,
  panel: RefObject<HTMLElement | null>,
  aboveContainer?: string,
) {
  useLayoutEffect(() => {
    const anchor = trigger.current
    const menu = panel.current
    if (!open || !anchor || !menu) return
    const viewport = window.visualViewport
    menu.showPopover?.()

    function reposition() {
      if (!anchor || !menu) return
      const triggerBox = anchor.getBoundingClientRect()
      const box =
        (aboveContainer && anchor.closest(aboveContainer)?.getBoundingClientRect()) || triggerBox
      const left = (viewport?.offsetLeft ?? 0) + edge
      const top = (viewport?.offsetTop ?? 0) + edge
      const right = left + (viewport?.width ?? document.documentElement.clientWidth) - 2 * edge
      const bottom = top + (viewport?.height ?? document.documentElement.clientHeight) - 2 * edge
      // Viewport measurements are in screen CSS pixels. The popover keeps
      // the effective zoom of its DOM ancestors even in the top layer.
      const zoom = menu.currentCSSZoom || 1
      const style = menu.style
      style.setProperty('--trigger-width', triggerBox.width / zoom + 'px')
      style.maxWidth = Math.max(0, right - left) / zoom + 'px'
      // Measure the unconstrained panel again when a window grows or the anchor moves.
      style.maxHeight = 'none'
      const size = menu.getBoundingClientRect()
      const below = bottom - box.bottom - gap
      const above = box.top - gap - top
      const up =
        (!!aboveContainer && above >= size.height) || (size.height > below && above > below)
      const alignEnd = triggerBox.left + triggerBox.width / 2 > (left + right) / 2
      const x = alignEnd ? triggerBox.right - size.width : triggerBox.left
      const limit = Math.max(0, Math.min(up ? above : below, bottom - top))
      const height = Math.min(size.height, limit)
      const y = up ? box.top - gap - height : box.bottom + gap
      style.left = Math.max(left, Math.min(x, right - size.width)) / zoom + 'px'
      style.top = Math.max(top, Math.min(y, bottom - height)) / zoom + 'px'
      style.maxHeight = limit / zoom + 'px'
    }

    reposition()
    const observer = new ResizeObserver(reposition)
    observer.observe(anchor)
    observer.observe(menu)
    // Scroll within the panel should move the list, not remeasure it. A nested
    // panel still listens for scroll on its own parent.
    function scroll(e: Event) {
      if (e.target instanceof Node && menu?.contains(e.target)) return
      reposition()
    }
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', scroll, true)
    viewport?.addEventListener('resize', reposition)
    viewport?.addEventListener('scroll', reposition)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', scroll, true)
      viewport?.removeEventListener('resize', reposition)
      viewport?.removeEventListener('scroll', reposition)
      if (menu.isConnected) menu.hidePopover?.()
    }
  }, [open, trigger, panel, aboveContainer])
}
