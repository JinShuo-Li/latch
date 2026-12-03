// Browser-independent subscription lifecycle checks; no provider calls.
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {test} from 'node:test';
import {subscribe} from '../web/app/transport.js';

function fixture(t) {
  const requests=[];
  const notifications=[];
  class EventSource {
    constructor() {this.listeners=new Map();this.closed=false;EventSource.current=this;}
    addEventListener(type,listener) {this.listeners.set(type,listener);}
    emit(type,data) {this.listeners.get(type)?.({data:JSON.stringify(data)});}
    close() {this.closed=true;}
  }
  const original=globalThis.EventSource;
  globalThis.EventSource=EventSource;
  t.after(()=>{if(original===undefined)delete globalThis.EventSource;else globalThis.EventSource=original;});
  t.mock.timers.enable({apis:['setTimeout']});
  t.mock.method(globalThis,'fetch',(_path,options)=>new Promise((resolve,reject)=>{
    requests.push({resolve,reject,options});
  }));
  const stop=subscribe(
    snapshot=>notifications.push(['snapshot',snapshot]),
    connected=>notifications.push(['connection',connected]),
    error=>notifications.push(['error',error]),
  );
  t.after(stop);
  const reply=(index,data)=>requests[index].resolve({ok:true,json:async()=>data});
  const snapshots=()=>notifications.filter(([type])=>type==='snapshot').map(([,value])=>value);
  return {events:EventSource.current,requests,notifications,stop,reply,snapshots};
}

test('changed events coalesce and refresh again when state changes during a request',async t=>{
  const f=fixture(t);
  for(let i=0;i<3;i++)f.events.emit('changed');
  t.mock.timers.tick(100);
  assert.equal(f.requests.length,1);
  f.events.emit('changed');
  f.reply(0,{sequence:1});
  await setImmediate();
  assert.deepEqual(f.snapshots(),[{sequence:1}]);
  t.mock.timers.tick(100);
  assert.equal(f.requests.length,2);
  f.reply(1,{sequence:2});
  await setImmediate();
  assert.deepEqual(f.snapshots(),[{sequence:1},{sequence:2}]);
});

for(const outcome of ['success','failure'])test(`closing ignores a pending refresh ${outcome}`,async t=>{
  const f=fixture(t);
  f.events.emit('changed');
  t.mock.timers.tick(100);
  assert.equal(f.requests.length,1);
  f.notifications.length=0;
  f.stop();
  assert.equal(f.requests[0].options.signal.aborted,true);
  if(outcome==='success')f.reply(0,{instance_id:'old-server'});
  else f.requests[0].reject(new Error('expired connection'));
  await setImmediate();
  assert.deepEqual(f.notifications,[]);
  assert.equal(f.events.closed,true);
  t.mock.timers.tick(1000);
  assert.equal(f.requests.length,1);
});

for(const outcome of ['success','failure'])test(`a reconnect snapshot supersedes an older refresh ${outcome}`,async t=>{
  const f=fixture(t);
  f.events.emit('changed');
  t.mock.timers.tick(100);
  const current={instance_id:'new-server',sequence:1};
  f.events.emit('snapshot',current);
  if(outcome==='success')f.reply(0,{instance_id:'old-server',sequence:99});
  else f.requests[0].resolve({ok:false,status:401,json:async()=>({error:'old authentication expired'})});
  await setImmediate();
  assert.deepEqual(f.snapshots(),[current]);
  assert.equal(f.notifications.some(([type])=>type==='error'),false);
});

test('queued stream callbacks cannot publish or schedule requests after closing',t=>{
  // A queued browser callback may already have been dispatched when close runs.
  // Calling the saved handlers exercises that boundary without a real browser.
  const f=fixture(t);
  f.stop();
  f.events.emit('snapshot',{instance_id:'old-server'});
  f.events.emit('heartbeat');
  f.events.emit('changed');
  f.events.onopen();
  f.events.onerror();
  assert.deepEqual(f.notifications,[]);
  t.mock.timers.tick(1000);
  assert.equal(f.requests.length,0);
});
