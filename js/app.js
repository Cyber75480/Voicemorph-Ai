const STORAGE_KEY = "voicemorph-profiles-v1";
let profiles = loadProfiles();
let activeProfileId = null;
let pendingSampleFiles = [];
let sourceObjectUrl = null;

const $ = (id) => document.getElementById(id);
const pages = ["dashboard","library","converter","live","history","settings"];

function loadProfiles(){
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); }
  catch { return []; }
}
function saveProfiles(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  updateCounts();
}
function uid(){ return "vm_" + Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
function escapeHTML(value){
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function toast(message){
  const el=$("toast"); el.textContent=message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2600);
}
function navigate(page){
  if(!pages.includes(page)) return;
  pages.forEach(p=>$("page-"+p).classList.toggle("active",p===page));
  document.querySelectorAll(".nav-item[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
  $("breadcrumbPage").textContent=page==="live"?"Live converter":page.charAt(0).toUpperCase()+page.slice(1);
  $("sidebar").classList.remove("open");
  if(page==="library") renderLibrary();
  if(page==="converter") renderTargets();
  window.scrollTo({top:0,behavior:"smooth"});
}
document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.go)));
$("mobileMenu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
document.querySelector(".notice-close").addEventListener("click",e=>e.currentTarget.closest(".notice").remove());

function updateCounts(){
  const sampleCount=profiles.reduce((n,p)=>n+(p.samples?.length||0),0);
  $("voiceCount").textContent=profiles.length;
  $("dashVoiceCount").textContent=profiles.length;
  $("dashSampleCount").textContent=sampleCount;
}
function renderLibrary(){
  const query=$("voiceSearch").value.trim().toLowerCase();
  const visible=profiles.filter(p=>p.name.toLowerCase().includes(query));
  $("librarySummary").textContent=`${profiles.length} profile${profiles.length===1?"":"s"}`;
  $("voiceGrid").innerHTML=visible.map(p=>`
    <article class="voice-card">
      <div class="voice-card-top"><div class="voice-avatar">◉</div><div style="min-width:0;flex:1"><h3>${escapeHTML(p.name)}</h3><small>Created ${new Date(p.createdAt).toLocaleDateString()}</small></div></div>
      <div class="sample-count"><span>Reference recordings</span><strong>${p.samples.length}</strong></div>
      <div class="voice-card-actions"><button class="small-button primary-small" data-add="${p.id}">＋ Add samples</button><button class="small-button" data-detail="${p.id}">View profile</button></div>
    </article>`).join("");
  $("libraryEmpty").classList.toggle("hidden",profiles.length>0);
  $("voiceGrid").classList.toggle("hidden",visible.length===0);
  if(profiles.length>0 && visible.length===0){
    $("voiceGrid").innerHTML=`<div class="empty-state"><h3>No matching profiles</h3><p>Try a different search.</p></div>`;
    $("voiceGrid").classList.remove("hidden");
  }
  $("voiceGrid").querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>openSampleModal(b.dataset.add)));
  $("voiceGrid").querySelectorAll("[data-detail]").forEach(b=>b.addEventListener("click",()=>openDetail(b.dataset.detail)));
}
$("voiceSearch").addEventListener("input",renderLibrary);

