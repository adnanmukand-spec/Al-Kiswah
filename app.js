import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, collection, addDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp, arrayUnion } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { getMessaging, getToken, deleteToken, onMessage, isSupported } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js";
import { VAPID_KEY, RELAY_URL } from "./notification-config.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js";

// 1) Replace these values with your Firebase Web App configuration.
const firebaseConfig = {
  apiKey: "AIzaSyDV6TpDPGNNpq_sV52_qChKp3VmNm58v8s",
  authDomain: "al-kiswah-d97f6.firebaseapp.com",
  projectId: "al-kiswah-d97f6",
  storageBucket: "al-kiswah-d97f6.firebasestorage.app",
  messagingSenderId: "888035879897",
  appId: "1:888035879897:web:bcce6232dbd73644ee87c8"
};

const configured = !Object.values(firebaseConfig).some(v => v.startsWith("PASTE_"));
const $ = id => document.getElementById(id);
const show = (id, yes=true) => $(id).classList.toggle("hidden", !yes);
let messaging, messagingUnsub, swRegistration;
let auth, db, storage, currentUser, spaceId, spaceData, tasks=[], shopping=[], files=[], unsubs=[];
let filter = "all";
const say = (id, msg) => { if ($(id)) $(id).textContent = msg || ""; };
const clean = s => String(s||"").replace(/[<>]/g,"").trim();

const workerReady = "serviceWorker" in navigator
 ? navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).then(async reg=>{await reg.update().catch(()=>{});return navigator.serviceWorker.ready;}).catch(()=>null)
 : Promise.resolve(null);
