/* Papan Skor Terra Alert: versi hosting (GitHub Pages / Netlify) dengan Firebase.
   Login juri dan operator memakai Firebase Authentication, data memakai Cloud Firestore. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, collection, onSnapshot, setDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

/* Alamat email palsu untuk tiap peran. Harus sama dengan yang dibuat di Firebase dan ditulis di firestore.rules. */
var AUTH_DOMAIN = 'papanskor.example';
var LOGO_SRC = 'logo.webp';
var auth = null, fs = null;

var ROLES={
  program:{key:'program',name:'Program',judge:'Juri Program',max:40,items:[
    {t:'Logika & Alur Algoritma',d:'Urutan langkah jelas & logis, penggunaan percabangan (if-else) & perulangan (loop) tepat.'},
    {t:'Fungsi Program',d:'Program berjalan lancar tanpa error/bug dan sesuai dengan tujuan fitur yang dibuat.'},
    {t:'Kreativitas Ide & Konsep',d:'Ide karya orisinal, penerapan variabel, event, dan sensor koding bervariasi.'},
    {t:'Kerapian Program',d:'Struktur blok koding rapi, penamaan sprite/variabel jelas, tidak ada blok terbengkalai.'}]},
  uiux:{key:'uiux',name:'UI/UX',judge:'Juri UI/UX Design',max:30,items:[
    {t:'Tampilan Visual',d:'Kombinasi warna, gambar, dan tata letak menarik, serasi, serta teks mudah dibaca.'},
    {t:'Kemudahan Penggunaan',d:'Petunjuk permainan/aplikasi jelas, antarmuka mudah dioperasikan pengguna.'},
    {t:'Kesesuaian Tema Terra Alert',d:'Seluruh isi proyek (visual, cerita, fungsi) berkaitan erat dengan bencana alam/bumi.'}]},
  presentasi:{key:'presentasi',name:'Presentasi',judge:'Juri Presentasi',max:30,items:[
    {t:'Penyampaian & Percaya Diri',d:'Penyampaian suara jelas, percaya diri, dan mampu menarik perhatian dewan juri.'},
    {t:'Penjelasan Karya & Jawab Juri',d:'Mampu menjelaskan cara kerja kode secara benar dan menjawab pertanyaan juri dengan baik.'},
    {t:'Kerja Sama & Manajemen Waktu',d:'Seluruh anggota tim berperan aktif (atau manajemen waktu & sikap presentasi yang baik).'}]}
};
var ROLE_KEYS=['program','uiux','presentasi'];
var PIN_KEYS=['operator','program','uiux','presentasi'];
var PIN_LABEL={operator:'Operator',program:'Juri Program',uiux:'Juri UI/UX Design',presentasi:'Juri Presentasi'};

/*PURE-START*/
function round1(n){return Math.round(n*10)/10}
function fmt(n){return n==null?'–':String(round1(n)).replace('.',',')}
function parseScore(s){
  if(s==null) return null;
  var t=String(s).trim().replace(',','.');
  if(!/^\d+(\.\d?)?$/.test(t)) return null;
  var v=parseFloat(t);
  return (v>=0&&v<=10)?v:null;
}
function buildRows(groups,scores){
  return groups.map(function(g){
    var o={id:g.id,name:g.name,done:!!g.done,count:0},sum=0;
    ROLE_KEYS.forEach(function(k){
      var s=scores[g.id+'_'+k];
      var v=(s&&typeof s.total==='number')?s.total:null;
      o[k]=v;
      if(v!=null){o.count++;sum+=v}
    });
    o.total=o.count===3?round1(sum):null;
    return o;
  });
}
function rankRows(rows){
  var full=rows.filter(function(r){return r.total!=null}).slice().sort(function(a,b){
    return (b.total-a.total)||String(a.name).localeCompare(String(b.name),'id');
  });
  var prev=null,rk=0;
  full.forEach(function(r,i){
    if(prev===null||r.total!==prev){rk=i+1;prev=r.total}
    r.rank=rk;
  });
  return {ranked:full,pending:rows.filter(function(r){return r.total==null})};
}
/*PURE-END*/


/* ---------- state ---------- */
var $app=document.getElementById('app');
var S={db:null,dbState:'loading',user:null,role:null,authReady:false,
  cfg:null,cfgLoaded:false,scores:{},scoresLoaded:false,snap:null,resultsLoaded:false,
  view:'home',target:null,drafts:{},setup:null,nameEdit:null,
  ui:{tab:'sesi',cat:null,wcat:null,confirm:null,msg:null,busy:false,pinError:'',setupError:''}};
var lastSig=null,confTimer=null,unsubs=[];

