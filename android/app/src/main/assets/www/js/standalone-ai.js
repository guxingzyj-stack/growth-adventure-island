/* 仅由电视私有工作页加载；密钥与实际网络请求留在原生层。 */
(function () {
  'use strict';
  var waits = {}, serial = 0, tutorOwner = '';
  function rpc(owner, route, body) { return new Promise(function (resolve, reject) {
    var id = String(++serial); waits[id] = {resolve:resolve,reject:reject};
    KBAINative.request(owner,id,route,JSON.stringify(body || {}));
  }); }
  function box(owner) { return function(route,body){return rpc(owner,route,body);}; }
  function model(owner) { return function(system,input){return rpc(owner,'model',{system:system,input:input});}; }
  var tutor=KBTutorCore({uuid:function(){return 'session-'+Date.now()+'-'+(++serial);}}).createTutor({
    box:function(route,body){return box(tutorOwner)(route,body);},
    modelCall:function(system,input){return model(tutorOwner)(system,input);}
  });
  window.KBStandalone = {
    receive:function(id,reply){var p=waits[id];if(!p)return;delete waits[id];reply.error?p.reject(Error(reply.error)):p.resolve(reply.data);},
    run:function(owner,command,input){
      Promise.resolve().then(function(){
        if(command==='tutor'){tutorOwner=owner;return tutor(input);}
        if(command==='bank')return KBAITasksCore({BankDomain:KBQuestionBank}).createAITasks({box:box(owner),modelCall:model(owner),getModel:function(){return input.model||'';}}).run(input,function(message,results){rpc(owner,'progress',{message:message,results:results}).catch(function(){});});
        if(command==='plan')return Promise.all([box(owner)('/api/bank'),box(owner)('/api/settings?child='+input.childId),box(owner)('/api/learning?child='+input.childId)]).then(function(data){return KBSupplementPlanCore({ParentDomain:KBParentDomain}).supplementPlan(data[0],data[1].config.profile,data[2]);});
        if(command==='test')return model(owner)('输出JSON {"ok":true}。',{task:'connectivity'}).then(function(r){if(r.value.ok!==true)throw Error('模型返回未通过验证');return {message:'电视已直接连接文字模型，无需电脑',model:r.model,results:[]};});
        throw Error('未知智能操作');
      }).then(function(result){KBAINative.complete(owner,JSON.stringify(result));},function(e){KBAINative.complete(owner,JSON.stringify({error:e.message||'智能任务失败'}));});
    }
  };
  KBAINative.ready();
})();
