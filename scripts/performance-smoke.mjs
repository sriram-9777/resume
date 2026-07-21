const base=(process.env.RECRUITAI_BASE_URL??"http://localhost:3000").replace(/\/$/,"");
const runs=Number(process.env.PERF_RUNS??25);const paths=["/login","/api/health/live"];
let failed=false;
for(const path of paths){const samples=[];for(let index=0;index<runs;index++){const started=performance.now();const response=await fetch(`${base}${path}`);samples.push(performance.now()-started);if(!response.ok){failed=true;console.error(`${path} returned ${response.status}`)}}samples.sort((a,b)=>a-b);const percentile=value=>samples[Math.min(samples.length-1,Math.ceil(samples.length*value)-1)];console.log(JSON.stringify({path,runs,p50Ms:Number(percentile(.5).toFixed(1)),p95Ms:Number(percentile(.95).toFixed(1)),maxMs:Number(samples.at(-1).toFixed(1))}))}
if(failed)process.exitCode=1;
