const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("../js/main.js"), "utf8");

for (const [scenario, motion] of [
  ["old cached motion script", { initLenis() {} }],
  ["missing motion script", undefined],
  ["failed motion initializer", { initFieldMotion() { throw new Error("Animation failed"); } }]
]) {
  test("dashboard starts with " + scenario, () => {
    const started = [];
    const app = {
      motion, CONFIG: {}, bus: { on() {} },
      api: { token: () => true, startPolling: () => started.push("polling") }
    };
    for (const name of ["scan", "water", "advisory", "weather"]) {
      app[name] = { init: () => started.push(name) };
    }
    vm.runInNewContext(source, {
      KRISHI: app, document: { readyState: "complete", getElementById: () => null },
      location: { hostname: "localhost" }, setInterval() {}
    });
    assert.deepEqual(started, ["scan", "water", "advisory", "weather", "polling"]);
    const yieldDisplay = {};
    app.motion.tickNumber(yieldDisplay, 1.33, 2);
    assert.equal(yieldDisplay.textContent, "1.33");
  });
}
