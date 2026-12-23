package app.daymark.routine;

import android.app.*;
import android.content.*;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;
import java.time.LocalDate;
import org.json.*;

public class Reminders extends BroadcastReceiver {
    static final String CHANNEL="routines";
    static final String PHASE_CHANNEL="phase_alerts";
    static final int PHASE_NOTIFY_ID=952;
    static final String ACTION_TICK="app.daymark.TICK";
    static final String ACTION_START_ENJOY="app.daymark.START_ENJOY";
    static final String ACTION_EXTEND_READ="app.daymark.EXTEND_READ";
    static final String ACTION_START_READ="app.daymark.START_READ";
    static final String ACTION_EXTEND_ENJOY="app.daymark.EXTEND_ENJOY";
    static final String ACTION_END_CYCLE="app.daymark.END_CYCLE";
    static final String ACTION_DISMISS_PHASE="app.daymark.DISMISS_PHASE";

    static class PhaseInfo {
        String kind="";
        String alertKey="";
        String taskId="";
        String taskName="Session";
        int workMin;
        int restMin=5;
        int rounds;
        int index;
        boolean isLastRound;
        boolean single;
        int singleLimit;
        boolean canResume;
        int loggedMinutes;
        boolean enjoyFirst;

        void writeTo(Intent i){
            i.putExtra("pKind",kind).putExtra("pKey",alertKey).putExtra("pTaskId",taskId)
             .putExtra("pTaskName",taskName).putExtra("pWork",workMin).putExtra("pRest",restMin)
             .putExtra("pRounds",rounds).putExtra("pIndex",index).putExtra("pLast",isLastRound)
             .putExtra("pSingle",single).putExtra("pSingleLimit",singleLimit)
             .putExtra("pCanResume",canResume).putExtra("pLoggedMin",loggedMinutes)
             .putExtra("pEnjoyFirst",enjoyFirst);
        }
        static PhaseInfo fromIntent(Intent i){
            PhaseInfo info=new PhaseInfo();
            info.kind=nonNull(i.getStringExtra("pKind"));
            info.alertKey=nonNull(i.getStringExtra("pKey"));
            info.taskId=nonNull(i.getStringExtra("pTaskId"));
            String name=i.getStringExtra("pTaskName");
            info.taskName=(name==null||name.isEmpty())?"Session":name;
            info.workMin=i.getIntExtra("pWork",0);
            info.restMin=i.getIntExtra("pRest",5);
            info.rounds=i.getIntExtra("pRounds",0);
            info.index=i.getIntExtra("pIndex",0);
            info.isLastRound=i.getBooleanExtra("pLast",false);
            info.single=i.getBooleanExtra("pSingle",false);
            info.singleLimit=i.getIntExtra("pSingleLimit",0);
            info.canResume=i.getBooleanExtra("pCanResume",false);
            info.loggedMinutes=i.getIntExtra("pLoggedMin",0);
            info.enjoyFirst=i.getBooleanExtra("pEnjoyFirst",false);
            return info;
        }
        private static String nonNull(String s){return s==null?"":s;}
        static PhaseInfo fromFinishedReading(Plan p,JSONObject task,long endMs){
            PhaseInfo info=new PhaseInfo();
            String id=task.optString("id");
            info.taskId=id;
            info.taskName=task.optString("name","Session");
            int sec=p.running(task)?Math.max(p.actual(task),p.target(task)):p.value(task);
            info.loggedMinutes=Math.max(0,sec/60);
            JSONObject c=p.cycle();
            if(p.inCycle()&&!p.isSingleBreak()&&id.equals(c.optString("id"))){
                info.kind="read_done";
                info.alertKey="read:"+id+":"+endMs;
                info.workMin=Math.max(1,c.optInt("work",20));
                info.restMin=Math.max(1,c.optInt("rest",5));
                info.rounds=Math.max(1,c.optInt("rounds",1));
                info.index=Math.max(1,c.optInt("index",1));
                info.isLastRound=info.index>=info.rounds;
                info.enjoyFirst="enjoy".equals(c.optString("first"));
            }else{
                info.kind="timer_done";
                info.alertKey="timer:"+id+":"+endMs;
                info.restMin=5;
            }
            return info;
        }
        static PhaseInfo fromFinishedBreak(Plan p,long breakEndMs){
            PhaseInfo info=new PhaseInfo();
            info.alertKey="break:"+breakEndMs;
            JSONObject c=p.cycle();
            if(p.inCycle()&&!p.isSingleBreak()){
                String id=c.optString("id");
                JSONObject task=Plan.findTask(p.data,id);
                info.kind="enjoy_done";
                info.taskId=id;
                info.taskName=task!=null?task.optString("name","Reading"):"Reading";
                info.workMin=Math.max(1,c.optInt("work",20));
                info.restMin=Math.max(1,c.optInt("rest",5));
                info.rounds=Math.max(1,c.optInt("rounds",1));
                info.index=Math.max(1,c.optInt("index",1));
                info.isLastRound=info.index>=info.rounds;
                info.enjoyFirst="enjoy".equals(c.optString("first"));
                info.loggedMinutes=task!=null?Math.max(0,p.value(task)/60):0;
            }else if(p.isSingleBreak()){
                String id=c.optString("id");
                JSONObject task=Plan.findTask(p.data,id);
                info.kind="break_done";
                info.single=true;
                info.singleLimit=c.optInt("limit",0);
                info.taskId=id;
                info.taskName=task!=null?task.optString("name","Session"):"Break";
                info.canResume=task!=null&&info.singleLimit>p.value(task);
                info.loggedMinutes=task!=null?Math.max(0,p.value(task)/60):0;
            }else{
                info.kind="break_done";
                info.single=true;
                info.taskName="Break";
            }
            return info;
        }
        String title(){
            if("read_done".equals(kind))return isLastRound?"All reading rounds complete":"Reading complete";
            if("enjoy_done".equals(kind))return "Enjoy time complete";
            if("break_done".equals(kind))return "Break complete";
            return taskName+" finished";
        }
        String message(){
            if("read_done".equals(kind)){
                String roundInfo="Round "+index+"/"+rounds+" · "+loggedMinutes+" min today. ";
                return isLastRound?roundInfo+"Start a break or keep reading a bit more.":roundInfo+"Start enjoying "+restMin+" min or add more reading time.";
            }
            if("enjoy_done".equals(kind)){
                if(enjoyFirst)return "Ready for round "+index+" reading ("+workMin+" min), or enjoy a few more minutes?";
                return isLastRound?"Continue enjoying or start another "+workMin+" min reading round?":"Ready for round "+(index+1)+", or enjoy a few more minutes?";
            }
            if("break_done".equals(kind)){
                return canResume?"Resume "+taskName+" or add a few more minutes?":"Back to your day, or take a couple more minutes?";
            }
            return loggedMinutes+" min logged today. Take a break or add 5 minutes.";
        }
    }

