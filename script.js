const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const storeKey = "PurposeOSAdvancedState";

let state = JSON.parse(localStorage.getItem(storeKey)) || {
  xp: 0, level: 1, streak: 0, completed: {}, savedVideos: [], journal: "", future: "", sound: false, heat: []
};

const ranks = ["Lost","Builder","Focused","Disciplined","Relentless","Purpose Driven","Elite"];
let currentTaskId = null;
let notifiedTaskId = null;

let soundOn = localStorage.getItem("purposeSoundOn") === "true";
let audioUnlocked = false;

function updateSoundButton(){
  const btn = document.querySelector("#soundBtn");
  if(btn) btn.textContent = `Sound: ${soundOn ? "On" : "Off"}`;
}

function unlockAudio(){
  const a = document.querySelector("#alarmSound");
  if(!a) return;
  a.volume = 0.9;
  a.muted = false;
  a.play().then(() => {
    a.pause();
    a.currentTime = 0;
    audioUnlocked = true;
    localStorage.setItem("purposeAudioUnlocked", "true");
  }).catch(() => {
    audioUnlocked = false;
  });
}


function save(){ localStorage.setItem(storeKey, JSON.stringify(state)); }
function exists(s){ return document.querySelector(s); }

function toast(msg){
  const t = $("#toast");
  if(!t) return;
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(()=>t.classList.remove("show"), 3500);
}

function minutes(t){
  const [h,m]=t.split(":").map(Number);
  return h*60+m;
}

function getNowMinutes(){
  const d = new Date();
  return d.getHours()*60 + d.getMinutes();
}

function mondayStart(date = new Date()){
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0,0,0,0);
  return d;
}

function weekKey(date = new Date()){
  return mondayStart(date).toISOString().slice(0,10);
}

function dayNameFromMonday(index){
  return ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"][index];
}

function activeTask(){
  const now = getNowMinutes();
  for(const task of PURPOSE_DATA.schedule){
    let s = minutes(task.start);
    let e = minutes(task.end);
    if(e < s){
      if(now >= s || now < e) return task;
    } else if(now >= s && now < e) return task;
  }
  return PURPOSE_DATA.schedule[0];
}

function nextTask(){
  const now = getNowMinutes();
  let future = PURPOSE_DATA.schedule
    .map(t => ({...t, startMin: minutes(t.start)}))
    .filter(t => t.startMin > now)
    .sort((a,b)=>a.startMin-b.startMin)[0];
  return future || PURPOSE_DATA.schedule[0];
}

function countdownToNext(){
  if(!exists("#nextCountdown")) return;
  const now = new Date();
  const nxt = nextTask();
  let target = new Date();
  const [h,m] = nxt.start.split(":").map(Number);
  target.setHours(h,m,0,0);
  if(target < now) target.setDate(target.getDate()+1);
  const diff = target - now;
  const hh = Math.floor(diff/3600000);
  const mm = Math.floor((diff%3600000)/60000);
  const ss = Math.floor((diff%60000)/1000);
  $("#nextCountdown").textContent = `Next: ${nxt.title} in ${hh}h ${mm}m ${ss}s`;
}

function todayKey(){
  return new Date().toISOString().slice(0,10);
}

function updateClock(){
  if(exists("#clock")){
    const d = new Date();
    $("#clock").textContent = d.toLocaleTimeString("en-ZA", {hour12:false});
  }

  const task = activeTask();

  if(exists("#currentTask") && task.id !== currentTaskId){
    currentTaskId = task.id;
    $("#currentTask").textContent = task.title;
    if(exists("#taskMentor")) $("#taskMentor").textContent = task.mentor;
    toast(`Mission Started: ${task.title}`);
    if("Notification" in window && Notification.permission === "granted" && notifiedTaskId !== task.id){
      new Notification("PurposeOS Mission Started", {body: task.title});
      notifiedTaskId = task.id;
    }
    playAlarm();
    renderSchedule();
  }
  countdownToNext();
}

function playAlarm(){
  if(!soundOn || !exists("#alarmSound")) return;
  const a = $("#alarmSound");
  a.currentTime = 0;
  a.volume = 0.9;
  a.muted = false;
  a.play().catch(() => {
    toast("Tap Sound: On once. Your browser blocked autoplay until interaction.");
  });
}

