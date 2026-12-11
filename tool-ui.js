/* ConvertKit Lite - shared image converter UI (list, options, convert, download, ZIP) */
(function(){
'use strict';
var MAXPIXELS=100e6;
function $(id){return document.getElementById(id)}
function size(b){return b<1048576?(b/1024).toFixed(b<10240?1:0)+' KB':(b/1048576).toFixed(2)+' MB'}
function base(n){return n.replace(/\.[^.]+$/,'')}
function loadImage(url){return new Promise(function(res,rej){var i=new Image();i.onload=function(){res(i)};i.onerror=function(){rej(new Error('decode'))};i.src=url})}
function loadZip(){
  if(window.JSZip)return Promise.resolve();
  return new Promise(function(res,rej){var s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';s.onload=res;s.onerror=rej;document.head.appendChild(s)});
}

function init(cfg){
  var items=[],uid=0,drop=$('drop');
  function say(m){$('err').textContent=m||''}

  async function convertOne(it,o){
    var img=await loadImage(it.thumb);
    var sc=o.scale||1;
    var w=Math.max(1,Math.round(img.naturalWidth*sc)),h=Math.max(1,Math.round(img.naturalHeight*sc));
    if(w*h>MAXPIXELS){var e=new Error('big');e.kind='This image is too large to convert in the browser.';throw e}
    var c=document.createElement('canvas');c.width=w;c.height=h;
    var ctx=c.getContext('2d');
    ctx.imageSmoothingQuality='high';
    if(cfg.beforeDraw)cfg.beforeDraw(ctx,w,h,o);
    ctx.drawImage(img,0,0,w,h);
    if(cfg.afterDraw)cfg.afterDraw(ctx,w,h,o);
    var q=cfg.quality?cfg.quality(o):undefined;
    var blob=await new Promise(function(r){c.toBlob(r,cfg.outMime,q)});
    c.width=c.height=0;
    if(!blob){var e2=new Error('blob');e2.kind='Could not create the '+cfg.label+'.';throw e2}
    return {blob:blob,w:w,h:h};
  }

  function addFiles(files){
    say('');$('result').style.display='none';
    var skipped=0;
    files.forEach(function(f){
      if(!cfg.accept.test(f.name)&&f.type!==cfg.mime){skipped++;return}
      items.push({id:++uid,file:f,name:f.name,out:null,bad:'',thumb:URL.createObjectURL(f)});
    });
    if(skipped)say(skipped+' file'+(skipped===1?' was':'s were')+' skipped. '+cfg.skipMsg);
    render();
  }

  function render(){
    var list=$('list');list.innerHTML='';
    items.forEach(function(it,i){
      var d=document.createElement('div');d.className='row';
      d.innerHTML='<div class="th"></div><div><div class="nm"></div><div class="sz"></div></div><div class="ac"></div>';
      d.querySelector('.th').style.backgroundImage='url("'+it.thumb+'")';
      var nm=d.querySelector('.nm');nm.textContent=it.name;nm.title=it.name;
      var sz=d.querySelector('.sz'),ac=d.querySelector('.ac');
      if(it.bad){sz.textContent=it.bad;sz.style.color='#b4233c'}
      else if(it.out){
        sz.innerHTML=size(it.file.size)+' → <b>'+size(it.out.size)+'</b> · <span class="save">'+it.out.w+' × '+it.out.h+' px</span>';
        var a=document.createElement('a');a.className='dl';a.textContent='Download';a.href=it.out.url;a.download=base(it.name)+'.'+cfg.outExt;ac.appendChild(a);
      }else sz.textContent=size(it.file.size);
      var x=document.createElement('button');x.type='button';x.textContent='Remove';
      x.onclick=function(){if(it.out)URL.revokeObjectURL(it.out.url);URL.revokeObjectURL(it.thumb);items.splice(items.indexOf(it),1);render()};
      ac.appendChild(x);list.appendChild(d);
    });
    $('count').style.display=items.length?'block':'none';
    $('count').textContent=items.length+' file'+(items.length===1?'':'s');
    $('convert').disabled=!items.length;
    if(!items.length)$('result').style.display='none';
  }

  function progress(p,t){$('progress').style.display='block';$('pbar').style.width=p+'%';$('ptext').textContent=t}

  $('file').onchange=function(e){addFiles([].slice.call(e.target.files));e.target.value=''};
  ['dragenter','dragover'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.add('over')})});
  ['dragleave','drop'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.remove('over')})});
  drop.addEventListener('drop',function(e){addFiles([].slice.call(e.dataTransfer.files))});

  $('convert').onclick=async function(){
    say('');$('result').style.display='none';
    if(!items.length)return;
    $('convert').disabled=true;
    var o=cfg.getOptions();
    try{
      for(var i=0;i<items.length;i++){
        var it=items[i];it.bad='';
        progress(Math.round(i/items.length*100),'Converting '+(i+1)+' of '+items.length+'…');
        await new Promise(function(r){setTimeout(r)});
        try{
          var res=await convertOne(it,o);
          if(it.out)URL.revokeObjectURL(it.out.url);
          it.out={size:res.blob.size,w:res.w,h:res.h,blob:res.blob,url:URL.createObjectURL(res.blob)};
          import('/stats.js').then(function(m){m.trackUse()}).catch(function(){});
        }catch(e){console.error(e);it.bad=e.kind||'Could not convert this file. It may be damaged.'}
      }
      render();
      var ok=items.filter(function(i){return i.out});
      if(ok.length){
        $('rinfo').textContent=ok.length+' '+cfg.label+' file'+(ok.length===1?'':'s')+' · '+size(ok.reduce(function(s,i){return s+i.out.size},0))+' in total';
        $('zip').style.display=ok.length>1?'':'none';
        $('result').style.display='block';
      }else say('No file could be converted.');
    }finally{$('convert').disabled=!items.length;$('progress').style.display='none'}
  };

  $('zip').onclick=async function(){
    try{await loadZip()}catch(e){return say('Could not load the ZIP library. Download the files one by one instead.')}
    var z=new JSZip(),used={};
    items.forEach(function(it){if(!it.out)return;var n=base(it.name),k=n;used[k]=(used[k]||0)+1;if(used[k]>1)n+='-'+used[k];z.file(n+'.'+cfg.outExt,it.out.blob)});
    var blob=await z.generateAsync({type:'blob'});
    var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=cfg.zipName;document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href)},1000);
  };

  $('reset').onclick=function(){
    items.forEach(function(i){if(i.out)URL.revokeObjectURL(i.out.url);URL.revokeObjectURL(i.thumb)});
    items=[];say('');$('result').style.display='none';$('progress').style.display='none';render();
  };

  render();
}
window.ToolUI={init:init};
})();
