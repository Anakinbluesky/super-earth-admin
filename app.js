// Supabase project settings: replace these two values after creating a free Supabase project.
const SUPABASE_URL = "https://okgjnnzsgnxajlrzfmlm.supabase.co/rest/v1/";
const SUPABASE_ANON_KEY = "sb_publishable_UXIkcg6XmktgFIX3hlmOLA_1C8A-qqO";
const configured = !SUPABASE_URL.startsWith("YOUR_") && !SUPABASE_ANON_KEY.startsWith("YOUR_");
const db = configured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const $ = (id) => document.getElementById(id);
let currentUser = null, currentRole = "soldier", personnelCache = [], unitsCache = [], announcementsCache = [];
const roleNames = {admin:"최고관리자", personnel:"인사관리자", soldier:"일반 장병"};

function showMessage(id, msg){ $(id).textContent = msg; }
function esc(value=""){ return String(value).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

async function boot(){
  if(!configured){ showMessage("loginMessage","아직 Supabase 연결 설정이 필요합니다. README의 설정 안내를 먼저 진행하세요."); return; }
  const {data:{session}} = await db.auth.getSession();
  if(session) await enterApp(session.user);
}
$("loginForm").addEventListener("submit", async e=>{
  e.preventDefault();
  if(!configured){ showMessage("loginMessage","Supabase 설정 전입니다. README를 확인하세요."); return; }
  showMessage("loginMessage","로그인 중...");
  const {data,error}=await db.auth.signInWithPassword({email:$("email").value,password:$("password").value});
  if(error){showMessage("loginMessage","로그인 실패: "+error.message);return;}
  await enterApp(data.user);
});
$("logoutBtn").addEventListener("click", async()=>{await db.auth.signOut();location.reload();});

async function enterApp(user){
  currentUser=user;
  const {data:profile,error}=await db.from("user_roles").select("role").eq("user_id",user.id).maybeSingle();
  if(error || !profile){ await db.auth.signOut(); showMessage("loginMessage","계정 권한이 등록되지 않았습니다. 관리자에게 문의하세요."); return; }
  currentRole=profile.role;
  $("loginView").classList.add("hidden");$("appView").classList.remove("hidden");
  $("userEmail").textContent=user.email;$("userRole").textContent=roleNames[currentRole]||"사용자";
  document.body.classList.toggle("is-admin",currentRole==="admin"||currentRole==="personnel");
  await loadAll();
}
async function loadAll(){
  const [p,u,a]=await Promise.all([
    db.from("personnel").select("id,name,rank_name,unit_name,position_name,status,updated_at").order("name"),
    db.from("units").select("id,name,parent_name,description").order("name"),
    db.from("announcements").select("id,title,content,created_at").order("created_at",{ascending:false})
  ]);
  if(p.error||u.error||a.error){alert("데이터를 불러오지 못했습니다. 데이터베이스 설정과 권한 정책을 확인하세요.");console.error(p.error,u.error,a.error);return;}
  personnelCache=p.data||[];unitsCache=u.data||[];announcementsCache=a.data||[];
  renderAll();
}
function renderAll(){
  $("statPersonnel").textContent=personnelCache.length.toLocaleString();
  $("statUnits").textContent=unitsCache.length.toLocaleString();
  $("statAnnouncements").textContent=announcementsCache.length.toLocaleString();
  $("recentPersonnel").innerHTML=personnelTable(personnelCache.slice(0,6),false);
  $("personnelTable").innerHTML=personnelTable(filterPersonnel(),true);
  $("personnelCount").textContent=`총 ${filterPersonnel().length}명`;
  $("unitsGrid").innerHTML=unitsCache.length?unitsCache.map(u=>`<div class="unit-card"><b>${esc(u.name)}</b><span>${esc(u.parent_name||"상급 부대 미지정")}</span><span>${esc(u.description||"")}</span></div>`).join(""):`<p class="muted">등록된 부대가 없습니다.</p>`;
  const notices=announcementsCache.slice(0,5);
  $("recentAnnouncements").innerHTML=noticeMarkup(notices);
  $("announcementList").innerHTML=noticeMarkup(announcementsCache);
}
function personnelTable(rows,withActions){
  if(!rows.length)return `<p class="muted">등록된 인원 정보가 없습니다.</p>`;
  return `<table><thead><tr><th>성명</th><th>계급</th><th>소속</th><th>보직</th><th>상태</th>${withActions&&currentRole!=="soldier"?"<th>관리</th>":""}</tr></thead><tbody>${rows.map(x=>`<tr><td><b>${esc(x.name)}</b></td><td><span class="rank-tag">${esc(x.rank_name||"-")}</span></td><td>${esc(x.unit_name||"-")}</td><td>${esc(x.position_name||"-")}</td><td>${esc(x.status||"복무")}</td>${withActions&&currentRole!=="soldier"?`<td><button class="text-button" onclick="editPersonnel('${x.id}')">수정</button> <button class="text-button" onclick="deletePersonnel('${x.id}')">삭제</button></td>`:""}</tr>`).join("")}</tbody></table>`;
}
function noticeMarkup(rows){return rows.length?rows.map(n=>`<article class="notice-item"><b>${esc(n.title)}</b><p>${esc(n.content||"")}</p><p>${n.created_at?new Date(n.created_at).toLocaleDateString("ko-KR"):""}</p></article>`).join(""):`<p class="muted">등록된 공지사항이 없습니다.</p>`;}
function filterPersonnel(){const q=$("personnelSearch").value.trim().toLowerCase();return personnelCache.filter(x=>[x.name,x.rank_name,x.unit_name,x.position_name].some(v=>(v||"").toLowerCase().includes(q)));}
$("personnelSearch").addEventListener("input",()=>{$("personnelTable").innerHTML=personnelTable(filterPersonnel(),true);$("personnelCount").textContent=`총 ${filterPersonnel().length}명`;});
function navigate(page){document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));$(page+"Page").classList.remove("hidden");document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));$("pageTitle").textContent=({dashboard:"통합 대시보드",personnel:"인원·인사 조회",units:"부대 편제",announcements:"공지사항"})[page];}
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.goto)));

