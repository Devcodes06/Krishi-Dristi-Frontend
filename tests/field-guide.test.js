const test = require("node:test");
const assert = require("node:assert/strict");
global.window = global;
global.location = { search: "" };
require("../js/config.js");
require("../js/field-guide.js");
const map = require("../maps/west-bengal.json");
const { locate, season } = KRISHI.fieldGuide;
const at = (latitude, longitude, accuracy = 15) => locate(map, { latitude, longitude, accuracy });

test("calendar uses India midnight and the main growing seasons", () => {
  const months = Array.from({length: 12}, (_, i) => season(new Date(Date.UTC(2026, i, 10))));
  assert.deepEqual(months, "Rabi Rabi Rabi Summer Summer Kharif Kharif Kharif Kharif Kharif Rabi Rabi".split(" "));
  assert.equal(season(new Date("2026-10-31T18:29Z")), "Kharif");
  assert.equal(season(new Date("2026-10-31T18:30Z")), "Rabi");
});

test("West Bengal locations and model spellings", () => {
  assert.equal(Object.keys(map).length, 23);
  assert.equal(at(23.2324, 87.0715).district, "Bankura");
  assert.equal(at(22.9, 88.2).district, "Hooghly");
  assert.equal(at(22.57, 88.36).district, "Kolkata");
  assert.equal(at(25, 88.14).district, "Malda");
});

test("only Purba Bardhaman uses the model’s Bardhaman alias", () => {
  assert.deepEqual(at(23.2324, 87.8615), {name: "Purba Bardhaman", district: " Bardhaman"});
  assert.deepEqual(at(23.68, 86.98), {name: "Paschim Bardhaman", district: null});
});

test("outside, inaccurate and border fixes do not select a district", () => {
  assert.equal(at(28.6, 77.2).district, null);
  assert.ok(at(23.2324, 87.0715, 80000).uncertain);
  const [lon, lat] = map.Bankura[0][0][0];
  assert.ok(at(lat, lon).uncertain);
});

test("holes and separate islands", () => {
  const square = n => [[n,n],[n+1,n],[n+1,n+1],[n,n+1],[n,n]];
  const islands = { Bankura: [[square(1),square(1).map(pair => pair.map(x => x/2+0.75))],[square(3)]] };
  const point = x => locate(islands, {latitude:x,longitude:x,accuracy:10}).district;
  assert.equal(point(1.5), null);
  assert.equal(point(1.1), "Bankura");
  assert.equal(point(3.5), "Bankura");
});
