// Update the existing worker in place; avoid caching Firebase responses or stale JS.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async()=>{
 for (const k of await caches.keys()) if(k.startsWith("alkiswah-shell-")) await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener("notificationclick", e=>{
 e.notification.close();
 const url=new URL("./",self.registration.scope).href;
 e.waitUntil((async()=>{const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});
 for(const c of clients) if(c.url.startsWith(url)){await c.focus();return;}
 await self.clients.openWindow(url);
 })());
});
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js","https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js");
firebase.initializeApp({
 apiKey:"AIzaSyDV6TpDPGNNpq_sV52_qChKp3VmNm58v8s",
 authDomain:"al-kiswah-d97f6.firebaseapp.com",
 projectId:"al-kiswah-d97f6",
 storageBucket:"al-kiswah-d97f6.firebasestorage.app",
 messagingSenderId:"888035879897",
 appId:"1:888035879897:web:bcce6232dbd73644ee87c8"
});
firebase.messaging().onBackgroundMessage(payload=>{
 const d=payload.data||{};
 return self.registration.showNotification(d.title||"Al-Kiswah ★",{body:d.body||"Your shared space was updated.",icon:"./assets/icon.svg",tag:d.eventId||"alkiswah"});
});
