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
    JSONObject cycle(){ return data.optJSONObject("cycle"); }
    boolean inCycle(){
        JSONObject c=cycle();
        return c!=null&&date.toString().equals(c.optString("date"));
    }
    boolean isSingleBreak(){
        return inCycle()&&cycle().optBoolean("single");
    }
    JSONObject runningTask(){
        for(JSONObject t:tasks)if(running(t))return t;
        return null;
    }
    long nextLockTime(){
        if(!data.optBoolean("armed")||locked()!=null)return Long.MAX_VALUE;
        long next=Long.MAX_VALUE;
        for(JSONObject task:tasks){
            String id=task.optString("id");
            if(protectedNow(task)&&!object(day,"exits").has(id)){
                long due=at(date,time(task,date));
                if(due>now&&due<next)next=due;
            }
        }
        return next;
    }
    static JSONObject ensureDay(JSONObject data,String iso) throws JSONException {
        JSONObject history=data.optJSONObject("history");
        if(history==null){history=new JSONObject();data.put("history",history);}
        JSONObject d=history.optJSONObject(iso);
        if(d==null){
            d=new JSONObject().put("values",new JSONObject()).put("exits",new JSONObject())
                .put("started",new JSONObject()).put("note","");
            history.put(iso,d);
        }else{
            if(d.optJSONObject("values")==null)d.put("values",new JSONObject());
            if(d.optJSONObject("exits")==null)d.put("exits",new JSONObject());
            if(d.optJSONObject("started")==null)d.put("started",new JSONObject());
            if(!d.has("note"))d.put("note","");
        }
        return d;
    }
    static JSONObject findTask(JSONObject data,String id){
        if(id==null||id.isEmpty())return null;
        JSONArray plan=list(data,"plan");
        for(int i=0;i<plan.length();i++){
            JSONObject t=plan.optJSONObject(i);
            if(t!=null&&id.equals(t.optString("id")))return t;
        }
        return null;
    }
    private static LocalDate dayOf(long now){
        return Instant.ofEpochMilli(now).atZone(ZoneId.systemDefault()).toLocalDate();
    }
    static boolean settleSession(JSONObject data,long now,boolean forcePause) throws JSONException {
        JSONObject s=data.optJSONObject("session");
        if(s==null)return false;
        LocalDate today=dayOf(now);
        String todayIso=today.toString();
        String sDate=s.optString("date");
        String id=s.optString("id");
        JSONObject task=findTask(data,id);
        int val=0;
        JSONObject day=null;
        if(task!=null){
            LocalDate sd=LocalDate.parse(sDate);
            day=ensureDay(data,sDate);
            int limit=s.optInt("limit",task.optInt("goal"));
            long until=Math.min(now,at(sd.plusDays(1),"00:00"));
            int prev=day.getJSONObject("values").optInt(id,0);
            long elapsed=Math.max(0L,until-s.optLong("start"))/1000L;
            val=(int)Math.min(limit,prev+elapsed);
            if(!forcePause&&sDate.equals(todayIso)&&val<limit)return false;
            day.getJSONObject("values").put(id,val);
            if(s.has("base")){
                int length=Math.max(0,val-s.optInt("base"));
                if(length>0){
                    JSONArray sessions=day.optJSONArray("sessions");
                    if(sessions==null){sessions=new JSONArray();day.put("sessions",sessions);}
                    sessions.put(new JSONObject()
                        .put("id",id)
                        .put("title",task.optString("name"))
                        .put("start",s.optLong("start"))
                        .put("seconds",length)
                        .put("notes",s.optString("notes",""))
                        .put("interruptions",s.optInt("interruptions",0)));
                }
            }
        }
        data.remove("session");
        if(task!=null&&sDate.equals(todayIso)&&!forcePause){
            JSONObject c=data.optJSONObject("cycle");
            if(c!=null&&todayIso.equals(c.optString("date"))&&id.equals(c.optString("id"))&&!c.optBoolean("single")&&val>=c.optInt("limit")){
                if(c.optInt("index")>=c.optInt("rounds")){
                    data.remove("cycle");
                    day.put("receipt",id);
                }else{
                    c.put("step","rest");
                }
            }else{
                day.put("receipt",id);
            }
        }
        return true;
    }
    static boolean startEnjoy(JSONObject data,long now,String fallbackTaskId,int fallbackMinutes) throws JSONException {
        settleSession(data,now,false);
        LocalDate today=dayOf(now);
        String iso=today.toString();
        long midnight=at(today.plusDays(1),"00:00");
        JSONObject c=data.optJSONObject("cycle");
        JSONObject day=ensureDay(data,iso);
        if(c!=null&&iso.equals(c.optString("date"))&&!c.optBoolean("single")){
            int restMin=Math.max(1,c.optInt("rest",fallbackMinutes>0?fallbackMinutes:5));
            long end=Math.min(now+restMin*60000L,midnight);
            if(end<=now)return false;
            if("enjoy".equals(c.optString("first"))&&!"enjoy".equals(c.optString("step"))){
                int rounds=Math.max(1,c.optInt("rounds",1));
                c.put("index",Math.min(rounds,Math.max(1,c.optInt("index",1))+1));
            }
            c.put("step","enjoy");
            data.put("breakEnd",end);
            day.remove("receipt");
            return true;
        }
        if(findTask(data,fallbackTaskId)==null)return false;
        int restMin=Math.max(1,fallbackMinutes>0?fallbackMinutes:5);
        long end=Math.min(now+restMin*60000L,midnight);
        if(end<=now)return false;
        JSONObject single=new JSONObject().put("id",fallbackTaskId).put("single",true)
            .put("date",iso).put("step","enjoy").put("limit",0);
        data.put("cycle",single);
        data.put("breakEnd",end);
        day.remove("receipt");
        return true;
    }
    static boolean extendReading(JSONObject data,long now,String fallbackTaskId,int extraMinutes,int fallbackWork,int fallbackRest,int fallbackRounds,int fallbackIndex) throws JSONException {
        return extendReading(data,now,fallbackTaskId,extraMinutes,fallbackWork,fallbackRest,fallbackRounds,fallbackIndex,false);
    }
    static boolean extendReading(JSONObject data,long now,String fallbackTaskId,int extraMinutes,int fallbackWork,int fallbackRest,int fallbackRounds,int fallbackIndex,boolean enjoyFirst) throws JSONException {
        if(extraMinutes<1)return false;
        settleSession(data,now,false);
        LocalDate today=dayOf(now);
        String iso=today.toString();
        long midnight=at(today.plusDays(1),"00:00");
        int maxSec=(int)Math.max(0L,(midnight-now)/1000L);
        int addSec=Math.min(extraMinutes*60,maxSec);
        if(addSec<1)return false;
        JSONObject s=data.optJSONObject("session");
        JSONObject c=data.optJSONObject("cycle");
        if(s!=null){
            String sId=s.optString("id");
            String sDate=s.optString("date",iso);
            JSONObject task=findTask(data,sId);
            if(task==null)return false;
            JSONObject sDay=ensureDay(data,sDate);
            int curVal=sDay.getJSONObject("values").optInt(sId,0);
            int curLimit=s.optInt("limit",task.optInt("goal"));
            long sMidnight=at(LocalDate.parse(sDate).plusDays(1),"00:00");
            int capLimit=curVal+(int)Math.max(0L,(sMidnight-s.optLong("start"))/1000L);
            int newLimit=Math.min(capLimit,curLimit+extraMinutes*60);
            if(newLimit<=curLimit)return false;
            s.put("limit",newLimit);
            if(c!=null&&iso.equals(c.optString("date"))&&!c.optBoolean("single")&&sId.equals(c.optString("id"))){
                c.put("limit",newLimit);
            }
            return true;
        }
        boolean hasCycle=c!=null&&iso.equals(c.optString("date"))&&!c.optBoolean("single");
        String taskId=hasCycle?c.optString("id"):fallbackTaskId;
        if(findTask(data,taskId)==null)return false;
        JSONObject day=ensureDay(data,iso);
        int cur=day.getJSONObject("values").optInt(taskId,0);
        int newLimit=cur+addSec;
        if(hasCycle&&taskId.equals(c.optString("id"))){
            c.put("step","read").put("limit",newLimit);
        }else if(fallbackRounds>0&&fallbackIndex>0){
            JSONObject restored=new JSONObject()
                .put("work",Math.max(1,fallbackWork))
                .put("rest",Math.max(1,fallbackRest))
                .put("rounds",fallbackRounds)
                .put("first",enjoyFirst?"enjoy":"read")
                .put("id",taskId)
                .put("index",fallbackIndex)
                .put("date",iso)
                .put("step","read")
                .put("limit",newLimit);
            data.put("cycle",restored);
        }
        data.remove("breakEnd");
        day.remove("receipt");
        day.remove("pause");
        JSONObject skips=day.optJSONObject("skips");
        if(skips!=null)skips.remove(taskId);
        day.getJSONObject("started").put(taskId,true);
        data.put("session",new JSONObject().put("id",taskId).put("date",iso).put("start",now).put("base",cur).put("limit",newLimit).put("notes",""));
        return true;
    }
    static boolean extendEnjoy(JSONObject data,long now,String fallbackTaskId,int extraMinutes,int fallbackWork,int fallbackRest,int fallbackRounds,int fallbackIndex,boolean wasSingle,int singleLimit) throws JSONException {
        return extendEnjoy(data,now,fallbackTaskId,extraMinutes,fallbackWork,fallbackRest,fallbackRounds,fallbackIndex,wasSingle,singleLimit,false);
    }
    static boolean extendEnjoy(JSONObject data,long now,String fallbackTaskId,int extraMinutes,int fallbackWork,int fallbackRest,int fallbackRounds,int fallbackIndex,boolean wasSingle,int singleLimit,boolean enjoyFirst) throws JSONException {
        if(extraMinutes<1)return false;
        LocalDate today=dayOf(now);
        String iso=today.toString();
        long midnight=at(today.plusDays(1),"00:00");
        long base=Math.max(now,data.optLong("breakEnd",0L));
        long end=Math.min(base+extraMinutes*60000L,midnight);
        if(end<=now)return false;
        JSONObject c=data.optJSONObject("cycle");
        if(c==null||!iso.equals(c.optString("date"))){
            if(findTask(data,fallbackTaskId)==null)return false;
            if(wasSingle){
                c=new JSONObject().put("id",fallbackTaskId).put("single",true)
                    .put("date",iso).put("step","enjoy").put("limit",singleLimit);
            }else{
                c=new JSONObject()
                    .put("work",Math.max(1,fallbackWork))
                    .put("rest",Math.max(1,fallbackRest))
                    .put("rounds",Math.max(1,fallbackRounds))
                    .put("first",enjoyFirst?"enjoy":"read")
                    .put("id",fallbackTaskId)
                    .put("index",Math.max(1,fallbackIndex))
                    .put("date",iso)
                    .put("step","enjoy");
            }
            data.put("cycle",c);
        }else{
            c.put("step","enjoy");
        }
        data.put("breakEnd",end);
        ensureDay(data,iso).remove("receipt");
        return true;
    }
    static boolean startNextRead(JSONObject data,long now) throws JSONException {
        LocalDate today=dayOf(now);
        String iso=today.toString();
        JSONObject c=data.optJSONObject("cycle");
        if(c==null||!iso.equals(c.optString("date")))return false;
        String taskId=c.optString("id");
        if(findTask(data,taskId)==null)return false;
        data.remove("breakEnd");
        JSONObject day=ensureDay(data,iso);
        int cur=day.getJSONObject("values").optInt(taskId,0);
        if(c.optBoolean("single")){
            int limit=c.optInt("limit",0);
            data.remove("cycle");
            if(limit>cur){
                data.put("session",new JSONObject().put("id",taskId).put("date",iso).put("start",now).put("base",cur).put("limit",limit).put("notes",""));
                day.getJSONObject("started").put(taskId,true);
                day.remove("pause");
                day.remove("receipt");
            }
            return true;
        }
        int workMin=Math.max(1,c.optInt("work",20));
        boolean enjoyFirst="enjoy".equals(c.optString("first"));
        int nextIndex=enjoyFirst?Math.max(1,c.optInt("index",1)):(c.optInt("index",1)+1);
        if(nextIndex>c.optInt("rounds",1))c.put("rounds",nextIndex);
        long midnight=at(today.plusDays(1),"00:00");
        int maxSec=(int)Math.max(0L,(midnight-now)/1000L);
        int addSec=Math.min(workMin*60,maxSec);
        if(addSec<1)return false;
        int newLimit=cur+addSec;
        c.put("index",nextIndex).put("step","read").put("limit",newLimit);
        day.remove("receipt");
        day.remove("pause");
        day.getJSONObject("started").put(taskId,true);
        data.put("session",new JSONObject().put("id",taskId).put("date",iso).put("start",now).put("base",cur).put("limit",newLimit).put("notes",""));
        return true;
    }
    static boolean endCycle(JSONObject data,long now) throws JSONException {
        settleSession(data,now,true);
        LocalDate today=dayOf(now);
        data.remove("cycle");
        data.remove("breakEnd");
        ensureDay(data,today.toString()).remove("receipt");
        return true;
    }
    static synchronized boolean commit(Context c,JSONObject data){
        try{
            new Plan(data,System.currentTimeMillis());
            return prefs(c).edit().putString("state",data.toString()).commit();
        }catch(Exception e){return false;}
    }
}
