/* iPhone shell primitives: flags, sheet, press feedback. Loaded only on phones (short side < 500). */
(function(){
  var H=document.documentElement, IPH=Math.min(screen.width||0,screen.height||0)<500;
  window.IPH=IPH; if(!IPH) return;
  var RM=matchMedia('(prefers-reduced-motion: reduce)'); window.IPH_RM=function(){return RM.matches;};
  function flags(){ var p=innerHeight>innerWidth; H.classList.add('iph'); H.classList.toggle('iph-p',p); H.classList.toggle('iph-l',!p); }
  flags(); var ft=0; function deb(){ clearTimeout(ft); ft=setTimeout(function(){ flags(); dispatchEvent(new Event('iph:layout')); },150); }
  addEventListener('resize',deb,{passive:true}); addEventListener('orientationchange',deb,{passive:true});
  try{ var fs={'1':1,'2':1.12,'3':1.25}[localStorage.getItem('shpc_textsize')||'1']||1; H.style.setProperty('--iph-fs',fs); }catch(e){}

  /* Sheet: IPHSheet.open({title, body:Node, detent:'medium'|'large', onClose}) -> {close, setDetent} */
  var open=null;
  function sheet(o){
    if(open) open.close(true);
    var back=document.createElement('div'); back.className='iph-scrim';
    var el=document.createElement('section'); el.className='iph-sheet'; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true');
    var id='iphs'+Date.now(); el.setAttribute('aria-labelledby',id);
    el.innerHTML='<div class="iph-grab" aria-hidden="true"></div><header><h2 id="'+id+'"></h2><button class="iph-x" aria-label="Close"></button></header><div class="iph-sbody"></div>';
    el.querySelector('h2').textContent=o.title||''; el.querySelector('.iph-sbody').appendChild(o.body);
    document.body.appendChild(back); document.body.appendChild(el);
    var from=document.activeElement, H0=innerHeight, det=o.detent||'medium';
    function y(d){ return d==='large'?0:Math.round(H0*0.48); }
    var cur=H0, anim=null;
    /* the sheet keeps its full height and slides down: pad its body by that offset so the last rows can scroll on screen */
    var sb=el.querySelector('.iph-sbody');
    function go(to,dur,cb){ var fromY=cur; cur=to; if(anim) anim.cancel(); if(to<H0) sb.style.setProperty('--iph-off',to+'px');
      if(RM.matches){ el.style.transform='translateY('+to+'px)'; el.animate([{opacity:to>=H0?1:0},{opacity:to>=H0?0:1}],{duration:150}); cb&&setTimeout(cb,150); return; }
      anim=el.animate([{transform:'translateY('+fromY+'px)'},{transform:'translateY('+to+'px)'}],{duration:dur,easing:'cubic-bezier(.32,.72,0,1)',fill:'forwards'});
      anim.onfinish=function(){ el.style.transform='translateY('+to+'px)'; cb&&cb(); }; }
    /* motion (design/DESIGN.md): rises on the panel curve in 340ms; leaving is one 180ms fade (a drag or flick down still
       follows the finger out); reduced motion = 150ms fades. transform / opacity only. */
    back.animate([{opacity:0},{opacity:1}],{duration:RM.matches?150:340,fill:'forwards'});
    go(y(det),340);
    var api={ close:function(now){ if(!el.isConnected) return; open=null; var fin=function(){ el.remove(); back.remove(); o.onClose&&o.onClose(); from&&from.focus&&from.focus(); };
        if(now===true) return fin(); var ms=RM.matches?150:180; back.animate([{opacity:1},{opacity:0}],{duration:ms,fill:'forwards'});
        if(now==='drag'&&!RM.matches) return go(H0,ms,fin);
        if(anim){ try{ anim.commitStyles(); }catch(e){ el.style.transform='translateY('+cur+'px)'; } anim.cancel(); anim=null; }
        el.animate([{opacity:1},{opacity:0}],{duration:ms,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'}); setTimeout(fin,ms); },
      setDetent:function(d){ det=d; go(y(d),340); } };
    back.addEventListener('click',function(){api.close();});
    el.querySelector('.iph-x').addEventListener('click',function(){api.close();});
    el.addEventListener('keydown',function(e){ if(e.key==='Escape') api.close(); });
    /* drag from the grab/header: follows the finger, flick > .5px/ms closes or changes detent */
    var sy=0, st=0, base=0, drag=false, hd=el.querySelector('header'), gb=el.querySelector('.iph-grab');
    function down(e){ drag=true; sy=e.clientY; st=performance.now(); base=cur; if(anim) anim.cancel(); e.target.setPointerCapture(e.pointerId); }
    function move(e){ if(!drag) return; var d=Math.max(-base,e.clientY-sy); cur=base+d; el.style.transform='translateY('+cur+'px)'; }
    function up(e){ if(!drag) return; drag=false; var v=(e.clientY-sy)/Math.max(1,performance.now()-st);
      if(v>0.5||cur>H0*0.75) return api.close('drag'); if(v<-0.5||cur<H0*0.24) api.setDetent('large'); else api.setDetent('medium'); }
    [hd,gb].forEach(function(n){ n.addEventListener('pointerdown',down); n.addEventListener('pointermove',move); n.addEventListener('pointerup',up); n.addEventListener('pointercancel',up); });
    setTimeout(function(){ el.querySelector('h2').setAttribute('tabindex','-1'); el.querySelector('h2').focus({preventScroll:true}); },0);
    open=api; return api;
  }
  window.IPHSheet={open:sheet, current:function(){return open;}};
})();
