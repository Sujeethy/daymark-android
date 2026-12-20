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
        System.out.println("Plan tests passed");
    }
}