    static boolean exact(Context c){
        return Build.VERSION.SDK_INT<31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
    static void channel(Context c) {
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=new NotificationChannel(CHANNEL,"Routine reminders and reviews",NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(true);
        nm.createNotificationChannel(ch);
        NotificationChannel phase=new NotificationChannel(PHASE_CHANNEL,"Read & enjoy phase alerts",NotificationManager.IMPORTANCE_HIGH);
        phase.enableVibration(true);
        phase.setVibrationPattern(new long[]{0,180,100,220});
        Uri sound=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        if(sound!=null){
            AudioAttributes attrs=new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            phase.setSound(sound,attrs);
        }
        phase.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(phase);
    }
    static synchronized boolean claimAlert(Context c,String key){
        if(key==null||key.isEmpty())return false;
        SharedPreferences prefs=Plan.prefs(c);
        String prev=prefs.getString("lastPhaseAlert","");
        if(key.equals(prev))return false;
        prefs.edit().putString("lastPhaseAlert",key).commit();
        return true;
    }
    static void playGentleAlert(Context c){
        try{
            AudioManager am=c.getSystemService(AudioManager.class);
            if(am==null)return;
            int mode=am.getRingerMode();
            if(mode==AudioManager.RINGER_MODE_SILENT)return;
            if(mode==AudioManager.RINGER_MODE_NORMAL){
                try{
                    Uri uri=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                    if(uri!=null){
                        Ringtone r=RingtoneManager.getRingtone(c,uri);
                        if(r!=null){
                            r.setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build());
                            r.play();
                        }
                    }
                }catch(Exception ignored){}
            }
            if(mode==AudioManager.RINGER_MODE_NORMAL||mode==AudioManager.RINGER_MODE_VIBRATE){
                try{
                    Vibrator v=null;
                    if(Build.VERSION.SDK_INT>=31){
                        VibratorManager vm=c.getSystemService(VibratorManager.class);
                        if(vm!=null)v=vm.getDefaultVibrator();
                    }else{
                        v=c.getSystemService(Vibrator.class);
                    }
                    if(v!=null&&v.hasVibrator()){
                        v.vibrate(VibrationEffect.createWaveform(new long[]{0,150,90,190},-1));
                    }
                }catch(Exception ignored){}
            }
        }catch(Exception ignored){}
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
            Intent intent=new Intent(c,Reminders.class).setAction(ACTION_TICK);
            PendingIntent old=PendingIntent.getBroadcast(c,0,intent,PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
            if(old!=null){a.cancel(old);old.cancel();}
            Next n=new Next();
            // Active breaks and running timers always wake at completion even if routine reminders are muted.
            n.offer(p.data.optLong("breakEnd"),"break","",p.now);
            for(JSONObject task:p.tasks){
                if(p.running(task)&&p.end(task)<=Plan.at(p.date.plusDays(1),"00:00")){
                    n.offer(p.end(task),"finish",task.optString("id"),p.now);
                }
            }
            if(p.data.optBoolean("alerts")&&Plan.list(p.data,"plan").length()>0){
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
                }
            }
            if(n.kind==null)return;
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
    private static Notification.Action buildAction(Context c,int reqCode,String action,String title,PhaseInfo info,int extraMinutes){
        Intent i=new Intent(c,Reminders.class).setAction(action);
        info.writeTo(i);
        if(extraMinutes>0)i.putExtra("extraMinutes",extraMinutes);
        PendingIntent pi=PendingIntent.getBroadcast(c,reqCode,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(Icon.createWithResource(c,R.drawable.mark),title,pi).build();
    }
    static boolean notifyPhaseComplete(Context c,PhaseInfo info){
        channel(c);
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        if(nm==null||!nm.areNotificationsEnabled())return false;
        NotificationChannel ch=nm.getNotificationChannel(PHASE_CHANNEL);
        if(ch==null||ch.getImportance()==NotificationManager.IMPORTANCE_NONE)return false;
        Intent open=new Intent(c,Main.class).putExtra("page","focus");
        PendingIntent target=PendingIntent.getActivity(c,PHASE_NOTIFY_ID,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        String title=info.title(),text=info.message();
        Notification.Builder b=new Notification.Builder(c,PHASE_CHANNEL)
            .setSmallIcon(R.drawable.mark)
            .setContentTitle(title)
            .setContentText(text)
            .setColor(0xffffbf8a)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setContentIntent(target)
            .setAutoCancel(true);
        if("read_done".equals(info.kind)){
            b.addAction(buildAction(c,961,ACTION_START_ENJOY,"Enjoy "+info.restMin+"m",info,0));
            b.addAction(buildAction(c,962,ACTION_EXTEND_READ,"+5m read",info,5));
            b.addAction(buildAction(c,963,ACTION_EXTEND_READ,"+2m read",info,2));
        }else if("enjoy_done".equals(info.kind)){
            b.addAction(buildAction(c,961,ACTION_START_READ,"Start reading",info,0));
            b.addAction(buildAction(c,962,ACTION_EXTEND_ENJOY,"+5m enjoy",info,5));
            b.addAction(buildAction(c,963,ACTION_EXTEND_ENJOY,"+2m enjoy",info,2));
        }else if("break_done".equals(info.kind)){
            if(info.canResume){
                b.addAction(buildAction(c,961,ACTION_START_READ,"Resume",info,0));
                b.addAction(buildAction(c,962,ACTION_EXTEND_ENJOY,"+5m break",info,5));
                b.addAction(buildAction(c,963,ACTION_EXTEND_ENJOY,"+2m break",info,2));
            }else{
                b.addAction(buildAction(c,962,ACTION_EXTEND_ENJOY,"+5m break",info,5));
                b.addAction(buildAction(c,963,ACTION_EXTEND_ENJOY,"+2m break",info,2));
                b.addAction(buildAction(c,964,ACTION_DISMISS_PHASE,"Dismiss",info,0));
            }
        }else{
            b.addAction(buildAction(c,961,ACTION_START_ENJOY,"5m break",info,5));
            b.addAction(buildAction(c,962,ACTION_EXTEND_READ,"+5 min",info,5));
        }
        nm.notify(PHASE_NOTIFY_ID,b.build());
        return true;
    }
    static boolean handlePhaseCompletion(Context c,Plan p,PhaseInfo info,boolean fromCountdown){
        if(!claimAlert(c,info.alertKey))return false;
        try{
            if("read_done".equals(info.kind)||"timer_done".equals(info.kind)){
                Plan.settleSession(p.data,p.now,false);
            }else{
                long rest=p.data.optLong("breakEnd");
                if(rest>0&&rest<=p.now)p.data.remove("breakEnd");
            }
            if(Plan.commit(c,p.data))Main.notifyStateChanged();
            schedule(c);
        }catch(Exception e){Log.w("Daymark","Could not settle phase",e);}
        if(Countdown.visible)return true;
        boolean notified=notifyPhaseComplete(c,info);
        if(!notified)playGentleAlert(c);
        if(!fromCountdown)Countdown.triggerPromptFromReminder(c,info);
        return true;
    }
    static void handlePhaseAction(Context c,String action,PhaseInfo info,int extraMinutes){
        try{
            NotificationManager nm=c.getSystemService(NotificationManager.class);
            if(nm!=null)nm.cancel(PHASE_NOTIFY_ID);
            if(ACTION_DISMISS_PHASE.equals(action)){
                Countdown cd=Countdown.active;
                if(cd!=null)cd.dismissIfPromptOnly();
                return;
            }
            JSONObject data=new JSONObject(Plan.raw(c));
            long now=System.currentTimeMillis();
            boolean changed=false;
            switch(action){
                case ACTION_START_ENJOY:
                    changed=Plan.startEnjoy(data,now,info.taskId,info.restMin>0?info.restMin:(extraMinutes>0?extraMinutes:5));
                    break;
                case ACTION_EXTEND_READ:
                    changed=Plan.extendReading(data,now,info.taskId,extraMinutes>0?extraMinutes:5,info.workMin,info.restMin,info.rounds,info.index,info.enjoyFirst);
                    break;
                case ACTION_START_READ:
                    changed=Plan.startNextRead(data,now);
                    break;
                case ACTION_EXTEND_ENJOY:
                    changed=Plan.extendEnjoy(data,now,info.taskId,extraMinutes>0?extraMinutes:5,info.workMin,info.restMin,info.rounds,info.index,info.single,info.singleLimit,info.enjoyFirst);
                    break;
                case ACTION_END_CYCLE:
                    changed=Plan.endCycle(data,now);
                    break;
            }
            if(changed){
                if(Plan.commit(c,data))Main.notifyStateChanged();
                schedule(c);
            }
            Plan updated=new Plan(data,now);
            Countdown cd=Countdown.active;
            if(Countdown.deadline(updated)>now){
                if(cd!=null)cd.reloadFromPlan();
                else{
                    try{c.startForegroundService(new Intent(c,Countdown.class));}
                    catch(Exception ignored){}
                }
            }else if(cd!=null){
                cd.dismissAndStop();
            }
        }catch(Exception e){Log.w("Daymark","Phase action failed",e);}
    }
    @Override public void onReceive(Context c, Intent intent) {
        try{
            String action=intent.getAction();
            if(ACTION_START_ENJOY.equals(action)||ACTION_EXTEND_READ.equals(action)
                ||ACTION_START_READ.equals(action)||ACTION_EXTEND_ENJOY.equals(action)
                ||ACTION_END_CYCLE.equals(action)||ACTION_DISMISS_PHASE.equals(action)){
                handlePhaseAction(c,action,PhaseInfo.fromIntent(intent),intent.getIntExtra("extraMinutes",5));
                return;
            }
            if(!ACTION_TICK.equals(action))return;
            long when=intent.getLongExtra("when",0);
            Plan p=new Plan(c);
            long rest=p.data.optLong("breakEnd");
            if(rest>0&&rest<=p.now&&rest>=when-60000L&&p.now-rest<=10800000L){
                PhaseInfo info=PhaseInfo.fromFinishedBreak(p,rest);
                handlePhaseCompletion(c,p,info,false);
            }
            JSONObject running=p.runningTask();
            if(running!=null){
                long endMs=p.end(running);
                if(endMs<=p.now&&p.now-endMs<=10800000L){
                    PhaseInfo info=PhaseInfo.fromFinishedReading(p,running,endMs);
                    handlePhaseCompletion(c,p,info,false);
                }
            }
            if(!p.data.optBoolean("alerts")||p.now-when>10800000L)return;
            // Group reminders with equal deadlines and include any that fell due while Android deferred this alarm.
            long review=Plan.at(p.date,p.data.optString("night","21:30"));
            for(JSONObject t:p.tasks){
                String name=t.optString("name"),id=t.optString("id");
                if(Plan.object(p.day,"skips").optBoolean(id)||Plan.object(t,"deferred").optBoolean(p.date.toString()))continue;
                if(!p.done(t)&&!p.running(t)&&t.optBoolean("remind")){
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
