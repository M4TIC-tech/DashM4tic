import assert from "node:assert/strict";
import { test } from "node:test";
import { arcPath, fullRingPath, polarToCartesian, rangeFraction } from "./polar-geometry.js";

test("polar coordinates start at twelve o'clock and preserve six-decimal SVG formatting", () => {
  assert.equal(polarToCartesian(50, 50, 44, -Math.PI / 2), "50 6");
  assert.equal(polarToCartesian(50, 50, 44, 0), "94 50");
  assert.equal(polarToCartesian(50, 50, 44, Math.PI / 2), "50 94");
  assert.equal(polarToCartesian(0, 0, 1, Math.PI / 4), "0.707107 0.707107");
});

test("open arcs, annular segments, and pie wedges use the correct contour and large-arc flags", () => {
  assert.equal(arcPath(50, 50, 44, 0, 0), "");
  assert.match(arcPath(50, 50, 44, 0, Math.PI * 1.5), /A 44 44 0 1 1/u);
  const ring = arcPath(50, 50, 44, -Math.PI / 2, Math.PI / 2, 26.4);
  assert.equal(ring, "M 50 6 A 44 44 0 0 1 50 94 L 50 76.4 A 26.4 26.4 0 0 0 50 23.6 Z");
  const pie = arcPath(50, 50, 44, -Math.PI / 2, Math.PI / 2, 0);
  assert.equal(pie, "M 50 6 A 44 44 0 0 1 50 94 L 50 50 Z");
});

test("complete rings and disks use two half-arcs for each nonzero contour", () => {
  assert.equal((fullRingPath(50, 50, 44, 26.4).match(/ A /gu) ?? []).length, 4);
  assert.equal((fullRingPath(50, 50, 44, 0).match(/ A /gu) ?? []).length, 2);
  assert.equal(arcPath(50, 50, 44, -Math.PI / 2, Math.PI * 1.5, 26.4), fullRingPath(50, 50, 44, 26.4));
  const open = arcPath(50, 50, 44, 0, Math.PI * 2);
  assert.equal((open.match(/ A /gu) ?? []).length, 2);
  assert.ok(!open.endsWith("Z"));
});

test("geometry rejects invalid radii, non-finite coordinates, reversed arcs, and overflowing points", () => {
  assert.throws(() => fullRingPath(50, 50, 44, 44), /radii/u);
  assert.throws(() => arcPath(50, 50, 44, 1, 0, 20), /Invalid polar/u);
  assert.throws(() => polarToCartesian(0, 0, -1, 0), /non-negative/u);
  assert.throws(() => polarToCartesian(Infinity, 0, 1, 0), /finite/u);
  assert.throws(() => polarToCartesian(Number.MAX_VALUE, 0, Number.MAX_VALUE, 0), /overflow/u);
});

test("range fractions support negative minima and large finite ranges without overflow", () => {
  assert.equal(rangeFraction(-25, -50, 50), 0.25);
  assert.equal(rangeFraction(0, -Number.MAX_VALUE, Number.MAX_VALUE), 0.5);
  assert.equal(rangeFraction(Number.MAX_VALUE / 2, 0, Number.MAX_VALUE), 0.5);
  assert.equal(rangeFraction(0, 0, 100), 0); assert.equal(rangeFraction(100, 0, 100), 1);
  assert.throws(() => rangeFraction(1, 0, 0), /max > min/u);
});
