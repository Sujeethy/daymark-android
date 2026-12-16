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
    private long last;
    private String previous;
    private Plan cached;
    private final Runnable poll=new Runnable(){
        public void run(){check();handler.postDelayed(this,1800);}
    };
    @Override protected void onServiceConnected(){connected=true;handler.removeCallbacks(poll);handler.post(poll);}
    @Override public void onDestroy(){connected=false;handler.removeCallbacksAndMessages(null);super.onDestroy();}
    @Override public void onInterrupt(){}
    private final Runnable inspect=this::check;
    @Override public void onAccessibilityEvent(AccessibilityEvent e){
        handler.removeCallbacks(inspect);
        handler.postDelayed(inspect,90);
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
    private void check(){
        long now=System.currentTimeMillis();
        if(SystemClock.elapsedRealtime()-last<800||!getSystemService(PowerManager.class).isInteractive())return;
        String raw=Plan.raw(this);
        try{
            if(!raw.equals(previous)||cached==null){
                cached=new Plan(raw,now);
                previous=raw;
            }else if(cached.data.optBoolean("armed")&&Math.abs(now-cached.now)>800){
                // Re-evaluate local time without parsing every roadmap item and history entry on each poll.
                cached=new Plan(cached.data,now);
            }
            String lock=cached.locked();
            if(lock==null)return;
            AccessibilityNodeInfo root=getRootInActiveWindow();
            if(root==null)return;
            boolean block;
            try{
                String pkg=String.valueOf(root.getPackageName());
                block=(Plan.contains(Plan.list(cached.data,"apps"),pkg)
                    ||blockedSite(root,pkg,Plan.list(cached.data,"sites")))&&Main.safeTarget(this,pkg);
            }finally{root.recycle();}
            if(block&&performGlobalAction(GLOBAL_ACTION_HOME)){
                last=SystemClock.elapsedRealtime();
                Toast.makeText(this,"Daymark • Finish "+lock+" first",Toast.LENGTH_SHORT).show();
            }
        }catch(Exception ignored){/* Windows can disappear between the event and lookup. */}
    }
}
