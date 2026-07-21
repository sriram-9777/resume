/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const started=performance.now();
    const requestId=request.headers.get("x-request-id")??crypto.randomUUID();
    const url = new URL(request.url);
    if(url.pathname.startsWith("/api/")&&!['GET','HEAD','OPTIONS'].includes(request.method)){
      const contentLength=Number(request.headers.get("content-length")??0);const multipart=request.headers.get("content-type")?.includes("multipart/form-data");const maximum=multipart?6*1024*1024:1024*1024;
      if(contentLength>maximum)return Response.json({error:"Request body is too large.",requestId},{status:413,headers:{"X-Request-Id":requestId,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
    }

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    let response:Response;
    try{response=await handler.fetch(request, env, ctx)}catch(error){console.error(JSON.stringify({level:"error",event:"unhandled_request",requestId,method:request.method,path:url.pathname,message:error instanceof Error?error.message:"Unknown error"}));return Response.json({error:"Unexpected server error.",requestId},{status:500,headers:{"X-Request-Id":requestId}})}
    const secured=new Response(response.body,response);
    secured.headers.set("Content-Security-Policy","default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:");
    secured.headers.set("Referrer-Policy","strict-origin-when-cross-origin");
    secured.headers.set("X-Content-Type-Options","nosniff");
    secured.headers.set("X-Frame-Options","DENY");
    secured.headers.set("Permissions-Policy","camera=(), microphone=(), geolocation=(), payment=()");
    secured.headers.set("X-Request-Id",requestId);
    secured.headers.set("Server-Timing",`app;dur=${(performance.now()-started).toFixed(1)}`);
    if(url.pathname.startsWith("/api/")&&!url.pathname.startsWith("/api/health/"))secured.headers.set("Cache-Control","private, no-store");
    if(new URL(request.url).protocol==="https:")secured.headers.set("Strict-Transport-Security","max-age=31536000; includeSubDomains");
    console.log(JSON.stringify({level:"info",event:"request",requestId,method:request.method,path:url.pathname,status:secured.status,durationMs:Number((performance.now()-started).toFixed(1))}));
    return secured;
  },
};

export default worker;
