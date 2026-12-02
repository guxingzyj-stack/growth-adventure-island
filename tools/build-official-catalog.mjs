import fs from 'node:fs';import assert from 'node:assert/strict';
const parts=JSON.parse(fs.readFileSync('.local/official-course/directory-version.json','utf8'));
const grades=['一年级','二年级','三年级','四年级','五年级','六年级'];
const lists=await Promise.all(parts.urls.map(async url=>{const u=new URL(url);assert.ok(/^bdcs-file-[12]\.ykt\.cbern\.com\.cn$/.test(u.hostname)&&u.protocol==='https:');const r=await fetch(url,{signal:AbortSignal.timeout(45000)});assert.ok(r.ok);return r.json();}));
const books=[];for(const row of lists.flat()){
 const tags=row.tag_list||[],tag=d=>tags.find(t=>t.tag_dimension_id===d),grade=grades.indexOf(tag('zxxnj')?.tag_name)+1;
 if(row.status!=='ONLINE'||tag('zxxxd')?.tag_name!=='小学')continue;
 const required=['zxxxd','zxxnj','zxxxk','zxxbb','zxxcc'];if(required.some(d=>!tag(d)))continue;
 const ids=[...required,'zxxxjjc'].map(d=>tag(d)?.tag_id).filter(Boolean);
 const range=/^([一二三四五六])至([一二三四五六])年级$/.exec(tag('zxxnj').tag_name),applicableGrades=grade?[grade]:range?Array.from({length:'一二三四五六'.indexOf(range[2])-'一二三四五六'.indexOf(range[1])+1},(_,i)=>'一二三四五六'.indexOf(range[1])+i+1):[];
 books.push({id:row.id,title:row.title,grade,applicableGrades,gradeLabel:tag('zxxnj').tag_name,subject:tag('zxxxk').tag_name,publisher:tag('zxxbb').tag_name,volume:tag('zxxcc').tag_name,edition:tag('zxxxjjc')?.tag_name||'原版',url:'https://basic.smartedu.cn/syncClassroom?'+new URLSearchParams({defaultTag:ids.join('/'),reportHistory:'true'}),verification:'directory-listed'});
}
assert.equal(new Set(books.map(b=>b.id)).size,books.length);assert.ok(books.length>500);for(let g=1;g<=6;g++)assert.ok(books.some(b=>b.grade===g));
books.sort((a,b)=>a.grade-b.grade||a.subject.localeCompare(b.subject,'zh-CN')||a.publisher.localeCompare(b.publisher,'zh-CN')||a.title.localeCompare(b.title,'zh-CN'));
const byGrade={},bySubject={};for(const b of books){byGrade[b.grade]=(byGrade[b.grade]||0)+1;bySubject[b.subject]=(bySubject[b.subject]||0)+1;}
const output={schema:1,source:'国家中小学智慧教育平台',sourceUrl:'https://basic.smartedu.cn/syncClassroom',checkedAt:new Date().toISOString(),sourceVersion:parts.module_version,notice:'目录按官网现有资源提供，不代表每个年级开设所有学科，也不代表每本教材均已验证播放。目录浏览不累计任务时长或积分。',byGrade,bySubject,books};
fs.writeFileSync('data/official-catalog.json',JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify({books:books.length,byGrade,bySubject}));
