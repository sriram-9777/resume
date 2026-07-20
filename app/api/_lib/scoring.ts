export type ScoringJob = { skills: string; min_experience: number };

export function parseSkills(value: string): string[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function cleanSkills(value: unknown, limit = 20): string[] {
  const source = Array.isArray(value) ? value : String(value ?? "").split(",");
  return [...new Set(source.map((item) => String(item).trim()).filter(Boolean))].slice(0, limit);
}

export function scoreCandidate(candidateSkills: string[], experience: number, job?: ScoringJob): number {
  if (!job) return 50;
  const required = parseSkills(job.skills).map((skill) => skill.toLowerCase());
  const owned = candidateSkills.map((skill) => skill.toLowerCase());
  const skillScore = required.length
    ? required.filter((skill) => owned.includes(skill)).length / required.length
    : 0.7;
  const experienceScore = job.min_experience ? Math.min(Math.max(experience, 0) / job.min_experience, 1) : 1;
  return Math.max(1, Math.min(99, Math.round(skillScore * 75 + experienceScore * 25)));
}
