export const MAX_RESUME_SIZE = 5 * 1024 * 1024;
const UNSAFE_PDF_MARKERS=["/JavaScript","/JS","/OpenAction","/Launch","/EmbeddedFile"];

export function validatePdfBytes(bytes:ArrayBuffer):string|null{
  const data=new Uint8Array(bytes);
  if(data.length<5||new TextDecoder().decode(data.slice(0,5))!=="%PDF-")return "The uploaded file is not a valid PDF.";
  const searchable=new TextDecoder("latin1").decode(data);
  if(UNSAFE_PDF_MARKERS.some(marker=>searchable.includes(marker)))return "PDFs containing scripts, launch actions, or embedded files are not allowed.";
  return null;
}

export function validateAnalyzePayload(body: Record<string, unknown>): string | null {
  return Number(body.candidateId) > 0 ? null : "candidateId is required";
}

export type ValidatedAnalysis={summary:string;strengths:string[];risks:string[];recommendation:"Strong yes"|"Yes"|"Consider"|"No";recommendationReason:string;technicalQuestions:string[];behavioralQuestions:string[]};
export function parseAnalysis(value:unknown):ValidatedAnalysis|null{
  if(!value||typeof value!=="object")return null;const item=value as Record<string,unknown>;const recommendations=["Strong yes","Yes","Consider","No"];
  const strings=(entry:unknown,min:number,max:number)=>Array.isArray(entry)&&entry.length>=min&&entry.length<=max&&entry.every(part=>typeof part==="string"&&part.trim().length>0);
  if(typeof item.summary!=="string"||!item.summary.trim()||typeof item.recommendationReason!=="string"||!item.recommendationReason.trim()||!recommendations.includes(String(item.recommendation)))return null;
  if(!strings(item.strengths,2,5)||!strings(item.risks,1,4)||!strings(item.technicalQuestions,3,5)||!strings(item.behavioralQuestions,2,4))return null;
  return item as ValidatedAnalysis;
}

export type RejectionFeedback={summary:string;missingSkills:string[];experienceGap:string;resumeFormattingIssues:string[];certificationSuggestions:string[];learningResources:string[];improvementRoadmap:string[]};
export function parseRejectionFeedback(value:unknown):RejectionFeedback|null{if(!value||typeof value!=="object")return null;const item=value as Record<string,unknown>;const array=(entry:unknown)=>Array.isArray(entry)&&entry.every(value=>typeof value==="string");if(typeof item.summary!=="string"||typeof item.experienceGap!=="string"||![item.missingSkills,item.resumeFormattingIssues,item.certificationSuggestions,item.learningResources,item.improvementRoadmap].every(array))return null;return item as RejectionFeedback}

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

export const APPLICATION_STATUSES=["Applied","Under Review","AI Analysis","Shortlisted","Interview Scheduled","Selected","Rejected"] as const;
export type ApplicationStatus=(typeof APPLICATION_STATUSES)[number];
const NEXT_APPLICATION_STATUS:Record<Exclude<ApplicationStatus,"Selected"|"Rejected">,ApplicationStatus>={"Applied":"Under Review","Under Review":"AI Analysis","AI Analysis":"Shortlisted","Shortlisted":"Interview Scheduled","Interview Scheduled":"Selected"};

export function validateApplicationTransition(from:unknown,to:unknown):string|null{
  const current=String(from) as ApplicationStatus;const next=String(to) as ApplicationStatus;
  if(!APPLICATION_STATUSES.includes(current)||!APPLICATION_STATUSES.includes(next))return "Invalid application status.";
  if(current===next)return null;
  if(current==="Selected"||current==="Rejected")return `A ${current.toLowerCase()} application is final and cannot be changed.`;
  if(next==="Rejected")return null;
  if(NEXT_APPLICATION_STATUS[current as keyof typeof NEXT_APPLICATION_STATUS]!==next)return `Move this application from ${current} to ${NEXT_APPLICATION_STATUS[current as keyof typeof NEXT_APPLICATION_STATUS]} before selecting ${next}.`;
  return null;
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