function openProfileModal(){ $("profileName").value=""; $("consentCheck").checked=false; $("profileModal").showModal(); }
$("newProfileBtn").addEventListener("click",openProfileModal);
$("emptyCreateBtn").addEventListener("click",openProfileModal);
$("profileForm").addEventListener("submit",e=>{
  if(e.submitter?.value==="cancel") return;
  e.preventDefault();
  const name=$("profileName").value.trim();
  if(!name || !$("consentCheck").checked){toast("Enter a name and confirm permission.");return;}
  const p={id:uid(),name,createdAt:new Date().toISOString(),consentStatus:"user-confirmed",samples:[]};
  profiles.unshift(p);saveProfiles();$("profileModal").close();renderLibrary();renderTargets();toast("Voice profile created.");
  openSampleModal(p.id);
});
function openSampleModal(id){
  activeProfileId=id;pendingSampleFiles=[];$("sampleFiles").value="";$("pendingFiles").textContent="No files selected";$("saveSamplesBtn").disabled=true;
  const p=profiles.find(x=>x.id===id);$("sampleModalTitle").textContent=`Add samples — ${p?.name||"Voice profile"}`;$("sampleModal").showModal();
}
$("sampleFiles").addEventListener("change",e=>{
  pendingSampleFiles=[...e.target.files].filter(f=>f.type.startsWith("audio/"));
  $("pendingFiles").textContent=pendingSampleFiles.length?pendingSampleFiles.map(f=>`${f.name} · ${formatBytes(f.size)}`).join("\n"):"No supported audio files selected";
  $("pendingFiles").style.whiteSpace="pre-line";$("saveSamplesBtn").disabled=pendingSampleFiles.length===0;
});
function formatBytes(n){return n<1024*1024?`${(n/1024).toFixed(0)} KB`:`${(n/1024/1024).toFixed(1)} MB`;}
$("sampleForm").addEventListener("submit",e=>{
  if(e.submitter?.value==="cancel") return;
  e.preventDefault();
  const p=profiles.find(x=>x.id===activeProfileId);if(!p)return;
  pendingSampleFiles.forEach(file=>p.samples.push({id:uid(),name:file.name,size:file.size,type:file.type,addedAt:new Date().toISOString()}));
  saveProfiles();$("sampleModal").close();renderLibrary();renderTargets();toast(`${pendingSampleFiles.length} sample(s) added to profile.`);
});
function openDetail(id){
  const p=profiles.find(x=>x.id===id);if(!p)return;
  $("detailTitle").textContent=p.name;
  $("detailContent").innerHTML=`<p class="modal-description">${p.samples.length} reference recording(s) · Created ${new Date(p.createdAt).toLocaleString()}</p>`+
    (p.samples.length?p.samples.map(s=>`<div class="detail-sample"><strong>♫ ${escapeHTML(s.name)}<br><small style="color:#8290ab;font-weight:400">${formatBytes(s.size)}</small></strong><button class="small-button" data-remove-sample="${s.id}">Remove</button></div>`).join(""):`<p class="modal-description">No recordings added yet.</p>`)+
    `<div class="modal-actions"><button class="danger-button" id="deleteProfileBtn">Delete profile</button><button class="primary-button" id="detailAddBtn">＋ Add samples</button></div>`;
  $("detailModal").showModal();
  $("detailContent").querySelectorAll("[data-remove-sample]").forEach(b=>b.addEventListener("click",()=>{
    p.samples=p.samples.filter(s=>s.id!==b.dataset.removeSample);saveProfiles();openDetail(id);renderLibrary();renderTargets();toast("Sample metadata removed.");
  }));
  $("deleteProfileBtn").addEventListener("click",()=>{
    if(!confirm(`Delete the profile "${p.name}" from this browser?`))return;
    profiles=profiles.filter(x=>x.id!==id);saveProfiles();$("detailModal").close();renderLibrary();renderTargets();toast("Profile deleted.");
  });
  $("detailAddBtn").addEventListener("click",()=>{$("detailModal").close();openSampleModal(id);});
}
$("closeDetail").addEventListener("click",()=>$("detailModal").close());

function renderTargets(){
  const holder=$("targetSelect");
  if(!profiles.length){holder.innerHTML=`<div class="target-empty">No saved voice profiles yet. <button class="inline-link" data-go="library">Create one in your library</button>.</div>`;holder.querySelector("[data-go]").addEventListener("click",()=>navigate("library"));return;}
  holder.innerHTML=profiles.map((p,i)=>`<label class="target-option ${i===0?"selected":""}"><input type="radio" name="targetVoice" value="${p.id}" ${i===0?"checked":""}><span style="flex:1"><strong>${escapeHTML(p.name)}</strong><small>${p.samples.length} reference recording(s)</small></span></label>`).join("");
  holder.querySelectorAll("input").forEach(input=>input.addEventListener("change",()=>{
    holder.querySelectorAll(".target-option").forEach(el=>el.classList.remove("selected"));input.closest(".target-option").classList.add("selected");
    $("selectedNote").textContent=`Selected target: ${profiles.find(p=>p.id===input.value)?.name||""}`;
  }));
  $("selectedNote").textContent=`Selected target: ${profiles[0].name}`;
}
$("sourceAudio").addEventListener("change",e=>{
  const file=e.target.files[0];if(!file)return;
  if(!file.type.startsWith("audio/")){toast("Please choose an audio file.");return;}
  if(sourceObjectUrl)URL.revokeObjectURL(sourceObjectUrl);
  sourceObjectUrl=URL.createObjectURL(file);
  $("sourcePreview").classList.remove("hidden");
  $("sourcePreview").innerHTML=`<strong>♫ ${escapeHTML(file.name)} · ${formatBytes(file.size)}</strong><audio controls src="${sourceObjectUrl}"></audio>`;
  updateConvertButton();
});
function updateConvertButton(){
  const hasSource=$("sourceAudio").files.length>0;
  const hasTarget=!!document.querySelector('input[name="targetVoice"]:checked');
  $("convertBtn").disabled=!(hasSource&&hasTarget);
}
$("targetSelect").addEventListener("change",updateConvertButton);
$("convertBtn").addEventListener("click",()=>toast("AI conversion is not connected in this prototype yet."));
$("clearDataBtn").addEventListener("click",()=>{
  if(!confirm("Clear all local VoiceMorph profile names and sample metadata from this browser?"))return;
  profiles=[];saveProfiles();renderLibrary();renderTargets();toast("Local prototype data cleared.");
});
updateCounts();renderLibrary();renderTargets();updateConvertButton();
