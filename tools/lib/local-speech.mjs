import {spawn} from 'node:child_process';import path from 'node:path';import {fileURLToPath} from 'node:url';import crypto from 'node:crypto';
const folder=path.dirname(fileURLToPath(import.meta.url));
export function createLocalSpeech(){
 let worker=null,pending=new Map(),buffer='',ttsBusy=false;
 function stop(){worker?.kill();worker=null;buffer='';for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('本机语音服务已停止，请重新说话'));}pending.clear();}
 function start(){if(worker)return;const child=spawn(process.env.KB_SPEECH_PYTHON||'python',[path.join(folder,'local-speech.py')],{windowsHide:true,stdio:['pipe','pipe','ignore'],env:{...process.env,PYTHONIOENCODING:'utf-8',HF_HUB_OFFLINE:'1'}});worker=child;
   child.on('error',()=>{if(worker===child)stop();});child.stdin.on('error',()=>{if(worker===child)stop();});child.on('exit',()=>{if(worker===child){worker=null;stop();}});child.stdout.setEncoding('utf8');child.stdout.on('data',text=>{if(worker!==child)return;buffer+=text;if(buffer.length>32768){stop();return;}let end;while((end=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,end);buffer=buffer.slice(end+1);try{const r=JSON.parse(line),p=pending.get(r.id);if(!p)continue;clearTimeout(p.timer);pending.delete(r.id);r.error?p.reject(Error(r.error)):p.resolve(r);}catch{}}});}
 async function recognize(pcm){
   if(typeof pcm!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(pcm)||pcm.length>512000)throw Error('录音格式无效或超过12秒');
   const bytes=Buffer.from(pcm,'base64');if(bytes.length<6400||bytes.length>384000||bytes.length%2)throw Error('请说一小段话，最长12秒');
   if(pending.size)throw Error('精灵正在听上一句话，请稍候');start();const id=crypto.randomUUID();
   return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{stop();},45000);pending.set(id,{resolve,reject,timer});worker.stdin.write(JSON.stringify({id,pcm})+'\n',e=>{if(e)stop();});});
 }
 async function synthesize(text){
   if(typeof text!=='string'||!text.trim()||text.length>600)throw Error('朗读内容应为1–600字');if(ttsBusy)throw Error('精灵正在准备朗读，请稍候');if(process.platform!=='win32')throw Error('当前电脑尚未配置中文朗读');
   ttsBusy=true;
   try{return await new Promise((resolve,reject)=>{const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(folder,'speak-local.ps1')],{windowsHide:true,stdio:['pipe','pipe','ignore']});let output='',ended=false;
     const finish=(error,value)=>{if(ended)return;ended=true;clearTimeout(timer);error?reject(error):resolve(value);};
     const timer=setTimeout(()=>{child.kill();finish(Error('朗读准备超时，请稍后重试'));},25000);
     child.on('error',()=>finish(Error('本机中文朗读暂不可用')));child.stdin.on('error',()=>finish(Error('本机中文朗读暂不可用')));child.stdout.on('data',b=>{output+=b.toString();if(output.length>8*1024*1024){child.kill();finish(Error('朗读内容过长'));}});
     child.on('close',code=>{const wav=Buffer.from(output.trim(),'base64');if(code!==0||wav.length<44||wav.toString('ascii',0,4)!=='RIFF')finish(Error('本机中文朗读暂不可用'));else finish(null,{wav:output.trim(),engine:'windows-local',audioSaved:false});});child.stdin.end(text,'utf8');
   });}finally{ttsBusy=false;}
 }
 return {recognize,synthesize,stop};
}
