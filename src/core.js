(function(root){
const QUESTIONS=[
 {id:'goal',section:'Strategi',label:'Tujuan bisnis',title:'Apa masalah utama yang ingin Anda selesaikan dengan identitas baru?',help:'Ceritakan kondisi sekarang dan perubahan yang diharapkan.',requiredNote:true,options:[
 ['Belum dikenal','Membantu audiens mengenali dan membedakan brand.'],
 ['Tampil lebih dipercaya','Meningkatkan kredibilitas pada audiens sasaran.'],
 ['Arah brand berubah','Menyelaraskan identitas dengan positioning baru.']]},
 {id:'audience',section:'Strategi',label:'Audiens',title:'Siapa orang yang paling ingin Anda jangkau?',help:'Tuliskan siapa mereka, kebutuhan, dan konteks pembelian.',requiredNote:true,options:[
 ['Konsumen individu','Mudah dikenali dan dipahami konsumen akhir.'],
 ['Bisnis dan profesional','Kredibel untuk pengambil keputusan profesional.'],
 ['Komunitas atau publik','Inklusif dan relevan bagi komunitas sasaran.']]},
 {id:'value',section:'Strategi',label:'Pembeda brand',title:'Apa yang membuat brand Anda layak dipilih?',help:'Pilih prioritas utama, lalu jelaskan bukti atau contoh konkretnya.',requiredNote:true,options:[
 ['Kualitas dan keahlian','Komunikasikan kualitas, konsistensi, dan kompetensi.'],
 ['Kedekatan dan layanan','Komunikasikan hubungan personal dan pengalaman yang hangat.'],
 ['Inovasi dan cara baru','Komunikasikan pembaruan dan diferensiasi yang nyata.']]},
 {id:'persona',section:'Arah visual',label:'Karakter',title:'Kesan apa yang harus dirasakan orang saat pertama melihat brand?',help:'Pilih satu karakter dominan; gaya lainnya boleh menjadi aksen.',options:[
 ['Tegas dan terpercaya','Proporsi stabil, struktur kuat, dan tipografi berwibawa.','formal'],
 ['Ramah dan hangat','Kurva lembut, bentuk mengundang, dan tipografi yang akrab.','warm'],
 ['Modern dan berenergi','Bentuk sederhana, komposisi dinamis, dan kontras jelas.','modern']]},
 {id:'philosophy',section:'Arah visual',label:'Bentuk logo',title:'Pendekatan logo mana yang menurut Anda paling tepat?',help:'Ini adalah arah eksplorasi, bukan permintaan menyalin referensi.',options:[
 ['Monogram','Eksplorasi inisial yang berkarakter dan terbaca.','monogram'],
 ['Simbol abstrak','Eksplorasi simbol distingtif yang mewakili nilai brand.','abstract'],
 ['Wordmark','Utamakan nama brand dengan tipografi yang khas.','wordmark'],
 ['Tidak tahu, percayakan desainer','Eksplorasi bentuk berdasarkan tujuan dan audiens.','open']]},
 {id:'palette',section:'Arah visual',label:'Palet warna',title:'Suasana warna mana yang mendekati brand Anda?',help:'Palet contoh bukan warna final. Tulis warna wajib atau terlarang bila ada.',options:[
 ['Tenang dan terpercaya','Jelajahi biru gelap, hijau kebiruan, dan netral.','cool'],
 ['Alami dan hangat','Jelajahi hijau zaitun, tanah, dan krem.','earth'],
 ['Enerjik dan ekspresif','Jelajahi kombinasi warna berkontras tinggi.','energy'],
 ['Terbuka untuk rekomendasi','Desainer mengusulkan warna sesuai audiens dan media.','open']]},
 {id:'anti_pattern',section:'Arah visual',label:'Yang dihindari',title:'Apa yang paling tidak boleh muncul dalam desain?',help:'Tambahkan contoh pantangan visual, simbol, atau asosiasi spesifik.',options:[
 ['Rumit atau seperti klipart','Hindari detail berlebihan, efek 3D, dan ikon generik.'],
 ['Kaku atau terasa jadul','Hindari ornamen berat dan komposisi yang terlalu kaku.'],
 ['Kekanak-kanakan','Hindari gaya kartun, font komik, dan ornamen berlebihan.'],
 ['Pantangan lainnya','Ikuti pantangan spesifik yang ditulis klien.']]},
 {id:'stress_test',section:'Teknis',label:'Media prioritas',title:'Di media apa logo harus tetap terbaca dengan baik?',help:'Tulis ukuran atau media tersulit bila sudah diketahui.',options:[
 ['Bordir, stempel, atau cetak','Uji satu warna, reproduksi fisik, dan detail kecil.'],
 ['Kemasan atau signage','Uji kontras, keterbacaan, dan ukuran kemasan/signage.'],
 ['Avatar, website, dan aplikasi','Uji ukuran kecil, ikon, dan latar digital.']]},
 {id:'ecosystem',section:'Teknis',label:'Arsitektur brand',title:'Apakah logo ini berdiri sendiri atau bersama brand lainnya?',help:'Sebutkan nama induk, sub-brand, dan aturan yang sudah ada.',options:[
 ['Berdiri sendiri','Bangun logo mandiri dengan sistem penggunaan fleksibel.'],
 ['Bersama logo induk','Siapkan lockup co-branding dengan hierarki yang disepakati.'],
 ['Banyak produk atau program','Bangun sistem modular untuk pengembangan sub-brand.']]},
 {id:'governance',section:'Persetujuan',label:'Penyetuju',title:'Siapa pengambil keputusan akhir?',help:'Tuliskan nama atau jabatan PIC dan cara mengumpulkan masukan.',requiredNote:true,options:[
 ['Satu PIC','Satu PIC mengonsolidasikan dan menyetujui umpan balik.'],
 ['Tim inti','PIC menyatukan masukan tim sebelum setiap putaran.'],
 ['Manajemen berjenjang','Tetapkan jalur persetujuan dan pihak yang berwenang.']]}
];
const RUBRIC=[
 ['goal','Tujuan & positioning',25,'Apakah konsep menyampaikan pembeda dan tujuan bisnis?'],
 ['audience','Kesesuaian audiens',20,'Apakah bahasa visual tepat untuk audiens yang disepakati?'],
 ['persona','Karakter visual',20,'Apakah bentuk dan tipografi sesuai karakter utama?'],
 ['palette','Warna & arah bentuk',15,'Apakah warna serta bentuk sesuai arah yang dipilih?'],
 ['stress_test','Kelayakan teknis',15,'Apakah media prioritas benar-benar diuji?'],
 ['anti_pattern','Pantangan visual',5,'Apakah konsep bebas dari pantangan wajib?']
];
const validAnswer=(q,a)=>a && Number.isInteger(a.choice) && a.choice>=0 && a.choice<q.options.length && !a.defer && (!q.requiredNote || (a.note||'').trim().length>=8) && (q.id!=='anti_pattern'||a.choice!==3||(a.note||'').trim().length>=8);
const blockers=answers=>QUESTIONS.filter(q=>!validAnswer(q,answers?.[q.id])).map(q=>q.label);
const complete=answers=>QUESTIONS.length-blockers(answers).length;
const buildBrief=answers=>QUESTIONS.map(q=>{
 const a=answers?.[q.id], opt=q.options[a?.choice];
 return {id:q.id,section:q.section,label:q.label,preference:opt?.[0]||'Belum ditentukan',direction:opt?.[1]||'Konfirmasi bersama klien.',note:a?.note?.trim()||'',blocker:!validAnswer(q,a)};
});
const scoreMatch=(ratings, hard)=>{
 let weight=0, total=0, missing=[];
 RUBRIC.forEach(([id,name,w])=>{const value=ratings?.[id]?.value; if(!Number.isInteger(value)||value<0||value>5){missing.push(name);return;} weight+=w;total+=w*value/5;});
 return {score:weight===100?Math.round(total):null,missing,eligible:weight===100&&hard==='pass',hard};
};
const markdown=p=>{
 const lines=['# Design Brief: '+p.name,'Klien: '+p.client,'Versi: '+p.version,'Status: '+p.status,''];
 if(p.approvals?.length){const a=p.approvals.at(-1);lines.push('Persetujuan terakhir: '+a.approver+' | '+a.at, '');}
 buildBrief(p.answers).forEach(b=>{lines.push('## '+b.label,b.preference,b.direction,b.note?'Catatan: '+b.note:'',b.blocker?'[PERLU KONFIRMASI]':'','');});
 return lines.join('\n');
};
const PLAN_QUOTAS={
 demo:{label:'Demo',price:0,credits:1,tokensPerProject:0,mode:'local-only'},
 project:{label:'Per proyek',price:19000,credits:1,tokensPerProject:50000,mode:'ledger-ready'},
 studio:{label:'Studio',price:79000,credits:5,tokensPerProject:60000,mode:'ledger-ready'}
};
const ASSIST_TEMPLATES={
 goal:{
  prompts:[
   'Masalah apa yang paling sering terjadi dengan identitas saat ini?',
   'Perubahan apa yang ingin dirasakan calon klien dalam 6-12 bulan ke depan?',
   'Apakah ada momen spesifik (launch, rebrand, ekspansi) yang memicu kebutuhan ini?'
  ],
  examples:[
   'Brand sering dikira usaha kecil atau kurang kredibel saat pitching ke klien. Kami ingin tampil lebih tepercaya.',
   'Produk sudah punya pelanggan tetap, tetapi tampilan lama tidak lagi mewakili kualitas dan target pasar baru.'
  ]
 },
 audience:{
  prompts:[
   'Siapa yang paling sering membeli atau memakai produk atau jasa Anda?',
   'Di mana biasanya mereka pertama kali mengenal brand Anda?',
   'Apa pertimbangan utama mereka sebelum memutuskan membeli?'
  ],
  examples:[
   'Profesional muda usia 25-38 tahun yang mencari solusi praktis dan tepercaya lewat media sosial dan website.',
   'Pemilik UMKM yang membutuhkan partner produksi cepat, harga transparan, dan komunikasi yang ramah.'
  ]
 },
 value:{
  prompts:[
   'Apa bukti nyata yang membedakan Anda dari kompetitor?',
   'Mengapa pelanggan lama memilih bertahan di brand Anda?',
   'Keunggulan apa yang paling sulit ditiru pesaing?'
  ],
  examples:[
   'Pengerjaan presisi, standar kualitas konsisten, dan layanan konsultasi langsung tanpa perantara.',
   'Proses pemesanan transparan dengan dokumentasi yang rapi di setiap tahap.'
  ]
 },
 governance:{
  prompts:[
   'Siapa satu orang yang berwenang memberi keputusan final?',
   'Siapa saja yang perlu dilibatkan untuk memberi masukan sebelum final?',
   'Berapa lama biasanya waktu yang dibutuhkan untuk persetujuan internal?'
  ],
  examples:[
   'Keputusan final ada pada Founder; tim internal memberi masukan awal maksimal 2 hari kerja.',
   'Persetujuan dilakukan oleh PIC yang ditunjuk setelah review bersama.'
  ]
 }
};
const assistQuestion=(q,choiceIndex,currentNote)=>{
 const tpl=ASSIST_TEMPLATES[q?.id];
 const opt=q?.options?.[choiceIndex];
 const fallbackPrompts=[
  'Apa alasan utama Anda memilih "'+(opt?.[0]||'arah ini')+'"?',
  'Ada contoh situasi atau batasan penting yang perlu diketahui desainer?'
 ];
 const suggestion=(currentNote||'').trim()
  ? currentNote.trim()
  : (tpl?tpl.examples[0]:(opt?'Prioritas utama kami: '+opt[0]+' — '+opt[1]:'Jelaskan singkat prioritas utama Anda pada poin ini.'));
 return {
  mode:'local-rule-based',
  prompts:tpl?tpl.prompts:fallbackPrompts,
  examples:tpl?tpl.examples:[suggestion],
  suggestion
 };
};
const quotaStatus=p=>{
 const planKey=PLAN_QUOTAS[p?.plan_tier]?p.plan_tier:'demo';
 const limit=Number.isFinite(p?.ai_token_limit)?Number(p.ai_token_limit):PLAN_QUOTAS[planKey].tokensPerProject;
 const used=Number.isFinite(p?.ai_tokens_used)?Number(p.ai_tokens_used):0;
 const remaining=Math.max(0,limit-used);
 const pct=limit>0?Math.min(100,Math.round((used/limit)*100)):0;
 return {planKey,planLabel:PLAN_QUOTAS[planKey].label,limit,used,remaining,pct,exhausted:limit>0&&remaining<=0,externalAiConnected:false};
};
const auditBriefAgainstConcept=(answers, hard, conceptName)=>{
 const a=answers||{};
 const antiNote=(a.anti_pattern?.note||'').toLowerCase();
 const antiChoice=a.anti_pattern?.choice;
 const paletteChoice=a.palette?.choice;
 const stressChoice=a.stress_test?.choice;
 const items=RUBRIC.map(([id,label,weight,desc])=>{
  let suggested=4;
  let basis='Mengacu pada brief terkunci.';
  let flag='ok';
  if(id==='goal'){
   const note=(a.goal?.note||'').trim();
   suggested=note.length>=25?4:3;
   basis=note?'Selaras dengan tujuan: '+note.slice(0,90):'Catatan tujuan singkat; pastikan konsep menjawab masalah utama.';
  }else if(id==='audience'){
   suggested=a.audience?.choice!==undefined?4:3;
   basis='Target: '+(QUESTIONS.find(q=>q.id==='audience')?.options?.[a.audience?.choice]?.[0]||'belum jelas');
  }else if(id==='persona'){
   suggested=a.persona?.choice!==undefined?4:3;
   basis='Karakter: '+(QUESTIONS.find(q=>q.id==='persona')?.options?.[a.persona?.choice]?.[0]||'belum jelas');
  }else if(id==='palette'){
   if(paletteChoice===3){suggested=3;basis='Palet terbuka; perlu verifikasi kontras & arah warna.'}
   else{suggested=4;basis='Bandingkan warna desain dengan arah palet terpilih.'}
  }else if(id==='stress_test'){
   suggested=stressChoice!==undefined?3:3;
   basis='Periksa keterbacaan pada ukuran kecil / media prioritas.';
  }else if(id==='anti_pattern'){
   if(hard==='fail'){suggested=1;flag='warn';basis='Syarat wajib/pantangan ditandai gagal (perlu perbaikan).'}
   else if(antiChoice===3&&antiNote.length<8){suggested=2;flag='warn';basis='Pantangan khusus belum terisi lengkap.'}
   else{suggested=4;basis='Tidak ada pelanggaran pantangan yang tercatat di audit awal.'}
  }
  return {id,label,weight,desc,suggested,basis,flag};
 });
 const weightedSum=items.reduce((acc,it)=>acc+(it.weight*(it.suggested/5)),0);
 return {
  mode:'rule-based-draft',
  externalAiConnected:false,
  conceptName:(conceptName||'').trim()||'Konsep draf',
  suggestedScore:Math.round(weightedSum),
  hardStatus:hard||'unverified',
  items,
  disclaimer:'Draf evaluasi berbasis aturan (bukan skor AI vision eksternal). Desainer tetap memverifikasi & mengunci skor final.'
 };
};
const core={QUESTIONS,RUBRIC,validAnswer,blockers,complete,assistQuestion,PLAN_QUOTAS,quotaStatus,auditBriefAgainstConcept,buildBrief,scoreMatch,markdown};
if(typeof module!=='undefined')module.exports=core;else root.BriefCore=core;
})(typeof window!=='undefined'?window:globalThis);
