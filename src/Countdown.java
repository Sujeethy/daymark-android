package app.daymark.routine;

import android.app.*;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.*;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Locale;
import org.json.*;

public class Countdown extends Service {
    static volatile boolean visible;
    static volatile Countdown active;
    static final String CHANNEL="countdown";
    static final String ACTION_TOGGLE_TUCK="app.daymark.TOGGLE_TUCK";
    static final String ACTION_SHOW_PROMPT="app.daymark.SHOW_PROMPT";
    private static final int NOTIFY_ID=951;
    private static final long PROMPT_TIMEOUT_MS=5*60*1000L;
    private static final long AUTO_HIDE_DELAY_MS=4000L;

    static void sync(Context c){
        try{
            Plan p=new Plan(c);
            Countdown cd=active;
            if(deadline(p)<=p.now){
                if(cd!=null&&!cd.hasPrompt())cd.stopSelf();
            }else if(cd!=null){
                cd.reloadFromPlan();
            }else if(visible){
                c.startForegroundService(new Intent(c,Countdown.class));
            }
        }catch(Exception ignored){ /* Scheduled finish alert remains available. */ }
    }
    static void onVisibilityChanged(Context c,boolean isVisible){
        visible=isVisible;
        Countdown cd=active;
        if(cd!=null)cd.handler.post(cd::onVisibilityUpdated);
    }
    static void triggerPromptFromReminder(Context c,Reminders.PhaseInfo info){
        try{
            Countdown cd=active;
            if(cd!=null){
                cd.handler.post(()->cd.enterPrompt(info));
                return;
            }
            if(!Settings.canDrawOverlays(c))return;
            Plan p=new Plan(c);
            if(!p.data.optBoolean("floating"))return;
            Intent i=new Intent(c,Countdown.class).setAction(ACTION_SHOW_PROMPT);
            info.writeTo(i);
            c.startForegroundService(i);
        }catch(Exception ignored){}
    }
    static long deadline(Plan p){
        long end=p.data.optLong("breakEnd");
        for(JSONObject t:p.tasks)if(p.running(t))end=p.end(t);
        return Math.min(end,Plan.at(p.date.plusDays(1),"00:00"));
    }

    final Handler handler=new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private KeyguardManager km;
    private PowerManager pm;
    private NotificationManager nm;

    private View chipView;
    private TextView timeView;
    private WindowManager.LayoutParams chipLp;
    private boolean chipIsTucked;
    private View promptView;

    private long end;
    private boolean floating;
    private boolean autoHide;
    private boolean isEnjoyPhase;
    private boolean edgeLeft;
    private float yFrac=0.24f;
    private boolean tucked;
    private boolean screenOn=true;
    private boolean dragging;
    private boolean longPressed;
    private String label="Focus timer";
    private String subLabel="Tap to return to the timer";
    private String lastDisplayed="";
    private Reminders.PhaseInfo activePrompt;
    private Reminders.PhaseInfo lastPhaseSnapshot;
    private long promptExpiresAt;
    private PendingIntent open;

    private final Runnable tick=this::refreshOverlay;
    private final Runnable finishCheck=this::refreshOverlay;
    private final Runnable autoTuck=()->{
        if(autoHide&&!dragging&&!tucked&&activePrompt==null&&!visible&&screenOn){
            tucked=true;
            updateNotification();
            refreshOverlay();
        }
    };
    private final Runnable expirePrompt=()->{
        if(activePrompt!=null&&System.currentTimeMillis()>=promptExpiresAt){
            dismissAndStop();
        }
    };
    private final Runnable longPressTuck=()->{
        if(!dragging&&!tucked&&activePrompt==null){
            longPressed=true;
            setTucked(true,true);
        }
    };
    private final BroadcastReceiver screenRx=new BroadcastReceiver(){
        @Override public void onReceive(Context context,Intent intent){
            String act=intent.getAction();
            if(Intent.ACTION_SCREEN_OFF.equals(act)){
                screenOn=false;
                cancelTimers();
                removeChip();
                removePrompt();
            }else if(Intent.ACTION_SCREEN_ON.equals(act)||Intent.ACTION_USER_PRESENT.equals(act)){
                screenOn=pm==null||pm.isInteractive();
                refreshOverlay();
            }
        }
    };

    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private int screenWidth(){
        DisplayMetrics dm=getResources().getDisplayMetrics();
        return dm.widthPixels;
    }
    private int screenHeight(){
        DisplayMetrics dm=getResources().getDisplayMetrics();
        return dm.heightPixels;
    }
    private int clampY(float frac){
        int h=screenHeight();
        int minY=dp(32);
        int maxY=Math.max(minY,h-dp(96));
        return Math.max(minY,Math.min(maxY,Math.round(frac*h)));
    }
    private float fracForY(int y){
        int h=Math.max(1,screenHeight());
        float f=(float)y/h;
        return Math.max(0.04f,Math.min(0.88f,f));
    }
    private String tuckPrefKey(){return isEnjoyPhase?"tuckedEnjoy":"tuckedRead";}
    private int accentColor(){return isEnjoyPhase?0xff87dfbd:0xffffbf8a;}
    private int accentBorder(){return isEnjoyPhase?0x9987dfbd:0x99ffbf8a;}
    private boolean hasPrompt(){return activePrompt!=null;}

