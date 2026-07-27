const assert = require("node:assert/strict");
const layout = require("../content/ai-control-layout.js");

const viewport = { width: 1000, height: 700 };

{
  const result = layout.choosePlacement(
    { left: 80, right: 180, top: 60, bottom: 100, width: 100, height: 40 },
    viewport,
    () => true
  );
  assert.equal(result.mode, "compact");
  assert.equal(result.dock, "right");
  assert.equal(result.left, 187);
  assert.equal(result.width, 28);
}

{
  const result = layout.choosePlacement(
    { left: 80, right: 180, top: 60, bottom: 100, width: 100, height: 40 },
    viewport,
    (candidate) => candidate.dock !== "right"
  );
  assert.equal(result.dock, "left", "the control should move instead of covering a neighbouring field");
  assert.equal(result.left, 45);
}

{
  const result = layout.choosePlacement(
    { left: 100, right: 600, top: 100, bottom: 240, width: 500, height: 140 },
    viewport,
    () => true
  );
  assert.equal(result.mode, "pill");
  assert.equal(result.dock, "inside");
  assert.equal(result.width, 58);
}

{
  const result = layout.choosePlacement(
    { left: 1, right: 999, top: 1, bottom: 45, width: 998, height: 44 },
    viewport,
    () => false
  );
  assert.equal(result.mode, "compact");
  assert.equal(result.dock, "inside");
  assert.ok(result.left + result.width <= viewport.width - 8);
  assert.ok(result.top >= 8);
}

console.log("All adaptive AI control layout tests passed.");