const dialog=$("recordDialog");
function openDialog(title,fields,onSave){$("dialogTitle").textContent=title;$("dialogFields").innerHTML=fields.map(f=>`<div class="dialog-field"><label>${f.label}<input name="${f.name}" value="${esc(f.value||"")}" ${f.required?"required":""} placeholder="${f.placeholder||""}"></label></div>`).join("");showMessage("dialogMessage","");dialog.showModal();$("recordForm").onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget).entries());await onSave(data);};}
function closeDialog(){dialog.close();}
$("closeDialog").onclick=closeDialog;$("cancelDialog").onclick=closeDialog;
$("addPersonnelBtn").onclick=()=>openDialog("인원 등록",[
  {name:"name",label:"성명",required:true},{name:"rank_name",label:"계급"},{name:"unit_name",label:"소속 부대"},{name:"position_name",label:"보직"},{name:"status",label:"복무 상태",value:"복무"}
],async d=>{const {error}=await db.from("personnel").insert(d);if(error){showMessage("dialogMessage",error.message);return;}closeDialog();await loadAll();});
window.editPersonnel=(id)=>{const x=personnelCache.find(v=>v.id===id);if(!x)return;openDialog("인사정보 수정",[{name:"name",label:"성명",value:x.name,required:true},{name:"rank_name",label:"계급",value:x.rank_name},{name:"unit_name",label:"소속 부대",value:x.unit_name},{name:"position_name",label:"보직",value:x.position_name},{name:"status",label:"복무 상태",value:x.status}],async d=>{const {error}=await db.from("personnel").update(d).eq("id",id);if(error){showMessage("dialogMessage",error.message);return;}closeDialog();await loadAll();});};
window.deletePersonnel=async id=>{if(!confirm("이 인사기록을 삭제할까요?"))return;const {error}=await db.from("personnel").delete().eq("id",id);if(error)alert(error.message);else await loadAll();};
$("addUnitBtn").onclick=()=>openDialog("부대 등록",[{name:"name",label:"부대명",required:true},{name:"parent_name",label:"상급 부대"},{name:"description",label:"설명"}],async d=>{const {error}=await db.from("units").insert(d);if(error){showMessage("dialogMessage",error.message);return;}closeDialog();await loadAll();});
$("addAnnouncementBtn").onclick=()=>openDialog("공지 작성",[{name:"title",label:"제목",required:true},{name:"content",label:"내용",required:true}],async d=>{const {error}=await db.from("announcements").insert({...d,author_id:currentUser.id});if(error){showMessage("dialogMessage",error.message);return;}closeDialog();await loadAll();});
boot();