    private void cancelTimers(){
        handler.removeCallbacks(tick);
        handler.removeCallbacks(finishCheck);
        handler.removeCallbacks(autoTuck);
        handler.removeCallbacks(longPressTuck);
    }
    private void removeChip(){
        if(chipView!=null){
            try{wm.removeView(chipView);}catch(Exception ignored){}
            chipView=null;
            timeView=null;
            chipLp=null;
            lastDisplayed="";
        }
    }
    private void removePrompt(){
        if(promptView!=null){
            try{wm.removeView(promptView);}catch(Exception ignored){}
            promptView=null;
        }
    }
    private void setTucked(boolean tuck,boolean persist){
        tucked=tuck;
        if(persist){
            Plan.prefs(this).edit().putBoolean(tuckPrefKey(),tuck).apply();
        }
        updateNotification();
        refreshOverlay();
    }
    void reloadFromPlan(){
        handler.post(()->{
            activePrompt=null;
            promptExpiresAt=0;
            handler.removeCallbacks(expirePrompt);
            removePrompt();
            if(loadFromPlan()){
                updateNotification();
                refreshOverlay();
            }else{
                stopSelf();
            }
        });
    }
    void dismissAndStop(){
        handler.post(()->{
            activePrompt=null;
            promptExpiresAt=0;
            handler.removeCallbacks(expirePrompt);
            cancelTimers();
            removeChip();
            removePrompt();
            stopSelf();
        });
    }
    void dismissIfPromptOnly(){
        handler.post(()->{
            if(activePrompt!=null){
                dismissAndStop();
            }
        });
    }
    void onVisibilityUpdated(){
        if(visible){
            cancelTimers();
            removeChip();
            if(activePrompt!=null){
                activePrompt=null;
                promptExpiresAt=0;
                handler.removeCallbacks(expirePrompt);
                removePrompt();
                stopSelf();
            }
        }else{
            refreshOverlay();
        }
    }
    void enterPrompt(Reminders.PhaseInfo info){
        activePrompt=info;
        promptExpiresAt=System.currentTimeMillis()+PROMPT_TIMEOUT_MS;
        isEnjoyPhase="enjoy_done".equals(info.kind)||"break_done".equals(info.kind);
        cancelTimers();
        removeChip();
        updateNotification();
        refreshOverlay();
    }

