import type { EmploymentPeriod } from "./experience.ts";
import { canonicalSkill, cleanSkills } from "./scoring.ts";

export type EmploymentEntry=EmploymentPeriod&{company:string;title:string;location:string;description:string;achievements:string[];skills:string[]};
export type ProjectEntry={name:string;role:string;description:string;startDate:string;endDate:string;skills:string[];highlights:string[];links:string[]};
export type EducationEntry={institution:string;degree:string;field:string;startDate:string;endDate:string;details:string};
export type CertificationEntry={name:string;issuer:string;date:string};
export type ProfileLink={label:string;url:string};
export type ResumeExtraction={name:string;email:string;phone:string;location:string;headline:string;currentRole:string;summary:string;listedSkills:string[];skills:string[];experienceYears:number;employmentHistory:EmploymentEntry[];projects:ProjectEntry[];education:EducationEntry[];certifications:CertificationEntry[];links:ProfileLink[];achievements:string[];languages:string[]};

const stringItems={type:"STRING"};
const stringArray={type:"ARRAY",items:stringItems};

export const resumeProfileSchema={
  type:"OBJECT",required:["name","email","phone","location","headline","currentRole","summary","skills","experienceYears","employmentHistory","projects","education","certifications","links","achievements","languages"],
  properties:{
    name:{type:"STRING"},email:{type:"STRING"},phone:{type:"STRING"},location:{type:"STRING"},headline:{type:"STRING"},currentRole:{type:"STRING"},summary:{type:"STRING"},skills:stringArray,experienceYears:{type:"NUMBER"},
    employmentHistory:{type:"ARRAY",items:{type:"OBJECT",required:["company","title","location","startDate","endDate","description","achievements","skills"],properties:{company:{type:"STRING"},title:{type:"STRING"},location:{type:"STRING"},startDate:{type:"STRING"},endDate:{type:"STRING"},description:{type:"STRING"},achievements:stringArray,skills:stringArray}}},
    projects:{type:"ARRAY",items:{type:"OBJECT",required:["name","role","description","startDate","endDate","skills","highlights","links"],properties:{name:{type:"STRING"},role:{type:"STRING"},description:{type:"STRING"},startDate:{type:"STRING"},endDate:{type:"STRING"},skills:stringArray,highlights:stringArray,links:stringArray}}},
    education:{type:"ARRAY",items:{type:"OBJECT",required:["institution","degree","field","startDate","endDate","details"],properties:{institution:{type:"STRING"},degree:{type:"STRING"},field:{type:"STRING"},startDate:{type:"STRING"},endDate:{type:"STRING"},details:{type:"STRING"}}}},
    certifications:{type:"ARRAY",items:{type:"OBJECT",required:["name","issuer","date"],properties:{name:{type:"STRING"},issuer:{type:"STRING"},date:{type:"STRING"}}}},
    links:{type:"ARRAY",items:{type:"OBJECT",required:["label","url"],properties:{label:{type:"STRING"},url:{type:"STRING"}}}},
    achievements:stringArray,languages:stringArray,
  },
};

const text=(value:unknown)=>typeof value==="string"?value.trim():"";
const list=(value:unknown,limit=30)=>Array.isArray(value)?value.map(text).filter(Boolean).slice(0,limit):[];
const records=(value:unknown)=>Array.isArray(value)?value.filter((item):item is Record<string,unknown>=>Boolean(item)&&typeof item==="object"):[];

export function normalizeResumeExtraction(value:unknown):ResumeExtraction{
  const source=value&&typeof value==="object"?value as Record<string,unknown>:{};
  const employmentHistory=records(source.employmentHistory).map(item=>({company:text(item.company),title:text(item.title),location:text(item.location),startDate:text(item.startDate),endDate:text(item.endDate),description:text(item.description),achievements:list(item.achievements,12),skills:cleanSkills(item.skills,30)}));
  const projects=records(source.projects).map(item=>({name:text(item.name),role:text(item.role),description:text(item.description),startDate:text(item.startDate),endDate:text(item.endDate),skills:cleanSkills(item.skills,30),highlights:list(item.highlights,12),links:list(item.links,10)}));
  const education=records(source.education).map(item=>({institution:text(item.institution),degree:text(item.degree),field:text(item.field),startDate:text(item.startDate),endDate:text(item.endDate),details:text(item.details)}));
  const certifications=records(source.certifications).map(item=>({name:text(item.name),issuer:text(item.issuer),date:text(item.date)}));
  const links=records(source.links).map(item=>({label:text(item.label),url:text(item.url)})).filter(item=>item.url);
  const listedSkills=cleanSkills(source.skills,60);const skills=cleanSkills([...listedSkills,...employmentHistory.flatMap(item=>item.skills),...projects.flatMap(item=>item.skills)],60);
  return {name:text(source.name),email:text(source.email),phone:text(source.phone),location:text(source.location),headline:text(source.headline),currentRole:text(source.currentRole),summary:text(source.summary),listedSkills,skills,experienceYears:Math.max(0,Number(source.experienceYears)||0),employmentHistory,projects,education,certifications,links,achievements:list(source.achievements,20),languages:list(source.languages,20)};
}

export function buildSkillEvidence(profile:ResumeExtraction,matchedSkills:string[]){
  return matchedSkills.map(skill=>{
    const key=canonicalSkill(skill);const sources:string[]=[];
    if(profile.listedSkills.some(item=>canonicalSkill(item)===key))sources.push("Résumé skills");
    for(const role of profile.employmentHistory)if(role.skills.some(item=>canonicalSkill(item)===key))sources.push(`Experience: ${role.company||role.title}`);
    for(const project of profile.projects)if(project.skills.some(item=>canonicalSkill(item)===key))sources.push(`Project: ${project.name}`);
    return {skill,sources:[...new Set(sources)].slice(0,5)};
  });
}
