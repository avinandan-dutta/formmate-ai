(function exposeAiControlLayout(root, factory) {
  const tools = factory();
  root.FormMateAiControlLayout = tools;
  if (typeof module === "object" && module.exports) module.exports = tools;
})(typeof globalThis !== "undefined" ? globalThis : this, function createAiControlLayout() {
  const EDGE_GAP = 7;
  const VIEWPORT_GAP = 8;
  const COMPACT_SIZE = 28;
  const PILL_WIDTH = 58;
  const PILL_HEIGHT = 30;

  function choosePlacement(rect, viewport, isCandidateFree = () => true) {
    const compact = rect.height <= 52 || rect.width < 190;
    if (!compact) return placeLargeFieldControl(rect, viewport);

    const middleTop = rect.top + ((rect.height - COMPACT_SIZE) / 2);
    const candidates = [
      candidate("right", rect.right + EDGE_GAP, middleTop),
      candidate("left", rect.left - COMPACT_SIZE - EDGE_GAP, middleTop),
      candidate("above", rect.right - COMPACT_SIZE, rect.top - COMPACT_SIZE - EDGE_GAP),
      candidate("below", rect.right - COMPACT_SIZE, rect.bottom + EDGE_GAP)
    ];

    const available = candidates.find((item) =>
      isInsideViewport(item, viewport) && isCandidateFree(item)
    );
    if (available) return available;

    return candidate(
      "inside",
      clamp(rect.right - COMPACT_SIZE - 5, VIEWPORT_GAP, viewport.width - COMPACT_SIZE - VIEWPORT_GAP),
      clamp(rect.top + ((rect.height - COMPACT_SIZE) / 2), VIEWPORT_GAP, viewport.height - COMPACT_SIZE - VIEWPORT_GAP)
    );
  }

  function placeLargeFieldControl(rect, viewport) {
    return {
      mode: "pill",
      dock: "inside",
      width: PILL_WIDTH,
      height: PILL_HEIGHT,
      left: clamp(rect.right - PILL_WIDTH - 7, VIEWPORT_GAP, viewport.width - PILL_WIDTH - VIEWPORT_GAP),
      top: clamp(rect.top + 7, VIEWPORT_GAP, viewport.height - PILL_HEIGHT - VIEWPORT_GAP)
    };
  }

  function candidate(dock, left, top) {
    return { mode: "compact", dock, width: COMPACT_SIZE, height: COMPACT_SIZE, left, top };
  }

  function isInsideViewport(item, viewport) {
    return item.left >= VIEWPORT_GAP &&
      item.top >= VIEWPORT_GAP &&
      item.left + item.width <= viewport.width - VIEWPORT_GAP &&
      item.top + item.height <= viewport.height - VIEWPORT_GAP;
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  return Object.freeze({
    choosePlacement,
    constants: Object.freeze({
      EDGE_GAP,
      VIEWPORT_GAP,
      COMPACT_SIZE,
      PILL_WIDTH,
      PILL_HEIGHT
    })
  });
});