    private boolean loadFromPlan(){
        try{
            Plan p=new Plan(this);
            end=deadline(p);
            floating=p.data.optBoolean("floating");
            autoHide=p.data.optBoolean("autoHideFloat");
            SharedPreferences prefs=Plan.prefs(this);
            edgeLeft=prefs.getBoolean("floatEdgeLeft",false);
            yFrac=prefs.getFloat("floatYFrac",0.24f);

            JSONObject running=p.runningTask();
            JSONObject c=p.cycle();
            if(running!=null){
                isEnjoyPhase=false;
                if(p.inCycle()&&!p.isSingleBreak()&&running.optString("id").equals(c.optString("id"))){
                    int idx=Math.max(1,c.optInt("index",1));
                    int rds=Math.max(1,c.optInt("rounds",1));
                    label="Reading · "+running.optString("name")+" ("+idx+"/"+rds+")";
                }else{
                    label=running.optString("name","Focus timer");
                }
                subLabel="Tap to return to the timer";
                lastPhaseSnapshot=Reminders.PhaseInfo.fromFinishedReading(p,running,end);
            }else if(p.data.optLong("breakEnd")>p.now){
                isEnjoyPhase=true;
                if(p.inCycle()&&!p.isSingleBreak()){
                    int idx=Math.max(1,c.optInt("index",1));
                    int rds=Math.max(1,c.optInt("rounds",1));
                    label="Enjoying · Round "+idx+"/"+rds;
                }else{
                    label="Enjoy your break";
                }
                subLabel="Tap to view break";
                lastPhaseSnapshot=Reminders.PhaseInfo.fromFinishedBreak(p,end);
            }else{
                return false;
            }
            boolean savedTuck=prefs.getBoolean(tuckPrefKey(),false);
            tucked=savedTuck;
            return end>p.now;
        }catch(Exception ex){
            return false;
        }
    }
    private Notification buildNotification(){
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Running timers",NotificationManager.IMPORTANCE_LOW));
        if(open==null){
            open=PendingIntent.getActivity(this,NOTIFY_ID,new Intent(this,Main.class).putExtra("page","focus"),
                PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        }
        Notification.Builder b=new Notification.Builder(this,CHANNEL)
            .setSmallIcon(R.drawable.mark)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(open);
        if(activePrompt!=null){
            b.setContentTitle(activePrompt.title())
             .setContentText(activePrompt.message())
             .setUsesChronometer(false)
             .setShowWhen(false);
        }else{
            b.setContentTitle(label)
             .setContentText(subLabel)
             .setWhen(end)
             .setShowWhen(true)
             .setUsesChronometer(true)
             .setChronometerCountDown(true);
            if(floating){
                Intent toggle=new Intent(this,Countdown.class).setAction(ACTION_TOGGLE_TUCK);
                PendingIntent pi=PendingIntent.getService(this,953,toggle,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
                String actionTitle=tucked?"Show timer":"Hide to edge";
                b.addAction(new Notification.Action.Builder(
                    android.graphics.drawable.Icon.createWithResource(this,R.drawable.mark),actionTitle,pi).build());
            }
        }
        return b.build();
    }
    private void updateNotification(){
        try{nm.notify(NOTIFY_ID,buildNotification());}catch(Exception ignored){}
    }

    private void showExpandedPill(){
        if(chipView!=null&&!chipIsTucked)return;
        removeChip();
        int sw=screenWidth();
        LinearLayout pill=new LinearLayout(this);
        pill.setOrientation(LinearLayout.HORIZONTAL);
        pill.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable bg=new GradientDrawable();
        bg.setColor(0xeb16171d);
        bg.setCornerRadius(dp(22));
        bg.setStroke(Math.max(1,dp(1)),accentBorder());
        pill.setBackground(bg);

        View dot=new View(this);
        GradientDrawable dotBg=new GradientDrawable();
        dotBg.setShape(GradientDrawable.OVAL);
        dotBg.setColor(accentColor());
        dot.setBackground(dotBg);
        LinearLayout.LayoutParams dotLp=new LinearLayout.LayoutParams(dp(7),dp(7));
        dotLp.setMargins(edgeLeft?dp(6):dp(12),0,edgeLeft?dp(12):dp(6),0);
        dot.setLayoutParams(dotLp);

        TextView tv=new TextView(this);
        tv.setTextColor(isEnjoyPhase?0xffe8fff7:0xfffff4e8);
        tv.setTextSize(14);
        tv.setTypeface(Typeface.MONOSPACE,Typeface.BOLD);
        tv.setPadding(edgeLeft?dp(4):dp(2),dp(8),edgeLeft?dp(2):dp(4),dp(8));

        View divider=new View(this);
        divider.setBackgroundColor(0x33ffffff);
        LinearLayout.LayoutParams divLp=new LinearLayout.LayoutParams(Math.max(1,dp(1)),dp(16));
        divLp.setMargins(dp(4),0,0,0);
        divider.setLayoutParams(divLp);

        TextView chevron=new TextView(this);
        chevron.setText(edgeLeft?"\u2039":"\u203a");
        chevron.setTextColor(0xffc4c0cb);
        chevron.setTextSize(18);
        chevron.setPadding(dp(10),dp(4),dp(10),dp(4));

        if(edgeLeft){
            pill.addView(chevron);
            pill.addView(divider);
            pill.addView(tv);
            pill.addView(dot);
        }else{
            pill.addView(dot);
            pill.addView(tv);
            pill.addView(divider);
            pill.addView(chevron);
        }

        WindowManager.LayoutParams lp=new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT);
        lp.gravity=Gravity.TOP|Gravity.START;
        int estW=dp(116);
        lp.x=edgeLeft?dp(6):Math.max(0,sw-estW-dp(6));
        lp.y=clampY(yFrac);

        final int slop=ViewConfiguration.get(this).getScaledTouchSlop();
        pill.setOnTouchListener(new View.OnTouchListener(){
            float downRawX,downRawY;
            int startX,startY;
            boolean moved,hitChevron;
            @Override public boolean onTouch(View v,MotionEvent e){
                int w=v.getWidth()>0?v.getWidth():estW;
                int screenW=screenWidth();
                switch(e.getActionMasked()){
                    case MotionEvent.ACTION_DOWN:
                        downRawX=e.getRawX();
                        downRawY=e.getRawY();
                        startX=lp.x;
                        startY=lp.y;
                        moved=false;
                        longPressed=false;
                        dragging=false;
                        hitChevron=edgeLeft?(e.getX()<dp(34)):(e.getX()>w-dp(34));
                        handler.removeCallbacks(autoTuck);
                        handler.removeCallbacks(longPressTuck);
                        handler.postDelayed(longPressTuck,500);
                        return true;
                    case MotionEvent.ACTION_MOVE:{
                        float dx=e.getRawX()-downRawX;
                        float dy=e.getRawY()-downRawY;
                        if(!moved&&(Math.abs(dx)>slop||Math.abs(dy)>slop)){
                            moved=true;
                            dragging=true;
                            handler.removeCallbacks(longPressTuck);
                        }
                        if(moved){
                            int minX=-dp(24);
                            int maxX=Math.max(0,screenW-w+dp(24));
                            lp.x=Math.max(minX,Math.min(maxX,startX+Math.round(dx)));
                            int minY=dp(32);
                            int maxY=Math.max(minY,screenHeight()-dp(96));
                            lp.y=Math.max(minY,Math.min(maxY,startY+Math.round(dy)));
                            try{wm.updateViewLayout(v,lp);}catch(Exception ignored){}
                        }
                        return true;
                    }
                    case MotionEvent.ACTION_UP:{
                        handler.removeCallbacks(longPressTuck);
                        dragging=false;
                        if(longPressed)return true;
                        float dx=e.getRawX()-downRawX;
                        if(moved){
                            boolean pushEdge=(edgeLeft&&(lp.x<-dp(12)||dx<-dp(28)))
                                ||(!edgeLeft&&(lp.x+w>screenW+dp(12)||dx>dp(28)));
                            if(pushEdge){
                                setTucked(true,true);
                                return true;
                            }
                            boolean newLeft=(lp.x+w/2)<screenW/2;
                            yFrac=fracForY(lp.y);
                            boolean flipped=newLeft!=edgeLeft;
                            edgeLeft=newLeft;
                            Plan.prefs(Countdown.this).edit()
                                .putBoolean("floatEdgeLeft",edgeLeft)
                                .putFloat("floatYFrac",yFrac).apply();
                            if(flipped){
                                removeChip();
                                refreshOverlay();
                            }else{
                                lp.x=edgeLeft?dp(6):Math.max(0,screenW-w-dp(6));
                                lp.y=clampY(yFrac);
                                try{wm.updateViewLayout(v,lp);}catch(Exception ignored){}
                                if(autoHide)handler.postDelayed(autoTuck,AUTO_HIDE_DELAY_MS);
                            }
                            return true;
                        }
                        if(hitChevron){
                            setTucked(true,true);
                        }else{
                            try{if(open!=null)open.send();}catch(Exception ignored){}
                        }
                        return true;
                    }
                    case MotionEvent.ACTION_CANCEL:
                        handler.removeCallbacks(longPressTuck);
                        dragging=false;
                        if(autoHide)handler.postDelayed(autoTuck,AUTO_HIDE_DELAY_MS);
                        return true;
                }
                return false;
            }
        });

        try{
            wm.addView(pill,lp);
            chipView=pill;
            timeView=tv;
            chipLp=lp;
            chipIsTucked=false;
            pill.post(()->{
                if(chipView==pill&&chipLp==lp&&pill.getWidth()>0){
                    lp.x=edgeLeft?dp(6):Math.max(0,screenWidth()-pill.getWidth()-dp(6));
                    try{wm.updateViewLayout(pill,lp);}catch(Exception ignored){}
                }
            });
        }catch(Exception denied){
            removeChip();
            floating=false;
        }
    }

    private void showTuckedTab(){
        if(chipView!=null&&chipIsTucked)return;
        removeChip();
        int sw=screenWidth();
        FrameLayout outer=new FrameLayout(this);
        FrameLayout tab=new FrameLayout(this);
        float r=dp(10);
        float[] radii=edgeLeft?new float[]{0,0,r,r,r,r,0,0}:new float[]{r,r,0,0,0,0,r,r};
        GradientDrawable bg=new GradientDrawable();
        bg.setCornerRadii(radii);
        bg.setColor(0xcc14151c);
        bg.setStroke(Math.max(1,dp(1)),isEnjoyPhase?0xcc87dfbd:0xccffbf8a);
        tab.setBackground(bg);

        View grip=new View(this);
        GradientDrawable gripBg=new GradientDrawable();
        gripBg.setCornerRadius(dp(2));
        gripBg.setColor(accentColor());
        grip.setBackground(gripBg);
        FrameLayout.LayoutParams gripLp=new FrameLayout.LayoutParams(dp(2),dp(16),Gravity.CENTER);
        tab.addView(grip,gripLp);

        FrameLayout.LayoutParams tabLp=new FrameLayout.LayoutParams(dp(8),dp(46),
            (edgeLeft?Gravity.START:Gravity.END)|Gravity.CENTER_VERTICAL);
        outer.addView(tab,tabLp);

        int outerW=dp(18),outerH=dp(54);
        WindowManager.LayoutParams lp=new WindowManager.LayoutParams(
            outerW,outerH,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT);
        lp.gravity=Gravity.TOP|Gravity.START;
        lp.x=edgeLeft?0:Math.max(0,sw-outerW);
        lp.y=clampY(yFrac);

        final int slop=ViewConfiguration.get(this).getScaledTouchSlop();
        outer.setOnTouchListener(new View.OnTouchListener(){
            float downRawX,downRawY;
            int startY;
            boolean movedV;
            @Override public boolean onTouch(View v,MotionEvent e){
                switch(e.getActionMasked()){
                    case MotionEvent.ACTION_DOWN:
                        downRawX=e.getRawX();
                        downRawY=e.getRawY();
                        startY=lp.y;
                        movedV=false;
                        return true;
                    case MotionEvent.ACTION_MOVE:{
                        float dx=e.getRawX()-downRawX;
                        float dy=e.getRawY()-downRawY;
                        boolean inward=edgeLeft?(dx>dp(18)):(dx<-dp(18));
                        if(inward&&Math.abs(dx)>Math.abs(dy)){
                            setTucked(false,!autoHide);
                            return true;
                        }
                        if(!movedV&&Math.abs(dy)>slop){
                            movedV=true;
                        }
                        if(movedV){
                            int minY=dp(32);
                            int maxY=Math.max(minY,screenHeight()-dp(96));
                            lp.y=Math.max(minY,Math.min(maxY,startY+Math.round(dy)));
                            try{wm.updateViewLayout(v,lp);}catch(Exception ignored){}
                        }
                        return true;
                    }
                    case MotionEvent.ACTION_UP:
                        if(movedV){
                            yFrac=fracForY(lp.y);
                            Plan.prefs(Countdown.this).edit().putFloat("floatYFrac",yFrac).apply();
                        }else{
                            setTucked(false,!autoHide);
                        }
                        return true;
                    case MotionEvent.ACTION_CANCEL:
                        return true;
                }
                return false;
            }
        });

        try{
            wm.addView(outer,lp);
            chipView=outer;
            timeView=null;
            chipLp=lp;
            chipIsTucked=true;
        }catch(Exception denied){
            removeChip();
            floating=false;
        }
    }

    private TextView cardButton(String text,int bgColor,int textColor,int textSizeSp,int minHeightDp){
        TextView b=new TextView(this);
        b.setText(text);
        b.setTextColor(textColor);
        b.setTextSize(textSizeSp);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(minHeightDp));
        b.setPadding(dp(12),dp(8),dp(12),dp(8));
        GradientDrawable bg=new GradientDrawable();
        bg.setColor(bgColor);
        bg.setCornerRadius(dp(14));
        b.setBackground(bg);
        return b;
    }

