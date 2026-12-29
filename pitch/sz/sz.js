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
  function secs(){ if(!oc||!D.classList.contains('sz')){ if(oc) ['--hxH','--xaE'].forEach(k=>oc.style.removeProperty(k)); return; }
    const put=(k,v)=>{ v=Math.round(v)+'px'; if(oc.style.getPropertyValue(k)!==v) oc.style.setProperty(k,v); };
    const hx=$('#ocHist'), pn=hx&&hx.querySelectorAll('.hxs>.hxp'), sec=hx&&hx.closest('.otab');
    if(pn&&pn.length&&sec&&sec.offsetHeight){ const p=pn[hx.__p>.5?1:0]||pn[0], z=p.getBoundingClientRect().width/(p.offsetWidth||1)||1, top=(p.getBoundingClientRect().top-sec.getBoundingClientRect().top)/z, fn=p.querySelector('.fnote');
      let h=p.offsetHeight; if(fn&&fn.offsetParent) h=Math.max(h,(fn.getBoundingClientRect().bottom-p.getBoundingClientRect().top)/z);
      const c=getComputedStyle(oc), f=D.classList.contains('ipp')?parseFloat(getComputedStyle(st).getPropertyValue('--ippFoot'))||104:D.classList.contains('pp')?170:128; put('--hxH',top+h+f+24); }
    const l=oc.querySelector('.xa-list'); if(l&&l.offsetHeight) put('--xaE',l.offsetTop+l.offsetHeight); }
  if(oc){ let q=0; const soon=()=>{ if(!q) q=requestAnimationFrame(()=>{ q=0; secs(); }); }, ro=window.ResizeObserver&&new ResizeObserver(soon),
      watch=()=>{ if(ro) oc.querySelectorAll('#ocHist .hxp,.xa-list').forEach(e=>{ if(!e.__sz){ e.__sz=1; ro.observe(e); } }); soon(); };
    watch(); new MutationObserver(watch).observe(oc,{childList:true,subtree:true}); new MutationObserver(soon).observe(D,{attributes:true,attributeFilter:['class']}); addEventListener('resize',()=>setTimeout(soon,60)); }
})();
