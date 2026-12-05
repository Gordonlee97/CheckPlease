// jsdom doesn't provide structuredClone, which fake-indexeddb uses to store
// records. The sessions we persist are plain JSON, so this stand-in is enough.
if (typeof globalThis.structuredClone !== 'function') {
  globalThis.structuredClone = <T>(value: T): T => JSON.parse(JSON.stringify(value))
}

// The jsdom gaps ui-sdk's dialogs touch (its testing guide lists these)
if (typeof window !== 'undefined') {
  Element.prototype.getAnimations = () => []
  Element.prototype.checkVisibility = () => true
  Element.prototype.scrollIntoView = function () {}
  HTMLElement.prototype.showPopover = function () {}
  HTMLElement.prototype.hidePopover = function () {}
  performance.getEntriesByType ??= () => []
  // Drawers measure themselves; jsdom has no layout to report
  window.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

export {}
