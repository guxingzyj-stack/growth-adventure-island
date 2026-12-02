import fs from 'node:fs';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';import {createLocalSpeech} from './lib/local-speech.mjs';
const speech=createLocalSpeech(),out='docs/reports/voice-step2-20261106';fs.mkdirSync(out,{recursive:true});const checks=[];
try{
 await assert.rejects(speech.recognize('!bad!'),/录音格式/);checks.push('拒绝无效编码');
 await assert.rejects(speech.recognize(Buffer.alloc(400000).toString('base64')),/12秒/);checks.push('拒绝超长音频');
 await assert.rejects(speech.synthesize('x'.repeat(601)),/600/);checks.push('限制朗读长度');
 const previousPython=process.env.KB_SPEECH_PYTHON;const broken=createLocalSpeech();process.env.KB_SPEECH_PYTHON='adventure-missing-python-test-command';
 try{await assert.rejects(broken.recognize(Buffer.alloc(16000).toString('base64')),/语音服务已停止/);checks.push('缺失识别环境时返回错误，电脑服务不崩溃');}finally{broken.stop();if(previousPython===undefined)delete process.env.KB_SPEECH_PYTHON;else process.env.KB_SPEECH_PYTHON=previousPython;}
 const begin=Date.now(),voice=await speech.synthesize('这道题我不太明白，请给我一点提示。');assert.equal(voice.audioSaved,false);checks.push('中文朗读在电脑内存中生成');
 const decoded=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-i','pipe:0','-ac','1','-ar','16000','-f','s16le','pipe:1'],{input:Buffer.from(voice.wav,'base64'),windowsHide:true,maxBuffer:1024*1024});assert.equal(decoded.status,0);
 const result=await speech.recognize(decoded.stdout.toString('base64'));assert.ok(/提示|明白/.test(result.text),result.text);checks.push('本地模型识别合成的中文求助');
 const elapsedMs=Date.now()-begin;await assert.rejects(speech.recognize(Buffer.alloc(16000).toString('base64')),/没有听清/);checks.push('静音不生成虚假转写');
 fs.writeFileSync(out+'/local-speech.json',JSON.stringify({passed:true,checks,syntheticSpeechOnly:true,recognition:result.text,elapsedMs,recordedUserAudio:false,audioSaved:false,externalSpeechServiceUsed:false},null,2));console.log(JSON.stringify({passed:true,checks:checks.length,recognition:result.text,elapsedMs}));
}finally{speech.stop();}
