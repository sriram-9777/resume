import assert from "node:assert/strict";
import test from "node:test";
import { experienceYearsFromPeriods } from "../app/api/_lib/experience.ts";
test("counts May 2025 to present as one year in July 2026",()=>assert.equal(experienceYearsFromPeriods([{startDate:"2025-05",endDate:"Present"}],new Date("2026-07-21T00:00:00Z")),1));
test("merges overlapping employment periods",()=>assert.equal(experienceYearsFromPeriods([{startDate:"2024-01",endDate:"2024-12"},{startDate:"2024-06",endDate:"2025-01"}]),1));
