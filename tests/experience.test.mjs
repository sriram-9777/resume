import assert from "node:assert/strict";
import test from "node:test";
import { experienceYearsFromPeriods } from "../app/api/_lib/experience.ts";
test("preserves fractional experience from May 2025 to July 2026",()=>assert.equal(experienceYearsFromPeriods([{startDate:"2025-05",endDate:"Present"}],new Date("2026-07-21T00:00:00Z")),1.3));
test("merges overlapping employment periods without double counting",()=>assert.equal(experienceYearsFromPeriods([{startDate:"2024-01",endDate:"2024-12"},{startDate:"2024-06",endDate:"2025-01"}],new Date("2025-01-15T00:00:00Z")),1.1));
