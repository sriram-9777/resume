import { access, readFile, readdir } from "node:fs/promises";

const failures=[];
const requiredEnvironment=["GEMINI_API_KEY","JWT_SECRET","AUTH_APP_URL"];
const production=process.argv.includes("--production");
const artifact=process.argv.includes("--artifact");
const journal=JSON.parse(await readFile(new URL("../drizzle/meta/_journal.json",import.meta.url),"utf8"));
const sqlFiles=(await readdir(new URL("../drizzle",import.meta.url))).filter(name=>/^\d{4}_.+\.sql$/.test(name)).sort();
const journalFiles=journal.entries.map(entry=>`${entry.tag}.sql`).sort();
for(const file of sqlFiles)if(!journalFiles.includes(file))failures.push(`Migration ${file} is missing from drizzle/meta/_journal.json.`);
for(const file of journalFiles)if(!sqlFiles.includes(file))failures.push(`Migration journal references missing file ${file}.`);
for(let index=0;index<journal.entries.length;index++)if(journal.entries[index].idx!==index)failures.push(`Migration journal index ${journal.entries[index].idx} should be ${index}.`);

const envExample=await readFile(new URL("../.env.example",import.meta.url),"utf8");
for(const name of requiredEnvironment)if(!envExample.includes(`${name}=`))failures.push(`.env.example is missing ${name}.`);
if(production){
  for(const name of requiredEnvironment)if(!process.env[name])failures.push(`Production environment is missing ${name}.`);
  if(process.env.JWT_SECRET&&process.env.JWT_SECRET.length<32)failures.push("JWT_SECRET must contain at least 32 characters.");
  if(process.env.AUTH_APP_URL&&!/^https:\/\//.test(process.env.AUTH_APP_URL))failures.push("AUTH_APP_URL must use HTTPS in production.");
}
if(artifact){
  for(const relative of ["dist/server/index.js","dist/.openai/hosting.json","dist/.openai/drizzle/meta/_journal.json",`dist/.openai/drizzle/${sqlFiles.at(-1)}`]){
    try{await access(new URL(`../${relative}`,import.meta.url))}catch{failures.push(`Build artifact is missing ${relative}.`)}
  }
}

if(failures.length){for(const failure of failures)console.error(`ERROR: ${failure}`);process.exitCode=1}else console.log(`Release preflight passed: ${sqlFiles.length} migrations are journaled${artifact?" and packaged":""}${production?" and production environment is valid":""}.`);
