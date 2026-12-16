package app.daymark.routine;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.TextView;
import java.time.LocalDate;
import java.util.Locale;
import org.json.*;

public class Countdown extends Service {
    static boolean visible;
    static Countdown active;
    static final String CHANNEL="countdown";
    static void sync(Context c){
        try{
            Plan p=new Plan(c);
            if(deadline(p)<=p.now){
                if(active!=null)active.stopSelf();
            }else if(visible)c.startForegroundService(new Intent(c,Countdown.class));
        }catch(Exception ignored){ /* Scheduled finish alert remains available. */ }
    }
    static long deadline(Plan p){
        long end=p.data.optLong("breakEnd");
        for(JSONObject t:p.tasks)if(p.running(t))end=p.end(t);
        return Math.min(end,Plan.at(p.date.plusDays(1),"00:00"));
    }
    final Handler handler=new Handler(Looper.getMainLooper());
    TextView chip;
    long end;
    boolean floating;
    PendingIntent open;
    int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    void removeChip(){
        if(chip!=null){
            try{getSystemService(WindowManager.class).removeView(chip);}catch(Exception ignored){}
            chip=null;
        }
    }
    void update(){
        handler.removeCallbacks(tick);
        long remaining=end-System.currentTimeMillis();
        if(remaining<=0){removeChip();stopSelf();return;}
        if(visible||!floating||!Settings.canDrawOverlays(this)||getSystemService(KeyguardManager.class).isKeyguardLocked())removeChip();
        else try{
            if(chip==null){
                TextView v=new TextView(this);
                v.setTextColor(0xff95f5d6);v.setTextSize(16);v.setTypeface(Typeface.MONOSPACE,Typeface.BOLD);
                v.setPadding(dp(18),dp(9),dp(18),dp(9));
                GradientDrawable bg=new GradientDrawable();bg.setColor(0xff080e19);bg.setCornerRadius(dp(30));bg.setStroke(dp(1),0xff477269);v.setBackground(bg);
                v.setOnClickListener(view->{try{open.send();}catch(Exception ignored){}});
                v.setOnLongClickListener(view->{floating=false;removeChip();return true;});
                WindowManager.LayoutParams lp=new WindowManager.LayoutParams(-2,-2,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,PixelFormat.TRANSLUCENT);
                lp.gravity=Gravity.TOP|Gravity.CENTER_HORIZONTAL;lp.y=dp(8);
                getSystemService(WindowManager.class).addView(v,lp);chip=v;
            }
            long sec=(remaining+999)/1000;
            chip.setText(String.format(Locale.US,"◷ %02d:%02d",sec/60,sec%60));
        }catch(Exception denied){removeChip();floating=false;}
        handler.postDelayed(tick,Math.min(remaining,1000));
    }
    final Runnable tick=this::update;
    @Override public int onStartCommand(Intent i,int flags,int id){
        try{
            Plan p=new Plan(this);
            end=deadline(p);
            floating=p.data.optBoolean("floating");
            String label="Enjoy your break";
            for(JSONObject t:p.tasks)if(p.running(t))label=t.optString("name");
            NotificationManager nm=getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Running timers",NotificationManager.IMPORTANCE_LOW));
            open=PendingIntent.getActivity(this,951,new Intent(this,Main.class).putExtra("page","focus"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            Notification n=new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.mark).setContentTitle(label)
                .setContentText("Tap to return to the timer").setOngoing(true).setOnlyAlertOnce(true)
                .setWhen(end).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true).setContentIntent(open).build();
            startForeground(951,n);
            active=this;update();
        }catch(Exception ex){stopSelf();}
        return START_NOT_STICKY;
    }
    @Override public void onDestroy(){active=null;handler.removeCallbacks(tick);removeChip();super.onDestroy();}
    @Override public IBinder onBind(Intent i){return null;}
}
