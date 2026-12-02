package com.kids.quizgate.micprobe;

import android.Manifest;
import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.speech.SpeechRecognizer;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.view.KeyEvent;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Button;
import org.json.JSONObject;
import org.json.JSONArray;
import java.io.File;
import java.io.FileOutputStream;
import java.util.Arrays;

/** 无网络权限、不写音频；只在前台按确认后读取5秒PCM，最终仅保留数值统计。 */
public class ProbeActivity extends Activity {
  private TextView heading,detail; private Button start; private volatile boolean running=false; private boolean interrupted=false;
  private int preferred=0; private int source=MediaRecorder.AudioSource.MIC;
  private final Handler handler=new Handler(); private JSONObject inventory;
  private void save(String name,JSONObject data){try(FileOutputStream out=new FileOutputStream(new File(getFilesDir(),name))){out.write(data.toString(2).getBytes("UTF-8"));}catch(Exception ignored){}}
  private JSONObject device(AudioDeviceInfo d)throws Exception{return new JSONObject().put("id",d.getId()).put("type",d.getType()).put("name",String.valueOf(d.getProductName())).put("source",d.isSource()).put("sampleRates",new JSONArray(d.getSampleRates()));}
  private JSONArray inputs()throws Exception{JSONArray all=new JSONArray();for(AudioDeviceInfo d:((AudioManager)getSystemService(AUDIO_SERVICE)).getDevices(AudioManager.GET_DEVICES_INPUTS))all.put(device(d));return all;}
  @Override public void onCreate(Bundle state){super.onCreate(state);preferred=getIntent().getIntExtra("device",0);source=getIntent().getIntExtra("source",MediaRecorder.AudioSource.MIC);
    LinearLayout root=new LinearLayout(this);root.setOrientation(1);root.setPadding(42,24,42,24);root.setGravity(Gravity.CENTER_VERTICAL);
    heading=new TextView(this);heading.setTextSize(27);heading.setText("遥控器麦克风 · 5秒检测");root.addView(heading);
    detail=new TextView(this);detail.setTextSize(19);root.addView(detail);
    start=new Button(this);start.setText("按确认开始5秒检测");start.setTextSize(21);root.addView(start);
    TextView note=new TextView(this);note.setTextSize(17);note.setText("只看音量，不保存录音、不联网。\n先不要按麦克风键；倒数3秒后，再对遥控器持续说话5秒。");root.addView(note);setContentView(root);start.requestFocus();
    try{inventory=new JSONObject().put("inputs",inputs()).put("recognizerAvailable",SpeechRecognizer.isRecognitionAvailable(this)).put("recognizerActivities",getPackageManager().queryIntentActivities(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH),0).size()).put("ttsServices",getPackageManager().queryIntentServices(new Intent(TextToSpeech.Engine.INTENT_ACTION_TTS_SERVICE),0).size()).put("recordPermission",checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED).put("audioSaved",false).put("networkPermission",false);
      save("inventory.json",inventory);detail.setText("系统输入设备："+inventory.getJSONArray("inputs").length()+"个\n选择输入："+(preferred==0?"系统默认":preferred)+"；音源："+source);
    }catch(Exception e){detail.setText("读取设备失败："+e.getMessage());}
    start.setOnClickListener(v->{if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},1);return;}start.setEnabled(false);heading.setText("3秒后开始，请准备好");handler.postDelayed(()->heading.setText("2秒后开始，请先保持安静"),1000);handler.postDelayed(()->heading.setText("1秒后开始，请准备说话"),2000);handler.postDelayed(this::probe,3000);});
  }
  @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){super.onRequestPermissionsResult(r,p,g);try{inventory.put("recordPermission",checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED);save("inventory.json",inventory);}catch(Exception ignored){} }
  private void probe(){if(running)return;running=true;interrupted=false;start.setEnabled(false);heading.setText("正在检测5秒，请对遥控器说话");
    new Thread(()->{JSONObject result=new JSONObject();AudioRecord recorder=null;short[] buffer=new short[640];long samples=0,nonzero=0;double square=0;int peak=0,errors=0;JSONArray windows=new JSONArray();long began=System.currentTimeMillis();
      try{int rate=16000,min=AudioRecord.getMinBufferSize(rate,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);recorder=new AudioRecord(source,rate,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(4096,min*2));
        result.put("initialized",recorder.getState()==AudioRecord.STATE_INITIALIZED).put("requestedDevice",preferred).put("source",source).put("sampleRate",rate).put("permissionGranted",checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED);
        if(preferred!=0){for(AudioDeviceInfo d:((AudioManager)getSystemService(AUDIO_SERVICE)).getDevices(AudioManager.GET_DEVICES_INPUTS))if(d.getId()==preferred)result.put("preferredAccepted",recorder.setPreferredDevice(d));}
        recorder.startRecording();result.put("recording",recorder.getRecordingState()==AudioRecord.RECORDSTATE_RECORDING);long end=System.currentTimeMillis()+5000,last=System.currentTimeMillis(),count=0;double blockSq=0;int blockPeak=0;
        while(running&&System.currentTimeMillis()<end){int n=recorder.read(buffer,0,buffer.length,AudioRecord.READ_NON_BLOCKING);if(n<0){errors++;Thread.sleep(10);}else if(n==0){Thread.sleep(10);}else{for(int i=0;i<n;i++){int a=Math.abs((int)buffer[i]);samples++;if(a!=0)nonzero++;square+=(double)a*a;blockSq+=(double)a*a;count++;peak=Math.max(peak,a);blockPeak=Math.max(blockPeak,a);}Arrays.fill(buffer,(short)0);}
          if(System.currentTimeMillis()-last>=500){windows.put(new JSONObject().put("rms",count==0?0:Math.sqrt(blockSq/count)).put("peak",blockPeak));last=System.currentTimeMillis();count=0;blockSq=0;blockPeak=0;}
        }
        AudioDeviceInfo routed=recorder.getRoutedDevice();result.put("routedDevice",routed==null?JSONObject.NULL:device(routed));
        result.put("samples",samples).put("nonzeroSamples",nonzero).put("peak",peak).put("rms",samples==0?0:Math.sqrt(square/samples)).put("readErrors",errors).put("windows",windows);
      }catch(Exception e){try{result.put("error",e.getClass().getSimpleName()+": "+e.getMessage());}catch(Exception ignored){}}
      finally{Arrays.fill(buffer,(short)0);if(recorder!=null){try{recorder.stop();}catch(Exception ignored){}recorder.release();}running=false;try{result.put("elapsedMs",System.currentTimeMillis()-began).put("interruptedByPause",interrupted).put("audioSaved",false).put("uploaded",false);}catch(Exception ignored){}save("result.json",result);final JSONObject report=result;runOnUiThread(()->{heading.setText("检测结束，录音通道已关闭");detail.setText("读到采样："+report.optLong("samples")+"\n峰值："+report.optInt("peak")+"；平均音量："+Math.round(report.optDouble("rms"))+"\n"+report.optString("error","不保存音频，仅保存检测数值"));start.setEnabled(true);start.setText("确认可再检测5秒");start.requestFocus();});}
    },"mic-probe").start();
  }
  @Override protected void onPause(){interrupted=true;running=false;handler.removeCallbacksAndMessages(null);super.onPause();}
  @Override public boolean dispatchKeyEvent(KeyEvent e){if(e.getAction()==KeyEvent.ACTION_DOWN)try{save("last-key.json",new JSONObject().put("keyCode",e.getKeyCode()).put("at",System.currentTimeMillis()));}catch(Exception ignored){}return super.dispatchKeyEvent(e);}
}