function renderSchedule(){
  if(!exists("#scheduleList")) return;
  const box = $("#scheduleList");
  box.innerHTML = "";
  const active = activeTask();
  PURPOSE_DATA.schedule.forEach(task=>{
    const done = state.completed[todayKey()]?.includes(task.id);
    const div = document.createElement("div");
    div.className = `task ${task.id===active.id?"active":""} ${done?"done":""}`;
    div.innerHTML = `
      <div class="task-time">${task.start} ${task.end ? "— "+task.end : ""}</div>
      <div><strong>${task.title}</strong><br><small>${task.type} Protocol • ${task.mentor}</small></div>
      <button data-complete="${task.id}">${done ? "Done" : "Complete"}</button>
    `;
    box.appendChild(div);
  });
  $$("[data-complete]").forEach(btn=>btn.onclick=()=>completeTask(btn.dataset.complete));
}

function renderWeekGrid(){
  if(!exists("#weekGrid")) return;
  const box = $("#weekGrid");
  box.innerHTML = "";
  const start = mondayStart();
  const today = new Date();
  const todayIndex = (today.getDay() + 6) % 7;

  for(let i=0;i<7;i++){
    const d = new Date(start);
    d.setDate(start.getDate()+i);
    const key = d.toISOString().slice(0,10);
    const completed = state.completed[key]?.length || 0;
    const pct = Math.round((completed / PURPOSE_DATA.schedule.length) * 100);

    const card = document.createElement("div");
    card.className = `week-day glass ${i===todayIndex ? "active":""}`;
    card.innerHTML = `
      <h3>${dayNameFromMonday(i)}</h3>
      <small>${d.toLocaleDateString("en-ZA", {day:"numeric", month:"short"})}</small>
      <small>${completed}/${PURPOSE_DATA.schedule.length} missions</small>
      <div class="progress"><span style="width:${pct}%"></span></div>
      <small>${pct}% conquered</small>
    `;
    box.appendChild(card);
  }
}

function completeTask(id){
  const key = todayKey();
  if(!state.completed[key]) state.completed[key] = [];
  if(!state.completed[key].includes(id)){
    state.completed[key].push(id);
    addXP(15);
    toast("Mission completed. Evidence added.");
  }
  updateStats();
  renderSchedule();
  renderWeekGrid();
  save();
}

function addXP(amount){
  state.xp += amount;
  while(state.xp >= 100){
    state.xp -= 100;
    state.level++;
    toast("Level increased. The system noticed.");
  }
  save();
  updateStats();
}

function updateStats(){
  const key = todayKey();
  const completedToday = state.completed[key]?.length || 0;
  const pct = Math.round((completedToday / PURPOSE_DATA.schedule.length) * 100);

  if(exists("#dailyBar")) $("#dailyBar").style.width = pct + "%";
  if(exists("#dailyPercent")) $("#dailyPercent").textContent = pct;
  if(exists("#xp")) $("#xp").textContent = state.xp;
  if(exists("#level")) $("#level").textContent = state.level;
  if(exists("#rank")) $("#rank").textContent = ranks[Math.min(ranks.length-1, Math.floor(state.level/2))];
  if(exists("#streak")) $("#streak").textContent = state.streak;
  if(exists("#builderStatus")) $("#builderStatus").textContent = `Builder Status: ${pct}% conquered today. ${pct < 40 ? "Do not disappear." : pct < 80 ? "Momentum detected." : "Elite rhythm forming."}`;
}

function renderBooks(list=PURPOSE_DATA.books){
  if(!exists("#bookGrid")) return;
  $("#bookGrid").innerHTML = list.map((b,i)=>`
    <article class="book">
      <div class="book-cover">${b[0]}</div>
      <h3>${b[0]}</h3>
      <small>${b[1]} • ${b[3]}</small>
      <p>${b[2]}</p>
      <a href="${b[4]}" target="_blank">Open Legal Read/Search</a>
    </article>
  `).join("");
}

function renderVideos(list=PURPOSE_DATA.videos){
  if(!exists("#videoGrid")) return;
  $("#videoGrid").innerHTML = list.map(v=>`
    <article class="video">
      <img src="${v.thumbnail}" alt="">
      <small>${v.category} • ${v.duration}</small>
      <h3>${v.title}</h3>
      <p>${v.description}</p>
      <a href="${v.url}" target="_blank">Open YouTube Mission</a>
    </article>
  `).join("");
}

function renderHeatmap(){
  if(!exists("#heatmap")) return;
  const box = $("#heatmap");
  box.innerHTML = "";
  for(let i=0;i<84;i++){
    const d = document.createElement("div");
    d.className = "heat " + (Math.random() < .42 ? "on" : "");
    box.appendChild(d);
  }
}

function renderMentorGrid(){
  if(!exists("#mentorGrid")) return;
  $("#mentorGrid").innerHTML = PURPOSE_DATA.mentor.map(line => `<div class="mentor-card">${line}</div>`).join("");
}

function mentorSpeak(){
  if(!exists("#mentorQuote")) return;
  const q = PURPOSE_DATA.mentor[Math.floor(Math.random()*PURPOSE_DATA.mentor.length)];
  $("#mentorQuote").textContent = q;
}

