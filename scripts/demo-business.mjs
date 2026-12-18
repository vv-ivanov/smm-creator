import {createRequire} from "node:module"
const {Client}=createRequire(new URL("../apps/web/package.json",import.meta.url))("pg")
if(process.env.NODE_ENV!=="development"||process.env.POSTGRES_PORT!=="5433"||(process.env.POSTGRES_DB??"ai_office")!=="ai_office"||process.env.APP_ORIGIN!=="http://localhost:3000")throw Error("Local development only")
const client=new Client({host:"127.0.0.1",port:5433,database:"ai_office",user:"ai_office_app",password:process.env.APP_DB_PASSWORD,connectionTimeoutMillis:4000})
try{
 await client.connect()
 await client.query("begin")
 const id="QPfrhPBsnDXz4H4fVPzIpM2KLe1fAuCH"
 const result=await client.query(`select s.demo_business_until>now() as active from app.organization_settings s join auth.organization o on s.organization_id=o.id join auth.member m on m.organization_id=o.id join auth."user" u on u.id=m.user_id where current_database()='ai_office' and o.id=$1 and o.slug='demo-listya-ai-office' and u.email='demo@ai-office.test' and u.email_verified and m.role='owner' and s.plan_code='start' and s.paid_until is null and s.checkout_id is null and s.stripe_subscription_id is null for update of s`,[id])
 if(result.rowCount!==1)throw Error("Demo organization or unpaid status not confirmed")
 if(!result.rows[0].active)await client.query("update app.organization_settings set demo_business_until=now()+interval '1 month' where organization_id=$1",[id])
 await client.query("commit")
 console.log(result.rows[0].active?"Demo already active":"Business demo activated")
}finally{await client.end()}
