export const MAX_RESUME_SIZE = 5 * 1024 * 1024;

export function validateAnalyzePayload(body: Record<string, unknown>): string | null {
  return Number(body.candidateId) > 0 ? null : "candidateId is required";
}

export function validateWorkspacePayload(body: Record<string, unknown>): string | null {
  const kind = String(body.kind ?? "");
  if (kind === "job" && (![body.title, body.department, body.location].every((value) => String(value ?? "").trim()))) {
    return "Title, department and location are required.";
  }
  if (kind === "candidate" && (![body.name, body.email, body.role].every((value) => String(value ?? "").trim()))) {
    return "Name, email and role are required.";
  }
  if (kind === "interview" && (!Number(body.candidateId) || !String(body.scheduledAt ?? ""))) {
    return "Candidate and date are required.";
  }
  return ["job", "candidate", "interview", "seed"].includes(kind) ? null : "Unknown record type.";
}

export function validateResumeFile(file: File | null, jobId: number): { message: string; status: number } | null {
  if (!file) return { message: "Choose a PDF résumé.", status: 400 };
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return { message: "Only PDF résumés are supported in this release.", status: 415 };
  }
  if (file.size <= 0 || file.size > MAX_RESUME_SIZE) {
    return { message: "Résumé must be between 1 byte and 5 MB.", status: 413 };
  }
  if (!jobId) return { message: "Select the job this candidate is applying for.", status: 400 };
  return null;
}
