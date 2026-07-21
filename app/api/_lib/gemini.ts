export type GeminiPayload={
  candidates?:Array<{content?:{parts?:Array<{text?:string}>}}>;
  error?:{message?:string;status?:string;code?:number};
  usageMetadata?:{promptTokenCount?:number;candidatesTokenCount?:number;totalTokenCount?:number};
};

type FetchLike=(input:string|URL|Request,init?:RequestInit)=>Promise<Response>;
type GeminiOptions={
  fetchFn?:FetchLike;
  sleep?:((milliseconds:number)=>Promise<void>);
  models?:readonly string[];
  attemptsPerModel?:number;
};

export type GeminiResult=
  |{ok:true;payload:GeminiPayload;model:string;attempts:number;durationMs:number}
  |{ok:false;error:string;status:number;retryAfter?:string;attempts:number;durationMs:number};

const DEFAULT_MODELS=["gemini-2.5-flash","gemini-2.5-flash-lite"] as const;
const TRANSIENT_STATUSES=new Set([408,429,500,502,503,504]);
const wait=(milliseconds:number)=>new Promise<void>(resolve=>setTimeout(resolve,milliseconds));

async function readPayload(response:Response):Promise<GeminiPayload>{
  try{return await response.json() as GeminiPayload}catch{return {}}
}

export async function generateGeminiContent(apiKey:string,body:Record<string,unknown>,options:GeminiOptions={}):Promise<GeminiResult>{
  const started=performance.now();
  const fetchFn=options.fetchFn??fetch;
  const sleep=options.sleep??wait;
  const models=options.models?.length?options.models:DEFAULT_MODELS;
  const attemptsPerModel=Math.max(1,options.attemptsPerModel??2);
  let transientFailures=0;
  let attempts=0;

  for(const model of models){
    for(let attempt=0;attempt<attemptsPerModel;attempt++){
      attempts++;
      try{
        const response=await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{
          method:"POST",
          headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},
          body:JSON.stringify(body),
        });
        const payload=await readPayload(response);
        if(response.ok)return {ok:true,payload,model,attempts,durationMs:Math.round(performance.now()-started)};
        if(!TRANSIENT_STATUSES.has(response.status))return {ok:false,error:payload.error?.message??"Gemini rejected the request.",status:response.status,attempts,durationMs:Math.round(performance.now()-started)};
      }catch{
        // Network interruptions are retried through the same bounded path.
      }

      transientFailures++;
      const moreAttempts=attempt+1<attemptsPerModel||model!==models.at(-1);
      if(moreAttempts){
        const delay=Math.min(3000,750*(2**Math.min(transientFailures-1,2)))+Math.floor(Math.random()*200);
        await sleep(delay);
      }
    }
  }

  return {ok:false,error:"The AI service is busy after several attempts. Please retry shortly.",status:503,retryAfter:"10",attempts,durationMs:Math.round(performance.now()-started)};
}
