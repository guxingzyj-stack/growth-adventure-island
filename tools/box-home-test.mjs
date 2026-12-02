// 用真实遥控按键检查三入口、配对二维码和首次家长设置；不创建用户密码、不作答。
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';import {LocalVault} from './lib/local-vault.mjs';
const cfg=JSON.parse(fs.readFileSync('.local/management/settings.json','utf8')),secrets=new LocalVault('.local/management/credentials.protected.json').get();
const adb='D:/androidtool/android-sdk/platform-tools/adb.exe',serial=new URL(cfg.boxUrl).hostname+':5555';
const run=args=>execFileSync(adb,['-s',serial,...args],{windowsHide:true,maxBuffer:8*1024*1024,timeout:20000});
const out='docs/reports/simplification-implementation-20261105',privateDir=path.resolve('.local/home-ui-test');fs.mkdirSync(privateDir,{recursive:true});fs.mkdirSync(out,{recursive:true});
const api=async route=>(await fetch(cfg.boxUrl+route,{headers:{'X-KB-Token':secrets.tvToken},signal:AbortSignal.timeout(6000)})).json();
function nodes(){run(['shell','uiautomator','dump','/data/local/tmp/kb-home-ui.xml']);const xml=run(['exec-out','cat','/data/local/tmp/kb-home-ui.xml']).toString('utf8');return [...xml.matchAll(/<node\b([^>]+)>/g)].map(m=>Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(v=>[v[1],v[2]])));}
function screen(file){fs.writeFileSync(file,run(['exec-out','screencap','-p']));}
const before=await api('/api/learning');const stable=v=>({daily:v.daily,progress:v.progress,app:v.app,pending:v.gateState?.pending?{ids:v.gateState.pending.questionIds,answers:v.gateState.pending.answers,idx:v.gateState.pending.idx}:null});
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(stable(v))).digest('hex');const checks=[];
try{
 run(['shell','am','start','-n','com.kids.quizgate/.MainActivity']);let current=nodes();
 const buttons=current.filter(n=>n.class==='android.widget.Button'&&n['clickable']==='true');
 assert.equal(buttons.length,3);assert.equal(buttons[1].text,'手机管理');assert.equal(buttons[2].text,'家长入口');checks.push('首页只有三个操作入口');screen(out+'/tv-home.png');
 if((await api('/api/parent-auth')).configured)throw new Error('已设置真实密码，保留现有密码；二维码与首次设置检查需家长验证后进行。');
 let focus=buttons.findIndex(b=>b.focused==='true');if(focus<0)focus=0;
 const steps=(1-focus+3)%3;for(let i=0;i<steps;i++)run(['shell','input','keyevent','22']);
 current=nodes();assert.ok(current.some(n=>n.text==='手机管理'&&n.focused==='true'));checks.push('方向键能够选中手机管理');
 run(['shell','input','keyevent','23']);current=nodes();assert.ok(current.some(n=>n['content-desc']==='手机管理配对二维码'));
 const qrFile=path.join(privateDir,'pairing-private.png');screen(qrFile);
 const javaSource=String.raw`import java.io.*;import javax.imageio.ImageIO;import com.google.zxing.*;import com.google.zxing.common.*;import com.google.zxing.qrcode.*;
public class QRCheck{public static void main(String[]a)throws Exception{var image=ImageIO.read(new File(a[0]));var source=new RGBLuminanceSource(image.getWidth(),image.getHeight(),image.getRGB(0,0,image.getWidth(),image.getHeight(),null,0,image.getWidth()));var bitmap=new BinaryBitmap(new HybridBinarizer(source));var decoded=new QRCodeReader().decode(bitmap).getText();var expected=new String(System.in.readAllBytes(),java.nio.charset.StandardCharsets.UTF_8);if(!decoded.equals(expected))throw new IllegalStateException("二维码内容不匹配");System.out.println("二维码解码与连接信息匹配");}}`;
 fs.writeFileSync(path.join(privateDir,'QRCheck.java'),javaSource);const jar=path.resolve('android/app/libs/zxing-core-3.5.3.jar');
 const javaBin=process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin'):'';
 execFileSync(javaBin?path.join(javaBin,'javac.exe'):'javac',['-encoding','UTF-8','-cp',jar,'-d',privateDir,path.join(privateDir,'QRCheck.java')],{windowsHide:true,stdio:'pipe'});
 execFileSync(javaBin?path.join(javaBin,'java.exe'):'java',['-cp',privateDir+path.delimiter+jar,'QRCheck',qrFile],{windowsHide:true,input:cfg.boxUrl+'/parent.html?view=setup#pair='+secrets.tvToken,stdio:['pipe','pipe','pipe']});checks.push('真实屏幕二维码可解码且指向本机首次设置');
 run(['shell','input','keyevent','4']);current=nodes();const focusNow=current.filter(n=>n.class==='android.widget.Button').findIndex(n=>n.focused==='true');
 for(let i=0;i<(2-focusNow+3)%3;i++)run(['shell','input','keyevent','22']);
 run(['shell','input','keyevent','23']);current=nodes();assert.ok(current.some(n=>n.text==='设置家长密码'));assert.equal(current.filter(n=>n.class==='android.widget.EditText'&&n.password==='true').length,2);checks.push('家长入口首次要求创建并确认密码');screen(out+'/tv-parent-first-setup.png');
 run(['shell','input','keyevent','4']);assert.equal((await api('/api/parent-auth')).configured,false);checks.push('取消设置不会创建密码');
 assert.equal(hash(await api('/api/learning')),hash(before));checks.push('未改动学习记录或未完成题目');
 fs.writeFileSync(out+'/native-home.json',JSON.stringify({passed:true,checks,realRemoteKeys:true,qrContainsSecretAndNotShared:true},null,2));console.log(JSON.stringify({passed:true,count:checks.length}));
}finally{run(['shell','input','keyevent','3']);}
