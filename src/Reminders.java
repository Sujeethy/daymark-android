package app.daymark.routine;

import android.app.*;
import android.content.*;
import android.os.Build;
import android.util.Log;
import java.time.LocalDate;
import org.json.*;

public class Reminders extends BroadcastReceiver {
    static final String CHANNEL="routines";
    static boolean exact(Context c){
        return Build.VERSION.SDK_INT<31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
    static void channel(Context c) {
        NotificationChannel ch=new NotificationChannel(CHANNEL,"Routine reminders and reviews",NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(true);
        c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }
    static class Next {
        long at=Long.MAX_VALUE;
        String kind,id;
        void offer(long t,String name,String key,long now){
            if(t>now && t<at){at=t;kind=name;id=key;}
        }
    }
    static int nudges(Plan p,JSONObject t){
        return p.data.optBoolean("repeat")&&!t.optBoolean("optional")?3:
            t.optBoolean("follow",t.optBoolean("strict"))?1:0;
    }
    static void schedule(Context c) {
        try {
            Plan p=new Plan(c);
            AlarmManager a=c.getSystemService(AlarmManager.class);
            Intent intent=new Intent(c,Reminders.class).setAction("app.daymark.TICK");
            PendingIntent old=PendingIntent.getBroadcast(c,0,intent,PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
            if(old!=null){a.cancel(old);old.cancel();}
            if(!p.data.optBoolean("alerts")||Plan.list(p.data,"plan").length()==0)return;
            Next n=new Next();
            n.offer(p.data.optLong("breakEnd"),"break","",p.now);
            for(int offset=0;offset<=7;offset++){
                LocalDate d=p.date.plusDays(offset);
                JSONArray plan=Plan.list(p.data,"plan");
                boolean any=false;
                for(int i=0;i<plan.length();i++){
                    JSONObject task=plan.getJSONObject(i);
                    if(!Plan.active(task,d)||Plan.object(task,"deferred").optBoolean(d.toString()))continue;
                    any=true;
                    String id=task.optString("id");

                    if(offset==0 && Plan.object(p.day,"skips").optBoolean(id))continue;
                    if(offset==0 && p.running(task)){
                        if(p.end(task)<=Plan.at(d.plusDays(1),"00:00"))n.offer(p.end(task),"finish",id,p.now);
                    }else if(task.optBoolean("remind") && (offset>0||!p.done(task))){
                        long time=Plan.at(d,Plan.time(task,d));
                        n.offer(time,"start",id,p.now);
                        for(int j=1;j<=nudges(p,task);j++){
                            long due=time+j*900000L;
                            if(due<Plan.at(d.plusDays(1),"00:00"))n.offer(due,"late",id,p.now);
                        }
                    }
                }
                if(any)n.offer(Plan.at(d,p.data.optString("night","21:30")),"review","",p.now);
                if(n.at<Plan.at(d.plusDays(1),"00:00"))break;
            }
            // Wake for a plan starting beyond the normal look-ahead window.
            if(n.kind==null){
                JSONArray plan=Plan.list(p.data,"plan");
                for(int j=0;j<plan.length();j++){
                    String start=plan.getJSONObject(j).optString("start");
                    if(!start.isEmpty())n.offer(Plan.at(LocalDate.parse(start),"00:00"),"refresh","",p.now);
                }
                if(n.kind==null)return;
            }
            intent.putExtra("when",n.at).putExtra("kind",n.kind).putExtra("id",n.id);
            PendingIntent pi=PendingIntent.getBroadcast(c,0,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            if(exact(c)){
                try {a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,n.at,pi);return;}
                catch(SecurityException ignored){}
            }
            a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,n.at,pi);
        }catch(Exception e){Log.e("Daymark","Alarm scheduling failed",e);}
    }
    static void notify(Context c,String title,String text,String page,int code){
        channel(c);
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        if(!nm.areNotificationsEnabled())return;
        Intent open=new Intent(c,Main.class).putExtra("page",page);
        PendingIntent target=PendingIntent.getActivity(c,code,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        nm.notify(code,new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.mark).setContentTitle(title)
            .setContentText(text).setColor(0xff315dee).setStyle(new Notification.BigTextStyle().bigText(text))
            .setContentIntent(target).setAutoCancel(true).build());
    }
    @Override public void onReceive(Context c, Intent intent) {
        try{
            if(!"app.daymark.TICK".equals(intent.getAction()))return;
            long when=intent.getLongExtra("when",0);
            Plan p=new Plan(c);
            if(!p.data.optBoolean("alerts")||p.now-when>10800000L)return;
            long rest=p.data.optLong("breakEnd");
            if(rest>=when&&rest<=p.now&&rest>0)notify(c,"Break complete","Ready for the next round?","focus",952);
            // Group reminders with equal deadlines and include any that fell due while Android deferred this alarm.
            long review=Plan.at(p.date,p.data.optString("night","21:30"));
            for(JSONObject t:p.tasks){
                String name=t.optString("name"),id=t.optString("id");
                if(Plan.object(p.day,"skips").optBoolean(id)||Plan.object(t,"deferred").optBoolean(p.date.toString()))continue;
                if(p.running(t)&&p.end(t)<=p.now&&p.end(t)>=when){
                    notify(c,name+" · timer finished","Review your progress or continue the session.","focus",id.hashCode());
                }else if(!p.done(t)&&!p.running(t)&&t.optBoolean("remind")){
                    long time=Plan.at(p.date,Plan.time(t,p.date));
                    if(time>=when&&time<=p.now){
                        if(time!=review||!"reflection".equals(t.optString("category")))
                            notify(c,"Time for "+name,"Open your routine to get started.","today",id.hashCode());
                    }
                    else if(time+nudges(p,t)*900000L>=when&&nudges(p,t)>0&&time+900000<=p.now)
                        notify(c,name+" is still open","A short session counts too.","today",id.hashCode());
                }
            }
            if(review>=when&&review<=p.now)notify(c,"Your evening review",p.summary(),"review",78);
        }catch(Exception e){Log.w("Daymark","Reminder unavailable",e);}
        finally{schedule(c);}
    }
}
