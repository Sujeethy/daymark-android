package app.daymark.routine;

import android.content.*;
import java.time.*;
import java.util.*;
import org.json.*;

final class Plan {
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("daymark",0); }
    static String raw(Context c) { return prefs(c).getString("state","{}"); }
    static JSONObject object(JSONObject data, String key) {
        JSONObject o = data.optJSONObject(key);
        return o == null ? new JSONObject() : o;
    }
    static JSONArray list(JSONObject data, String key) {
        JSONArray a = data.optJSONArray(key);
        return a == null ? new JSONArray() : a;
    }
    static boolean contains(JSONArray a, String s) {
        for(int i=0;i<a.length();i++) if(a.optString(i).equals(s)) return true;
        return false;
    }
    static boolean active(JSONObject task, LocalDate d){
        String iso=d.toString(), start=task.optString("start"), until=task.optString("until");
        return (start.isEmpty()||iso.compareTo(start)>=0) && (until.isEmpty()||iso.compareTo(until)<=0)
            && task.optString("days").contains(""+(d.getDayOfWeek().getValue()%7));
    }
    static int minimum(JSONObject task){
        int min=task.optInt("minimum");
        return min>0?min:task.optInt("goal");
    }
    static String time(JSONObject task,LocalDate day){
        return object(task,"times").optString(day.toString(),task.optString("time"));
    }
    static long at(LocalDate d, String time) {
        return d.atTime(LocalTime.parse(time)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }
    final JSONObject data, day, timer;
    final long now;
    final LocalDate date;
    final ArrayList<JSONObject> tasks = new ArrayList<>();
    Plan(Context c) throws JSONException { this(raw(c),System.currentTimeMillis()); }
    Plan(String json, long t) throws JSONException { this(new JSONObject(json), t); }
    Plan(JSONObject json, long t) throws JSONException {
        now=t;
        date=Instant.ofEpochMilli(t).atZone(ZoneId.systemDefault()).toLocalDate();
        data=json;
        timer=object(data,"session");
        day=object(object(data,"history"),date.toString());
        JSONArray plan=list(data,"plan");
        for(int i=0;i<plan.length();i++){
            JSONObject task=plan.getJSONObject(i);
            if(active(task,date))tasks.add(task);
        }
    }
    int value(JSONObject task) {return object(day,"values").optInt(task.optString("id"));}
    boolean running(JSONObject task) {
        return date.toString().equals(timer.optString("date")) && task.optString("id").equals(timer.optString("id"));
    }
    int target(JSONObject task){return timer.optInt("limit",task.optInt("goal"));}
    long end(JSONObject task){return timer.optLong("start")+(target(task)-value(task))*1000L;}
    int actual(JSONObject task){
        if(!running(task))return value(task);
        long seconds=Math.max(0L,now-timer.optLong("start"))/1000L;
        return (int)Math.min(target(task),value(task)+seconds);
    }
    boolean done(JSONObject task){return actual(task)>=minimum(task);}
    boolean protectedNow(JSONObject t){
        String block=t.optString("block",t.optBoolean("strict")?"standard":"off");
        return !"off".equals(block)&&actual(t)<("minimum".equals(block)?minimum(t):t.optInt("goal"));
    }
    String locked() {
        if(!data.optBoolean("armed"))return null;
        for(JSONObject task:tasks){
            String id=task.optString("id");
            if(protectedNow(task)&&!object(day,"exits").has(id)
                &&(running(task)||object(day,"started").has(id)||now>=at(date,time(task,date))))
                return task.optString("name");
        }
        return null;
    }
    String summary(){
        int met=0,total=0;
        for(JSONObject t:tasks)if(!t.optBoolean("optional")&&t.optBoolean("habit",true)){
            total++;
            if(done(t))met++;
        }
        return (total>0?met+"/"+total+" habits maintained. ":"")+"What did you learn and enjoy? Pick one first step for tomorrow.";
    }
}
