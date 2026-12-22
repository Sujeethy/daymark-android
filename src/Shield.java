package app.daymark.routine;

import android.accessibilityservice.AccessibilityService;
import android.view.accessibility.*;
import android.content.*;
import android.os.*;
import android.widget.Toast;
import java.util.*;
import java.net.*;
import org.json.*;

public class Shield extends AccessibilityService {
    static volatile boolean connected;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private PowerManager pm;
    private SharedPreferences prefs;
    private boolean interactive=true;
    private boolean dirty=true;
    private boolean rxRegistered;
    private long last;
    private Plan cached;
    private final Runnable poll=this::checkAndSchedule;
    private final Runnable inspect=this::checkAndSchedule;
    private final SharedPreferences.OnSharedPreferenceChangeListener prefListener=(sp,key)->{
        if("state".equals(key)){
            dirty=true;
            handler.post(this::checkAndSchedule);
        }
    };
    private final BroadcastReceiver screenRx=new BroadcastReceiver(){
        @Override public void onReceive(Context context,Intent intent){
            String act=intent.getAction();
            if(Intent.ACTION_SCREEN_OFF.equals(act)){
                interactive=false;
                handler.removeCallbacks(poll);
                handler.removeCallbacks(inspect);
            }else if(Intent.ACTION_SCREEN_ON.equals(act)){
                interactive=true;
                handler.post(Shield.this::checkAndSchedule);
            }
        }
    };
    @Override protected void onServiceConnected(){
        connected=true;
        pm=getSystemService(PowerManager.class);
        prefs=Plan.prefs(this);
        interactive=pm==null||pm.isInteractive();
        dirty=true;
        prefs.unregisterOnSharedPreferenceChangeListener(prefListener);
        prefs.registerOnSharedPreferenceChangeListener(prefListener);
        if(!rxRegistered){
            IntentFilter filter=new IntentFilter();
            filter.addAction(Intent.ACTION_SCREEN_OFF);
            filter.addAction(Intent.ACTION_SCREEN_ON);
            if(Build.VERSION.SDK_INT>=33)registerReceiver(screenRx,filter,Context.RECEIVER_NOT_EXPORTED);
            else registerReceiver(screenRx,filter);
            rxRegistered=true;
        }
        handler.removeCallbacks(poll);
        handler.post(this::checkAndSchedule);
    }
    @Override public void onDestroy(){
        connected=false;
        handler.removeCallbacksAndMessages(null);
        if(prefs!=null)prefs.unregisterOnSharedPreferenceChangeListener(prefListener);
        if(rxRegistered){
            try{unregisterReceiver(screenRx);}catch(Exception ignored){}
            rxRegistered=false;
        }
        super.onDestroy();
    }
    @Override public void onInterrupt(){}
    private void ensureCached(long now) throws JSONException {
        if(dirty||cached==null){
            cached=new Plan(Plan.raw(this),now);
            dirty=false;
        }else if(cached.data.optBoolean("armed")&&Math.abs(now-cached.now)>800){
            // Re-evaluate local time without parsing every roadmap item and history entry on each event.
            cached=new Plan(cached.data,now);
        }
    }
    @Override public void onAccessibilityEvent(AccessibilityEvent e){
        if(!interactive)return;
        try{
            ensureCached(System.currentTimeMillis());
            if(!cached.data.optBoolean("armed"))return;
            int type=e.getEventType();
            if(Plan.list(cached.data,"sites").length()==0
                &&(type==AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED||type==AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED)){
                return;
            }
        }catch(Exception ignored){return;}
        handler.removeCallbacks(inspect);
        handler.postDelayed(inspect,120);
    }
    static boolean isSupportedBrowser(String pkg){
        switch(pkg){
            case "com.android.chrome":case "com.chrome.beta":case "com.brave.browser":
            case "com.microsoft.emmx":case "org.mozilla.firefox":
                return true;
            default:return false;
        }
    }
    static boolean matches(String address,JSONArray sites){
        try{
            String s=address.trim().toLowerCase(Locale.ROOT);
            if(!s.contains("://"))s="https://"+s;
            String host=new URI(s).getHost();
            if(host==null)return false;
            if(host.endsWith("."))host=host.substring(0,host.length()-1);
            for(int i=0;i<sites.length();i++){
                String domain=sites.optString(i);
                if(!domain.isEmpty()&&(host.equals(domain)||host.endsWith("."+domain)))return true;
            }
        }catch(Exception ignored){}
        return false;
    }
    private boolean blockedSite(AccessibilityNodeInfo root,String pkg,JSONArray sites){
        if(sites.length()==0)return false;
        String field;
        switch(pkg){
            case "com.android.chrome":case "com.chrome.beta":case "com.brave.browser":case "com.microsoft.emmx":
                field="url_bar";break;
            case "org.mozilla.firefox":field="mozac_browser_toolbar_url_view";break;
            default:return false;
        }
        for(AccessibilityNodeInfo node:root.findAccessibilityNodeInfosByViewId(pkg+":id/"+field)){
            boolean hit=!node.isFocused()&&node.isVisibleToUser()&&node.getText()!=null&&matches(node.getText().toString(),sites);
            node.recycle();
            if(hit)return true;
        }
        return false;
    }
    private void checkAndSchedule(){
        handler.removeCallbacks(poll);
        if(!interactive)return;
        long now=System.currentTimeMillis();
        try{
            ensureCached(now);
            if(!cached.data.optBoolean("armed"))return;
            String lock=cached.locked();
            if(lock==null){
                long next=cached.nextLockTime();
                if(next<Long.MAX_VALUE){
                    handler.postDelayed(poll,Math.max(1000L,next-now+250L));
                }
                return;
            }
            JSONArray sites=Plan.list(cached.data,"sites");
            if(SystemClock.elapsedRealtime()-last<800){
                if(sites.length()>0)handler.postDelayed(poll,1000);
                return;
            }
            AccessibilityNodeInfo root=getRootInActiveWindow();
            if(root==null)return;
            String pkg;
            boolean block;
            try{
                pkg=String.valueOf(root.getPackageName());
                block=(Plan.contains(Plan.list(cached.data,"apps"),pkg)
                    ||blockedSite(root,pkg,sites))&&Main.safeTarget(this,pkg);
            }finally{root.recycle();}
            if(block&&performGlobalAction(GLOBAL_ACTION_HOME)){
                last=SystemClock.elapsedRealtime();
                Toast.makeText(this,"Daymark • Finish "+lock+" first",Toast.LENGTH_SHORT).show();
            }else if(sites.length()>0&&isSupportedBrowser(pkg)){
                handler.postDelayed(poll,2500);
            }
        }catch(Exception ignored){/* Windows can disappear between the event and lookup. */}
    }
}
