package app.daymark.routine;

import android.app.*;
import android.app.usage.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.provider.CalendarContract.Instances;
import android.database.Cursor;
import android.telecom.TelecomManager;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.time.*;
import java.util.*;
import org.json.*;

public class Main extends Activity {
    static volatile Main current;
    static void notifyStateChanged(){
        Main m=current;
        if(m!=null&&!m.isDestroyed()&&m.web!=null){
            m.runOnUiThread(()->{
                if(!m.isDestroyed()&&m.web!=null){
                    m.web.evaluateJavascript("window.syncFromPhone?.()",null);
                }
            });
        }
    }
    WebView web;
    static final String BASE="https://daymark.invalid/";
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        current=this;
        Reminders.channel(this);
        web=new WebView(this);
        android.widget.FrameLayout frame=new android.widget.FrameLayout(this);
        frame.addView(web);
        frame.setOnApplyWindowInsetsListener((v,in)->{
            v.setPadding(in.getSystemWindowInsetLeft(),in.getSystemWindowInsetTop(),in.getSystemWindowInsetRight(),in.getSystemWindowInsetBottom());
            return in.consumeSystemWindowInsets();
        });
        web.setBackgroundColor(0xff101013);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.addJavascriptInterface(new Bridge(),"Phone");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
                String url=req.getUrl().toString();
                if(url.startsWith(BASE)){
                    String path=url.substring(BASE.length());
                    if(path.matches("[a-z0-9]+\\.(html|css|js|svg|ttf)")){
                        String type=path.endsWith("css")?"text/css":path.endsWith("js")?"application/javascript":
                            path.endsWith("ttf")?"font/ttf":path.endsWith("svg")?"image/svg+xml":"text/html";
                        try{return new WebResourceResponse(type,"UTF-8",getAssets().open(path));}catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
            @Override public void onPageFinished(WebView view,String url){route();}
        });
        setContentView(frame);
        web.loadUrl(BASE+"index.html");
    }
    void route(){
        if("focus".equals(getIntent().getStringExtra("page")))web.evaluateJavascript("window.showFocus?.()",null);
        else if("review".equals(getIntent().getStringExtra("page")))web.evaluateJavascript("window.openReview?.()",null);
        else if("today".equals(getIntent().getStringExtra("page")))web.evaluateJavascript("window.home?.()",null);
        getIntent().removeExtra("page");
    }
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);route();}
    @Override protected void onResume(){
        super.onResume();
        web.onResume();
        web.resumeTimers();
        current=this;
        Countdown.onVisibilityChanged(this,true);
        try{getSystemService(NotificationManager.class).cancel(Reminders.PHASE_NOTIFY_ID);}catch(Exception ignored){}
        Reminders.schedule(this);
        web.evaluateJavascript("window.refresh?.()",null);
    }
    @Override protected void onStop(){
        Countdown.onVisibilityChanged(this,false);
        web.onPause();
        web.pauseTimers();
        super.onStop();
    }
    @Override protected void onDestroy(){
        if(current==this)current=null;
        super.onDestroy();
    }
    @Override public void onRequestPermissionsResult(int code,String[] perms,int[] results){
        super.onRequestPermissionsResult(code,perms,results);
        if(code==74){
            if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)readBusy();
            else web.evaluateJavascript("window.busyResult?.(null)",null);
        }
        web.evaluateJavascript("window.refresh?.()",null);
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("window.goBack && window.goBack()",s->{if(!"true".equals(s))moveTaskToBack(true);});
    }
    static boolean safeTarget(Context c,String pkg){
        if(pkg.equals(c.getPackageName())||pkg.equals("android")||pkg.startsWith("com.android.systemui")||
            pkg.contains("settings")||pkg.contains("dialer")||pkg.contains("emergency")||pkg.contains("incallui")||
            pkg.contains("launcher")||pkg.contains("permissioncontroller")||pkg.equals("com.android.phone"))return false;
        TelecomManager tm=c.getSystemService(TelecomManager.class);
        if(tm!=null&&pkg.equals(tm.getDefaultDialerPackage()))return false;
        Intent home=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(pkg);
        return c.getPackageManager().queryIntentActivities(home,0).isEmpty();
    }
    boolean usageAccess(){
        return getSystemService(AppOpsManager.class).checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,
            android.os.Process.myUid(),getPackageName())==AppOpsManager.MODE_ALLOWED;
    }
    String label(String pkg){
        try{PackageManager pm=getPackageManager();return pm.getApplicationLabel(pm.getApplicationInfo(pkg,0)).toString();}
        catch(Exception e){return pkg;}
    }
    // Read only a user-selected document. Never navigate the WebView to an external URI.
    private String readPlan(InputStream input) throws IOException {
        if(input==null) throw new IOException();
        try(InputStream stream=input; ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192];
            int n;
            while((n=stream.read(buf))!=-1){
                if(out.size()+n>512*1024)throw new IOException();
                out.write(buf,0,n);
            }
            return out.toString("UTF-8");
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request!=41||result!=RESULT_OK||data==null||data.getData()==null)return;
        Uri uri=data.getData();
        new Thread(()->{
            try{
                if(!"content".equals(uri.getScheme()))throw new IOException();
                String raw=readPlan(getContentResolver().openInputStream(uri));
                runOnUiThread(()->web.evaluateJavascript("window.previewPlan("+JSONObject.quote(raw)+")",null));
            }catch(Exception ex){
                runOnUiThread(()->Toast.makeText(Main.this,"Choose a Daymark JSON plan under 512 KB.",Toast.LENGTH_LONG).show());
            }
        },"PlanImport").start();
    }
    // Only user-triggered, one-time snapshots. No event text or account identifiers are requested.
    private void readBusy(){
        new Thread(()->{
            String payload="null";
            try{
                LocalDate first=LocalDate.now();
                Uri.Builder uri=Instances.CONTENT_URI.buildUpon();
                ContentUris.appendId(uri,Plan.at(first,"00:00"));
                ContentUris.appendId(uri,Plan.at(first.plusDays(8),"00:00"));
                JSONArray result=new JSONArray();
                String filter=Instances.ALL_DAY+"=0 AND "+Instances.VISIBLE+"=1";
                String[] cols={Instances.BEGIN,Instances.END,Instances.AVAILABILITY,Instances.STATUS,Instances.SELF_ATTENDEE_STATUS};
                try(Cursor rows=getContentResolver().query(uri.build(),cols,filter,null,Instances.BEGIN+" ASC")){
                    if(rows==null)throw new IOException();
                    while(rows.moveToNext()){
                        if(rows.getInt(2)==Instances.AVAILABILITY_FREE||rows.getInt(3)==Instances.STATUS_CANCELED||rows.getInt(4)==android.provider.CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED)continue;
                        if(result.length()>=2000)throw new IOException();
                        result.put(new JSONArray().put(rows.getLong(0)).put(rows.getLong(1)));
                    }
                }
                payload=result.toString();
            }catch(Exception ignored){}
            final String response=payload;
            runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript("window.busyResult?.("+response+")",null);});
        },"CalendarTimes").start();
    }
    final class Bridge {
        @JavascriptInterface public String personalPlan(){
            try{return readPlan(getAssets().open("personal.json"));}
            catch(IOException ignored){return "";}
        }
        @JavascriptInterface public void problem(String slug){
            if(slug==null||!slug.matches("[a-z0-9-]{1,150}"))return;
            runOnUiThread(()->{
                try{ startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://leetcode.com/problems/"+slug+"/"))); }
                catch(ActivityNotFoundException ex){Toast.makeText(Main.this,"No browser available",Toast.LENGTH_SHORT).show();}
            });
        }
        @JavascriptInterface public String load(){return Plan.raw(Main.this);}
        @JavascriptInterface public boolean save(String raw){
            try{
                new Plan(raw,System.currentTimeMillis());
                SharedPreferences prefs=Plan.prefs(Main.this);
                SharedPreferences.Editor edit=prefs.edit();
                if(!prefs.contains("beforeV2") && prefs.contains("state") && !new JSONObject(Plan.raw(Main.this)).has("version"))
                    edit.putString("beforeV2",Plan.raw(Main.this));
                if(!edit.putString("state",raw).commit())return false;
                Reminders.schedule(Main.this);
                runOnUiThread(()->Countdown.sync(Main.this));
                return true;
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public void chime(){Reminders.playGentleAlert(Main.this);}
        @JavascriptInterface public void markAlerted(String key){Reminders.claimAlert(Main.this,key);}
        @JavascriptInterface public String status() throws JSONException{
            NotificationManager n=getSystemService(NotificationManager.class);
            return new JSONObject().put("notifications",n.areNotificationsEnabled()&&n.getNotificationChannel(Reminders.CHANNEL).getImportance()!=0)
                .put("overlay",Settings.canDrawOverlays(Main.this)).put("usage",usageAccess()).put("exact",Reminders.exact(Main.this)).put("service",Edition.connected()).toString();
        }
        @JavascriptInterface public void request(String option){
            runOnUiThread(()->{
                try{
                    Intent i=new Intent();
                    switch(option){
                        case "calendar":
                            if(checkSelfPermission("android.permission.READ_CALENDAR")!=PackageManager.PERMISSION_GRANTED)
                                requestPermissions(new String[]{"android.permission.READ_CALENDAR"},74);
                            else readBusy();
                            return;
                        case "import":
                            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                                .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),41);return;
                        case "overlay": i.setAction(Settings.ACTION_MANAGE_OVERLAY_PERMISSION).setData(Uri.parse("package:"+getPackageName()));break;
                        case "usage": i.setAction(Settings.ACTION_USAGE_ACCESS_SETTINGS);break;
                        case Edition.ACTION:i.setAction(Edition.SETTINGS);break;
                        case "exact":
                            if(Build.VERSION.SDK_INT<31)return;
                            i.setAction(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).setData(Uri.parse("package:"+getPackageName()));break;
                        case "notifications":
                            if(Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED
                            && (!Plan.prefs(Main.this).getBoolean("asked",false)||shouldShowRequestPermissionRationale("android.permission.POST_NOTIFICATIONS"))){
                                Plan.prefs(Main.this).edit().putBoolean("asked",true).apply();
                                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},2);return;
                            }
                            i.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName());break;
                        case "test": Reminders.notify(Main.this,"Daymark reminders","You’re ready for your next routine.","today",42);return;
                        default:return;
                    }
                    startActivity(i);
                }catch(Exception e){Toast.makeText(Main.this,"Open Daymark permissions in Settings",Toast.LENGTH_LONG).show();}
            });
        }
        @JavascriptInterface public String apps() throws JSONException{
            JSONArray items=new JSONArray();
            PackageManager pm=getPackageManager();
            HashSet<String> seen=new HashSet<>();
            for(ResolveInfo r:pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),0)){
                String pkg=r.activityInfo.packageName;
                if(seen.add(pkg)&&safeTarget(Main.this,pkg))items.put(new JSONObject().put("pkg",pkg).put("name",r.loadLabel(pm).toString()));
            }
            return items.toString();
        }
        @JavascriptInterface public String usage(String day) throws JSONException{
            if(!usageAccess())return "{}";
            LocalDate d=LocalDate.parse(day);
            long start=Plan.at(d,"00:00"),end=Math.min(System.currentTimeMillis(),Plan.at(d.plusDays(1),"00:00"));
            UsageEvents events=getSystemService(UsageStatsManager.class).queryEvents(start-86400000L,end);
            if(events==null||start>=end)return "{}";
            Map<String,Long> totals=new HashMap<>();
            UsageEvents.Event e=new UsageEvents.Event();
            String active=null;
            int unlocks=0;
            boolean on=true,locked=false;
            long last=start,total=0;
            while(events.hasNextEvent()){
                events.getNextEvent(e);
                int type=e.getEventType();
                long t=Math.max(e.getTimeStamp(),start);
                if(active!=null&&on&&!locked&&t>last){
                    totals.put(active,totals.getOrDefault(active,0L)+t-last);
                    total+=t-last;
                }
                last=t;
                switch(type){
                    case 1:active=e.getPackageName();break;
                    case 2:if(Objects.equals(active,e.getPackageName()))active=null;break;
                    case 15:on=true;break;
                    case 16:on=false;break;
                    case 17:locked=true;break;
                    case 18:locked=false;if(e.getTimeStamp()>=start)unlocks++;break;
                    case 26:case 27:active=null;break;
                }
            }
            if(active!=null&&on&&!locked&&end>last){totals.put(active,totals.getOrDefault(active,0L)+end-last);total+=end-last;}
            JSONArray entries=new JSONArray();
            for(String pkg:totals.keySet())entries.put(new JSONObject().put("pkg",pkg).put("name",label(pkg)).put("ms",totals.get(pkg)));
            return new JSONObject().put("total",total).put("unlocks",unlocks).put("apps",entries).toString();
        }
    }
}