function clone(o){return JSON.parse(JSON.stringify(o))}
function newId(){return 'g'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function eventName(){return (S.cfg&&S.cfg.eventName)||(S.snap&&S.snap.event)||'RCSC'}

/* ---------- util DOM ---------- */
function h(tag,attrs){
  var el=document.createElement(tag);
  if(attrs){Object.keys(attrs).forEach(function(k){
    var v=attrs[k];
    if(v==null||v===false) return;
    if(k==='class') el.className=v;
    else if(k==='value') el.value=v;
    else if(k.slice(0,2)==='on') el.addEventListener(k.slice(2),v);
    else if(v===true) el.setAttribute(k,'');
    else el.setAttribute(k,v);
  })}
  var kids=Array.prototype.slice.call(arguments,2);
  (function add(list){
    list.forEach(function(kid){
      if(kid==null||kid===false) return;
      if(Array.isArray(kid)) return add(kid);
      el.append(kid.nodeType?kid:document.createTextNode(String(kid)));
    });
  })(kids);
  return el;
}
function pill(text,kind){return h('span',{class:'pill'+(kind?' '+kind:'')},text)}
function note(text,kind){return h('p',{class:'note'+(kind?' '+kind:'')},text)}
function wrap(list,wide){
  var kids=list.filter(Boolean);
  function has(k,c){return k.classList&&k.classList.contains(c)}
  var br=kids.find(function(k){return has(k,'brand')});
  if(br){
    /* bilah atas dan judul di kiri, logo di pojok kanan atas */
    var bar=kids.find(function(k){return has(k,'top')})||null;
    var text=br.querySelector('.brand-text'),tr=br.querySelector('.trace-wrap');
    var logo=h('img',{class:'logo',src:LOGO_SRC,alt:'Logo Fun & Fine Learning Centre',width:'84',height:'84'});
    var head=h('header',{class:'brand'},h('div',{class:'mast'},h('div',{class:'mast-main'},bar,text),logo),tr);
    kids=kids.filter(function(k){return k!==br&&k!==bar});
    kids.unshift(head);
  }
  return h('div',{class:'wrap'+(wide?' wide':'')},kids);
}
function trace(){
  var d=document.createElement('div');
  d.className='trace-wrap';
  d.setAttribute('aria-hidden','true');
  d.innerHTML='<svg class="trace" viewBox="0 0 600 34" preserveAspectRatio="none" focusable="false">'+
    '<path class="base" d="M0 17 L40 17 L60 16 L80 18 L100 17 L140 17"/>'+
    '<path class="hit" d="M140 17 L152 15 L160 22 L170 5 L182 30 L194 9 L206 26 L218 12 L230 22 L244 15 L258 20 L272 16 L286 18 L300 17"/>'+
    '<path class="base" d="M300 17 L330 17 L350 16 L380 18 L420 17 L600 17"/></svg>';
  return d;
}
function brand(o){
  o=o||{};
  return h('header',{class:'brand'},
    h('div',{class:'brand-text'},
      h('div',{class:'eyebrow'},o.eyebrow||'Lomba Computer Science · Scoring App'),
      h('h1',null,o.title||eventName()),
      o.sub?h('p',{class:'sub'},o.sub):null),
    trace());
}
function homeLink(){return h('button',{class:'link',type:'button',onclick:function(){go('home')}},'← Beranda')}
function logoutBtn(){return h('button',{class:'link',type:'button',onclick:logout},'Keluar')}
function topbar(left,right){return h('div',{class:'top'},left,right)}
function msgNode(gid){
  var m=S.ui.msg;
  if(!m||(gid&&m.gid&&m.gid!==gid)) return null;
  return note(m.m,m.t);
}
function confirmBtn(key,label,armedLabel,fn,cls){
  var armed=S.ui.confirm===key;
  return h('button',{type:'button',class:'btn sm '+(cls||'ghost')+(armed?' armed':''),disabled:S.ui.busy,
    onclick:function(){
      if(armed){S.ui.confirm=null;fn();return}
      S.ui.confirm=key;render();
      clearTimeout(confTimer);
      confTimer=setTimeout(function(){if(S.ui.confirm===key){S.ui.confirm=null;render()}},4000);
    }},armed?armedLabel:label);
}
function errText(e){
  var c=(e&&e.code)||'';
  if(c==='permission-denied') return 'Akun ini tidak boleh menyimpan data ini. Jika grup sudah dikunci, hubungi operator.';
  if(c==='resource-exhausted') return 'Kuota Firebase penuh atau traffic terlalu padat. Tunggu sebentar lalu coba lagi.';
  if(c==='unavailable'||c==='deadline-exceeded') return 'Tidak ada koneksi ke Firebase. Periksa internet lalu coba lagi.';
  return 'Gagal menyimpan. Periksa koneksi internet lalu coba lagi.';
}
function authErrText(e){
  var c=(e&&e.code)||'';
  if(c==='auth/invalid-credential'||c==='auth/wrong-password'||c==='auth/user-not-found'||c==='auth/invalid-login-credentials')
    return 'PIN salah, atau akun peran ini belum dibuat di Firebase. Periksa lagi lalu coba ulang.';
  if(c==='auth/too-many-requests') return 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.';
  if(c==='auth/network-request-failed') return 'Tidak ada koneksi internet.';
  if(c==='auth/operation-not-allowed') return 'Login Email/Password belum diaktifkan di Firebase. Lihat README.';
  return 'Gagal masuk. Coba lagi sebentar lagi.';
}
function withTimeout(p){
  /* tulisan Firestore tidak selesai selama offline, jadi dibatasi 12 detik supaya layar tidak menggantung */
  return Promise.race([p,new Promise(function(_,rej){setTimeout(function(){rej({code:'unavailable'})},12000)})]);
}

/* ---------- kategori ---------- */
var DEFAULT_CATS=[{id:'basic1',name:'Basic 1'},{id:'basic2',name:'Basic 2'},{id:'intermediate',name:'Intermediate'},{id:'advance',name:'Advance'}];
function cats(){return (S.cfg&&Array.isArray(S.cfg.cats))?S.cfg.cats:[]}
function catById(id){return cats().find(function(c){return c.id===id})||null}
function findCurrent(cfg){
  if(!cfg||!Array.isArray(cfg.cats)||!cfg.currentId) return null;
  for(var i=0;i<cfg.cats.length;i++){
    var g=cfg.cats[i].groups.find(function(x){return x.id===cfg.currentId});
    if(g) return {cat:cfg.cats[i],g:g};
  }
  return null;
}
function cfgCat(c,id){return c.cats.find(function(x){return x.id===id})||null}
function cfgGroup(c,id){
  for(var i=0;i<c.cats.length;i++){
    var g=c.cats[i].groups.find(function(x){return x.id===id});
    if(g) return g;
  }
  return null;
}
function selCat(){return catById(S.ui.cat)||catById(S.cfg&&S.cfg.currentCat)||cats()[0]||null}
function catList(){
  return cats().map(function(c){
    var d=c.groups.filter(function(g){return g.done}).length;
    return {id:c.id,label:c.name,sub:d+'/'+c.groups.length+' selesai'};
  });
}
function tabsFrom(list,selId,onPick){
  return h('div',{class:'cats',role:'group','aria-label':'Kategori lomba'},list.map(function(it){
    return h('button',{class:'cbtn',type:'button','aria-pressed':it.id===selId?'true':'false',onclick:function(){onPick(it.id)}},
      it.label,it.sub?h('small',null,it.sub):null);
  }));
}


/* ---------- navigasi ---------- */
var PUBLIK=!!window.PUBLIK_SAJA; /* true di pemenang.html: hanya halaman pemenang */
function readHash(){
  if(PUBLIK){S.view='pemenang';return}
  if(location.hash==='#pemenang') S.view='pemenang';
  else if(S.view==='pemenang') S.view='home';
}
function go(view,target){
  if(PUBLIK) view='pemenang';
  S.view=view;S.target=target||null;
  S.ui.msg=null;S.ui.pinError='';S.ui.setupError='';S.ui.confirm=null;
  if(PUBLIK){/* alamat tidak diubah */}
  else if(view==='pemenang'){if(location.hash!=='#pemenang')location.hash='pemenang'}
  else if(location.hash){location.hash=''}
  render(true);
  try{window.scrollTo(0,0)}catch(e){}
}
function enter(k){
  if(S.role===k) go(k==='operator'?'operator':'juror');
  else go('pin',k);
}
async function logout(){
  try{if(auth)await signOut(auth)}catch(e){}
  setUser(null);
  go('home');
}
window.addEventListener('hashchange',function(){readHash();render()});

/* ---------- koneksi Firebase ---------- */
function configOk(){
  var c=firebaseConfig||{};
  return !!(c.apiKey&&c.projectId&&c.appId&&!/^ISI/i.test(c.apiKey)&&!/^ISI/i.test(c.projectId));
}
function roleFromUser(u){
  if(!u||!u.email) return null;
  var m=/^(operator|program|uiux|presentasi)@(.+)$/.exec(u.email.toLowerCase());
  return (m&&m[2]===AUTH_DOMAIN)?m[1]:null;
}
function setUser(user){
  var role=roleFromUser(user),first=!S.authReady;
  if(S.authReady&&S.user&&user&&S.user.uid===user.uid&&S.role===role){S.user=user;return}
  unsubs.forEach(function(u){try{u()}catch(e){}});unsubs=[];
  S.user=user;S.role=role;S.authReady=true;
  S.cfg=null;S.cfgLoaded=false;S.scores={};S.scoresLoaded=false;S.drafts={};
  if(role) subscribeData();
  if(!role&&(S.view==='juror'||S.view==='operator')) S.view='home';
  if(first&&role&&S.view==='home'&&location.hash!=='#pemenang') S.view=role==='operator'?'operator':'juror';
  render(true);
}
function subscribeData(){
  S.dbState='ready';
  var timer=setTimeout(function(){if(!S.cfgLoaded){S.dbState='slow';render()}},10000);
  unsubs.push(function(){clearTimeout(timer)});
  unsubs.push(onSnapshot(doc(fs,'config','main'),function(snap){
    if(snap.exists()){S.cfg=snap.data();S.cfgLoaded=true;clearTimeout(timer)}
    else if(!snap.metadata.fromCache){S.cfg=null;S.cfgLoaded=true;clearTimeout(timer)}
    if(S.dbState==='slow'&&S.cfgLoaded)S.dbState='ready';
    render();
  },function(){clearTimeout(timer);S.dbState='error';render()}));
  unsubs.push(onSnapshot(collection(fs,'scores'),function(snap){
    var m={};snap.forEach(function(d){m[d.id]=d.data()});
    S.scores=m;
    if(!snap.metadata.fromCache)S.scoresLoaded=true;
    render();
  },function(){S.scoresLoaded=true;S.dbState='error';render()}));
}
function start(){
  if(!configOk()){S.dbState='noconfig';S.authReady=true;S.resultsLoaded=true;render(true);return}
  try{
    var app=initializeApp(firebaseConfig);
    auth=getAuth(app);fs=getFirestore(app);
    S.db={doc:function(path){
      var p=path.split('/'),ref=doc(fs,p[0],p[1]);
      return {set:function(d){return withTimeout(setDoc(ref,d))},delete:function(){return withTimeout(deleteDoc(ref))}};
    }};
    onSnapshot(doc(fs,'public','results'),function(snap){
      S.snap=snap.exists()?snap.data():null;S.resultsLoaded=true;render();
    },function(){S.resultsLoaded=true;render()});
    if(PUBLIK){S.authReady=true;render()}
    else onAuthStateChanged(auth,function(u){setUser(u)});
  }catch(e){S.dbState='error';S.authReady=true;S.resultsLoaded=true;render(true)}
}
function connNote(){
  if(S.dbState==='noconfig') return note('Konfigurasi Firebase belum diisi. Buka file firebase-config.js lalu ikuti langkah di README.','warn');
  if(S.dbState==='error') return note('Tidak bisa membaca data lomba. Periksa koneksi internet. Jika terus terjadi, periksa aturan keamanan Firestore.','bad');
  if(S.dbState==='slow'&&!S.cfgLoaded) return note('Belum bisa terhubung ke data lomba. Pastikan internet aktif. Halaman terisi otomatis begitu tersambung.','warn');
  return null;
}
function loadingNote(){return h('p',{class:'boot'},'Menghubungkan ke data lomba…')}

async function saveCfg(fn){
  if(S.ui.busy||!S.cfg) return false;
  var next=clone(S.cfg);fn(next);
  S.ui.busy=true;render();
  var ok=false;
  try{await S.db.doc('config/main').set(next);S.ui.msg=null;ok=true}
  catch(e){S.ui.msg={t:'bad',m:errText(e)}}
  S.ui.busy=false;render();
  return ok;
}

/* ---------- beranda ---------- */
function viewHome(){
  var out=[brand({sub:'Pilih peran untuk masuk. Juri dan operator memakai PIN masing-masing.'})];
  var cn=connNote();if(cn)out.push(cn);
  var roles=[
    {k:'operator',name:'Operator',meta:'Mengatur kategori, grup, dan sesi penilaian'},
    {k:'program',name:'Juri Program',meta:'4 kriteria · maks 40'},
    {k:'uiux',name:'Juri UI/UX Design',meta:'3 kriteria · maks 30'},
    {k:'presentasi',name:'Juri Presentasi',meta:'3 kriteria · maks 30'}
  ];
  out.push(h('section',{class:'stack'},
    h('h2',{class:'label'},'Masuk sebagai'),
    roles.map(function(r){
      return h('button',{class:'role',type:'button',onclick:function(){enter(r.k)}},
        h('i',{class:'sw '+(r.k==='operator'?'':r.k)}),
        h('span',null,h('span',{class:'name'},r.name),h('span',{class:'meta'},r.meta)),
        h('span',{class:'go','aria-hidden':'true'},'→'));
    })));
  var pubN=(S.snap&&S.snap.cats)?Object.keys(S.snap.cats).length:0;
  var total=(S.snap&&Array.isArray(S.snap.list))?S.snap.list.length:0;
  out.push(h('section',{class:'stack'},
    h('h2',{class:'label'},'Hasil lomba'),
    pubN?h('button',{class:'role',type:'button',onclick:function(){go('pemenang')}},
        h('i',{class:'sw',style:'background:var(--signal)'}),
        h('span',null,h('span',{class:'name'},'Lihat pemenang'),h('span',{class:'meta'},pubN+' dari '+total+' kategori sudah diumumkan')),
        h('span',{class:'go','aria-hidden':'true'},'→'))
      :note('Pemenang tiap kategori diumumkan setelah semua grup di kategori itu selesai dinilai. Peserta dan orang tua bisa membuka halaman ini lagi nanti.')));
  return wrap(out);
}


/* ---------- masuk dan penyiapan awal ---------- */
function viewPin(){
  var role=S.target;
  if(!role||!PIN_LABEL[role]) return viewHome();
  var out=[topbar(homeLink(),null),brand({sub:'Masuk sebagai '+PIN_LABEL[role]+'.'})];
  var cn=connNote();if(cn)out.push(cn);
  var inp=h('input',{id:'pin',class:'txt mono',type:'password',inputmode:'numeric',autocomplete:'off',maxlength:'12','aria-label':'PIN '+PIN_LABEL[role],placeholder:'PIN',disabled:S.ui.busy});
  out.push(h('form',{class:'form pinbox',novalidate:true,onsubmit:async function(e){
    e.preventDefault();
    var pin=inp.value.trim();
    if(!pin){S.ui.pinError='Masukkan PIN.';render(true);return}
    if(!auth){S.ui.pinError='Firebase belum siap. Periksa firebase-config.js.';render(true);return}
    S.ui.busy=true;S.ui.pinError='';render(true);
    try{
      var cred=await signInWithEmailAndPassword(auth,role+'@'+AUTH_DOMAIN,pin);
      S.ui.busy=false;
      setUser(cred.user);
      go(role==='operator'?'operator':'juror');
    }catch(err){S.ui.busy=false;S.ui.pinError=authErrText(err);render(true)}
  }},
    h('div',{class:'field'},h('label',{for:'pin'},'PIN '+PIN_LABEL[role]),inp),
    S.ui.pinError?note(S.ui.pinError,'bad'):null,
    h('button',{class:'btn',type:'submit',disabled:S.ui.busy},S.ui.busy?'Memeriksa…':'Masuk')));
  setTimeout(function(){var el=document.getElementById('pin');if(el&&!el.disabled&&document.activeElement!==el&&S.view==='pin')el.focus()},50);
  return wrap(out);
}

function viewSetup(out){
  if(!S.setup){
    var groups={};
    DEFAULT_CATS.forEach(function(c){groups[c.id]=''});
    S.setup={name:'Computer Science Competition',groups:groups};
  }
  var v=S.setup;
  out.push(note('Lomba ini belum disiapkan. Isi nama lomba dan daftar grup. Semuanya bisa diubah lagi nanti di tab Pengaturan.'));
  var nameI=h('input',{id:'su-name',class:'txt',type:'text',autocomplete:'off',value:v.name});
  nameI.addEventListener('input',function(){v.name=nameI.value});
  var groupFields=DEFAULT_CATS.map(function(c){
    var id='su-g-'+c.id;
    var ta=h('textarea',{id:id,class:'txt',placeholder:'Satu nama grup per baris',rows:'4'});
    ta.value=v.groups[c.id]||'';
    ta.addEventListener('input',function(){v.groups[c.id]=ta.value});
    return h('div',{class:'field'},h('label',{for:id},'Grup '+c.name),ta);
  });
  out.push(h('form',{class:'form',novalidate:true,onsubmit:function(e){e.preventDefault();doSetup()}},
    h('div',{class:'field'},h('label',{for:'su-name'},'Nama lomba'),nameI),
    h('h3',null,'Grup peserta per kategori'),
    h('p',{class:'help'},'Tulis satu nama grup per baris. Boleh dikosongkan dan diisi nanti.'),
    groupFields,
    S.ui.setupError?note(S.ui.setupError,'bad'):null,
    h('button',{class:'btn',type:'submit',disabled:S.ui.busy},'Simpan dan mulai')));
  return wrap(out);
}
async function doSetup(){
  var v=S.setup;
  if(!S.db){S.ui.setupError='Data lomba belum tersambung.';render(true);return}
  S.ui.busy=true;S.ui.setupError='';render(true);
  try{
    await S.db.doc('config/main').set({
      eventName:(v.name||'').trim()||'Computer Science Competition',
      cats:DEFAULT_CATS.map(function(c){
        var names=(v.groups[c.id]||'').split('\n').map(function(s){return s.trim()}).filter(Boolean);
        return {id:c.id,name:c.name,groups:names.map(function(n){return {id:newId(),name:n,done:false}})};
      }),
      currentCat:null,currentId:null,locked:false});
    S.setup=null;S.ui.busy=false;render(true);
  }catch(e){S.ui.busy=false;S.ui.setupError=errText(e);render(true)}
}

/* ---------- layar juri ---------- */
function viewJuror(){
  var role=S.role,R=ROLES[role];
  var out=[topbar(homeLink(),h('div',{class:'who'},h('span',{class:'chip'},R.judge),logoutBtn())),
    brand({sub:'Beri nilai untuk grup yang sedang tampil.'})];
  var cn=connNote();if(cn)out.push(cn);
  if(!S.cfgLoaded||!S.scoresLoaded){if(!cn)out.push(loadingNote());return wrap(out)}
  var cfg=S.cfg;
  if(!cfg){out.push(note('Lomba belum disiapkan oleh operator.','warn'));return wrap(out)}
  var gc=findCurrent(cfg),g=gc?gc.g:null;
  if(!g){out.push(h('section',{class:'card gcard'},h('div',{class:'eyebrow'},'Status'),h('h2',null,'Menunggu operator memilih grup'),h('p',{class:'sub'},'Layar ini terisi otomatis begitu grup berikutnya dipilih.')));return wrap(out)}
  var locked=!!(cfg.locked||g.done);
  var sid=g.id+'_'+role,ex=S.scores[sid];
  if(!S.drafts[sid]) S.drafts[sid]=(ex&&Array.isArray(ex.items))?ex.items.map(function(v){return fmt(v)}):R.items.map(function(){return ''});
  var draft=S.drafts[sid];

  out.push(h('section',{class:'card gcard'},
    h('div',{class:'eyebrow'},gc.cat.name+' · Grup yang dinilai'),
    h('h2',{class:'gtitle'},g.name),
    h('div',{class:'gmeta'},locked?pill('Dikunci','warn'):pill('Terbuka','ok'),ex?pill('Skor terkirim','ok'):pill('Belum dikirim'))));

  var totalEl=h('span',null),hintEl=h('span',{class:'tot-hint'});
  var btn=h('button',{type:'submit',class:'btn'},ex?'Perbarui skor':'Kirim skor');
  function upd(){
    var vals=draft.map(parseScore);
    var filled=vals.filter(function(v){return v!=null});
    var sum=filled.reduce(function(a,b){return a+b},0);
    totalEl.textContent=fmt(sum);
    var all=vals.every(function(v){return v!=null});
    btn.disabled=locked||S.ui.busy||!all;
    hintEl.textContent=locked?'Penilaian dikunci':(all?'Siap dikirim':filled.length+' dari '+R.items.length+' kriteria terisi');
  }
  var rows=R.items.map(function(it,i){
    var inp=h('input',{id:'sc-'+i,type:'text',inputmode:'decimal',autocomplete:'off',enterkeyhint:i<R.items.length-1?'next':'done','aria-describedby':'hint-'+i,placeholder:'0–10',disabled:locked,value:draft[i]});
    inp.addEventListener('input',function(){
      draft[i]=inp.value;
      inp.classList.toggle('bad',inp.value.trim()!==''&&parseScore(inp.value)==null);
      upd();
    });
    return h('div',{class:'crit'},
      h('div',{class:'critline'},h('span',{class:'no'},String(i+1)),
        h('div',null,h('label',{class:'ct',for:'sc-'+i},it.t),h('div',{class:'hint',id:'hint-'+i},it.d))),
      h('div',{class:'score'},inp,h('span',{class:'of'},'/10')));
  });
  var mn=msgNode(g.id);
  out.push(h('div',{'aria-live':'polite'},mn));
  if(locked&&!ex) out.push(note('Penilaian grup ini sudah dikunci dan kamu belum mengirim skor. Hubungi operator jika perlu dibuka kembali.','warn'));
  out.push(h('form',{class:'jform',novalidate:true,onsubmit:function(e){e.preventDefault();submitScore(g,role)}},
    h('section',{class:'card'},rows),
    h('div',{class:'dock'},
      h('div',null,h('div',{class:'tot'},totalEl,h('small',null,' / '+R.max)),hintEl),btn)));
  upd();
  return wrap(out);
}
async function submitScore(g,role){
  var R=ROLES[role],sid=g.id+'_'+role,draft=S.drafts[sid];
  if(!S.db||S.ui.busy) return;
  if(S.cfg&&(S.cfg.locked||g.done)&&S.cfg.currentId===g.id){S.ui.msg={t:'warn',m:'Penilaian sudah dikunci oleh operator.',gid:g.id};render();return}
  var vals=draft.map(parseScore);
  if(vals.some(function(v){return v==null})){S.ui.msg={t:'bad',m:'Isi semua kriteria dengan angka 0 sampai 10.',gid:g.id};render();return}
  var total=round1(vals.reduce(function(a,b){return a+b},0));
  S.ui.busy=true;render();
  try{
    await S.db.doc('scores/'+sid).set({groupId:g.id,catId:(S.cfg&&S.cfg.currentCat)||null,role:role,items:vals,total:total,submittedAt:Date.now()});
    S.ui.msg={t:'ok',m:'Skor untuk '+g.name+' terkirim: '+fmt(total)+' dari '+R.max+'. Kamu masih bisa memperbaikinya sampai operator mengunci.',gid:g.id};
  }catch(e){S.ui.msg={t:'bad',m:errText(e),gid:g.id}}
  S.ui.busy=false;render();
}

/* ---------- papan peringkat ---------- */
function leaderboard(ranked){
  var legend=h('div',{class:'legend'},ROLE_KEYS.map(function(k){
    return h('span',{class:'lg'},h('i',{class:'sw '+k}),ROLES[k].name+' (maks '+ROLES[k].max+')');
  }));
  var list=h('ol',{class:'lb'},ranked.map(function(r){
    var bar=h('div',{class:'meter',role:'img','aria-label':'Komposisi skor '+r.name});
    ROLE_KEYS.forEach(function(k){
      var i=h('i',{class:k});
      i.style.width=Math.max(0,Math.min(100,r[k]||0))+'%';
      bar.append(i);
    });
    var parts=h('div',{class:'parts'},ROLE_KEYS.map(function(k){
      return h('span',{class:'part'},h('i',{class:'sw '+k}),ROLES[k].name+' ',h('b',null,fmt(r[k])));
    }));
    return h('li',{class:'lbrow rank'+(r.rank<=3?r.rank:'n')},
      h('div',{class:'rk'},String(r.rank)),
      h('div',{class:'gn'},h('span',{class:'gname'},r.name),r.rank<=3?h('span',{class:'pill medal'},'Juara '+r.rank):null),
      h('div',{class:'tt'},fmt(r.total)),
      bar,parts);
  }));
  return h('div',{class:'stack'},legend,list);
}
function viewWinner(){
  var out=PUBLIK?[]:[topbar(homeLink(),null)];
  var snap=S.snap,pub=(snap&&snap.cats)?snap.cats:null;
  out.push(brand({eyebrow:'Lomba Computer Science · '+eventName(),title:'Pemenang',sub:'Peringkat berdasarkan jumlah skor tiga juri, maksimal 100.'}));
  if(!S.resultsLoaded&&!pub){out.push(loadingNote());return wrap(out)}
  if(!pub||!Array.isArray(snap.list)||!Object.keys(pub).length){
    out.push(h('section',{class:'card gcard'},h('h2',null,'Hasil belum diumumkan'),
      h('p',{class:'sub'},'Hasil tiap kategori terbuka setelah semua grup di kategori itu selesai dinilai dan operator menerbitkannya.')));
    return wrap(out);
  }
  var first=snap.list.find(function(c){return pub[c.id]});
  var sel=snap.list.some(function(c){return c.id===S.ui.wcat})?S.ui.wcat:(first?first.id:snap.list[0].id);
  out.push(tabsFrom(snap.list.map(function(c){return {id:c.id,label:c.name,sub:pub[c.id]?null:'belum'}}),sel,function(id){S.ui.wcat=id;render(true)}));
  var data=pub[sel];
  var selName=(snap.list.find(function(c){return c.id===sel})||{}).name||'';
  if(!data){
    out.push(h('section',{class:'card gcard'},h('h2',null,'Hasil '+selName+' belum diumumkan'),h('p',{class:'sub'},'Kategori ini masih dinilai. Cek lagi nanti.')));
    return wrap(out);
  }
  var ranked=rankRows(data.groups.map(function(g){return {name:g.name,program:g.program,uiux:g.uiux,presentasi:g.presentasi,total:g.total}})).ranked;
  out.push(h('h2',null,selName));
  out.push(leaderboard(ranked));
  var d=new Date(data.publishedAt),txt=isNaN(d)?'':d.toLocaleString('id-ID',{dateStyle:'long',timeStyle:'short'});
  out.push(h('p',{class:'help'},(txt?'Diterbitkan '+txt+'. ':'')+'Grup dengan jumlah skor sama berbagi peringkat yang sama.'));
  return wrap(out);
}

/* ---------- layar operator ---------- */
function viewOperator(){
  var out=[topbar(homeLink(),h('div',{class:'who'},h('span',{class:'chip'},'Operator'),logoutBtn())),brand()];
  var cn=connNote();if(cn)out.push(cn);
  if(!S.cfgLoaded||!S.scoresLoaded){if(!cn)out.push(loadingNote());return wrap(out,true)}
  if(!S.cfg) return viewSetup(out);
  var tabs=[['sesi','Sesi'],['peringkat','Peringkat'],['pengaturan','Pengaturan']];
  out.push(h('div',{class:'tabs',role:'tablist'},tabs.map(function(t){
    return h('button',{class:'tab',type:'button',role:'tab','aria-selected':S.ui.tab===t[0]?'true':'false',
      onclick:function(){S.ui.tab=t[0];S.ui.msg=null;S.ui.confirm=null;render(true)}},t[1]);
  })));
  var mn=msgNode();
  out.push(h('div',{'aria-live':'polite'},mn));
  out.push(h('div',{class:'panel',role:'tabpanel'},S.ui.tab==='peringkat'?tabPeringkat():S.ui.tab==='pengaturan'?tabPengaturan():tabSesi()));
  return wrap(out,true);
}
function selectGroup(catId,id){
  saveCfg(function(c){c.currentCat=catId;c.currentId=id;c.locked=false;var g=cfgGroup(c,id);if(g)g.done=false});
}
function lockCurrent(){
  saveCfg(function(c){c.locked=true;var g=cfgGroup(c,c.currentId);if(g)g.done=true});
}

function tabSesi(){
  var cfg=S.cfg,out=[];
  var cat=selCat();
  if(!cat) return [note('Belum ada kategori lomba.','warn')];
  var cur=findCurrent(cfg);
  var curLocked=!!(cur&&(cfg.locked||cur.g.done));
  if(cur){
    var allIn=ROLE_KEYS.every(function(k){return S.scores[cur.g.id+'_'+k]});
    var card=h('section',{class:'card sect'},
      h('div',{class:'eyebrow'},'Sesi saat ini · '+cur.cat.name),
      h('h2',{class:'gtitle'},cur.g.name),
      h('div',{class:'gmeta'},curLocked?pill('Dikunci','warn'):pill('Sedang dinilai','ok')),
      h('div',null,ROLE_KEYS.map(function(k){
        var s=S.scores[cur.g.id+'_'+k];
        return h('div',{class:'jrow'},h('span',null,ROLES[k].judge),
          s?h('span',{class:'mono okt'},fmt(s.total)+' / '+ROLES[k].max):pill('Menunggu'));
      })));
    if(!curLocked){
      card.append(h('div',{class:'row-actions'},
        allIn?h('button',{class:'btn',type:'button',disabled:S.ui.busy,onclick:lockCurrent},'Kunci dan selesaikan grup')
             :confirmBtn('lock','Kunci tanpa menunggu semua juri','Yakin? Ketuk lagi untuk mengunci',lockCurrent,'ghost')));
      card.append(h('p',{class:'help'},allIn?'Ketiga juri sudah mengirim. Setelah dikunci, skor tidak bisa diubah juri.':'Juri masih bisa mengubah skornya sampai grup dikunci.'));
    }
    out.push(card);
  }
  out.push(h('h2',{class:'label'},'Pilih kategori'));
  out.push(tabsFrom(catList(),cat.id,function(id){S.ui.cat=id;render(true)}));
  if(!cat.groups.length){out.push(note('Belum ada grup di '+cat.name+'. Tambahkan di tab Pengaturan.'));return out}
  if(cat.groups.every(function(g){return g.done})) out.push(note('Semua grup '+cat.name+' sudah selesai dinilai. Buka tab Pengaturan untuk menerbitkan hasil kategori ini.','ok'));
  var firstPending=cat.groups.find(function(g){return !g.done&&g.id!==cfg.currentId})||null;
  var list=h('section',{class:'card'},cat.groups.map(function(g){
    var isCur=g.id===cfg.currentId&&!curLocked;
    var sc=buildRows([g],S.scores)[0];
    var action;
    if(isCur) action=pill('Sedang dinilai','ok');
    else if(g.done) action=h('button',{class:'btn ghost sm',type:'button',disabled:S.ui.busy,onclick:function(){selectGroup(cat.id,g.id)}},'Buka lagi');
    else action=h('button',{class:'btn sm'+(firstPending&&firstPending.id===g.id?'':' ghost'),type:'button',disabled:S.ui.busy,onclick:function(){selectGroup(cat.id,g.id)}},'Nilai grup ini');
    return h('div',{class:'grow'},
      h('div',{class:'gl'},h('span',{class:'gn2'},g.name),
        h('span',{class:'row-actions'},g.done?pill('Selesai','ok'):(isCur?null:pill('Belum dinilai')),
          sc.total!=null?h('span',{class:'mono help'},'Total '+fmt(sc.total)):null)),
      action);
  }));
  out.push(h('h2',{class:'label'},'Daftar grup · '+cat.name));
  out.push(list);
  return out;
}

function tabPeringkat(){
  var cat=selCat(),out=[];
  if(!cat) return [note('Belum ada kategori lomba.','warn')];
  out.push(tabsFrom(catList(),cat.id,function(id){S.ui.cat=id;render(true)}));
  var res=rankRows(buildRows(cat.groups,S.scores));
  var pubd=S.snap&&S.snap.cats&&S.snap.cats[cat.id];
  out.push(h('h2',null,'Peringkat sementara · '+cat.name));
  out.push(note(pubd?'Ini data langsung dari juri. Halaman publik memakai hasil yang terakhir diterbitkan.':'Ini pratinjau untuk operator. Peserta belum bisa melihat kategori ini sampai hasilnya diterbitkan.'));
  out.push(res.ranked.length?leaderboard(res.ranked):note('Belum ada grup dengan skor lengkap dari ketiga juri.'));
  if(res.pending.length){
    out.push(h('h2',{class:'label'},'Belum lengkap'));
    out.push(h('div',{class:'card pending-list'},res.pending.map(function(r){
      var miss=ROLE_KEYS.filter(function(k){return r[k]==null}).map(function(k){return ROLES[k].name});
      return h('div',{class:'grow'},h('span',{class:'gn2'},r.name),
        h('span',{class:'help'},miss.length===3?'Belum ada skor':'Menunggu: '+miss.join(', ')));
    })));
  }
  return out;
}

function tabPengaturan(){
  var cfg=S.cfg,out=[];
  /* nama lomba */
  if(S.nameEdit==null) S.nameEdit=cfg.eventName||'';
  var nI=h('input',{id:'st-name',class:'txt',type:'text',autocomplete:'off',value:S.nameEdit});
  nI.addEventListener('input',function(){S.nameEdit=nI.value});
  out.push(h('section',{class:'card sect'},h('h2',null,'Nama lomba'),
    h('form',{class:'inline',novalidate:true,onsubmit:function(e){e.preventDefault();
      var v=nI.value.trim();if(!v)return;
      saveCfg(function(c){c.eventName=v}).then(function(ok){if(ok){S.ui.msg={t:'ok',m:'Nama lomba disimpan.'};render()}});
    }},nI,h('button',{class:'btn',type:'submit',disabled:S.ui.busy},'Simpan'))));
  /* grup per kategori */
  var cat=selCat();
  if(cat){
    var gI=h('input',{id:'st-group',class:'txt',type:'text',autocomplete:'off',placeholder:'Nama grup baru di '+cat.name});
    out.push(h('section',{class:'card sect'},h('h2',null,'Grup peserta'),
      tabsFrom(catList(),cat.id,function(id){S.ui.cat=id;render(true)}),
      cat.groups.length?h('div',null,cat.groups.map(function(g){
        return h('div',{class:'grow'},h('span',{class:'gn2'},g.name),
          confirmBtn('del-'+g.id,'Hapus','Yakin? Ketuk lagi untuk menghapus',function(){
            saveCfg(function(c){
              var k=cfgCat(c,cat.id);
              k.groups=k.groups.filter(function(x){return x.id!==g.id});
              if(c.currentId===g.id){c.currentId=null;c.currentCat=null;c.locked=false}
            });
          },'ghost'));
      })):h('p',{class:'help'},'Belum ada grup di '+cat.name+'.'),
      h('form',{class:'inline',novalidate:true,onsubmit:function(e){e.preventDefault();
        var v=gI.value.trim();if(!v)return;
        saveCfg(function(c){cfgCat(c,cat.id).groups.push({id:newId(),name:v,done:false})});
      }},gI,h('button',{class:'btn',type:'submit',disabled:S.ui.busy},'Tambah'))));
  }
  /* PIN */
  out.push(h('section',{class:'card sect'},h('h2',null,'PIN masuk'),
    h('p',{class:'help'},'PIN juri dan operator dikelola di Firebase Console, menu Authentication, tab Users. Untuk mengganti PIN, hapus pengguna perannya lalu buat ulang dengan PIN baru (lihat README).')));
  /* terbitkan */
  out.push(sectPublish());
  /* mulai ulang */
  out.push(h('section',{class:'card sect'},h('h2',null,'Mulai ulang penilaian'),
    h('p',{class:'help'},'Menghapus semua skor juri di semua kategori dan mengembalikan semua grup ke status belum dinilai. Daftar grup dan PIN tetap. Hasil yang sudah diterbitkan tidak ikut terhapus. Cocok untuk membersihkan data latihan sebelum lomba.'),
    h('div',{class:'row-actions'},confirmBtn('reset','Hapus semua skor','Yakin? Ketuk lagi untuk menghapus',resetAll,'ghost'))));
  return out;
}
async function resetAll(){
  if(!S.db||S.ui.busy) return;
  S.ui.busy=true;render();
  try{
    var ids=Object.keys(S.scores);
    for(var i=0;i<ids.length;i++){await S.db.doc('scores/'+ids[i]).delete()}
    S.drafts={};
    var next=clone(S.cfg);next.cats.forEach(function(c){c.groups.forEach(function(g){g.done=false})});next.currentId=null;next.currentCat=null;next.locked=false;
    await S.db.doc('config/main').set(next);
    S.ui.msg={t:'ok',m:'Semua skor dihapus. Penilaian bisa dimulai dari awal.'};
  }catch(e){S.ui.msg={t:'bad',m:errText(e)}}
  S.ui.busy=false;render();
}

/* ---------- terbitkan hasil ---------- */
function sectPublish(){
  var sec=h('section',{class:'card sect'},h('h2',null,'Hasil akhir untuk peserta'),
    h('p',{class:'help'},'Terbitkan tiap kategori setelah semua grupnya berstatus Selesai. Peserta dan orang tua hanya melihat kategori yang sudah diterbitkan.'));
  var list=h('div',null);
  cats().forEach(function(c){
    var pubd=S.snap&&S.snap.cats&&S.snap.cats[c.id];
    var allDone=c.groups.length>0&&c.groups.every(function(g){return g.done});
    var res=rankRows(buildRows(c.groups,S.scores));
    var inc=res.pending.map(function(r){return r.name});
    var d=pubd?new Date(pubd.publishedAt):null;
    list.append(h('div',{class:'grow'},
      h('div',{class:'gl'},h('span',{class:'gn2'},c.name),
        h('span',{class:'row-actions'},
          pubd?pill('Terbit','ok'):(allDone?pill('Siap terbit'):pill(c.groups.length?'Belum selesai':'Belum ada grup')),
          pubd&&d&&!isNaN(d)?h('span',{class:'help'},d.toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})):null),
        allDone&&inc.length?h('span',{class:'help'},'Belum punya skor lengkap, tidak masuk peringkat: '+inc.join(', ')):null),
      h('div',{class:'row-actions'},
        h('button',{class:'btn sm',type:'button',disabled:S.ui.busy||!allDone||!res.ranked.length,onclick:function(){publishResults(c.id,false)}},pubd?'Perbarui':'Terbitkan'),
        pubd?confirmBtn('unpub-'+c.id,'Tarik','Yakin? Ketuk lagi untuk menarik',function(){publishResults(c.id,true)},'ghost'):null)));
  });
  sec.append(list);
  sec.append(h('p',{class:'help'},'Bagikan alamat situs ini ke peserta dan orang tua. Tambahkan #pemenang di akhir alamat agar langsung membuka halaman pemenang. Hasil yang diterbitkan langsung terlihat tanpa perlu memuat ulang halaman.'));
  return sec;
}

