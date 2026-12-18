type Settings = {
 planCode:string
 paidUntil:Date|null
 demoBusinessUntil:Date|null
 checkoutId:string|null
 stripeSubscriptionId:string|null
}
export function effectivePlan(org:string,settings:Settings,env:{NODE_ENV:string;DATABASE_URL:string}){
 const target=new URL(env.DATABASE_URL)
 const demo=env.NODE_ENV==="development"&&process.env.NODE_ENV!=="production"&&
 target.hostname==="127.0.0.1"&&target.port==="5433"&&target.pathname==="/ai_office"&&
 org==="QPfrhPBsnDXz4H4fVPzIpM2KLe1fAuCH"&&settings.planCode==="start"&&
 !settings.checkoutId&&!settings.stripeSubscriptionId&&!settings.paidUntil&&
 !!settings.demoBusinessUntil&&settings.demoBusinessUntil>new Date()
 const code=demo?"business":settings.paidUntil&&settings.paidUntil>new Date()?settings.planCode:"start"
 return {demo,code,until:demo?settings.demoBusinessUntil:settings.paidUntil,limitUsd:code==="business"?15:code==="premium"?50:5}
}
