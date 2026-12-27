package dummy;
import android.app.Activity; import android.graphics.Color; import android.os.Bundle; import android.util.Log; import android.view.*; import android.widget.*;
/** Stands in for Fully, Netflix and Kan BOX in the test: shows a grid and writes down every key it gets. */
public class Dummy extends Activity {
  @Override protected void onCreate(Bundle b){ super.onCreate(b); GridLayout g=new GridLayout(this); g.setColumnCount(4); g.setBackgroundColor(Color.rgb(20,30,60));
    for(int i=0;i<12;i++){ final int n=i; Button x=new Button(this); x.setText(getPackageName().replaceAll(".*\\.","")+" "+i); x.setTextSize(22); x.setOnClickListener(new View.OnClickListener(){ public void onClick(View v){ Log.i("DUMMY",getPackageName()+" CLICK "+n); }}); 
      x.setOnFocusChangeListener(new View.OnFocusChangeListener(){ public void onFocusChange(View v,boolean f){ if(f) Log.i("DUMMY",getPackageName()+" FOCUS "+n); }}); GridLayout.LayoutParams p=new GridLayout.LayoutParams(); p.width=400; p.height=200; g.addView(x,p); }
    setContentView(g); }
  @Override public boolean dispatchKeyEvent(KeyEvent e){ if(e.getAction()==0) Log.i("DUMMY",getPackageName()+" KEY "+KeyEvent.keyCodeToString(e.getKeyCode())); return super.dispatchKeyEvent(e); }
  @Override protected void onResume(){ super.onResume(); Log.i("DUMMY",getPackageName()+" RESUME"); }
}
