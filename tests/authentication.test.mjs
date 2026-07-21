import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, hashToken, normalizeEmail, validatePassword, validateRegistration, verifyPassword } from "../app/api/_lib/auth.ts";

test("registration validates names, emails and password strength",()=>{
  assert.equal(validateRegistration({name:"Riya Sharma",email:"RIYA@example.com",password:"Recruit9"}),null);
  assert.match(validateRegistration({name:"R",email:"invalid",password:"short"})??"",/full name/i);
  assert.equal(normalizeEmail("  USER@Example.COM "),"user@example.com");
});

test("password hashes verify without storing the plaintext password",async()=>{
  const stored=await hashPassword("SecurePass9");
  assert.notEqual(stored.hash,"SecurePass9");
  assert.equal(await verifyPassword("SecurePass9",stored.salt,stored.hash),true);
  assert.equal(await verifyPassword("WrongPass9",stored.salt,stored.hash),false);
});

test("password reset validation and token hashing are deterministic",async()=>{
  assert.equal(validatePassword("SecurePass9"),null);
  assert.match(validatePassword("short")??"",/8 characters/i);
  assert.equal(await hashToken("one-time-token"),await hashToken("one-time-token"));
  assert.notEqual(await hashToken("one-time-token"),"one-time-token");
});
