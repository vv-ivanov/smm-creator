import {it,expect} from 'vitest'
import {effectivePlan} from './plan'
const org="QPfrhPBsnDXz4H4fVPzIpM2KLe1fAuCH"
const env={NODE_ENV:'development',DATABASE_URL:'postgresql://127.0.0.1:5433/ai_office'}
const settings={planCode:'start',paidUntil:null,demoBusinessUntil:new Date(Date.now()+60000),checkoutId:null,stripeSubscriptionId:null}
it('applies the local demo budget to the designated organization',()=>{
 expect(effectivePlan(org,settings,env)).toMatchObject({demo:true,code:'business',limitUsd:15})
})
it('never applies demo in production, remote databases or other organizations',()=>{
 expect(effectivePlan(org,settings,{...env,NODE_ENV:'production'}).limitUsd).toBe(5)
 expect(effectivePlan(org,settings,{...env,DATABASE_URL:'postgresql://example.org:5433/ai_office'}).limitUsd).toBe(5)
 expect(effectivePlan('other',settings,env).limitUsd).toBe(5)
})
it('respects expiry and real billing',()=>{
 expect(effectivePlan(org,{...settings,demoBusinessUntil:new Date(0)},env).limitUsd).toBe(5)
 expect(effectivePlan(org,{...settings,checkoutId:'cs_example'},env).demo).toBe(false)
 expect(effectivePlan(org,{...settings,planCode:'premium',paidUntil:new Date(Date.now()+60000)},env)).toMatchObject({demo:false,limitUsd:50})
})