const relayConfigured = !VAPID_KEY.includes("PASTE") && !RELAY_URL.includes("PASTE") && RELAY_URL.startsWith("https://");
const pushFlag = uid => "alkiswah-push-"+uid;
const pushTokenKey = uid => "alkiswah-push-token-"+uid;
async function relay(path,body,user=currentUser){
 if(!relayConfigured||!user) throw Error("Notification setup is not complete.");
 const r=await fetch(RELAY_URL.replace(/\/$/,"")+path,{method:"POST",headers:{"Authorization":"Bearer "+await user.getIdToken(),"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 const result=await r.json();
 if(!r.ok||!result.ok) throw Error(result.error||"Notification service unavailable.");
}
async function initMessaging(){
 if(messaging) return messaging;
 if(!await isSupported()) throw Error("Push not supported in this browser. Use Android Chrome.");
 swRegistration=await workerReady;
 if(!swRegistration) throw Error("Service worker unavailable; reopen app.");
 messaging=getMessaging();
 messagingUnsub=onMessage(messaging,payload=>{
  const d=payload.data||{};
  if(currentUser && localStorage.getItem(pushFlag(currentUser.uid))==="yes")
   swRegistration.showNotification(d.title||"Al-Kiswah ★",{body:d.body||"Shared space updated.",icon:"./assets/icon.svg",tag:d.eventId||"alkiswah"}).catch(()=>say("pushStatus",d.body||"Shared space updated."));
 });
 return messaging;
}
async function enablePush(prompt){
 const user=currentUser;if(!user)return;
 if(!relayConfigured)throw Error("Notification setup is not complete.");
 if(!("Notification" in window))throw Error("Notifications unsupported.");
 const permission=prompt ? await Notification.requestPermission() : Notification.permission;
 if(permission!=="granted")throw Error("Allow notifications in Android Chrome site settings.");
 const m=await initMessaging();
 const token=await getToken(m,{vapidKey:VAPID_KEY,serviceWorkerRegistration:swRegistration});
 if(!token)throw Error("No push token was issued.");
 if(currentUser?.uid!==user.uid)throw Error("Account changed; try again.");
 await relay("/register",{token},user);
 localStorage.setItem(pushFlag(user.uid),"yes");
 localStorage.setItem(pushTokenKey(user.uid),token);
 say("pushStatus","Notifications enabled on this phone.");
}
async function disablePush(){
 const user=currentUser;if(!user)return;
 const token=localStorage.getItem(pushTokenKey(user.uid));
 if(token){
  await relay("/unregister",{token},user);
  await deleteToken(await initMessaging());
 }
 localStorage.removeItem(pushFlag(user.uid));localStorage.removeItem(pushTokenKey(user.uid));
 say("pushStatus","Notifications disabled on this phone.");
}
async function notifyActivity(action){
 if(!relayConfigured){say("pushStatus","Notifications awaiting setup.");return;}
 try{await relay("/notify",{action,id:crypto.randomUUID()});say("pushStatus","Notification accepted for partner.");}
 catch(e){say("pushStatus","Change saved. Notification not confirmed: "+friendly(e));}
}
$("enablePushBtn").onclick=async()=>{try{await enablePush(true)}catch(e){say("pushStatus",friendly(e))}};
$("disablePushBtn").onclick=async()=>{try{await disablePush()}catch(e){say("pushStatus","Could not disable yet: "+friendly(e))}};
$("testPushBtn").onclick=()=>notifyActivity("test");

if (configured) {
  const app = initializeApp(firebaseConfig); auth=getAuth(app); db=getFirestore(app); storage=getStorage(app);
  onAuthStateChanged(auth, async user => {
    currentUser=user;
    if (!user) { stopListeners(); tasks=[]; shopping=[]; files=[]; spaceId=null; spaceData=null; show("welcome"); show("setup",false); show("app",false); show("signOutBtn",false); return; }
    show("welcome",false); show("signOutBtn",true);
    try {
      const profile=await getDoc(doc(db,"profiles",user.uid));
      if (profile.exists() && profile.data().spaceId) { spaceId=profile.data().spaceId; await loadSpace(); }
      else { show("setup"); show("app",false); }
    } catch(e) { say("globalMsg",friendly(e)); }
  });
} else {
  $("googleBtn").disabled=true;
  $("googleBtn").textContent="Firebase setup required";
  say("globalMsg","The app design is ready. Add your Firebase web configuration in app.js to enable sign-in and shared cloud features.");
}
function friendly(e){ return e?.message || "Something went wrong. Please try again."; }
function stopListeners(){unsubs.forEach(u=>u());unsubs=[];}
$("googleBtn").onclick=async()=>{try{await signInWithPopup(auth,new GoogleAuthProvider())}catch(e){say("globalMsg",friendly(e))}};
$("signOutBtn").onclick=async()=>{
 try{if(currentUser&&localStorage.getItem(pushTokenKey(currentUser.uid)))await disablePush();await signOut(auth);}
 catch(e){say("pushStatus","Notification removal failed. Try again online before signing out: "+friendly(e));}
};
$("createSpaceBtn").onclick=async()=>{
  const partner=clean($("partnerEmail").value).toLowerCase(), name=clean($("spaceName").value)||"Our Home";
  if(!partner || !partner.includes("@")) return say("setupMsg","Enter your wife's Google email address.");
  if(partner===currentUser.email.toLowerCase()) return say("setupMsg","Please enter a different Google account.");
  try{
    const sid=crypto.randomUUID();
    await setDoc(doc(db,"spaces",sid),{name,ownerUid:currentUser.uid,memberEmails:[currentUser.email.toLowerCase(),partner],memberUids:[currentUser.uid],createdAt:serverTimestamp()});
    await setDoc(doc(db,"profiles",currentUser.uid),{spaceId:sid,email:currentUser.email});
    spaceId=sid;
    say("setupMsg","Shared space created. Your invitation code is: "+sid+". Send this code and the exact invited Google email to your wife.");
    await loadSpace();
  }catch(e){say("setupMsg",friendly(e))}
};
$("joinSpaceBtn").onclick=async()=>{
  const code=clean($("joinCode").value);
  if(!code) return say("setupMsg","Enter the invitation code you received.");
  try{
    const sref=doc(db,"spaces",code), snap=await getDoc(sref);
    if(!snap.exists()) return say("setupMsg","That invitation code was not found.");
    const data=snap.data();
    if(!data.memberEmails.includes(currentUser.email.toLowerCase())) return say("setupMsg","This Google account is not on the invitation. Ask the workspace creator to invite this exact email.");
    await updateDoc(sref,{memberUids:arrayUnion(currentUser.uid)});
    await setDoc(doc(db,"profiles",currentUser.uid),{spaceId:code,email:currentUser.email});
    spaceId=code; await loadSpace();
  }catch(e){say("setupMsg",friendly(e))}
};
async function loadSpace(){
  const s=await getDoc(doc(db,"spaces",spaceId));
  if(!s.exists()) throw new Error("Shared space not found.");
  spaceData=s.data();
  if(!spaceData.memberEmails.includes(currentUser.email.toLowerCase())) throw new Error("This Google account has not been invited to this shared space.");
  show("setup",false);show("app");$("spaceTitle").textContent=spaceData.name||"Our Home";$("userLabel").textContent=currentUser.displayName||currentUser.email;
  $("todayLabel").textContent=new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long"}).format(new Date()).toUpperCase();
  say("pushStatus",relayConfigured?"Tap Enable notifications on this phone.":"Notifications awaiting setup.");
  if(relayConfigured && localStorage.getItem(pushFlag(currentUser.uid))==="yes")
    enablePush(false).catch(e=>say("pushStatus","Refresh failed: "+friendly(e)));
  stopListeners();
  unsubs.push(onSnapshot(query(collection(db,"spaces",spaceId,"tasks"),orderBy("createdAt","desc")),snap=>{tasks=snap.docs.map(d=>({id:d.id,...d.data()}));renderTasks();renderReport()},e=>say("globalMsg",friendly(e))));
  unsubs.push(onSnapshot(query(collection(db,"spaces",spaceId,"shopping"),orderBy("createdAt","desc")),snap=>{shopping=snap.docs.map(d=>({id:d.id,...d.data()}));renderShopping()},e=>say("globalMsg",friendly(e))));
  unsubs.push(onSnapshot(query(collection(db,"spaces",spaceId,"files"),orderBy("createdAt","desc")),snap=>{files=snap.docs.map(d=>({id:d.id,...d.data()}));renderFiles()},e=>say("globalMsg",friendly(e))));
}
$("addTaskToggle").onclick=()=>show("taskForm",$("taskForm").classList.contains("hidden"));
$("saveTaskBtn").onclick=async()=>{
 const title=clean($("taskTitle").value);if(!title)return say("taskMsg","Please enter a task title.");
 try{
  const due=$("taskDue").value;
  const assigned=$("taskAssignee").value;
  await addDoc(collection(db,"spaces",spaceId,"tasks"),{title,notes:clean($("taskNotes").value),assignee:$("taskAssignee").value==="both"?"both":$("taskAssignee").value==="me"?currentUser.email:spaceData.memberEmails.find(x=>x!==currentUser.email.toLowerCase()),priority:$("taskPriority").value,dueDate:due||"",repeat:$("taskRepeat").value,done:false,createdBy:currentUser.email,createdAt:serverTimestamp(),completedAt:null});
  ["taskTitle","taskNotes","taskDue"].forEach(id=>$(id).value="");$("taskRepeat").value="none";show("taskForm",false);say("taskMsg","");
  await notifyActivity(assigned==="partner"?"task_assigned":"task_added");
 }catch(e){say("taskMsg",friendly(e))}
};
async function toggleTask(t){try{await updateDoc(doc(db,"spaces",spaceId,"tasks",t.id),{done:!t.done,completedAt:!t.done?serverTimestamp():null,completedBy:!t.done?currentUser.email:""});await notifyActivity(t.done?"task_reopened":"task_completed")}catch(e){say("globalMsg",friendly(e))}}
function renderTasks(){
 const visible=tasks.filter(t=>filter==="all"||(filter==="open"&&!t.done)||(filter==="done"&&t.done));
 $("taskList").innerHTML=visible.length?visible.map(t=>`<div class="task ${t.done?"done":""}"><input type="checkbox" data-check="${t.id}" ${t.done?"checked":""}><div class="task-main"><div class="task-title">${esc(t.title)}</div><div class="meta">${esc(labelAssignee(t))}${t.dueDate?" · Due "+esc(t.dueDate):""}${t.repeat&&t.repeat!=="none"?" · "+esc(t.repeat)+" repeat":""}</div>${t.notes?`<div class="meta">${esc(t.notes)}</div>`:""}</div><span class="pill">${esc(t.priority||"Normal")}</span><button class="text-btn" style="color:#8c554a;border-color:#e4d8d0" data-del="${t.id}">×</button></div>`).join(""):'<div class="empty">Nothing here yet. Add your first task above.</div>';
 $("doneCount").textContent=tasks.filter(t=>t.done).length;$("pendingCount").textContent=tasks.filter(t=>!t.done).length;$("totalCount").textContent=tasks.length;
 $("taskList").querySelectorAll("[data-check]").forEach(el=>el.onchange=()=>toggleTask(tasks.find(t=>t.id===el.dataset.check)));
 $("taskList").querySelectorAll("[data-del]").forEach(el=>el.onclick=async()=>{if(confirm("Delete this task for both of you?")){try{await deleteDoc(doc(db,"spaces",spaceId,"tasks",el.dataset.del));await notifyActivity("task_deleted")}catch(e){say("globalMsg",friendly(e))}}});
}
function labelAssignee(t){
 let a=t.assignee;
 if(a==="both"||!a)return "Both";
 if(a==="me")a=t.createdBy;
 if(a==="partner")a=spaceData.memberEmails.find(x=>x!==String(t.createdBy||"").toLowerCase());
 return String(a||"").toLowerCase()===currentUser.email.toLowerCase()?"Me":"Partner";
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
document.querySelectorAll(".filter").forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));renderTasks()});
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));["tasks","shopping","reports","files"].forEach(k=>show(k+"Pane",k===b.dataset.tab))});
$("addShoppingBtn").onclick=async()=>{const name=clean($("shoppingInput").value);if(!name)return;try{await addDoc(collection(db,"spaces",spaceId,"shopping"),{name,done:false,createdBy:currentUser.email,createdAt:serverTimestamp()}); $("shoppingInput").value="";await notifyActivity("shopping_added")}catch(e){say("globalMsg",friendly(e))}};
function renderShopping(){$("shoppingList").innerHTML=shopping.length?shopping.map(i=>`<div class="shopping-item"><input type="checkbox" data-shop="${i.id}" ${i.done?"checked":""}><div class="task-main ${i.done?"task done":""}">${esc(i.name)}<div class="meta">${esc(i.createdBy||"")}</div></div><button class="text-btn" style="color:#8c554a" data-shopdel="${i.id}">×</button></div>`).join(""):'<div class="empty">Your shared shopping list is empty.</div>';$("shoppingList").querySelectorAll("[data-shop]").forEach(el=>el.onchange=async()=>{const checked=el.checked;try{await updateDoc(doc(db,"spaces",spaceId,"shopping",el.dataset.shop),{done:checked});await notifyActivity(checked?"shopping_checked":"shopping_unchecked")}catch(e){say("globalMsg",friendly(e))}});$("shoppingList").querySelectorAll("[data-shopdel]").forEach(el=>el.onclick=async()=>{try{await deleteDoc(doc(db,"spaces",spaceId,"shopping",el.dataset.shopdel));await notifyActivity("shopping_deleted")}catch(e){say("globalMsg",friendly(e))}})}
function renderReport(){const now=new Date(),month=now.getMonth(),year=now.getFullYear();const m=tasks.filter(t=>{const d=t.createdAt?.toDate?.();return d&&d.getMonth()===month&&d.getFullYear()===year});const done=m.filter(t=>t.done).length,pct=m.length?Math.round(done/m.length*100):0;$("monthlyPercent").textContent=pct+"%";$("monthlySummary").textContent=`${done} of ${m.length} tasks created this month completed.`;$("monthlyBar").style.width=pct+"%";$("activityList").textContent=tasks.filter(t=>t.done).slice(0,8).map(t=>`${t.title} — completed by ${t.completedBy||"a partner"}`).join(" · ")||"No completed tasks yet."}
$("uploadBtn").onclick=async()=>{const f=$("fileInput").files[0];if(!f)return say("fileMsg","Choose a photo or document first.");if(f.size>10*1024*1024)return say("fileMsg","Please choose a file smaller than 10 MB.");try{say("fileMsg","Uploading…");const path=`spaces/${spaceId}/${Date.now()}-${f.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;const r=ref(storage,path);await uploadBytes(r,f);const url=await getDownloadURL(r);await addDoc(collection(db,"spaces",spaceId,"files"),{name:f.name,url,path,uploadedBy:currentUser.email,createdAt:serverTimestamp()});say("fileMsg","Uploaded successfully."); $("fileInput").value="";await notifyActivity("file_added")}catch(e){say("fileMsg",friendly(e))}};
function renderFiles(){$("fileList").innerHTML=files.length?files.map(f=>`<div class="file-item"><div class="task-main"><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a><div class="meta">Added by ${esc(f.uploadedBy||"")}</div></div></div>`).join(""):'<div class="empty">No shared files yet.</div>'}
