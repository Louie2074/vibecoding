import {test} from "node:test"
import assert from "node:assert/strict"
import {Campaign} from "../src/Campaign.ts"
import {encode,decode,loadRun,storeRun,clearRun} from "../src/checkpoints.ts"
const input={forward:0,strafe:0,turn:0}
test("restoration preserves the live kit link, collections, resources, and deterministic combat",()=>{
 const c=new Campaign("Campaign","Standard",42,true)
 c.kit.give("rifle")
 c.kit.perks.add("focus")
 c.ranks.set("rifle",1)
 c.searched.add("cache")
 c.bloodPoints=95
 for(let i=0;i<150;i++)c.advance(input)
 c.fire()
 c.reload()
 c.shopping=c.paused=true
 const saved=encode(c)
 const r=decode(saved)
 assert.ok(!r.frozen)
 assert.equal(r.kit.player,r.graham)
 assert.equal(r.kit.weapons.get("pistol").reserve,Infinity)
 assert.equal(encode(r),saved)
 c.paused=c.shopping=false
 for(let i=0;i<125;i++){c.advance(input);r.advance(input)}
 assert.equal(encode(r),encode(c))
})
test("autosave and chapter archive remain separate from retry and non-campaign modes",()=>{
 const memory=new Map()
 globalThis.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}
 const c=new Campaign()
 assert.ok(storeRun(c,true,true))
 c.bloodPoints=30
 storeRun(c)
 assert.equal(loadRun().bloodPoints,30)
 assert.equal(loadRun("retry").bloodPoints,0)
 assert.equal(storeRun(new Campaign("Daily")),false)
 clearRun()
 assert.equal(loadRun(),undefined)
 assert.equal(loadRun("chapter-1").wave,1)
 delete globalThis.localStorage
 assert.equal(storeRun(c),false)
})
test("broken, invalid and incompatible snapshots fail safely",()=>{
 const data=JSON.parse(encode(new Campaign()))
 for(const raw of ["{","{}",JSON.stringify({...data,version:8}),JSON.stringify({...data,kit:{weapons:[]}}),JSON.stringify({...data,state:{...data.state,wave:99}})])assert.equal(decode(raw),undefined)
})
