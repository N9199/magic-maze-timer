import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const events = {};
const ctx = vm.createContext({Response,Request,URL,self:{registration:{scope:"https://example.test/app/"},addEventListener:(key,fn)=>events[key]=fn}});
vm.runInContext(readFileSync(new URL("../site/sw.js",import.meta.url),"utf8"),ctx);
const bytes = new Uint8Array([0,1,2,3,4,5]);
test("offline audio serves inclusive range and suffix reads",async()=>{
  const r=await ctx.rangeResponse(new Response(bytes),"bytes=2-4");
  assert.equal(r.status,206);
  assert.equal(r.headers.get("Content-Range"),"bytes 2-4/6");
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes.slice(2,5));
  const suffix=await ctx.rangeResponse(new Response(bytes),"bytes=-2");
  assert.deepEqual(new Uint8Array(await suffix.arrayBuffer()),bytes.slice(4));
});
test("offline audio handles open and invalid ranges",async()=>{
  const r=await ctx.rangeResponse(new Response(bytes),"bytes=3-");
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes.slice(3));
  for (const range of ["bytes=6-","bytes=4-2","bytes=-0","bytes=-","garbage"]) {
    const invalid=await ctx.rangeResponse(new Response(bytes),range);
    assert.equal(invalid.status,416);
    assert.equal(invalid.headers.get("Content-Range"),"bytes */6");
  }
});
