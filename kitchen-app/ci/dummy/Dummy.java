package dummy;
import android.app.Activity; import android.content.*; import android.graphics.Color; import android.media.*; import android.media.session.*; import android.os.Bundle; import android.util.Log; import android.view.*; import android.widget.*;
/** Stands in for Fully, Netflix and Kan BOX in the test: shows a grid and writes down every key it gets. */
public class Dummy extends Activity {
  @Override protected void onCreate(Bundle b){ super.onCreate(b); GridLayout g=new GridLayout(this); g.setColumnCount(4); g.setBackgroundColor(Color.rgb(20,30,60));
    for(int i=0;i<12;i++){ final int n=i; Button x=new Button(this); x.setText(getPackageName().replaceAll(".*\\.","")+" "+i); x.setTextSize(22); x.setOnClickListener(new View.OnClickListener(){ public void onClick(View v){ Log.i("DUMMY",getPackageName()+" CLICK "+n); }}); 
      x.setOnFocusChangeListener(new View.OnFocusChangeListener(){ public void onFocusChange(View v,boolean f){ if(f) Log.i("DUMMY",getPackageName()+" FOCUS "+n); }}); GridLayout.LayoutParams p=new GridLayout.LayoutParams(); p.width=400; p.height=200; g.addView(x,p); }
    setContentView(g); asked(getIntent()); film(getIntent()); }
  @Override protected void onNewIntent(Intent i){ super.onNewIntent(i); asked(i); film(i); }
  void asked(Intent i){ if(i!=null&&i.getData()!=null) Log.i("DUMMY",getPackageName()+" ASKED "+i.getAction()+" "+i.getData().getHost()+" "+i.getData().getPath()+" q="+i.getData().getQueryParameter("q")+" source="+i.getStringExtra("source")); }
  @Override public boolean dispatchKeyEvent(KeyEvent e){ if(e.getAction()==0) Log.i("DUMMY",getPackageName()+" KEY "+KeyEvent.keyCodeToString(e.getKeyCode())); return super.dispatchKeyEvent(e); }
  @Override protected void onResume(){ super.onResume(); Log.i("DUMMY",getPackageName()+" RESUME"); }

  static AudioTrack sound; static MediaSession session;
  static void end(String why){ Log.i("DUMMY","the film stops: "+why); if(sound!=null){ sound.stop(); sound.release(); sound=null; } }
  /** A badly made app: its film goes on when its screen is covered. One kind listens only to the Pause key, the other only when somebody else takes the sound. */
  void film(Intent i){ if(i==null||!i.getBooleanExtra("film",false)) return; end("again"); final boolean key=getPackageName().contains("netflix");
    short[] s=new short[44100]; for(int k=0;k<s.length;k++) s[k]=(short)(3000*Math.sin(k*440*2*Math.PI/44100)); sound=new AudioTrack(AudioManager.STREAM_MUSIC,44100,AudioFormat.CHANNEL_OUT_MONO,AudioFormat.ENCODING_PCM_16BIT,s.length*2,AudioTrack.MODE_STATIC); sound.write(s,0,s.length); sound.setLoopPoints(0,s.length,-1);
    if(session==null){ session=new MediaSession(getApplicationContext(),"film"); session.setFlags(3); session.setCallback(new MediaSession.Callback(){ public void onPause(){ Log.i("DUMMY","Pause key"); if(key) end("Pause key"); } }); }
    session.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_PLAY).setState(PlaybackState.STATE_PLAYING,0,1f).build()); session.setActive(true);
    ((AudioManager)getSystemService(AUDIO_SERVICE)).requestAudioFocus(new AudioManager.OnAudioFocusChangeListener(){ public void onAudioFocusChange(int c){ Log.i("DUMMY","sound focus "+c); if(!key&&c<0) end("focus"); } },AudioManager.STREAM_MUSIC,AudioManager.AUDIOFOCUS_GAIN);
    sound.play(); Log.i("DUMMY",getPackageName()+" plays a film"); }

  /** A screen saver. */
  public static class Saver extends android.service.dreams.DreamService { @Override public void onAttachedToWindow(){ super.onAttachedToWindow(); setInteractive(false); setFullscreen(true); TextView v=new TextView(this); v.setText("screen saver"); v.setTextSize(60); setContentView(v); Log.i("DUMMY","screen saver is up"); } }

  /** A message that the TV itself, or another app, shows over the film for a few seconds. */
  public static class Note extends BroadcastReceiver { @Override public void onReceive(Context c,Intent i){ final Context a=c.getApplicationContext(); final WindowManager w=(WindowManager)a.getSystemService("window"); final FrameLayout f=new FrameLayout(a); f.setBackgroundColor(Color.rgb(150,60,20)); f.setFocusable(true); Button b=new Button(a); b.setText("battery low"); f.addView(b);
    w.addView(f,new WindowManager.LayoutParams(700,200,2038,i.getBooleanExtra("focus",true)?0:8,android.graphics.PixelFormat.OPAQUE)); Log.i("DUMMY","message is up"); f.postDelayed(new Runnable(){ public void run(){ w.removeView(f); Log.i("DUMMY","message is gone"); } },4000); } }
}
