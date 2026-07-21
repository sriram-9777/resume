import assert from "node:assert/strict";
import test from "node:test";
import { createAccessToken } from "../app/api/_lib/jwt.ts";

test("integration JWT has the expected signed structure and short expiry",async()=>{
  const token=await createAccessToken({id:"user-1",displayName:"Sam",email:"sam@example.com",workspaceId:"workspace-1",workspaceRole:"Owner",accountType:"Recruiter"},"a-secure-test-secret-that-is-longer-than-32-bytes",1_700_000_000);
  const [header,payload,signature]=token.split(".");assert.ok(header&&payload&&signature);
  const claims=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));assert.equal(claims.sub,"user-1");assert.equal(claims.exp-claims.iat,900);assert.equal(claims.aud,"recruitai-api");
});

test("integration JWT refuses weak signing secrets",async()=>{
  await assert.rejects(()=>createAccessToken({id:"1",displayName:"A",email:"a@example.com",workspaceId:null,workspaceRole:null,accountType:"Candidate"},"weak"),/32 characters/);
});
