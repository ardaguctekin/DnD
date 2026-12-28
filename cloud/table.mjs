import { Room } from '../server/room.js';

// Persist at command boundaries. Animation frames and half-finished turns
// are not checkpoints. Answers to reaction prompts must bypass the queue.
export class CloudRoom extends Room {
  constructor(state, persist, fail) {
    super(state, r => r.dirty());
    this.persist=persist;
    this.fail=fail;
    this.busy=false;
    this.pending=false;
    this.retired=false;
    // The defeat/retry point is normally in JS memory, outside Room.S.
    if(state.cloudRetry) this.ck=JSON.stringify(state.cloudRetry);
    if(Array.isArray(state.cloudUndo)) this.undo=state.cloudUndo.map(x=>JSON.stringify(x));
  }
  snapshot() {
    // Limit the extra undo history so large campaigns still have room to save.
    const kept=[];
    let chars=0;
    for(const item of this.undo.slice(-25).reverse()){
      if((chars+=item.length)>512*1024) break;
      kept.unshift(JSON.parse(item));
    }
    this.S.cloudUndo=kept;
    this.S.cloudRetry=this.ck ? JSON.parse(this.ck) : null;
    return this.S;
  }
  dirty() {
    if(this.retired) return;
    this.pending=true;
    if (!this.busy) this.flush();
  }
  flush() {
    if(this.retired || !this.pending) return;
    try {
      this.persist(this.snapshot());
      this.pending=false;
    } catch(e) {
      this.retired=true;
      this.fail();
      throw e;
    }
  }
  enqueue(f) {
    return super.enqueue(async()=>{
      if(this.retired) return;
      this.busy=true;
      try { await f(); }
      finally { this.busy=false; this.flush(); }
    });
  }
  send(pid,msg) {
    if(this.retired) return;
    if(msg.ack!==undefined) this.flush();
    super.send(pid,msg);
  }
  sync(only) {
    if(this.retired) return;
    for(const [socket,pid] of this.conns) {
      if(!this.S.players[pid]?.kicked) continue;
      this.conns.delete(socket);
      this.sent.delete(socket);
      this.S.players[pid].online=false;
      socket.close(4003,'Removed');
    }
    super.sync(only);
  }
  async cmd(pid,m) {
    if(this.S.players[pid]?.kicked) return;
    return super.cmd(pid,m);
  }
  suspend() {
    this.retired=true;
    clearTimeout(this.tt);
    clearTimeout(this.ct);
    this.E.gen++;
    this.conns.clear();
    this.sent.clear();
  }
  resume() {
    const roll=this.S.check;
    if(roll?.tr && roll.who && Object.values(roll.who).every(Boolean)) {
      this.ct=setTimeout(()=>this.enqueue(async()=>{
        if(this.S.check!==roll || roll.over) return;
        const actor=this.S.actors[Object.keys(roll.who)[0]];
        this.S.check=null;
        if(actor) await this.tryDone(roll,actor,roll.who[actor.id]);
        this.sync();
      }),9000);
    }
    const c=this.S.combat, a=c && this.S.actors[c.order[c.i]];
    if(!a || !this.conns.size) return;
    if(c.tl) this.turnTimer(a);
    if(a.kind==='pc' && !a.bot) return;
    if(this.E.isAI(a)){
      const g=++this.E.gen;
      this.enqueue(()=>this.E.runAI(a,g));
    }
  }
}
