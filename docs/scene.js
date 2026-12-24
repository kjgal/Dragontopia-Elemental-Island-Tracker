(function(){
const canvas=document.getElementById('island'),ctx=canvas.getContext('2d'),img=new Image();
let state='unknown',last=0,loaded=false; const reduce=matchMedia('(prefers-reduced-motion: reduce)');
img.src='island-concept.png';img.onload=()=>{loaded=true;draw(0)};
const bounds={w:1672,h:465};function resize(){const r=canvas.getBoundingClientRect();const d=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.max(1,Math.round(r.width*d));canvas.height=Math.max(1,Math.round(r.height*d));draw(performance.now())}new ResizeObserver(resize).observe(canvas);
function draw(t){let W=canvas.width,H=canvas.height;ctx.clearRect(0,0,W,H);if(!loaded)return;
 const zoom=matchMedia("(max-width:759px)").matches?1.38:1.14;const scale=W/bounds.w*zoom,w=bounds.w*scale,h=bounds.h*scale,x=(W-w)*(zoom>1.2?.42:.5),y=(H-h)/2;
 const closed=state==='closed',opening=state==='opening',closing=state==='closing',imminent=state==='imminent',unknown=state==='unknown';
 let shield=closed?1:opening?.65+.16*Math.sin(t/330):closing?.16+.14*Math.sin(t/580):imminent?.66+.22*Math.sin(t/290):0;
 ctx.imageSmoothingEnabled=false;ctx.save();ctx.filter=unknown?'saturate(1.12) brightness(1.16) contrast(1.04)':'saturate(1.22) brightness(1.19) contrast(1.04)';ctx.drawImage(img,0,unknown?0:470,bounds.w,bounds.h,x,y,w,h);ctx.restore();
 if(shield>0){ctx.save();ctx.filter='saturate(1.23) brightness(1.26) contrast(1.03)';ctx.globalAlpha=shield;ctx.drawImage(img,0,0,bounds.w,bounds.h,x,y,w,h);ctx.restore();}
 const point=(px,py)=>[x+px*scale,y+py*scale];
 const pixel=(px,py,sz,col,alpha=1)=>{const [xx,yy]=point(px,py);ctx.globalAlpha=alpha;ctx.fillStyle=col;ctx.fillRect(Math.round(xx),Math.round(yy),Math.max(1,Math.round(sz*scale)),Math.max(1,Math.round(sz*scale)));ctx.globalAlpha=1};
 // Waterfall glints use the approved source artwork as the fixed base.
 {for(let i=0;i<23;i++){let pos=((t/22+i*23)%120);let alpha=(.4+.6*(1-shield))*(.26+.32*(1-pos/120));pixel(1025+(i%4)*4,277+pos,5,'#c4f7ef',alpha);}}
 if(state==='open'||closing||imminent||unknown){for(let i=0;i<16;i++){let px=805+(i*41)%162,py=88+(i*19)%120;pixel(px,py,5,'#f0c4f6',Math.max(0,.85*Math.sin(t/550+i))*(1-shield))}}
 if(shield>0||unknown){for(let i=0;i<35;i++){let a=Math.PI+(i/34)*Math.PI;let px=851+416*Math.cos(a),py=338+316*Math.sin(a);let f=(Math.sin(t/400+i*1.13)+1)/2;if(opening){py-=((t/30+i*9)%50)}if(closing||imminent){px+=(Math.sin(i)*((t/40+i*7)%24));}pixel(px,py,4+(i%3),'#e8b2ff',f*.9*(unknown?.8:shield))}}
 // Thin low mist drifts over scene; opaque layer never indicates a verified island state.
 for(let i=0;i<6;i++){let px=(t/95+i*338)%2000-180;let py=405+(i%3)*15;let [xx,yy]=point(px,py);ctx.globalAlpha=unknown?.18:.07;ctx.fillStyle='#9a8bac';ctx.fillRect(Math.round(xx),Math.round(yy),Math.round(scale*(90+i*13)),Math.max(1,Math.round(scale*4)));ctx.globalAlpha=1}

 // Subtle glint on the foreground companion, not a separately rigged sprite.
 if(!unknown&&Math.sin(t/1250)>.96)pixel(191,278,3,'#d8a56f',.8);
 ctx.save();ctx.globalCompositeOperation='destination-in';const fade=ctx.createLinearGradient(0,y,0,y+h);fade.addColorStop(0,'transparent');fade.addColorStop(.20,'black');fade.addColorStop(.72,'black');fade.addColorStop(1,'transparent');ctx.fillStyle=fade;ctx.fillRect(0,0,W,H);const sides=ctx.createLinearGradient(0,0,W,0);sides.addColorStop(0,'transparent');sides.addColorStop(.12,'black');sides.addColorStop(.88,'black');sides.addColorStop(1,'transparent');ctx.fillStyle=sides;ctx.fillRect(0,0,W,H);ctx.restore();
}
function frame(t){if(!document.hidden&&!reduce.matches&&t-last>76){last=t;draw(t)}requestAnimationFrame(frame)}requestAnimationFrame(frame);
window.Scene={set(next){if(next!==state){state=next;draw(performance.now())}},draw};
})();
