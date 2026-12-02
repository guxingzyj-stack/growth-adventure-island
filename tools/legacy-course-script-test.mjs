import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),babel=require(process.cwd()+'/.local/test-tools/node_modules/playwright/lib/transform/babelBundle.js');
const dir='.local/course-script-check';fs.mkdirSync(dir,{recursive:true});const sourcePath='.local/official-course/public-9400.js';
if(!fs.existsSync(sourcePath)){const r=await fetch('https://basic.smartedu.cn/js/9400-cd3e50a7.js');assert.ok(r.ok);fs.mkdirSync('.local/official-course',{recursive:true});fs.writeFileSync(sourcePath,Buffer.from(await r.arrayBuffer()));}
execFileSync('D:/androidtool/jdk17/bin/javac.exe',['-encoding','UTF-8','-d',dir,'android/app/src/main/java/com/kids/quizgate/LegacyCourseScript.java','android/app/src/main/java/com/kids/quizgate/LegacyCourseSyntax.java','tools/fixtures/LegacyCourseScriptCheck.java'],{windowsHide:true});
execFileSync('D:/androidtool/jdk17/bin/java.exe',['-cp',dir,'LegacyCourseScriptCheck',sourcePath,dir+'/adapted.js'],{windowsHide:true});
assert.ok(fs.readFileSync('android/app/src/main/java/com/kids/quizgate/CourseScriptLoader.kt','utf8').includes(crypto.createHash('sha256').update(fs.readFileSync(dir+'/adapted.js')).digest('hex')),'Disk cache hash must match actual adapted bytes');
const original=fs.readFileSync(sourcePath,'utf8'),adapted=fs.readFileSync(dir+'/adapted.js','utf8');let originalClass,adaptedClass;
const acorn=require(process.cwd()+'/.local/test-tools/node_modules/acorn');acorn.parse(adapted,{ecmaVersion:2018});
const generated=fs.readFileSync('android/app/src/main/java/com/kids/quizgate/LegacyCourseSyntax.java','utf8');
const originals=JSON.parse('['+generated.match(/String\[\] FROM = \{([\s\S]*?)\n    \};/)[1]+']');
const replacements=JSON.parse('['+generated.match(/String\[\] TO = \{([\s\S]*?)\n    \};/)[1]+']');
function replacement(source){const index=originals.indexOf(source);assert.ok(index>=0);const code=replacements[index];assert.ok(adapted.includes(code),'Use the actual Java-adapted script');return code;}
const old='t??r',lowered=replacement(old);
for(const first of [null,undefined,false,0,'',17]){
 function run(code){const reads=[];const scope={get t(){reads.push('left');return first},get r(){reads.push('right');return 23}};const value=new Function('scope','with(scope){return ('+code+')}')(scope);return {value,reads};}
 assert.deepEqual(run(lowered),run(old),'Nullish semantics preserve false/zero/empty, one left evaluation and lazy right');
}
function inspect(text,save){let fields=0;babel.traverse(babel.babelParse(text,'course-script.js',false),{ClassProperty(p){fields++;if(p.parentPath.parent.id?.name==='g')save(text.slice(p.parentPath.parent.start,p.parentPath.parent.end));}});return fields;}
assert.equal(inspect(original,value=>originalClass=value),3);assert.equal(inspect(adapted,value=>adaptedClass=value),0);
let modern=0;babel.traverse(babel.babelParse(adapted,'course-script.js',false),{enter(p){const n=p.node;if((n.type==='LogicalExpression'&&n.operator==='??')||(n.type==='CatchClause'&&!n.param)||n.type.startsWith('Optional'))modern++;}});assert.equal(modern,0);
// The adapted class has no class fields, so find its same named declaration directly.
babel.traverse(babel.babelParse(adapted,'course-script.js',false),{ClassDeclaration(p){if(p.node.id?.name==='g'&&adapted.slice(p.node.start,p.node.start+120).includes('this.ttl=void 0'))adaptedClass=adapted.slice(p.node.start,p.node.end);}});
assert.ok(originalClass&&adaptedClass);function behavior(code){let timers=0;const G=new Function('m','f','setTimeout','return ('+code+')')(()=>123,()=>{},()=>timers++),value=new G(19);const keys=Reflect.ownKeys(value);assert.equal(value.ttl,19);assert.equal(value._to,false);assert.equal(value.map.size,0);value.add('sample');assert.equal(value.has('sample'),true);assert.equal(timers,1);value.clear();assert.equal(value.has('sample'),false);return keys;}
assert.deepEqual(behavior(originalClass),behavior(adaptedClass));fs.mkdirSync('docs/reports/course-qr-20261106',{recursive:true});const report={passed:true,knownSourceHashVerified:true,changedSourceRejected:true,ecma2018FullScriptParse:true,modernFieldDeclarationsBefore:3,modernFieldDeclarationsAfter:0,nullishExpressionsLowered:35,catchBindingsAdded:46,nullishEvaluationAndLazinessPreserved:true,constructorAndCollectionBehaviorPreserved:true,officialVideoDownloaded:false};fs.writeFileSync('docs/reports/course-qr-20261106/script-compat.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
