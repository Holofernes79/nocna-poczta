// handling metrics on a flat, straight, endless plane
import * as THREE from 'three';
import { CARS, axles } from '../src/vehicles/specs.js'; import { CarPhysics } from '../src/vehicles/physics.js';
const only=(process.argv[2]||'all').split(','), surf=process.argv[3]||'asphalt';
const T={x0:-1e6,x1:1e6,z0:-1e6,z1:1e6,groundAt:()=>0,terrainAt:()=>0,surfaceAt:()=>surf,normalAt:(x,z,o)=>o.set(0,1,0)};
const w={terrain:T,colliders:{near:()=>[]},track:{}};
const mk=(s)=>{const sp={...s};if(s.glb){sp.zf=1.29;sp.zr=-1.215}const p=new CarPhysics(sp,axles(sp),w);p.place(0,0,0);return p};
const f=(x,n=1)=>x.toFixed(n).padStart(6);
for(const s of CARS){if(only[0]!=='all'&&!only.includes(s.id))continue;const p=mk(s),dt=1/60;let t=0,o='';let t50=0,t100=0;
 p.in.throttle=1;while(t<40&&p.speed<100/3.6){p.step(dt);t+=dt;if(!t50&&p.speed>50/3.6)t50=t}t100=t;const v0=p.speed;
 let amin=9,amax=-9,pit=0;p.in.throttle=0;let b=0;const x0=p.p.clone();let tb=0;while(p.speed>0.5&&tb<15){b=Math.min(1,b+dt*9);p.in.brake=b;p.step(dt);tb+=dt;pit=Math.max(pit,Math.abs(Math.asin(p.fw.y)));}const db=p.p.distanceTo(x0);
 // 50 -> 0
 const q=mk(s);q.in.throttle=1;t=0;while(q.speed<50/3.6&&t<20){q.step(dt);t+=dt}q.in.throttle=0;const y0=q.p.clone();b=0;let t5=0;while(q.speed>0.5&&t5<9){b=Math.min(1,b+dt*9);q.in.brake=b;q.step(dt);t5+=dt}const d5=q.p.distanceTo(y0);
 // step steer at 70 km/h
 const r=mk(s);r.in.throttle=1;t=0;while(r.speed<70/3.6&&t<25){r.step(dt);t+=dt}let roll=0,slip=0,lg=0,yr=0,tt=0,t90=0;const Y=[];for(let i=0;i<150;i++){r.in.throttle=r.speed<70/3.6?0.8:0.1;r.in.steer=1;r.step(dt);roll=Math.max(roll,Math.abs(Math.asin(r.lf.y)));slip=Math.max(slip,Math.abs(r.slipA));Y.push(Math.abs(r.w.y))}yr=Y.at(-1);t90=Y.findIndex(y=>y>yr*0.9)/60;lg=yr*r.speed/9.81;const vend=r.speed*3.6;
 // release
 r.in.steer=0;let rel=0;for(;rel<3&&(Math.abs(r.w.y)>0.08||Math.abs(r.slipA)>0.05);rel+=dt)r.step(dt);
 // handbrake turn from 60
 const h=mk(s);h.in.throttle=1;t=0;while(h.speed<60/3.6&&t<25){h.step(dt);t+=dt}let ang=0,hs=0,up=1;let py=0,last=0;for(let i=0;i<60;i++){h.in.throttle=0;h.in.steer=1;h.in.hand=i<40?1:0;h.step(dt);py+=h.w.y*dt;hs=Math.max(hs,Math.abs(h.slipA));up=Math.min(up,h.up.y)}
 console.log(s.id.padEnd(9),'0-50',f(t50),'0-100',f(t100),'v',f(v0*3.6,0),'| 100-0',f(db),'m | 50-0',f(d5),'m pitch',f(pit*57.3),'| roll',f(roll*57.3),'slip',f(slip*57.3),'latG',f(lg,2),'t90',f(t90,2),'v',f(vend,0),'rel',f(rel,2),'| hb yaw',f(py*57.3,0),'slip',f(hs*57.3,0),'up',f(up,2));}