async function publishResults(catId,withdraw){
  if(S.ui.busy) return;
  var cat=catById(catId);
  if(!cat) return;
  var cur=(S.snap&&S.snap.cats)?clone(S.snap.cats):{};
  if(withdraw){delete cur[catId]}
  else{
    var res=rankRows(buildRows(cat.groups,S.scores));
    cur[catId]={publishedAt:new Date().toISOString(),
      groups:res.ranked.map(function(r){return {name:r.name,program:r.program,uiux:r.uiux,presentasi:r.presentasi,total:r.total}})};
  }
  var data={event:S.cfg.eventName||'Computer Science Competition',list:cats().map(function(c){return {id:c.id,name:c.name}}),cats:cur};
  S.ui.busy=true;render();
  try{
    await S.db.doc('public/results').set(data);
    S.ui.msg={t:'ok',m:withdraw?'Hasil '+cat.name+' ditarik kembali. Kategori itu tertutup lagi untuk peserta.':'Hasil '+cat.name+' diterbitkan. Peserta dan orang tua bisa melihatnya sekarang.'};
  }catch(e){S.ui.msg={t:'bad',m:errText(e)}}
  S.ui.busy=false;render();
}

/* ---------- render ---------- */
function currentNode(){
  switch(S.view){
    case 'pemenang': return viewWinner();
    case 'pin': return viewPin();
    case 'juror': return (S.role&&ROLES[S.role])?viewJuror():viewHome();
    case 'operator': return S.role==='operator'?viewOperator():viewHome();
    default: return viewHome();
  }
}
function render(force){
  var sig=JSON.stringify([S.view,S.target,S.role,S.dbState,S.authReady,S.cfgLoaded,S.scoresLoaded,S.cfg,S.scores,S.snap,S.ui]);
  if(!force&&sig===lastSig) return;
  lastSig=sig;
  var ae=document.activeElement,fid=ae&&ae.id,ss=null,se=null;
  try{ss=ae.selectionStart;se=ae.selectionEnd}catch(e){}
  var node;
  try{node=currentNode()}catch(err){
    node=wrap([note('Terjadi kesalahan saat menampilkan halaman. Muat ulang halaman ini.','bad')]);
    if(window.console)console.error(err);
  }
  $app.replaceChildren(node);
  if(fid){
    var el=document.getElementById(fid);
    if(el&&el!==document.activeElement){
      try{el.focus({preventScroll:true});if(ss!=null)el.setSelectionRange(ss,se)}catch(e){}
    }
  }
}


/* ---------- mulai ---------- */
if(PUBLIK||location.hash==='#pemenang') S.view='pemenang';
render(true);
start();
