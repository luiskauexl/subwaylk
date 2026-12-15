// Rasterize the five meshes from the Velox wardrobe off the game thread.
const W=256,H=288,size=W*H, depth=new Float32Array(size),rgb=new Uint32Array(size)
const mesh=fetch('runner.bin').then(r=>r.arrayBuffer()).then(b=>{
 const v=new DataView(b),groups=[]
 if(v.getUint32(0)!==0x564c5831)throw Error('VLX')
 for(let i=4;i<b.byteLength;){
  const n=v.getUint32(i),verts=new Float32Array(n*9),colors=new Uint32Array(n)
  i+=4
  for(let t=0;t<n;t++){
   for(let j=0;j<9;j++,i+=2)verts[t*9+j]=v.getInt16(i)*.0005
   colors[t]=0xff000000|v.getUint8(i)|v.getUint8(i+1)<<8|v.getUint8(i+2)<<16;i+=3
  }
  groups.push({verts,colors})
 }
 return groups
})
function tri(x,y,z,X,Y,Z,u,v,w,c){
 const minX=Math.max(0,Math.ceil(Math.min(x,X,u))),maxX=Math.min(W-1,Math.max(x,X,u)|0)
 const minY=Math.max(0,Math.ceil(Math.min(y,Y,v))),maxY=Math.min(H-1,Math.max(y,Y,v)|0)
 const a=X-x,b=Y-y,d=u-x,e=v-y,det=a*e-b*d
 if(Math.abs(det)<.0001)return
 for(let j=minY;j<=maxY;j++){
  const q=j-y
  for(let i=minX;i<=maxX;i++){
   const p=i-x,l=(e*p-d*q)/det,m=(a*q-b*p)/det
   if(l<0||m<0||l+m>1)continue
   const h=z+l*(Z-z)+m*(w-z),k=j*W+i
   if(depth[k]>h){depth[k]=h;rgb[k]=c}
  }
 }
}
function project({verts:v,colors:c},group,pose){
 const f=pose* Math.PI/8,front=pose===17,standing=pose>=17,jump=pose===16
 const s=standing?0:jump?.96:Math.sin(f), angle=front?2.76:.11*Math.sin(f),ca=Math.cos(angle),sa=Math.sin(angle)
 const cam=standing?.10:.285,bob=standing||jump?0:Math.abs(s)*.32,buf=new Float32Array(9)
 for(let i=0;i<c.length;i++){
  for(let k=0;k<9;k+=3){
   let j=i*9+k,x=v[j],y=v[j+1],z=v[j+2]
   const side=x>0?1:-1,ax=Math.abs(x)
   if(!standing){
    if(!group&&y<3.35&&ax<1.66){
     const hip=3.35,turn=s*side*.98,shin=Math.max(0,1.67-y),bend=.38+Math.max(0,-side*Math.cos(f))*.76
     z-=shin*Math.sin(bend); y+=shin*(1-Math.cos(bend))
     const yy=y-hip
     y=hip+yy*Math.cos(turn)+z*Math.sin(turn);z=z*Math.cos(turn)-yy*Math.sin(turn)
    }else if(!group&&ax>1.03&&y<6.8){
     const mix=Math.min(1,(ax-1.03)*2.1),turn=-s*side*.92*mix,yy=y-6
     x+=side*mix*(jump?.85:.1)
     y=6+yy*Math.cos(turn)+z*Math.sin(turn);z=z*Math.cos(turn)-yy*Math.sin(turn)
    }else if(group===1){z-=Math.max(0,6.2-y)*(.61+.11*Math.sin(f*2))}
    z+=Math.max(0,y-3.3)*.14
   }
   const zz=z*ca-x*sa
   buf[k]=128+(x*ca+z*sa)*21
   buf[k+1]=263-21*(y*Math.cos(cam)+zz*Math.sin(cam)+bob)
   buf[k+2]=zz*Math.cos(cam)-y*Math.sin(cam)
  }
  tri(buf[0],buf[1],buf[2],buf[3],buf[4],buf[5],buf[6],buf[7],buf[8],c[i])
 }
}
let ticket=0
onmessage=async e=>{
 const id=++ticket,groups=await mesh,mask=e.data
 for(let pose of [17,0,16,18,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]){
  if(id!==ticket)return
  depth.fill(1e4);rgb.fill(0)
  groups.forEach((g,i)=>{if(i===0||mask&(1<<i))project(g,i,pose)})
  const pic=rgb.slice()
  for(let j=W;j<size-W;j++){
   if(!rgb[j]&&(rgb[j-1]||rgb[j+1]||rgb[j-W]||rgb[j+W]))pic[j]=0xc0371e22
  }
  postMessage({pose,W,H,buf:pic.buffer},[pic.buffer])
  if(pose%4===0)await new Promise(r=>setTimeout(r,0))
 }
}
