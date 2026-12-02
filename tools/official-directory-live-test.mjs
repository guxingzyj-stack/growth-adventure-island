import fs from 'node:fs';import assert from 'node:assert/strict';
const data=JSON.parse(fs.readFileSync('data/official-catalog.json')),results=[];
const get=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(20000)});assert.ok(r.ok,'Public metadata HTTP '+r.status);return r.json();};
for(const [grade,subject] of [[1,'语文'],[3,'科学'],[6,'英语']]){
 const book=data.books.find(b=>b.grade===grade&&b.subject===subject&&b.volume==='上册'),base='https://bdcs-file-2.ykt.cbern.com.cn/zxx_secondary';assert.ok(book);
 const tree=await get(base+'/ndrv2/national_lesson/trees/'+book.id+'.json'),ids=new Set();function walk(rows){for(const row of rows){ids.add(row.id);if(row.child_nodes)walk(row.child_nodes);}}walk(tree);
 const parts=await get(base+'/ndrs/national_lesson/teachingmaterials/'+book.id+'/resources/parts.json');let lessons=[];
 for(const url of parts){const rows=await get(url);lessons.push(...rows.filter(r=>r.status==='ONLINE'&&r.resource_type_code==='national_lesson'&&(r.teachmeterial_ids||[]).includes(book.id)&&(r.chapter_paths||[]).some(p=>ids.has(p.split('/').at(-1)))));}
 assert.ok(lessons.length,'No verified chapter links for '+book.title);results.push({grade,subject,book:book.title,lessons:lessons.length,firstTitle:lessons[0].title});
}
fs.mkdirSync('docs/reports/all-subjects-20261106',{recursive:true});fs.writeFileSync('docs/reports/all-subjects-20261106/live-directory.json',JSON.stringify({passed:true,results,videoDownloaded:false},null,2));console.log(JSON.stringify(results));
