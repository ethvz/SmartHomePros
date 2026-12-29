/* Screen sizes, behaviour (sz.css has the looks). */
(function(){
  const D=document.documentElement, $=s=>document.querySelector(s), rail=$('#barRight'), bar=$('#bar'), st=$('#stage'); if(!rail||!bar||!st) return;

  /* ---- upright iPad / open Duo: the section menu lies along the bottom. How many sections it holds (its greatest width follows) ---- */
  const lying=()=>D.classList.contains('ipp')&&rail.classList.contains('pnav')&&!bar.classList.contains('home')&&st.classList.contains('lnav');
  const its=()=>[...rail.children].filter(b=>b.matches('.bbtn')&&b.offsetWidth);
  const count=()=>{ const n=rail.querySelectorAll('.bbtn').length+''; if(st.style.getPropertyValue('--sfN')!==n) st.style.setProperty('--sfN',n); };
  new MutationObserver(count).observe(rail,{childList:true}); count();

  /* ---- slide a finger along it: the green spot follows, the page flies through its sections to match (the upright rail's gesture, sideways).
     A tap is just a tap; the slide wakes after 7 px. ---- */
  let S=null, last=0;
  const keys=b=>Object.keys(b.dataset).map(k=>b.dataset[k]==='play'?'videos':b.dataset[k]);
  const boxOf=()=>[...document.querySelectorAll('.page.on .lpage,.page.on #monScroll')].find(b=>b.offsetHeight);
  const X=e=>{ const r=rail.getBoundingClientRect(); return (e.clientX-r.left)/((r.width/rail.offsetWidth)||1); };
  function begin(){ const L=its(); if(L.length<2){ S=null; return; } const box=boxOf();
    S.on=true; S.M=L.map(b=>{ let sec=null; if(box){ const k=keys(b); sec=b.dataset.galgo?box.querySelector(':scope>.gal'):[...box.children].find(c=>c.dataset&&c.dataset.t!==undefined&&k.includes(c.dataset.t)&&!c.hidden&&c.offsetHeight); }
      return { b, c:b.offsetLeft+b.offsetWidth/2, w:b.offsetWidth, k:sec&&sec.dataset.t, top:sec?Math.max(0,sec.offsetTop-(parseFloat(getComputedStyle(sec).scrollMarginTop)||0)):null }; });
    S.box=S.M.every(m=>m.top!=null)?box:null; rail.classList.add('sfs');
    S.dot=document.createElement('i'); S.dot.className='sfDot'; rail.prepend(S.dot); }
  function move(x){ const M=S.M, c=Math.max(M[0].c,Math.min(M[M.length-1].c,x)); let i=0; while(i<M.length-2&&c>M[i+1].c) i++;
    const a=M[i], b=M[i+1], t=Math.max(0,Math.min(1,(c-a.c)/(b.c-a.c))), near=t<.5?a:b, w=a.w+(b.w-a.w)*t;
    S.dot.style.width=w.toFixed(1)+'px'; S.dot.style.transform='translateX('+(c-w/2).toFixed(1)+'px)';
    if(near!==S.near){ if(S.near) S.near.b.classList.remove('near'); near.b.classList.add('near'); S.near=near; if(!S.box) near.b.click(); }
    if(S.box){ S.box.__jt=near.k; clearTimeout(S.box.__jtt); S.box.scrollTop=a.top+(b.top-a.top)*t; if(S.box.__spy) S.box.__spy(); } }
  function end(){ const s=S; S=null; if(!s||!s.on) return; last=Date.now(); const n=s.near, box=s.box;
    s.dot.style.transition='transform .3s cubic-bezier(.22,.9,.2,1),width .3s,opacity .25s .15s'; s.dot.style.width=n.w+'px'; s.dot.style.transform='translateX('+(n.c-n.w/2)+'px)'; s.dot.style.opacity='0';
    setTimeout(()=>{ s.dot.remove(); if(!S||!S.on) rail.classList.remove('sfs'); n.b.classList.remove('near'); },420);
    if(box) box.__jtt=setTimeout(()=>{ box.__jt=null; },1500); n.b.click(); }
  const mv=e=>{ if(!S) return; if(!S.on){ if(Math.abs(e.clientX-S.x0)<7) return; begin(); if(!S) return; } move(X(e)); };
  rail.addEventListener('pointerdown',e=>{ if(!lying()||!e.isPrimary||e.button>0||S&&S.on) return; S={x0:e.clientX,id:e.pointerId}; });
  addEventListener('pointermove',e=>{ if(S&&S.id===e.pointerId) mv(e); },{capture:true,passive:true});
  rail.addEventListener('touchstart',e=>{ if(!lying()||e.touches.length!==1||S&&S.on) return; if(!S) S={x0:e.touches[0].clientX}; },{passive:true});
  rail.addEventListener('touchmove',e=>{ if(!S||!lying()) return; mv(e.touches[0]); if(S&&S.on&&e.cancelable) e.preventDefault(); },{passive:false});
  const up=()=>{ if(S) S.on?end():S=null; };
  addEventListener('pointerup',up,true); rail.addEventListener('touchend',up); rail.addEventListener('touchcancel',up);
  addEventListener('pointercancel',()=>{ if(S&&!S.on&&S.id==null) S=null; },true);   /* (iPad Safari cancels the pointer when it hands over to touch events: they carry the slide on) */
  addEventListener('click',e=>{ if(e.isTrusted&&Date.now()-last<450&&e.target.closest&&rail.contains(e.target)){ e.stopPropagation(); e.preventDefault(); } },true);

  /* ---- the Outdoor Camera's sections (sec.css): History is as tall as the table shown (it scrolls), the note under Actions follows its list ---- */
  const oc=$('#ocScroll');
  function secs(){ if(!oc||!D.classList.contains('sz')){ if(oc) { ['--hxH','--xaE'].forEach(k=>oc.style.removeProperty(k)); oc.classList.remove('hxtop'); } return; }
    const put=(k,v)=>{ v=Math.round(v)+'px'; if(oc.style.getPropertyValue(k)!==v) oc.style.setProperty(k,v); };
    const hx=$('#ocHist'), pn=hx&&hx.querySelectorAll('.hxs>.hxp'), sec=hx&&hx.closest('.otab');
    if(pn&&pn.length&&sec&&sec.offsetHeight){ const p=pn[hx.__p>.5?1:0]||pn[0], z=p.getBoundingClientRect().width/(p.offsetWidth||1)||1, top=(p.getBoundingClientRect().top-sec.getBoundingClientRect().top)/z, fn=p.querySelector('.fnote');
      let h=p.offsetHeight; if(fn&&fn.offsetParent) h=Math.max(h,(fn.getBoundingClientRect().bottom-p.getBoundingClientRect().top)/z);
      const c=getComputedStyle(oc), f=D.classList.contains('ipp')?parseFloat(getComputedStyle(st).getPropertyValue('--ippFoot'))||104:D.classList.contains('pp')?170:128; put('--hxH',top+h+f+24);
      oc.classList.toggle('hxtop',top+pn[0].offsetHeight+f>oc.clientHeight); }   /* (a table taller than the screen: its Compare buttons and note go on top) */
    const l=oc.querySelector('.xa-list'); if(l&&l.offsetHeight) put('--xaE',l.offsetTop+l.offsetHeight); }
  if(oc){ let q=0; const soon=()=>{ if(!q) q=requestAnimationFrame(()=>{ q=0; secs(); }); }, ro=window.ResizeObserver&&new ResizeObserver(soon),
      watch=()=>{ if(ro) oc.querySelectorAll('#ocHist .hxp,.xa-list').forEach(e=>{ if(!e.__sz){ e.__sz=1; ro.observe(e); } }); soon(); };
    watch(); new MutationObserver(watch).observe(oc,{childList:true,subtree:true}); new MutationObserver(soon).observe(D,{attributes:true,attributeFilter:['class']}); addEventListener('resize',()=>setTimeout(soon,60)); }

  /* ---- light look, Outdoor Camera > Highlights: pictures made for black stand on one dark card with round corners (lt.css). From the tiles (or the
     words, upright) to the menus round it; the phone stands inside it, the pictures are cut to it ---- */
  const DK=[1,2,4,5,10,11], om=$('.ocm:not(.icm)'), L=$('#ocmList');
  if(om&&L){ const cd=document.createElement('div'); cd.id='ltCard'; cd.setAttribute('aria-hidden','true'); om.prepend(cd);
    const parts=()=>[$('#ocmCard'),$('#ocmSvw'),$('#ocmBv')].filter(Boolean), R=e=>e&&e.offsetWidth?e.getBoundingClientRect():null;
    let was=false;
    const ltCard=()=>{ const i=[...L.children].findIndex(b=>b.classList.contains('on')), on=D.classList.contains('lt')&&DK.includes(i)&&!!L.offsetParent&&!(st.classList.contains('phl')&&(i===2||i===4));   /* (iPhone on its side: those two show the phone alone) */
      if(!on){ if(was){ was=false; cd.classList.remove('on'); om.classList.remove('ltc'); parts().forEach(e=>{ e.style.removeProperty('clip-path'); }); } return; }
      const o=om.getBoundingClientRect(), k=o.width/om.offsetWidth||1, s=st.getBoundingClientRect(), l=L.getBoundingClientRect(), ph=R($('#ocmPhone')), solo=om.classList.contains('solo')||om.classList.contains('vidm'), up=D.classList.contains('pp')||D.classList.contains('ipp');
      let x0,y0,x1,y1;
      if(up){ const t=document.createRange(); t.selectNodeContents(om.querySelector('.dbm-h')); x0=l.left; x1=l.right; y0=t.getBoundingClientRect().bottom+12; y1=l.top-10; if(ph){ x0=Math.min(x0,ph.left-6); x1=Math.max(x1,ph.right+6); } }
      else { const a=R($('#tourBack')), b=R($('#prodBtn')), m=R($('#fpTools button')), foot=st.classList.contains('phl'); x0=l.right+14; x1=s.right-10; y0=!foot&&a&&a.top<s.top+s.height/2?a.bottom+8:s.top+12; y1=foot?Math.min(a?a.top:1e9,R(rail)?R(rail).top:1e9)-26:(b?b.top:s.bottom-20)-12;
        if(m&&m.left>s.left+s.width/2&&m.top<y1) x1=Math.min(x1,m.left-10); if(ph&&!solo){ x0=Math.min(x0,ph.left-6); x1=Math.max(x1,Math.min(s.right-3,ph.right+4)); y1=Math.max(y1,ph.bottom+8); } }
      if(i===11){ const im=$('#ocmCard>img.on'); if(im){ const q=im.getBoundingClientRect(); y0=Math.max(y0,q.top); y1=Math.min(y1,q.bottom); x0=Math.max(x0,q.left); x1=Math.min(x1,q.right); } }
      const px=v=>v.toFixed(1)+'px', rad=28; cd.style.left=px((x0-o.left)/k-om.clientLeft); cd.style.top=px((y0-o.top)/k); cd.style.width=px((x1-x0)/k); cd.style.height=px((y1-y0)/k);
      parts().forEach(e=>{ const q=e.getBoundingClientRect(), z=q.width/e.offsetWidth||k, c='inset('+[y0-q.top,q.right-x1,q.bottom-y1,x0-q.left].map(v=>px(v/z)).join(' ')+' round '+rad+'px)'; if(e.__lc!==c||!e.style.clipPath){ e.__lc=c; e.style.setProperty('clip-path',c,'important'); } });
      if(!was){ was=true; cd.classList.add('on'); om.classList.add('ltc'); } };
    let t=0; const soon=()=>{ if(!t) t=requestAnimationFrame(()=>{ t=0; ltCard(); }); }, later=()=>{ soon(); [60,350,700,1100].forEach(d=>setTimeout(soon,d)); };
    new MutationObserver(later).observe(L,{subtree:true,attributes:true,attributeFilter:['class']}); new MutationObserver(later).observe(D,{attributes:true,attributeFilter:['class']});
    new MutationObserver(soon).observe(om,{attributes:true,attributeFilter:['class','style']}); const p=$('#ocmPhone'); if(p) new MutationObserver(later).observe(p,{attributes:true,attributeFilter:['class','style']});
    addEventListener('resize',later); if(window.ResizeObserver) new ResizeObserver(later).observe(L); later(); }
})();
