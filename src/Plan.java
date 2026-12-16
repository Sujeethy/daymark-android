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
    static long at(LocalDate d, String time) {
        return d.atTime(LocalTime.parse(time)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }
    final JSONObject data, day, timer;
    final long now;
    final LocalDate date;
    final ArrayList<JSONObject> tasks = new ArrayList<>();
    Plan(Context c) throws JSONException { this(raw(c),System.currentTimeMillis()); }
    Plan(String json, long t) throws JSONException {
        now=t;
        date=Instant.ofEpochMilli(t).atZone(ZoneId.systemDefault()).toLocalDate();
        data=new JSONObject(json);
        timer=object(data,"session");
        day=object(object(data,"history"),date.toString());
        JSONArray plan=list(data,"plan");
        for(int i=0;i<plan.length();i++){
            JSONObject task=plan.getJSONObject(i);
            if(task.optString("days").contains(""+(date.getDayOfWeek().getValue()%7))) tasks.add(task);
        }
    }
    int value(JSONObject task) {return object(day,"values").optInt(task.optString("id"));}
    boolean running(JSONObject task) {
        return date.toString().equals(timer.optString("date")) && task.optString("id").equals(timer.optString("id"));
    }
    long end(JSONObject task) { return timer.optLong("start") + (task.optInt("goal")-value(task))*1000L; }
    boolean done(JSONObject task) { return value(task)>=task.optInt("goal") || (running(task)&&now>=end(task)); }
    String locked() {
        if(!data.optBoolean("armed"))return null;
        for(JSONObject task:tasks) {
            String id=task.optString("id");
            if(task.optBoolean("strict") && !done(task) && !object(day,"exits").has(id)
                && (running(task)||object(day,"started").has(id)||now>=at(date,task.optString("time"))))
                return task.optString("name");
        }
        return null;
    }
    String summary() {
        int finished=0, missing=0;
        for(JSONObject t:tasks) {
            if(done(t)) finished++;
            else if("timer".equals(t.optString("kind"))) {
                long left=running(t)?end(t)-now:(t.optInt("goal")-value(t))*1000L;
                missing+=(int)Math.ceil(left/60000.0);
            }
        }
        return finished+"/"+tasks.size()+" complete. "+(finished==tasks.size()?"Every goal met.":(missing>0?missing+" min of timed goals left. ":"")+"Review today and set tomorrow’s first step.");
    }
}