    private void runPromptAction(String action,int extraMinutes){
        Reminders.PhaseInfo info=activePrompt;
        if(info==null)return;
        Reminders.handlePhaseAction(this,action,info,extraMinutes);
    }

    private void showPromptOverlay(){
        if(promptView!=null||activePrompt==null)return;
        final Reminders.PhaseInfo info=activePrompt;
        int sw=screenWidth();
        int cardW=Math.min(Math.max(dp(240),sw-dp(32)),dp(340));

        LinearLayout card=new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(18),dp(16),dp(18),dp(14));
        GradientDrawable cardBg=new GradientDrawable();
        cardBg.setColor(0xf71b1b22);
        cardBg.setCornerRadius(dp(22));
        cardBg.setStroke(Math.max(1,dp(1)),accentBorder());
        card.setBackground(cardBg);

        LinearLayout header=new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);

        TextView title=new TextView(this);
        title.setText(info.title());
        title.setTextColor(0xfff9f6f1);
        title.setTextSize(17);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams titleLp=new LinearLayout.LayoutParams(0,LinearLayout.LayoutParams.WRAP_CONTENT,1f);
        header.addView(title,titleLp);

        if("read_done".equals(info.kind)||"enjoy_done".equals(info.kind)){
            TextView badge=new TextView(this);
            badge.setText(("read_done".equals(info.kind)&&info.isLastRound)?"All done":"Round "+info.index+" / "+info.rounds);
            badge.setTextColor(accentColor());
            badge.setTextSize(11);
            badge.setTypeface(Typeface.DEFAULT_BOLD);
            badge.setPadding(dp(8),dp(3),dp(8),dp(3));
            GradientDrawable badgeBg=new GradientDrawable();
            badgeBg.setColor(0xff29282e);
            badgeBg.setCornerRadius(dp(10));
            badge.setBackground(badgeBg);
            LinearLayout.LayoutParams badgeLp=new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT,LinearLayout.LayoutParams.WRAP_CONTENT);
            badgeLp.setMargins(dp(6),0,dp(8),0);
            header.addView(badge,badgeLp);
        }

        TextView close=new TextView(this);
        close.setText("\u2715");
        close.setTextColor(0xffb2afb9);
        close.setTextSize(16);
        close.setPadding(dp(8),dp(2),dp(4),dp(2));
        close.setOnClickListener(v->{
            try{nm.cancel(Reminders.PHASE_NOTIFY_ID);}catch(Exception ignored){}
            dismissAndStop();
        });
        header.addView(close);
        card.addView(header);

        TextView subtitle=new TextView(this);
        subtitle.setText(info.message());
        subtitle.setTextColor(0xffb2afb9);
        subtitle.setTextSize(13);
        subtitle.setPadding(0,dp(6),0,dp(14));
        card.addView(subtitle);

        String primaryText,primaryAct;
        int primaryExtra=0;
        String sec1Text,sec1Act;
        int sec1Extra=2;
        String sec2Text,sec2Act;
        int sec2Extra=5;
        boolean sec2OpensApp=false;

        if("read_done".equals(info.kind)){
            primaryText="Start enjoying · "+info.restMin+" min";
            primaryAct=Reminders.ACTION_START_ENJOY;
            sec1Text="+2 min read";sec1Act=Reminders.ACTION_EXTEND_READ;
            sec2Text="+5 min read";sec2Act=Reminders.ACTION_EXTEND_READ;
        }else if("enjoy_done".equals(info.kind)){
            primaryText="Start reading · "+info.workMin+" min";
            primaryAct=Reminders.ACTION_START_READ;
            sec1Text="+2 min enjoy";sec1Act=Reminders.ACTION_EXTEND_ENJOY;
            sec2Text="+5 min enjoy";sec2Act=Reminders.ACTION_EXTEND_ENJOY;
        }else if("break_done".equals(info.kind)){
            primaryText=info.canResume?"Resume timer":"Done";
            primaryAct=info.canResume?Reminders.ACTION_START_READ:Reminders.ACTION_DISMISS_PHASE;
            sec1Text="+2 min";sec1Act=Reminders.ACTION_EXTEND_ENJOY;
            sec2Text="+5 min";sec2Act=Reminders.ACTION_EXTEND_ENJOY;
        }else{
            primaryText="Take 5 min break";
            primaryAct=Reminders.ACTION_START_ENJOY;
            primaryExtra=5;
            sec1Text="+5 min";sec1Act=Reminders.ACTION_EXTEND_READ;sec1Extra=5;
            sec2Text="Open Daymark";sec2Act="";sec2OpensApp=true;
        }

        final String pAct=primaryAct;
        final int pExtra=primaryExtra;
        TextView primaryBtn=cardButton(primaryText,0xffffbf8a,0xff26170f,15,44);
        primaryBtn.setOnClickListener(v->runPromptAction(pAct,pExtra));
        card.addView(primaryBtn,new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT,LinearLayout.LayoutParams.WRAP_CONTENT));

        LinearLayout secRow=new LinearLayout(this);
        secRow.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams secRowLp=new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT,LinearLayout.LayoutParams.WRAP_CONTENT);
        secRowLp.topMargin=dp(8);

        final String s1Act=sec1Act;
        final int s1Extra=sec1Extra;
        TextView sec1Btn=cardButton(sec1Text,0xff29282e,0xfff9f6f1,13,40);
        sec1Btn.setOnClickListener(v->runPromptAction(s1Act,s1Extra));
        LinearLayout.LayoutParams s1Lp=new LinearLayout.LayoutParams(0,LinearLayout.LayoutParams.WRAP_CONTENT,1f);
        s1Lp.rightMargin=dp(4);
        secRow.addView(sec1Btn,s1Lp);

        final String s2Act=sec2Act;
        final int s2Extra=sec2Extra;
        final boolean s2Open=sec2OpensApp;
        TextView sec2Btn=cardButton(sec2Text,0xff29282e,0xfff9f6f1,13,40);
        sec2Btn.setOnClickListener(v->{
            if(s2Open){
                try{nm.cancel(Reminders.PHASE_NOTIFY_ID);}catch(Exception ignored){}
                try{if(open!=null)open.send();}catch(Exception ignored){}
                dismissAndStop();
            }else{
                runPromptAction(s2Act,s2Extra);
            }
        });
        LinearLayout.LayoutParams s2Lp=new LinearLayout.LayoutParams(0,LinearLayout.LayoutParams.WRAP_CONTENT,1f);
        s2Lp.leftMargin=dp(4);
        secRow.addView(sec2Btn,s2Lp);
        card.addView(secRow,secRowLp);

        if(!"timer_done".equals(info.kind)){
            LinearLayout footer=new LinearLayout(this);
            footer.setOrientation(LinearLayout.HORIZONTAL);
            footer.setGravity(Gravity.CENTER_VERTICAL);
            LinearLayout.LayoutParams footLp=new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT,LinearLayout.LayoutParams.WRAP_CONTENT);
            footLp.topMargin=dp(10);

            TextView openLink=new TextView(this);
            openLink.setText("Open Daymark");
            openLink.setTextColor(0xffb2afb9);
            openLink.setTextSize(12);
            openLink.setGravity(Gravity.CENTER);
            openLink.setPadding(dp(4),dp(6),dp(4),dp(2));
            openLink.setOnClickListener(v->{
                try{nm.cancel(Reminders.PHASE_NOTIFY_ID);}catch(Exception ignored){}
                try{if(open!=null)open.send();}catch(Exception ignored){}
                dismissAndStop();
            });
            footer.addView(openLink,new LinearLayout.LayoutParams(0,LinearLayout.LayoutParams.WRAP_CONTENT,1f));

            TextView endLink=new TextView(this);
            endLink.setText("End mode");
            endLink.setTextColor(0xffff9589);
            endLink.setTextSize(12);
            endLink.setGravity(Gravity.CENTER);
            endLink.setPadding(dp(4),dp(6),dp(4),dp(2));
            endLink.setOnClickListener(v->runPromptAction(Reminders.ACTION_END_CYCLE,0));
            footer.addView(endLink,new LinearLayout.LayoutParams(0,LinearLayout.LayoutParams.WRAP_CONTENT,1f));
            card.addView(footer,footLp);
        }

        WindowManager.LayoutParams lp=new WindowManager.LayoutParams(
            cardW,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT);
        lp.gravity=Gravity.TOP|Gravity.CENTER_HORIZONTAL;
        lp.y=dp(48);

        try{
            wm.addView(card,lp);
            promptView=card;
        }catch(Exception denied){
            removePrompt();
        }
    }

    private void refreshOverlay(){
        cancelTimers();
        long now=System.currentTimeMillis();
        if(activePrompt!=null){
            removeChip();
            if(visible||now>=promptExpiresAt){
                activePrompt=null;
                promptExpiresAt=0;
                handler.removeCallbacks(expirePrompt);
                removePrompt();
                stopSelf();
                return;
            }
            handler.removeCallbacks(expirePrompt);
            handler.postDelayed(expirePrompt,Math.max(100L,promptExpiresAt-now));
            if(screenOn&&!km.isKeyguardLocked()&&Settings.canDrawOverlays(this)){
                showPromptOverlay();
            }else{
                removePrompt();
            }
            return;
        }

        long remaining=end-now;
        if(remaining<=0){
            removeChip();
            Reminders.PhaseInfo doneInfo=resolveFinishedInfo();
            if(doneInfo!=null){
                try{
                    Plan p=new Plan(this);
                    Reminders.handlePhaseCompletion(this,p,doneInfo,true);
                }catch(Exception ignored){}
                if(!visible&&floating&&Settings.canDrawOverlays(this)){
                    enterPrompt(doneInfo);
                    return;
                }
            }
            stopSelf();
            return;
        }

        if(visible||!floating||!screenOn||km.isKeyguardLocked()||!Settings.canDrawOverlays(this)){
            removeChip();
            if(screenOn){
                handler.postDelayed(finishCheck,remaining);
            }
            return;
        }

        if(tucked){
            showTuckedTab();
            handler.postDelayed(finishCheck,remaining);
            return;
        }

        showExpandedPill();
        if(timeView!=null){
            long sec=(remaining+999L)/1000L;
            String txt=sec>=3600
                ?String.format(Locale.US,"%d:%02d:%02d",sec/3600,(sec%3600)/60,sec%60)
                :String.format(Locale.US,"%02d:%02d",sec/60,sec%60);
            if(!txt.equals(lastDisplayed)){
                lastDisplayed=txt;
                timeView.setText(txt);
            }
        }
        long delay=remaining%1000L;
        if(delay<50L)delay+=1000L;
        handler.postDelayed(tick,Math.min(remaining,delay));
        if(autoHide&&!dragging){
            handler.postDelayed(autoTuck,AUTO_HIDE_DELAY_MS);
        }
    }

    private Reminders.PhaseInfo resolveFinishedInfo(){
        try{
            Plan p=new Plan(this);
            JSONObject running=p.runningTask();
            if(running!=null)return Reminders.PhaseInfo.fromFinishedReading(p,running,p.end(running));
            long rest=p.data.optLong("breakEnd");
            if(rest>0)return Reminders.PhaseInfo.fromFinishedBreak(p,rest);
        }catch(Exception ignored){}
        return lastPhaseSnapshot;
    }

    @Override public void onCreate(){
        super.onCreate();
        wm=getSystemService(WindowManager.class);
        km=getSystemService(KeyguardManager.class);
        pm=getSystemService(PowerManager.class);
        nm=getSystemService(NotificationManager.class);
        screenOn=pm==null||pm.isInteractive();
        IntentFilter filter=new IntentFilter();
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        filter.addAction(Intent.ACTION_SCREEN_ON);
        filter.addAction(Intent.ACTION_USER_PRESENT);
        if(Build.VERSION.SDK_INT>=33)registerReceiver(screenRx,filter,Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(screenRx,filter);
        active=this;
    }

    @Override public int onStartCommand(Intent i,int flags,int id){
        try{
            String action=i!=null?i.getAction():null;
            if(ACTION_TOGGLE_TUCK.equals(action)){
                if(activePrompt==null&&end>System.currentTimeMillis()){
                    setTucked(!tucked,!autoHide);
                }
                startForeground(NOTIFY_ID,buildNotification());
                return START_NOT_STICKY;
            }
            if(ACTION_SHOW_PROMPT.equals(action)&&i!=null){
                Reminders.PhaseInfo info=Reminders.PhaseInfo.fromIntent(i);
                activePrompt=info;
                promptExpiresAt=System.currentTimeMillis()+PROMPT_TIMEOUT_MS;
                isEnjoyPhase="enjoy_done".equals(info.kind)||"break_done".equals(info.kind);
                startForeground(NOTIFY_ID,buildNotification());
                active=this;
                if(visible){
                    dismissAndStop();
                }else{
                    cancelTimers();
                    removeChip();
                    refreshOverlay();
                }
                return START_NOT_STICKY;
            }
            activePrompt=null;
            promptExpiresAt=0;
            handler.removeCallbacks(expirePrompt);
            removePrompt();
            boolean valid=loadFromPlan();
            startForeground(NOTIFY_ID,buildNotification());
            active=this;
            if(!valid){
                stopSelf();
                return START_NOT_STICKY;
            }
            refreshOverlay();
        }catch(Exception ex){
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override public void onConfigurationChanged(Configuration newConfig){
        super.onConfigurationChanged(newConfig);
        if(chipView!=null&&chipLp!=null){
            int sw=screenWidth();
            if(chipIsTucked){
                chipLp.x=edgeLeft?0:Math.max(0,sw-dp(18));
            }else{
                int w=chipView.getWidth()>0?chipView.getWidth():dp(116);
                chipLp.x=edgeLeft?dp(6):Math.max(0,sw-w-dp(6));
            }
            chipLp.y=clampY(yFrac);
            try{wm.updateViewLayout(chipView,chipLp);}catch(Exception ignored){}
        }
        if(promptView!=null){
            removePrompt();
            if(activePrompt!=null&&!visible&&screenOn&&!km.isKeyguardLocked()&&Settings.canDrawOverlays(this)){
                showPromptOverlay();
            }
        }
    }

    @Override public void onDestroy(){
        active=null;
        cancelTimers();
        handler.removeCallbacks(expirePrompt);
        removeChip();
        removePrompt();
        try{unregisterReceiver(screenRx);}catch(Exception ignored){}
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent i){return null;}
}