function focusMode(){
  if(!exists("#focusOverlay")) return;
  $("#focusOverlay").classList.add("show");
  let left = 25*60;
  const timer = setInterval(()=>{
    if(!$("#focusOverlay").classList.contains("show")){
      clearInterval(timer);
      return;
    }
    left--;
    const m = String(Math.floor(left/60)).padStart(2,"0");
    const s = String(left%60).padStart(2,"0");
    if(exists("#focusTimer")) $("#focusTimer").textContent = `${m}:${s}`;
    if(left<=0){
      clearInterval(timer);
      addXP(20);
      toast("Lock-In complete. You did not fold.");
      $("#focusOverlay").classList.remove("show");
    }
  },1000);
}

function particles(){
  if(!exists("#particles")) return;
  const c = $("#particles"), ctx = c.getContext("2d");
  function resize(){c.width=innerWidth;c.height=innerHeight} resize(); addEventListener("resize",resize);
  const pts = Array.from({length:80},()=>({x:Math.random()*c.width,y:Math.random()*c.height,v:Math.random()*0.5+0.1}));
  function draw(){
    ctx.clearRect(0,0,c.width,c.height);
    ctx.fillStyle="rgba(255,255,255,.35)";
    pts.forEach(p=>{p.y+=p.v;if(p.y>c.height)p.y=0;ctx.fillRect(p.x,p.y,1.5,1.5)});
    requestAnimationFrame(draw);
  }
  draw();
}

function loader(){
  if(!exists("#loader")) return;
  const lines = ["PurposeOS Initializing...","Monday Protocol Loaded.","Potential Detected.","Welcome Back, Builder."];
  let i=0;
  const int=setInterval(()=>{
    if(exists("#loaderLine")) $("#loaderLine").textContent = lines[i++];
    if(i>=lines.length){
      clearInterval(int);
      setTimeout(()=>$("#loader").classList.add("hide"),700);
    }
  },850);
}

if(exists("#notifyBtn")){
  $("#notifyBtn").onclick = async ()=>{
    if(!("Notification" in window)){
      toast("Notifications not supported on this browser.");
      return;
    }

    if(location.protocol !== "https:" && location.hostname !== "localhost"){
      toast("Notifications need HTTPS hosting.");
      return;
    }

    const res = await Notification.requestPermission();

    if(res === "granted"){
      toast("Notifications enabled. Keep this page open for mission alerts.");
      new Notification("PurposeOS is active", {
        body: "Mission alerts are ready while this page is open.",
        icon: "icons/icon-192.svg"
      });
    } else {
      toast("Notifications blocked. Enable them in browser site settings.");
    }
  };
}

if(exists("#soundBtn")){
  updateSoundButton();
  $("#soundBtn").onclick = ()=>{
    soundOn = !soundOn;
    localStorage.setItem("purposeSoundOn", soundOn ? "true" : "false");
    updateSoundButton();
    unlockAudio();
    toast(soundOn ? "Sound protocol active. Audio unlocked." : "Sound protocol muted.");
  };
}

if(exists("#completeCurrent")) $("#completeCurrent").onclick = ()=>completeTask(activeTask().id);
if(exists("#newMentor")) $("#newMentor").onclick = mentorSpeak;
if(exists("#lockMode")) $("#lockMode").onclick = focusMode;
if(exists("#exitFocus")) $("#exitFocus").onclick = ()=>$("#focusOverlay").classList.remove("show");

if(exists("#saveJournal")){
  $("#saveJournal").onclick = ()=>{
    state.journal = $("#journalText").value;
    state.future = $("#futureText").value;
    save();
    toast("Private archive saved.");
  };
}

if(exists("#bookSearch")){
  $("#bookSearch").oninput = e=>{
    const q=e.target.value.toLowerCase();
    renderBooks(PURPOSE_DATA.books.filter(b=>JSON.stringify(b).toLowerCase().includes(q)));
  };
}

if(exists("#videoSearch")){
  $("#videoSearch").oninput = e=>{
    const q=e.target.value.toLowerCase();
    renderVideos(PURPOSE_DATA.videos.filter(v=>JSON.stringify(v).toLowerCase().includes(q)));
  };
}

loader();
particles();
updateSoundButton();
renderSchedule();
renderWeekGrid();
renderBooks();
renderVideos();
renderHeatmap();
renderMentorGrid();
updateStats();
mentorSpeak();
setInterval(updateClock,1000);
setInterval(mentorSpeak,12000);

if(exists("#journalText")) $("#journalText").value = state.journal || "";
if(exists("#futureText")) $("#futureText").value = state.future || "";
