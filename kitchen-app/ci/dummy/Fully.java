package dummy;
import android.app.usage.*; import android.content.*; import android.os.Bundle; import java.io.*; import java.net.*; import java.util.*;
/** Stands in for Fully in the test: the board, a locked kiosk that throws out what it did not open, and the same answers over 127.0.0.1:2323. */
public class Fully extends Dummy {
  static final String PASS="ab+c d&1=\u05e9"; static volatile boolean locked=false, deaf=false, strict=false, blind=false; static volatile String white="com.kept.app", pin="1234", scrambled="x0"; static final Set<String> may=Collections.synchronizedSet(new HashSet<String>()); static Context app; static String last="";
  @Override protected void onCreate(Bundle b){ super.onCreate(b); if(app!=null) return; app=getApplicationContext();
    new Thread(){ public void run(){ serve(); } }.start(); new Thread(){ public void run(){ guard(); } }.start(); }
  static void home(){ app.startActivity(new Intent(app,Fully.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)); }
  static void guard(){ UsageStatsManager u=(UsageStatsManager)app.getSystemService("usagestats"); long from=System.currentTimeMillis()-600000; for(;;){ try{ Thread.sleep(200); UsageEvents e=u.queryEvents(from,System.currentTimeMillis()+1000); UsageEvents.Event x=new UsageEvents.Event(); while(e.hasNextEvent()){ e.getNextEvent(x); if(x.getEventType()==1) last=x.getPackageName(); }
      from=System.currentTimeMillis()-5000; if(locked&&last.length()>0&&!last.equals(app.getPackageName())&&!may.contains(last)&&!("\n"+white+"\n").contains("\n"+last+"\n")){ android.util.Log.i("DUMMY","kiosk throws out "+last); home(); Thread.sleep(700); } }catch(Exception e){ android.util.Log.i("DUMMY","guard "+e); } } }
  static void serve(){ try{ ServerSocket s=new ServerSocket(2323); for(;;){ final Socket c=s.accept(); new Thread(){ public void run(){ try{ answer(c); }catch(Exception e){ android.util.Log.i("DUMMY","serve "+e); } } }.start(); } }catch(Exception e){ android.util.Log.i("DUMMY","server "+e); } }
  static void answer(Socket c) throws Exception { BufferedReader r=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8")); String first=r.readLine(); for(String l;(l=r.readLine())!=null&&l.length()>0;); Map<String,String> q=new HashMap<String,String>(); String path=first.split(" ")[1]; int i=path.indexOf('?');
    if(i>=0) for(String kv:path.substring(i+1).split("&")){ int k=kv.indexOf('='); q.put(kv.substring(0,k),URLDecoder.decode(kv.substring(k+1),"UTF-8")); }
    String cmd=String.valueOf(q.get("cmd")), out="{\"status\":\"OK\",\"statustext\":\"done "+cmd+"\"}"; android.util.Log.i("DUMMY","fully asked "+cmd+" "+q.get("package"));
    if(!PASS.equals(q.get("password"))) out="{\"status\":\"Error\",\"statustext\":\"Please login\"}";
    else if(cmd.equals("deviceInfo")) out="{\"deviceName\":\"x\",\"kioskMode\":true,\"foregroundApp\":\""+last+"\",\"kioskLocked\":"+locked+",\"note\":\"\u05e9\u05dc\u05d5\u05dd\"}";
    else if(cmd.equals("lockKiosk")) locked=true; else if(cmd.equals("unlockKiosk")) locked=false; else if(cmd.equals("toForeground")) home();
    else if(cmd.equals("startApplication")&&blind) out="{\"status\":\"Error\",\"statustext\":\"no launch intent\"}";
    else if(cmd.equals("startApplication")){ String p=q.get("package"); if(strict) may.clear(); else may.add(p); if(!deaf){ Intent go=app.getPackageManager().getLaunchIntentForPackage(p); if(go==null) out="{\"status\":\"Error\",\"statustext\":\"not installed\"}"; else app.startActivity(go.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } }
    else if(cmd.equals("startIntent")){ Intent go=Intent.parseUri(q.get("url"),Intent.URI_INTENT_SCHEME); may.add(String.valueOf(go.getComponent()==null?go.getPackage():go.getComponent().getPackageName())); app.startActivity(go.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
    else if(cmd.equals("deaf")) deaf=!deaf; else if(cmd.equals("blind")) blind=!blind; else if(cmd.equals("pinis")) out="{\"same\":"+pin.equals(q.get("value"))+"}"; else if(cmd.equals("strict")){ strict=!strict; may.clear(); }
    else if(cmd.equals("listSettings")) out=new org.json.JSONObject().put("startURL","x").put("kioskAppWhitelist",white).put("kioskPinEnc",scrambled).put("volumeLicenseKey","secret-license").toString();
    else if(cmd.equals("setStringSetting")){ if("kioskPin".equals(q.get("key"))){ pin=q.get("value"); scrambled="x"+System.nanoTime(); } if("kioskAppWhitelist".equals(q.get("key"))){ white=q.get("value"); android.util.Log.i("DUMMY","allowed now "+white.replace("\n",",")); } }
    byte[] b=out.getBytes("UTF-8"); OutputStream o=c.getOutputStream(); if(cmd.equals("deviceInfo")){ int h=b.length/2; o.write("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n".getBytes()); o.write((Integer.toHexString(h)+"\r\n").getBytes()); o.write(b,0,h); o.write(("\r\n"+Integer.toHexString(b.length-h)+"\r\n").getBytes()); o.write(b,h,b.length-h); o.write("\r\n0\r\n\r\n".getBytes()); }
    else { o.write(("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: "+b.length+"\r\nConnection: close\r\n\r\n").getBytes()); o.write(b); } o.flush(); c.close(); }
}
