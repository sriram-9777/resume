import { readFile } from "node:fs/promises";

const lock=JSON.parse(await readFile(new URL("../package-lock.json",import.meta.url),"utf8"));const inventory={};
for(const [path,entry] of Object.entries(lock.packages??{})){if(!path.includes("node_modules/")||!entry.version)continue;const name=path.slice(path.lastIndexOf("node_modules/")+13);(inventory[name]??=[]).push(entry.version)}
for(const name of Object.keys(inventory))inventory[name]=[...new Set(inventory[name])];
const response=await fetch("https://registry.npmjs.org/-/npm/v1/security/advisories/bulk",{method:"POST",headers:{"Content-Type":"application/json","User-Agent":"RecruitAI-release-audit"},body:JSON.stringify(inventory)});if(!response.ok)throw new Error(`npm advisory service returned ${response.status}`);const result=await response.json();const blocked=[];
for(const [name,value] of Object.entries(result)){const advisories=Array.isArray(value)?value:[value];for(const advisory of advisories)if(["high","critical"].includes(String(advisory.severity).toLowerCase()))blocked.push({package:name,severity:advisory.severity,title:advisory.title,url:advisory.url,range:advisory.vulnerable_versions??advisory.range})}
if(blocked.length){for(const advisory of blocked)console.error(`${String(advisory.severity).toUpperCase()}: ${advisory.package} ${advisory.range??""} — ${advisory.title} (${advisory.url})`);process.exitCode=1}else console.log(`Dependency audit passed: ${Object.keys(inventory).length} locked packages checked; no high or critical advisories.`);
