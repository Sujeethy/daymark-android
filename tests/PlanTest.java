package app.daymark.routine;
import org.json.*;
import java.time.*;
import java.util.TimeZone;

// Run on the JVM with android.jar and a real org.json implementation first on the classpath.
public class PlanTest {
    static void expect(boolean ok,String why){ if(!ok)throw new AssertionError(why); }
    public static void main(String[] args)throws Exception{
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        LocalDate sunday=LocalDate.of(2030,1,6), monday=sunday.plusDays(1);
        long start=Plan.at(sunday,"08:30");
        JSONObject task=new JSONObject().put("id","a").put("days","0123456").put("name","Practice")
            .put("kind","timer").put("time","09:00").put("goal",1800).put("minimum",600)
            .put("block","minimum").put("until",sunday.toString());
        JSONObject work=new JSONObject(task.toString()).put("id","b").put("days","135")
            .put("start",monday.toString()).put("until","").put("name","Work");
        JSONObject data=new JSONObject().put("plan",new JSONArray().put(task).put(work)).put("armed",true);
        Plan p=new Plan(data.toString(),start);
        expect(p.tasks.size()==1&&p.locked()==null,"before schedule");
        expect(new Plan(data.toString(),start+1800000).locked().equals("Practice"),"due when idle");
        JSONObject timer=new JSONObject().put("start",start).put("id","a").put("date",sunday.toString()).put("limit",2700);
        data.put("session",timer);
        expect(new Plan(data.toString(),start+599999).locked()!=null,"early start");
        p=new Plan(data.toString(),start+600000);
        expect(p.locked()==null&&p.done(task),"minimum unlock");
        expect(p.end(task)==start+2700000,"bonus limit");
        task.put("block","standard");
        p=new Plan(data.toString(),start+600000);
        expect(p.done(task)&&p.locked()!=null,"strict remains locked after minimum");
        expect(new Plan(data.toString(),start+1800000).locked()==null,"standard unlock");
        data.remove("session");
        JSONObject day=new JSONObject().put("values",new JSONObject().put("a",610)).put("started",new JSONObject().put("a",true));
        data.put("history",new JSONObject().put(sunday.toString(),day));
        expect(new Plan(data.toString(),start+610000).locked()!=null,"paused early");
        day.put("exits",new JSONObject().put("a","urgent"));
        expect(new Plan(data.toString(),start+610000).locked()==null,"emergency exit");
        p=new Plan(data.toString(),Plan.at(monday,"10:00"));
        expect(p.tasks.size()==1&&"Work".equals(p.locked()),"date boundary");
        expect(!Plan.active(work,monday.plusDays(1)),"weekday");
        work.remove("minimum");work.remove("block");work.put("strict",true);
        expect(Plan.minimum(work)==1800&&new Plan(data.toString(),Plan.at(monday,"10:00")).locked()!=null,"backward compatibility");
        work.put("times",new JSONObject().put(monday.toString(),"17:30"));
        expect(new Plan(data.toString(),Plan.at(monday,"10:00")).locked()==null,"moved later today");
        expect(new Plan(data.toString(),Plan.at(monday,"17:30")).locked()!=null,"moved reminder due");
        expect(Plan.time(work,monday.plusDays(2)).equals("09:00"),"recurrence unchanged");

        // nextLockTime tests
        JSONObject lockData=new JSONObject().put("plan",new JSONArray().put(
            new JSONObject().put("id","r1").put("days","0123456").put("name","Read")
                .put("kind","timer").put("time","10:00").put("goal",1200).put("block","standard")))
            .put("armed",true);
        long t0=Plan.at(monday,"09:00");
        expect(new Plan(lockData.toString(),t0).nextLockTime()==Plan.at(monday,"10:00"),"nextLockTime upcoming");
        expect(new Plan(lockData.toString(),Plan.at(monday,"10:00")).nextLockTime()==Long.MAX_VALUE,"nextLockTime when already locked");
        lockData.put("armed",false);
        expect(new Plan(lockData.toString(),t0).nextLockTime()==Long.MAX_VALUE,"nextLockTime when disarmed");

        // Read & Enjoy state-transition tests
        JSONObject readTask=new JSONObject().put("id","rd").put("days","0123456").put("name","Reading")
            .put("kind","timer").put("time","08:00").put("goal",1800);
        JSONObject rData=new JSONObject().put("plan",new JSONArray().put(readTask));
        long rStart=Plan.at(monday,"09:00");
        rData.put("cycle",new JSONObject().put("work",1).put("rest",1).put("rounds",2).put("id","rd")
            .put("index",1).put("date",monday.toString()).put("step","read").put("limit",60));
        rData.put("session",new JSONObject().put("id","rd").put("date",monday.toString())
            .put("start",rStart).put("base",0).put("limit",60).put("notes","Ch 1"));
        expect(!Plan.settleSession(rData,rStart+30000,false),"not yet finished");
        expect(Plan.settleSession(rData,rStart+60000,false),"round 1 settled");
        expect(!rData.has("session"),"session cleared after settle");
        expect("rest".equals(rData.getJSONObject("cycle").optString("step")),"cycle moves to rest");
        expect(rData.getJSONObject("history").getJSONObject(monday.toString()).getJSONArray("sessions").length()==1,"session logged");
        expect(Plan.startEnjoy(rData,rStart+90000,"rd",1),"startEnjoy round 1");
        expect("enjoy".equals(rData.getJSONObject("cycle").optString("step")),"cycle step enjoy");
        expect(rData.optLong("breakEnd")==rStart+150000,"breakEnd matches rest");
        // extendEnjoy while active and after expiry
        expect(Plan.extendEnjoy(rData,rStart+100000,"rd",2,1,1,2,1,false,0),"extendEnjoy active");
        expect(rData.optLong("breakEnd")==rStart+270000,"breakEnd extended by 2m");
        expect(Plan.extendEnjoy(rData,rStart+300000,"rd",5,1,1,2,1,false,0),"extendEnjoy expired");
        expect(rData.optLong("breakEnd")==rStart+600000,"expired breakEnd anchored to now");
        // startNextRead advances round
        expect(Plan.startNextRead(rData,rStart+600000),"startNextRead round 2");
        expect(rData.getJSONObject("cycle").getInt("index")==2,"index incremented to 2");
        expect(!rData.has("breakEnd"),"breakEnd removed on next read");
        expect(rData.getJSONObject("session").getInt("limit")==120,"round 2 limit 120s");
        // Finish final round -> cycle removed + receipt set
        expect(Plan.settleSession(rData,rStart+660000,false),"round 2 settled");
        expect(!rData.has("cycle"),"cycle removed after final round");
        expect("rd".equals(rData.getJSONObject("history").getJSONObject(monday.toString()).optString("receipt")),"receipt set on final round");
        // extendReading after final round restores cycle cleanly without double-counting wait time
        expect(Plan.extendReading(rData,rStart+720000,"rd",2,1,1,2,2),"extendReading restores final round");
        expect(rData.getJSONObject("cycle").getInt("index")==2,"restored index 2");
        expect(rData.getJSONObject("session").getInt("base")==120,"wait time not double counted");
        expect(rData.getJSONObject("session").getInt("limit")==240,"extended limit is base+120s");
        // Settle restored round and start fallback single break
        expect(Plan.settleSession(rData,rStart+840000,false),"restored round settled");
        expect(Plan.startEnjoy(rData,rStart+840000,"rd",5),"fallback single break");
        expect(rData.getJSONObject("cycle").optBoolean("single"),"fallback cycle is single");
        // Single break resume
        rData.getJSONObject("cycle").put("limit",300);
        expect(Plan.startNextRead(rData,rStart+900000),"single break resume");
        expect(!rData.has("cycle")&&rData.getJSONObject("session").getInt("limit")==300,"resumed session target preserved");
        // endCycle
        expect(Plan.endCycle(rData,rStart+910000),"endCycle");
        expect(!rData.has("session")&&!rData.has("cycle")&&!rData.has("breakEnd"),"endCycle clears state");

        // Enjoy-first 2-round lifecycle
        JSONObject eData=new JSONObject().put("plan",new JSONArray().put(readTask));
        eData.put("cycle",new JSONObject().put("work",1).put("rest",1).put("rounds",2).put("first","enjoy")
            .put("id","rd").put("index",1).put("date",monday.toString()).put("step","enjoy"));
        eData.put("breakEnd",rStart+60000);
        // Repeated startEnjoy while already in enjoy step must not double-increment index
        expect(Plan.startEnjoy(eData,rStart+60000,"rd",1),"startEnjoy idempotent while enjoying");
        expect(eData.getJSONObject("cycle").getInt("index")==1,"index stays 1 while already enjoying");
        // Enjoy 1 -> Read 1 (keeps index 1)
        expect(Plan.startNextRead(eData,rStart+60000),"enjoy-first startNextRead round 1");
        expect(eData.getJSONObject("cycle").getInt("index")==1,"enjoy-first read 1 keeps index 1");
        expect(eData.getJSONObject("session").getInt("limit")==60,"enjoy-first read 1 limit 60s");
        expect(Plan.settleSession(eData,rStart+120000,false),"enjoy-first read 1 settled");
        expect("rest".equals(eData.getJSONObject("cycle").optString("step"))&&eData.getJSONObject("cycle").getInt("index")==1,"enjoy-first moves to rest at index 1");
        // Read 1 complete -> Enjoy 2 (increments index to 2)
        expect(Plan.startEnjoy(eData,rStart+120000,"rd",1),"enjoy-first startEnjoy round 2");
        expect(eData.getJSONObject("cycle").getInt("index")==2,"enjoy-first enjoy 2 increments index to 2");
        // Enjoy 2 -> Read 2 (keeps index 2)
        expect(Plan.startNextRead(eData,rStart+180000),"enjoy-first startNextRead round 2");
        expect(eData.getJSONObject("cycle").getInt("index")==2,"enjoy-first read 2 keeps index 2");
        expect(eData.getJSONObject("session").getInt("limit")==120,"enjoy-first read 2 limit 120s");
        // Read 2 finishes cycle
        expect(Plan.settleSession(eData,rStart+240000,false),"enjoy-first read 2 settled");
        expect(!eData.has("cycle"),"enjoy-first cycle removed after round 2");
        expect("rd".equals(eData.getJSONObject("history").getJSONObject(monday.toString()).optString("receipt")),"enjoy-first receipt set");
        // extendReading with enjoyFirst=true restores first="enjoy"
        expect(Plan.extendReading(eData,rStart+250000,"rd",2,1,1,2,2,true),"enjoy-first extendReading restore");
        expect("enjoy".equals(eData.getJSONObject("cycle").optString("first")),"restored cycle keeps first=enjoy");

        System.out.println("Plan tests passed");
    }
}
