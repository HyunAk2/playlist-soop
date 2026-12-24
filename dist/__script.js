
    const sample={id:"206891411",url:"https://vod.sooplive.com/player/206891411",title:"연애 끝 - 떵규(원곡:하동연)",creator:"떵규_",duration:218,thumb:"https://videoimg.sooplive.com/php/SnapshotLoad.php?rowKey=clip_20260912_523_84ae8a9b-4b18-4a98-aa65-f14e6b74deb7_43073523_r&column=2&t=1789322387"};
    const storeKey="soop-playlist:v2";
    const libraryKey="soop-playlist:library:v1";
    const nameKey="soop-playlist:name";
    const recentKey="soop-playlist:recent-searches";
    const trackSortKey="soop-playlist:track-sort";
    const playbackStateKey="soop-playlist:playback-state";
    const repeatModeKey="soop-playlist:repeat-mode";
    const volumeKey="soop-playlist:volume";
    const lastVolumeKey="soop-playlist:volume:last";
    const searchCacheKey="soop-playlist:search-cache:v1";
    const clipCacheKey="soop-playlist:clip-cache:v1";
    const SEARCH_CACHE_TTL=4*60*1000;
    const CLIP_CACHE_TTL=90*60*1000;
    const SEARCH_MAX_CACHE=24;
    const CLIP_MAX_CACHE=100;
    const SEARCH_RENDER_LIMIT=45;
    const DEBOUNCE_MS=220;
    const ids=["content","player","nowTitle","nowCreator","nowLength","trackList","countText","prevBtn","nextBtn","shuffleBtn","repeatBtn","shareBtn","railShare","clearBtn","openSoop","searchForm","searchInput","results","recentSearches","manualForm","toast","playlistName","playlistSearch","resultSort","onlyStreamerBtn","trackSort","exportBtn","importBtn","importFile","playlistList","newPlaylistBtn","searchDrawer","searchTitle","searchMeta","searchClose","playlistModal","modalTitle","modalClose","modalPlaylistList","modalClipTitle","modalNewName","modalNewBtn","advanceStatus","seekBar","currentTime","totalTime","rewindBtn","forwardBtn","volumeRange","miniPlayer","miniTitle","miniSub","miniCurrent","miniTotal","miniSeekBar","miniPrevBtn","miniNextBtn","miniPlayBtn","miniShuffleBtn","miniRepeatBtn"];
    const els=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
    const now=Date.now;
    const searchCache=new Map();
    const clipCache=new Map();
    const searchInFlight=new Map();
    let playlists=[],activePlaylistId="",tracks=[],current=0,repeatMode="off",shuffle=false,lastResults=[],recentSearches=[],playlistName="ddung 플리",playlistQuery="",onlyCurrentStreamer=false,dragIndex=null,pendingTrack=null,advanceDeadline=0,advanceTimer=0,advanceTrackId="",advanceLock=false,advanceSeq=0,restorePosition=0,undoToken=0,lastPlaybackSave=0,hlsPlayer=null,loadToken=0,trackSortMode=localStorage.getItem(trackSortKey)||"manual",searchDebounceTimer=0,lastSearchedQuery="",progressMonitorTimer=0,advanceFrameMonitor=0,userSeeking=false,seekRafId=0,volumeStep=0.1;
    let lastAdvanceReason="ready";
    const repeatModes=["off","all","one"];
    const repeatModeLabels={off:"반복 없음",all:"전체 반복",one:"한 곡 반복"};
    const MEDIA_SEEK_SECONDS=10;
    function fmt(sec){sec=Math.max(0,Math.round(Number(sec)||0));return Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0")}
    function parseTime(value){const p=String(value||"").trim().split(":").map(Number);if(p.length===2&&p.every(Number.isFinite))return p[0]*60+p[1];if(p.length===3&&p.every(Number.isFinite))return p[0]*3600+p[1]*60+p[2];return Number(value)||0}
    function parseUploadedAt(value){
      if(!value&&!Number.isFinite(Number(value))) return 0;
      if(Number.isFinite(Number(value))){const n=Number(value);if(n>0)return n}
      const ms=Date.parse(String(value));return Number.isFinite(ms)?ms:0;
    }
    function cleanUrl(url){const m=String(url||"").match(/player\/(\d+)/);return m?"https://vod.sooplive.com/player/"+m[1]:""}
    function escapeHtml(value){return String(value||"").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]))}
    function encode(data){const bytes=new TextEncoder().encode(JSON.stringify(data));let raw="";bytes.forEach(b=>raw+=String.fromCharCode(b));return btoa(raw).replaceAll("+","-").replaceAll("/","_").replaceAll("=","")}
    function decode(value){value=value.replaceAll("-","+").replaceAll("_","/");while(value.length%4)value+="=";const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0));return JSON.parse(new TextDecoder().decode(bytes))}
    function normalizeQuery(value){return String(value||"").replace(/\s+/g," ").trim().toLowerCase()}
    function pruneCache(map,max){if(map.size<=max)return;const cut=Array.from(map.entries()).sort((a,b)=>a[1].savedAt-b[1].savedAt).slice(0,map.size-max);cut.forEach(([key])=>map.delete(key))}
    function restoreCache(map,key,max){try{const raw=localStorage.getItem(key);if(!raw)return;const now=now();const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=="object")return;Object.entries(parsed).forEach(([query,item])=>{if(!item||!item.savedAt||!item.ttl||now-item.savedAt>item.ttl)return;map.set(query,item)});pruneCache(map,max)}catch(e){}}
    function persistCache(map,key){try{const payload=Object.fromEntries(Array.from(map.entries()).map(([query,item])=>[query,item]));localStorage.setItem(key,JSON.stringify(payload))}catch(e){}}
    function getCachedTrackInfo(id){const item=clipCache.get(id);if(!item||!item.savedAt||!item.ttl)return null;if(now()-item.savedAt>item.ttl)return null;return item.data}
    function cacheTrackInfo(id,data){if(!id||!data)return;clipCache.set(id,{savedAt:now(),ttl:CLIP_CACHE_TTL,data});pruneCache(clipCache,CLIP_MAX_CACHE);persistCache(clipCache,clipCacheKey)}
    function getCachedResults(query){const item=searchCache.get(query);if(!item||!item.savedAt||!item.ttl)return null;if(now()-item.savedAt>item.ttl)return null;return item.data}
    function cacheResults(query,data){if(!query)return;searchCache.set(query,{savedAt:now(),ttl:SEARCH_CACHE_TTL,data});pruneCache(searchCache,SEARCH_MAX_CACHE);persistCache(searchCache,searchCacheKey)}
    function normalizeTrack(track){const url=cleanUrl(track.url||"");const id=track.id||(url.match(/player\/(\d+)/)||[])[1];if(!id)return null;return{id:String(id),url:"https://vod.sooplive.com/player/"+id,title:String(track.title||"SOOP 클립").trim(),creator:String(track.creator||"SOOP").trim(),duration:Math.max(1,Number(track.duration||track.durationSeconds||track.end||300)),thumb:String(track.thumb||"").replace(/^http:\/\//,"https://")}}
    function makeId(){return "pl_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,7)}
    function normalizePlaylist(pl){const list=(pl.tracks||[]).map(normalizeTrack).filter(Boolean);return{id:String(pl.id||makeId()),title:String(pl.title||pl.name||"새 플리").slice(0,32),tracks:list,current:Math.max(0,Number(pl.current)||0)}}
    function activePlaylist(){return playlists.find(pl=>pl.id===activePlaylistId)||playlists[0]}
    function restoreTrackSort(){if(els.trackSort){els.trackSort.value=trackSortMode}}
    function syncActive(){const pl=activePlaylist();if(!pl){const first={id:makeId(),title:"ddung 플리",tracks:[sample],current:0};playlists=[first];activePlaylistId=first.id;return syncActive()}activePlaylistId=pl.id;tracks=pl.tracks;current=Math.min(pl.current||0,Math.max(0,tracks.length-1));playlistName=pl.title}
    function savePlaybackState(){if(!tracks.length){localStorage.removeItem(playbackStateKey);return}try{localStorage.setItem(playbackStateKey,JSON.stringify({playlistId:activePlaylistId,trackId:tracks[current]?.id,time:Math.max(0,Math.floor(els.player.currentTime||0))}))}catch(e){}}
    function applyPlaybackResume(){if(!tracks.length)return;try{const raw=localStorage.getItem(playbackStateKey);if(!raw)return;const state=JSON.parse(raw);if(!state||state.playlistId!==activePlaylistId)return;const idx=tracks.findIndex(item=>item.id===state.trackId);if(idx<0)return;current=Math.min(idx,tracks.length-1);restorePosition=Math.max(0,Number(state.time)||0)}catch(e){}}
    function saveLibrary(){const pl=activePlaylist();if(pl){pl.title=playlistName;pl.tracks=tracks;pl.current=current}localStorage.setItem(libraryKey,JSON.stringify({activePlaylistId,playlists}));localStorage.setItem(storeKey,JSON.stringify(tracks));localStorage.setItem(nameKey,playlistName)}
    function readShared(){try{if(!location.hash.slice(1))return null;const shared=decode(location.hash.slice(1));if(Array.isArray(shared))return{title:"공유 플리",tracks:shared.map(normalizeTrack).filter(Boolean)};return{title:String(shared.title||"공유 플리").slice(0,32),tracks:(shared.tracks||[]).map(normalizeTrack).filter(Boolean)}}catch(e){showToast("공유 링크를 읽지 못했어요.");return null}}
    function loadLibrary(){const shared=readShared();if(shared?.tracks?.length){const pl={id:makeId(),title:shared.title,tracks:shared.tracks,current:0};playlists=[pl];activePlaylistId=pl.id;syncActive();return}try{const saved=JSON.parse(localStorage.getItem(libraryKey)||"{}");const list=(saved.playlists||[]).map(normalizePlaylist).filter(pl=>pl.tracks);if(list.length){playlists=list;activePlaylistId=saved.activePlaylistId||list[0].id;syncActive();return}}catch(e){}try{playlistName=localStorage.getItem(nameKey)||playlistName;const old=JSON.parse(localStorage.getItem(storeKey)||"[]").map(normalizeTrack).filter(Boolean);if(old.length){const pl={id:makeId(),title:playlistName,tracks:old,current:0};playlists=[pl];activePlaylistId=pl.id;syncActive();return}}catch(e){}const pl={id:makeId(),title:"ddung 플리",tracks:[sample],current:0};playlists=[pl];activePlaylistId=pl.id;syncActive()}
    function loadTracks(){loadLibrary();restoreTrackSort();applyPlaybackResume();return tracks}
    function saveTracks(){saveLibrary();renderPlaylists()}
    function embed(track,auto=false){return "https://vod.sooplive.com/player/"+track.id+"/embed?autoPlay="+(auto?"true":"false")+"&showChat=false&mutePlay=false"}
    function destroyHls(){if(hlsPlayer){if(hlsPlayer.media){hlsPlayer.detachMedia();}hlsPlayer.destroy();hlsPlayer=null}}
    function applyClip(track,info,auto,seekPosition){if(!info?.hls&&!info?.mp4) throw new Error("no source");if(info.duration){track.duration=info.duration;els.nowLength.textContent=fmt(track.duration);saveTracks()}const src=info.hls||info.mp4;startProgressMonitor(track);const applySeek=()=>{if(!seekPosition||!Number.isFinite(els.player.duration)||els.player.duration<=0)return;const target=Math.min(seekPosition,els.player.duration-0.5);if(target>1)els.player.currentTime=target};const syncMetadata=()=>{if(Number.isFinite(els.player.duration)&&els.player.duration>1){const parsed=Math.max(1,Math.round(els.player.duration));if(parsed!==track.duration){track.duration=parsed;els.nowLength.textContent=fmt(track.duration);saveTracks()} }scheduleAdvance(track);startProgressMonitor(track)};if(src.includes(".m3u8")&&window.Hls&&Hls.isSupported()){hlsPlayer=new Hls({maxBufferLength:12,maxBufferSize:12*1000*1000,lowLatencyMode:true});hlsPlayer.loadSource(src);hlsPlayer.attachMedia(els.player);hlsPlayer.on(Hls.Events.MANIFEST_PARSED,()=>{if(seekPosition)els.player.addEventListener("loadedmetadata",applySeek,{once:true});els.player.addEventListener("loadedmetadata",syncMetadata,{once:true});if(auto)els.player.play().catch(()=>showToast("재생 버튼을 한 번 눌러주세요."))})}else{els.player.src=src;els.player.load();if(seekPosition)els.player.addEventListener("loadedmetadata",applySeek,{once:true});els.player.addEventListener("loadedmetadata",syncMetadata,{once:true});if(auto)els.player.play().catch(()=>showToast("재생 버튼을 한 번 눌러주세요."))}}
    async function fetchClipInfo(trackId){const response=await fetch("/.netlify/functions/clip?id="+encodeURIComponent(trackId));if(!response.ok)throw new Error("clip api failed");return response.json()}
    async function getClipInfo(track){try{const cache=getCachedTrackInfo(track.id);if(cache)return cache;const info=await fetchClipInfo(track.id);cacheTrackInfo(track.id,info);return info}catch(error){throw error}}
    function prefetchNextTrack(){if(!tracks.length)return;const nextIndex=getNextIndex(false,false);if(nextIndex<0)return;const nextTrack=tracks[nextIndex];if(!nextTrack)return;getClipInfo(nextTrack).catch(()=>{})}
    async function loadPlayable(track,auto=true){const token=++loadToken;destroyHls();els.player.pause();if(els.player.readyState>=1){els.player.currentTime=0}const seekPosition=restorePosition;if(restorePosition){restorePosition=0}try{const info=await getClipInfo(track);if(token!==loadToken)return;applyClip(track,info,auto,seekPosition);prefetchNextTrack()}catch(error){if(token!==loadToken)return;console.warn(error);els.player.poster=track.thumb||"";showToast("직접 재생을 못 해서 SOOP로 열어주세요.");scheduleAdvance(track)}}
    function clearProgressMonitor(){if(progressMonitorTimer){clearInterval(progressMonitorTimer);progressMonitorTimer=0}if(advanceFrameMonitor){cancelAnimationFrame(advanceFrameMonitor);advanceFrameMonitor=0}}
    function clearAdvanceTimer(){if(advanceTimer){clearTimeout(advanceTimer);advanceTimer=0}advanceDeadline=0;advanceTrackId="";clearProgressMonitor()}
    function trackDuration(track){const duration=Number(track?.duration);if(Number.isFinite(duration)&&duration>0)return duration;const mediaDuration=Number(els.player?.duration);return Number.isFinite(mediaDuration)&&mediaDuration>1?Math.max(1,Math.round(mediaDuration)):300}
    function getNextIndex(canWrap=false,isAuto=false){
      if(!tracks.length)return -1;
      if(shuffle && tracks.length>1){
        let next=current;
        for(let i=0;i<12;i++){next=Math.floor(Math.random()*tracks.length);if(next!==current)break;}
        return next;
      }
      if(repeatMode==="all" && canWrap) return (current+1)%tracks.length;
      if(repeatMode==="one") return isAuto ? current : (current+1<tracks.length?current+1:-1);
      return current+1<tracks.length?current+1:-1;
    }
    function getPrevIndex(canWrap=false){
      if(!tracks.length)return -1;
      if(repeatMode==="all" && canWrap)return (current-1+tracks.length)%tracks.length;
      return current-1>=0?current-1:-1;
    }
    function cycleRepeatMode(){const next=repeatModes[(repeatModes.indexOf(repeatMode)+1)%repeatModes.length];setRepeatMode(next)}
    function setRepeatMode(mode){repeatMode=repeatModes.includes(mode)?mode:"off";localStorage.setItem(repeatModeKey,repeatMode);syncPlaybackControls()}
    function syncPlaybackControls(){
      const isOne=repeatMode==="one";
      if(!els.repeatBtn||!els.miniRepeatBtn)return;
      const isRepeat=repeatMode!=="off";
      els.repeatBtn.classList.toggle("active",isRepeat);
      els.miniRepeatBtn.classList.toggle("active",isRepeat);
      els.repeatBtn.textContent=isOne?"↻1":"↻";
      els.miniRepeatBtn.textContent=isOne?"↻1":"↻";
      const modeLabel=repeatModeLabels[repeatMode]||"반복 없음";
      els.repeatBtn.title=modeLabel+" (반복 아이콘 클릭 시 전환)";
      if(els.repeatBtn)els.repeatBtn.setAttribute("aria-label",els.repeatBtn.title);
      els.miniRepeatBtn.setAttribute("aria-label",els.repeatBtn.title);
      if(els.miniShuffleBtn)els.miniShuffleBtn.classList.toggle("active",shuffle);
      if(els.shuffleBtn)els.shuffleBtn.classList.toggle("active",shuffle);
    }
    function shouldStorePlayback(reason){return reason==="manual"||reason==="prev"||reason==="next"||reason==="skip"||reason==="seek"}
    function moveToTrack(nextIndex,auto=false,reason="auto"){
      if(!tracks.length)return false;
      const len=tracks.length;
      if(!Number.isInteger(nextIndex)||nextIndex<0||nextIndex>=len)return false;
      if(shouldStorePlayback(reason))savePlaybackState();
      current=nextIndex;
      saveTracks();
      render(true,auto);
      return true;
    }
    function isAutoAdvanceReason(reason){return reason==="ended"||reason==="monitor"||reason==="timeout"||reason==="error"}
    function moveToNextTrack(auto=false,reason="auto"){
      const autoReason=isAutoAdvanceReason(reason);
      const canWrap=repeatMode==="all"|| (autoReason && repeatMode==="one");
      const next=getNextIndex(canWrap,autoReason);
      if(next<0)return null;
      if(!moveToTrack(next,auto,reason))return null;
      return tracks[current];
    }
    function moveToPrevTrack(auto=false,reason="prev"){
      const prev=getPrevIndex(repeatMode==="all");
      if(prev<0)return null;
      if(!moveToTrack(prev,auto,reason))return null;
      return tracks[current];
    }
    function repeatTrack(auto=false){return moveToTrack(current,auto,"one")}
    function logAdvance(source,ok,nextTrack){els.advanceStatus.textContent=ok ? (nextTrack?`다음: ${nextTrack.title} (${buildReasonLabel(source)})`:"") : `${buildReasonLabel(source)} (${nextTrack?nextTrack.title:""})`;clearTimeout(els.advanceStatus.__timer);els.advanceStatus.__timer=setTimeout(()=>els.advanceStatus.textContent="",2600)}
    function buildReasonLabel(source){return source==="ended"?"재생끝":source==="monitor"?"자동추적":source==="timeout"?"타임아웃":source==="error"?"재생오류":source==="manual"||source==="prev"||source==="next"?"수동이동":"자동";}
    function scheduleAdvance(track){
      clearAdvanceTimer();
      if(!track)return;
      const expected=Math.max(1,trackDuration(track));
      const token=++advanceSeq;
      advanceTrackId=track.id;
      advanceDeadline=now()+expected*1000;
      advanceTimer=setTimeout(()=>{
        if(advanceSeq!==token||advanceLock||!tracks.length)return;
        const currentTrack=tracks[current];
        if(!currentTrack||currentTrack.id!==advanceTrackId)return;
        if(els.player.ended||(Number.isFinite(els.player.currentTime)&&els.player.currentTime>=expected-0.12))advanceNow("timeout");
      },Math.max(650,expected*1000-120));
    }
    function advanceNow(source="auto"){
      if(advanceLock||!tracks.length)return;
      advanceLock=true;
      const shouldAutoRepeatOne = source==="ended"||source==="monitor"||source==="timeout"||source==="error";
      const nextTrack=repeatMode==="one"&&shouldAutoRepeatOne?repeatTrack(true):moveToNextTrack(true,source);
      if(!nextTrack){
        const reasonLabel=buildReasonLabel(source);
        const track=tracks[current];
        clearAdvanceTimer();
        els.advanceStatus.textContent=(track?track.title:"")+(track?" - ":"")+reasonLabel+" → 다음 곡이 없어요";
        clearTimeout(els.advanceStatus.__timer);
        els.advanceStatus.__timer=setTimeout(()=>els.advanceStatus.textContent="",3200);
        if(track&&els.player){els.player.pause();}
        requestAnimationFrame(()=>{advanceLock=false});
        return;
      }
      requestAnimationFrame(()=>{advanceLock=false; if(source!=="manual"){const track=tracks[current];if(track&&source){logAdvance(source,true,track)}if(track) scheduleAdvance(track)}});
    }
    function startProgressMonitor(track){
      clearProgressMonitor();
      if(!track||!Number.isFinite(Number(track.duration))){return}
      const trackId=track.id;
      const tick=()=>{
        const currentTrack=tracks[current];
        if(!tracks.length||!currentTrack||currentTrack.id!==trackId||advanceLock){clearProgressMonitor();return}
        if(!els.player.paused && Number.isFinite(els.player.duration)&&els.player.duration>0){
          updatePlaybackProgress();
          const nowTime=Number.isFinite(els.player.currentTime)?els.player.currentTime:0;
          const expected=Math.max(1,els.player.duration);
          if(nowTime>=expected-0.1){advanceNow("monitor");return;}
        }
        advanceFrameMonitor=requestAnimationFrame(tick);
      };
      updatePlaybackProgress();
      advanceFrameMonitor=requestAnimationFrame(tick);
    }
    function restartAdvanceFromNow(notify=false){const track=tracks[current];if(track){scheduleAdvance(track);if(notify)showToast("이 클립 끝나면 다음으로 넘어가요.")}}
    function handleEnded(){if(advanceLock||!tracks.length)return;advanceNow("ended")}
    function handleTimeUpdate(){
      const v=els.player;
      if(!v||advanceLock)return;
      const track=tracks[current];
      if(!track) return;
      if(Date.now()-lastPlaybackSave>1200){savePlaybackState();lastPlaybackSave=Date.now();}
      if(!Number.isFinite(v.duration)||v.duration<=1)return;
      if(!userSeeking)updatePlaybackProgress();
    }
    function syncMediaSession(track){
      if(!("mediaSession" in navigator)||!track)return;
      try{
        navigator.mediaSession.metadata=new MediaMetadata({title:track.title,artist:track.creator||"SOOP",album:playlistName,artwork:track.thumb?[{src:track.thumb,sizes:"640x360",type:"image/jpeg"}]:[]});
      }catch(e){}
      navigator.mediaSession.setActionHandler("play",()=>els.player.play().catch(()=>{}));
      navigator.mediaSession.setActionHandler("pause",()=>els.player.pause());
      navigator.mediaSession.setActionHandler("previoustrack",()=>prev(false));
      navigator.mediaSession.setActionHandler("nexttrack",()=>next(false));
      navigator.mediaSession.setActionHandler("seekto",(d)=>{if(!Number.isFinite(d.seekTime)||!els.player||!Number.isFinite(els.player.duration)||els.player.duration<=0)return;els.player.currentTime=Math.max(0,Math.min(els.player.duration,d.seekTime))});
      navigator.mediaSession.setActionHandler("seekbackward",()=>jumpByStep(-MEDIA_SEEK_SECONDS));
      navigator.mediaSession.setActionHandler("seekforward",()=>jumpByStep(MEDIA_SEEK_SECONDS));
      if(tracks.length>1){
        navigator.mediaSession.setActionHandler("stop",()=>els.player.pause());
      }
    }
    function jumpByStep(seconds){
      if(!els.player||!Number.isFinite(els.player.duration)||els.player.duration<=0)return;
      const next=Math.max(0,Math.min(els.player.duration,els.player.currentTime+seconds));
      els.player.currentTime=next;
      updatePlaybackProgress();
      savePlaybackState();
    }
    function updatePlaybackProgress(){
      const track=tracks[current];
      if(!track||!els.player)return;
      const duration=Number.isFinite(els.player.duration)&&els.player.duration>0?els.player.duration:trackDuration(track);
      const current=Number.isFinite(els.player.currentTime)?els.player.currentTime:0;
      const totalLabel=fmt(Math.max(0,Math.round(duration)));
      const currentLabel=fmt(Math.max(0,Math.round(current)));
      if(els.currentTime)els.currentTime.textContent=currentLabel;
      if(els.totalTime)els.totalTime.textContent=totalLabel;
      if(els.seekBar){els.seekBar.max="1000";els.seekBar.value=Math.max(0,Math.min(1000,Math.round(duration>0?(current/duration)*1000:0)));}
      if(els.nowLength)els.nowLength.textContent=fmt(Math.max(0,Math.round(duration)));
      if(els.miniCurrent)els.miniCurrent.textContent=currentLabel;
      if(els.miniTotal)els.miniTotal.textContent=totalLabel;
      if(els.miniSeekBar){els.miniSeekBar.max="1000";els.miniSeekBar.value=Math.max(0,Math.min(1000,Math.round(duration>0?(current/duration)*1000:0)));}
      if(els.miniTitle)els.miniTitle.textContent=track.title||"재생중인 곡";
      if(els.miniSub)els.miniSub.textContent=(track.creator||"SOOP")+" · "+fmt(Math.max(0,Math.round(track.duration||duration||0)));
      if(els.miniPlayBtn)els.miniPlayBtn.textContent=els.player.paused?"▶":"⏸";
      if(els.nowTitle)els.nowTitle.textContent=track.title||"재생중인 곡";
      if(els.nowCreator)els.nowCreator.textContent=track.creator||"SOOP";
      if(els.nowLength)els.nowLength.textContent=fmt(Math.max(0,Math.round(duration)));
      syncMediaSession(track);
    }
    function applySearchProgressUi(){
      syncPlaybackControls();
      if(els.miniPlayer)els.miniPlayer.classList.toggle("show",!!tracks.length);
      updatePlaybackProgress();
      syncCurrentTrackScroll();
    }
    function syncCurrentTrackScroll(){
      const row=els.trackList?.querySelector(".track.current");
      if(row&&typeof row.scrollIntoView==="function")row.scrollIntoView({block:"nearest",inline:"nearest"});
    }
    function bindSeekElements(){
      if(!els.seekBar)return;
      els.seekBar.addEventListener("input",()=>{if(!els.player) return;userSeeking=true;const duration=Number.isFinite(els.player.duration)?els.player.duration:trackDuration(tracks[current]);const target=duration>0?duration*(Number(els.seekBar.value)/1000):0;els.currentTime.textContent=fmt(target)}); 
      els.seekBar.addEventListener("change",()=>{if(!els.player||!tracks.length)return;const duration=Number.isFinite(els.player.duration)?els.player.duration:trackDuration(tracks[current]);const target=duration>0?duration*(Number(els.seekBar.value)/1000):0;els.player.currentTime=target;userSeeking=false;savePlaybackState();});
      if(els.miniSeekBar&&els.miniSeekBar!==els.seekBar){
        els.miniSeekBar.addEventListener("input",()=>{if(!els.player) return;userSeeking=true;const duration=Number.isFinite(els.player.duration)?els.player.duration:trackDuration(tracks[current]);const target=duration>0?duration*(Number(els.miniSeekBar.value)/1000):0;els.miniCurrent.textContent=fmt(target)}); 
        els.miniSeekBar.addEventListener("change",()=>{if(!els.player||!tracks.length)return;const duration=Number.isFinite(els.player.duration)?els.player.duration:trackDuration(tracks[current]);const target=duration>0?duration*(Number(els.miniSeekBar.value)/1000):0;els.player.currentTime=target;userSeeking=false;savePlaybackState();});
      }
      if(els.rewindBtn)els.rewindBtn.addEventListener("click",()=>jumpByStep(-MEDIA_SEEK_SECONDS));
      if(els.forwardBtn)els.forwardBtn.addEventListener("click",()=>jumpByStep(MEDIA_SEEK_SECONDS));
      if(els.miniPrevBtn)els.miniPrevBtn.addEventListener("click",()=>prev());
      if(els.miniNextBtn)els.miniNextBtn.addEventListener("click",()=>next(false));
      if(els.miniPlayBtn)els.miniPlayBtn.addEventListener("click",()=>{if(!tracks.length){showToast("플리에 담긴 클립이 없습니다.");return} if(els.player.paused)els.player.play().catch(()=>{}); else els.player.pause()});
      if(els.miniShuffleBtn)els.miniShuffleBtn.addEventListener("click",()=>{shuffle=!shuffle;syncPlaybackControls();saveLibrary();});
      if(els.miniRepeatBtn)els.miniRepeatBtn.addEventListener("click",()=>cycleRepeatMode());
      if(els.volumeRange){
        const initial=Number(localStorage.getItem(volumeKey));
        const lastVol=Number(localStorage.getItem(lastVolumeKey));
        if(Number.isFinite(initial)&&initial>=0&&initial<=1)els.player.volume=initial;
        else els.player.volume=1;
        if(Number.isFinite(lastVol)&&lastVol>=0&&lastVol<=1)localStorage.setItem(lastVolumeKey,lastVol);
        els.volumeRange.value=String(Number.isFinite(els.player.volume)?els.player.volume:1);
        els.volumeRange.addEventListener("input",()=>{const v=Math.max(0,Math.min(1,Number(els.volumeRange.value)||0));els.player.volume=v;if(v>0)localStorage.setItem(lastVolumeKey,String(v));});
        els.volumeRange.addEventListener("change",()=>{const v=Math.max(0,Math.min(1,Number(els.volumeRange.value)||0));els.player.volume=v;try{localStorage.setItem(volumeKey,String(v));}catch(e){}savePlaybackState();});
      }
    }
    function deletePlaylist(id){if(playlists.length<=1){showToast("플리는 하나 이상 있어야 해요.");return}const target=playlists.find(pl=>pl.id===id);if(!target)return;playlists=playlists.filter(pl=>pl.id!==id);if(activePlaylistId===id)activePlaylistId=playlists[0].id;syncActive();saveLibrary();render();renderResults();showToast("'"+target.title+"' 플리를 삭제했어요.")}
    function renderPlaylists(){els.playlistList.innerHTML="";playlists.forEach(pl=>{const btn=document.createElement("button");btn.className="plist"+(pl.id===activePlaylistId?" active":"");btn.type="button";btn.innerHTML='<span class="plist-name">'+escapeHtml(pl.title)+'</span><span class="plist-count">'+pl.tracks.length+'개</span><span class="plist-del" role="button" aria-label="플리 삭제">×</span>';btn.addEventListener("click",event=>{if(event.target.closest(".plist-del")){event.stopPropagation();deletePlaylist(pl.id);return}const old=activePlaylist();if(old){old.current=current;old.title=playlistName}activePlaylistId=pl.id;syncActive();saveLibrary();render();renderResults()});els.playlistList.appendChild(btn)})}
    function filteredTracks(){const q=playlistQuery.trim().toLowerCase();const base=tracks.map((item,index)=>({item,index})).filter(({item})=>!q||(item.title+" "+item.creator).toLowerCase().includes(q));if(trackSortMode==="title")return base.sort((a,b)=>a.item.title.localeCompare(b.item.title,"ko"));if(trackSortMode==="duration-short")return base.sort((a,b)=>Number(a.item.duration)-Number(b.item.duration));if(trackSortMode==="duration-long")return base.sort((a,b)=>Number(b.item.duration)-Number(a.item.duration));return base}
    function scheduleUndoDelete(payload){const token=++undoToken;const timer=setTimeout(()=>{if(undoToken===token)undoToken=0},4500);showToast(payload.message,"되돌리기",()=>{if(undoToken!==token)return;undoToken=0;clearTimeout(timer);const pl=activePlaylist();if(!pl)return;const idx=Math.min(payload.index,pl.tracks.length);pl.tracks.splice(idx,0,payload.track);tracks=pl.tracks;current=payload.current;saveTracks();render();renderResults();showToast("삭제를 되돌렸어요.")},4500)}
    function moveTrack(from,to){if(from===to||from<0||to<0)return;const [moved]=tracks.splice(from,1);tracks.splice(to,0,moved);if(current===from)current=to;else if(from<current&&to>=current)current--;else if(from>current&&to<=current)current++;saveTracks();render(false);showToast("순서를 바꿨어요.")}
    function render(loadFrame=true,auto=true){
      syncActive();
      renderPlaylists();
      const track=tracks[current];
      els.playlistName.value=playlistName;
      els.countText.textContent=tracks.length+"개 · 드래그로 순서 변경";
      els.trackList.innerHTML="";
      const view=filteredTracks();
      if(!tracks.length){
        els.trackList.innerHTML='<div class="empty">검색 결과에서 담기를 누르고, 이 플리에 저장해보세요.</div>';
      }else if(!view.length){
        els.trackList.innerHTML='<div class="empty">플리 안에서 맞는 클립을 못 찾았어요.</div>';
      }
      view.forEach(({item,index})=>{
        const row=document.createElement("div");
        row.className="track"+(index===current?" current":"");
        row.setAttribute("role","button");
        row.draggable=true;
        row.tabIndex=0;
        row.innerHTML='<span class="num">'+(index===current?"♪":index+1)+'</span><img class="thumb" src="'+escapeHtml(item.thumb)+'" alt=""><span><span class="title">'+escapeHtml(item.title)+'</span><span class="meta">'+escapeHtml(item.creator)+" · "+fmt(item.duration)+'</span></span><button class="remove" type="button" aria-label="삭제">×</button>';
        row.addEventListener("dragstart",event=>{dragIndex=index;row.classList.add("dragging");event.dataTransfer.effectAllowed="move"});
        row.addEventListener("dragend",()=>{dragIndex=null;row.classList.remove("dragging");document.querySelectorAll(".drop-target").forEach(el=>el.classList.remove("drop-target"))});
        row.addEventListener("dragover",event=>{event.preventDefault();row.classList.add("drop-target")});
        row.addEventListener("dragleave",()=>row.classList.remove("drop-target"));
        row.addEventListener("drop",event=>{event.preventDefault();row.classList.remove("drop-target");moveTrack(dragIndex,index)});
        row.addEventListener("click",event=>{
          if(event.target.closest(".remove")){
            const removed=tracks[index];
            if(!removed)return;
            const nextCurrent=current===index?Math.max(0,index-1):current;
            if(current>index)current--;
            tracks.splice(index,1);
            if(current>=tracks.length)current=Math.max(0,tracks.length-1);
            saveTracks();render();renderResults();
            scheduleUndoDelete({message:"플리에서 뺐어요.",track:removed,index:Math.min(index,tracks.length),current:Math.min(nextCurrent,tracks.length?tracks.length-1:0)});
            return;
          }
          current=index;
          saveTracks();
          savePlaybackState();
          render(true,true);
        });
        row.addEventListener("keydown",event=>{
          if(event.key==="Enter"||event.key===" "){
            event.preventDefault();
            current=index;
            saveTracks();
            render(true,true);
          }
        });
        els.trackList.appendChild(row);
      });
      if(!track){
        clearAdvanceTimer();
        destroyHls();
        els.player.removeAttribute("src");
        els.player.load();
        els.nowTitle.textContent="재생할 클립이 없습니다";
        els.nowCreator.textContent="검색해서 클립을 담아보세요";
        els.nowLength.textContent="0:00";
        if(els.currentTime)els.currentTime.textContent="0:00";
        if(els.totalTime)els.totalTime.textContent="0:00";
        if(els.miniTitle)els.miniTitle.textContent="재생중인 곡이 없습니다";
        if(els.miniSub)els.miniSub.textContent="클립 재생을 시작해 보세요";
        els.openSoop.href="#";
        applySearchProgressUi();
        return;
      }
      els.nowTitle.textContent=track.title;
      els.nowCreator.textContent=track.creator||"SOOP";
      els.nowLength.textContent=fmt(track.duration);
      if(els.openSoop)els.openSoop.href=track.url;
      els.player.poster=track.thumb||"";
      if(loadFrame)loadPlayable(track,auto);
      applySearchProgressUi();
      syncCurrentTrackScroll();
    }
    function sortedResults(){let list=[...lastResults];if(onlyCurrentStreamer&&tracks[current])list=list.filter(item=>item.creator===tracks[current].creator);const mode=els.resultSort.value;if(mode==="newest")list.sort((a,b)=>(Number(b.uploadedAt)||0)-(Number(a.uploadedAt)||0));if(mode==="views")list.sort((a,b)=>(Number(b.views)||0)-(Number(a.views)||0));if(mode==="short")list.sort((a,b)=>Number(a.duration)-Number(b.duration));if(mode==="long")list.sort((a,b)=>Number(b.duration)-Number(a.duration));return list}
    function closeSearch(){els.searchDrawer.classList.remove("show")}
    function renderResults(){els.results.innerHTML="";const list=sortedResults();els.onlyStreamerBtn.classList.toggle("active",onlyCurrentStreamer);if(!lastResults.length)return;if(!list.length){els.results.innerHTML='<div class="empty">필터에 맞는 클립이 없어요.</div>';els.searchMeta.textContent="필터에 맞는 클립이 없어요.";return}const sliced=list.slice(0,SEARCH_RENDER_LIMIT);els.searchMeta.textContent=sliced.length+(list.length>sliced.length?" / "+list.length:"")+"개 클립";sliced.forEach(item=>{const exists=tracks.some(track=>track.id===item.id);const row=document.createElement("div");row.className="result";row.innerHTML='<img class="thumb" src="'+escapeHtml(item.thumb)+'" alt=""><span><span class="title">'+escapeHtml(item.title)+'</span><span class="meta">'+escapeHtml(item.creator)+" · "+fmt(item.duration)+(item.views?" · 조회 "+item.views:"")+'</span></span><button class="tiny '+(exists?"added":"")+'" type="button"'+(exists?' disabled aria-label="이미 플리에 담긴 클립입니다"':'')+'>'+(exists?"✓ 담김":"담기")+"</button>";const btn=row.querySelector("button");if(!exists)btn.addEventListener("click",()=>{const track=addTrack(item,false);if(track){showToast(`'${item.title}'를 플리에 담았어요.`);closeSearch();}});else{btn.title="이미 담겨있어요";}els.results.appendChild(row)})}
    function loadRecentSearches(){try{return JSON.parse(localStorage.getItem(recentKey)||"[]").filter(Boolean).slice(0,5)}catch(e){return[]}}
    function saveRecentSearch(query){recentSearches=[query,...recentSearches.filter(item=>item!==query)].slice(0,5);localStorage.setItem(recentKey,JSON.stringify(recentSearches));renderRecentSearches()}
    function renderRecentSearches(){els.recentSearches.innerHTML="";els.recentSearches.classList.toggle("show",recentSearches.length>0);recentSearches.forEach(query=>{const chip=document.createElement("button");chip.className="chip";chip.type="button";chip.innerHTML='<span>'+escapeHtml(query)+'</span><span class="chip-x" role="button" aria-label="'+escapeHtml(query)+' 삭제">×</span>';chip.addEventListener("click",event=>{if(event.target.closest(".chip-x")){event.stopPropagation();recentSearches=recentSearches.filter(item=>item!==query);localStorage.setItem(recentKey,JSON.stringify(recentSearches));renderRecentSearches();showToast("최근 검색어를 지웠어요.");return}els.searchInput.value=query;runSearchWithDebounce(query)});els.recentSearches.appendChild(chip)})}
    function openPlaylistModal(track){pendingTrack=track;els.modalTitle.textContent=track?"플리에 담기":"새 플리 만들기";els.modalClipTitle.textContent=track?track.title:"이름을 정하고 새 플리를 만들어보세요.";els.modalNewName.value="";els.modalNewName.placeholder=track?"새 플리 이름":"플리 이름";els.modalNewBtn.textContent=track?"만들고 담기":"만들기";renderModalPlaylists();els.playlistModal.classList.add("show");els.playlistModal.setAttribute("aria-hidden","false");setTimeout(()=>els.modalNewName.focus(),80)}
    function closePlaylistModal(){pendingTrack=null;els.playlistModal.classList.remove("show");els.playlistModal.setAttribute("aria-hidden","true")}
    function renderModalPlaylists(){els.modalPlaylistList.innerHTML="";if(!pendingTrack){els.modalPlaylistList.innerHTML='<div class="empty">아래에 이름을 입력해서 새 플리를 만들 수 있어요.</div>';return}playlists.forEach(pl=>{const btn=document.createElement("button");btn.className="pick";btn.type="button";const exists=pendingTrack&&pl.tracks.some(t=>t.id===pendingTrack.id);btn.innerHTML='<span><span class="title">'+escapeHtml(pl.title)+'</span><span class="meta">'+pl.tracks.length+'개'+(exists?" · 이미 담김":"")+'</span></span><span>'+(exists?"✓":"+")+'</span>';btn.addEventListener("click",()=>{if(pendingTrack)addTrackToPlaylist(pendingTrack,pl)});els.modalPlaylistList.appendChild(btn)})}
    function addTrackToPlaylist(track,target){if(!track||!target)return;if(target.tracks.some(t=>t.id===track.id)){showToast("이미 그 플리에 담겨 있어요.");closeSearch();closePlaylistModal();return}const wasEmpty=target.tracks.length===0;target.tracks.push(track);if(wasEmpty)target.current=0;if(target.id===activePlaylistId){tracks=target.tracks;current=target.current;saveTracks();render(wasEmpty);renderResults()}else{saveLibrary();renderPlaylists();renderResults()}showToast("'"+target.title+"'에 담았어요.");closeSearch();closePlaylistModal()}
    function addTrack(item,choose=false){const track=normalizeTrack(item);if(!track)return null;if(choose){openPlaylistModal(track);return track;}addTrackToPlaylist(track,activePlaylist());return track}
    function soopSearch(query){const q=normalizeQuery(query);const cached=getCachedResults(q);if(cached){return Promise.resolve(cached)}const running=searchInFlight.get(q);if(running)return running.promise;const promise=new Promise((resolve,reject)=>{const callback="soopSearch_"+Date.now()+"_"+Math.random().toString(36).slice(2);const params=new URLSearchParams({callback,l:"DF",m:"vodSearch",w:"webk",isMobile:"0",szType:"json",c:"UTF-8",v:"5.0",szKeyword:q,nPageNo:"1",nListCnt:"20",szFileType:"CLIP",szTerm:"1year",tab:"VOD",location:"total_search"});const script=document.createElement("script");const timer=setTimeout(()=>{cleanup();reject(new Error("timeout"))},10000);function cleanup(){clearTimeout(timer);delete window[callback];script.remove();searchInFlight.delete(q)}window[callback]=data=>{cleanup();cacheResults(q,data);resolve(data)};script.onerror=()=>{cleanup();reject(new Error("jsonp failed"))};script.src="https://sch.sooplive.com/api.php?"+params.toString();document.head.appendChild(script)});searchInFlight.set(q,{promise}) ;return promise}
    function mapSoopItem(item){
      const id=String(item.title_no||"");
      if(!id)return null;
      const ms=Number(item.vod_duration||0);
      const uploadedAt=parseUploadedAt(item.reg_date||item.regDate||item.regtime||item.regtime_val||item.reg_dt||item.regDateTime||item.create_date||item.createdAt||item.regdate||item.upload_date||item.uploadDate||item.update_date||item.uploadedAt||item.time);
      return{
        id,
        url:"https://vod.sooplive.com/player/"+id,
        title:item.title||item.b_title||"SOOP 클립",
        creator:item.original_user_nick||item.user_nick||"SOOP",
        duration:ms?Math.round(ms/1000):parseTime(item.duration),
        thumb:(item.thumbnail_path||item.mobile_thumbnail_path||item.webp_path||"").replace(/^http:\/\//,"https://"),
        views:item.view_cnt||item.vod_view_cnt||"",
        uploadedAt:uploadedAt||0
      }
    }
    function runSearchWithDebounce(query){clearTimeout(searchDebounceTimer);const q=normalizeQuery(query);if(!q)return;searchDebounceTimer=setTimeout(()=>{searchClips(q)},DEBOUNCE_MS)}
    async function searchClips(query){const q=normalizeQuery(query);if(!q)return;if(q===lastSearchedQuery){renderResults();return}saveRecentSearch(q);els.searchTitle.textContent='"'+q+'" 검색 결과';els.searchMeta.textContent="클립 찾는 중...";els.searchDrawer.classList.add("show");els.results.innerHTML='<div class="empty">클립 찾는 중...</div>';try{const data=await soopSearch(q);lastSearchedQuery=q;lastResults=Array.isArray(data.DATA)?data.DATA.filter(item=>(item.file_type||item.type||"").toUpperCase()==="CLIP").map(mapSoopItem).filter(Boolean):[];if(!lastResults.length){els.searchMeta.textContent="검색 결과 없음";els.results.innerHTML='<div class="empty">맞는 클립을 못 찾았어요.</div>'}else renderResults()}catch(e){const link="https://www.sooplive.com/search?szKeyword="+encodeURIComponent(q);els.searchMeta.textContent="SOOP 검색으로 확인";els.results.innerHTML='<div class="empty">SOOP 검색을 바로 열어 확인해 주세요.<br><br><a class="open" href="'+link+'" target="_blank" rel="noopener">SOOP에서 검색 열기</a></div>'}}
    function next(auto=false){const nextTrack=moveToNextTrack(auto,"next");if(!nextTrack&&tracks.length)showToast("현재 위치가 마지막이라 다음 곡이 없어요.");}
    function prev(auto=false){const prevTrack=moveToPrevTrack(auto,"prev");if(!prevTrack&&tracks.length)showToast("현재 위치가 처음이라 이전 곡이 없어요.");}
    function share(){const url=location.origin+location.pathname+"#"+encode({title:playlistName,tracks});history.replaceState(null,"",url);navigator.clipboard.writeText(url).then(()=>showToast("플리 링크를 복사했어요.")).catch(()=>prompt("아래 링크를 복사해 주세요.",url))}
    function exportPlaylist(){const blob=new Blob([JSON.stringify({title:playlistName,tracks},null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=(playlistName||"ddung-playli").replace(/[\\/:*?"<>|]/g,"_")+".json";a.click();URL.revokeObjectURL(a.href);showToast("플리를 파일로 저장했어요.")}
    function importPlaylist(file){if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const data=JSON.parse(reader.result);const imported=(data.tracks||data).map(normalizeTrack).filter(Boolean);if(!imported.length)throw new Error("empty");playlistName=String(data.title||playlistName||"ddung 플리").slice(0,32);tracks=imported;current=0;saveTracks();render();renderResults();showToast("플리를 불러왔어요.")}catch(e){showToast("불러올 수 없는 파일이에요.")}};reader.readAsText(file)}
    function showToast(message,actionText,actionHandler,duration=1900){els.toast.innerHTML=escapeHtml(message);els.toast.classList.add("show");if(typeof actionText==="string"&&actionText&&typeof actionHandler==="function"){const btn=document.createElement("button");btn.className="toast-action";btn.type="button";btn.textContent=actionText;btn.addEventListener("click",()=>{clearTimeout(els.toast.__timer);els.toast.classList.remove("show");actionHandler()});els.toast.appendChild(btn)}clearTimeout(els.toast.__timer);els.toast.__timer=setTimeout(()=>{els.toast.classList.remove("show")},duration);}
    els.searchForm.addEventListener("submit",event=>{event.preventDefault();runSearchWithDebounce(els.searchInput.value)});
    els.searchClose.addEventListener("click",closeSearch);
    document.addEventListener("keydown",event=>{if(event.key==="Escape"){closeSearch();closePlaylistModal();return}
      const target=event.target;
      if(target.tagName==="INPUT"||target.tagName==="TEXTAREA"||target.isContentEditable)return;
      if(event.code==="Space"){event.preventDefault();if(els.player.paused)els.player.play().catch(()=>{});else els.player.pause()}
      if(event.key==="ArrowRight")next(false);
      if(event.key==="ArrowLeft")prev(false);
      if((event.key==="n"||event.key==="N")&&event.shiftKey)next(false);
      if((event.key==="p"||event.key==="P")&&event.shiftKey)prev(false);
      if(event.key==="s"||event.key==="S"){els.shuffleBtn.click()}
      if(event.key==="r"||event.key==="R"){els.repeatBtn.click()}
    });
    els.player.addEventListener("ended",handleEnded);
    els.player.addEventListener("timeupdate",handleTimeUpdate);
    els.player.addEventListener("play",()=>restartAdvanceFromNow(false));
    els.player.addEventListener("pause",savePlaybackState);
    els.player.addEventListener("error",()=>{if(!tracks.length||advanceLock)return;const active=tracks[current];if(active)showToast("재생 에러 발생 - 다음 클립으로 넘겨요.");if(active)advanceNow("error")});
    window.addEventListener("beforeunload",savePlaybackState);
    els.nextBtn.addEventListener("click",()=>next(false));els.prevBtn.addEventListener("click",prev);els.shuffleBtn.addEventListener("click",()=>{shuffle=!shuffle;syncPlaybackControls();saveLibrary();});els.repeatBtn.addEventListener("click",()=>{cycleRepeatMode();});
    els.shareBtn.addEventListener("click",share);els.railShare.addEventListener("click",share);
    els.clearBtn.addEventListener("click",()=>{tracks=[];current=0;saveTracks();render();renderResults()});
    function createPlaylist(title,activate=true){const name=String(title||"").trim();if(!name)return null;const pl={id:makeId(),title:name.slice(0,32),tracks:[],current:0};const old=activePlaylist();if(old){old.current=current;old.title=playlistName}playlists.unshift(pl);if(activate){activePlaylistId=pl.id;syncActive()}saveLibrary();render();renderResults();showToast("새 플리를 만들었어요.");return pl}
    els.newPlaylistBtn.addEventListener("click",()=>openPlaylistModal(null));
    els.playlistName.addEventListener("input",()=>{playlistName=els.playlistName.value.trim()||"ddung 플리";const pl=activePlaylist();if(pl)pl.title=playlistName;saveTracks()});
    els.playlistSearch.addEventListener("input",()=>{playlistQuery=els.playlistSearch.value;render(false)});
    els.resultSort.addEventListener("change",renderResults);
    if(els.trackSort){els.trackSort.value=trackSortMode;els.trackSort.addEventListener("change",()=>{trackSortMode=els.trackSort.value;localStorage.setItem(trackSortKey,trackSortMode);render(false)})}
    els.onlyStreamerBtn.addEventListener("click",()=>{onlyCurrentStreamer=!onlyCurrentStreamer;renderResults()});
    els.exportBtn.addEventListener("click",exportPlaylist);
    els.importBtn.addEventListener("click",()=>els.importFile.click());
    els.importFile.addEventListener("change",()=>{importPlaylist(els.importFile.files[0]);els.importFile.value=""});
    els.modalClose.addEventListener("click",closePlaylistModal);
    els.playlistModal.addEventListener("click",event=>{if(event.target===els.playlistModal)closePlaylistModal()});
    els.modalNewBtn.addEventListener("click",()=>{const pl=createPlaylist(els.modalNewName.value,!pendingTrack);if(!pl){showToast("플리 이름을 입력해 주세요.");return}if(pendingTrack)addTrackToPlaylist(pendingTrack,pl);else closePlaylistModal()});
    els.modalNewName.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();els.modalNewBtn.click()}});
    els.manualForm.addEventListener("submit",event=>{event.preventDefault();const fd=new FormData(event.currentTarget);const url=cleanUrl(fd.get("url"));const m=url.match(/player\/(\d+)/);const duration=parseTime(fd.get("duration"));if(!m||!duration||!String(fd.get("title")||"").trim()){showToast("주소, 제목, 길이를 확인해 주세요.");return}addTrack({id:m[1],url,title:fd.get("title"),creator:fd.get("creator")||"SOOP",duration,thumb:""});event.currentTarget.reset()});
    function registerWebTools(){const context=document.modelContext;if(!context?.registerTool)return;const report=e=>console.warn("WebMCP tool registration failed",e);Promise.resolve(context.registerTool({name:"read_soop_playlist",title:"플레이리스트 보기",description:"현재 SOOP 클립 플레이리스트를 읽습니다.",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:false},execute(){return{count:tracks.length,currentIndex:tracks.length?current:null,tracks}}})).catch(report);Promise.resolve(context.registerTool({name:"add_soop_clip",title:"SOOP 클립 추가",description:"SOOP 클립을 현재 플레이리스트에 추가합니다.",inputSchema:{type:"object",properties:{url:{type:"string"},title:{type:"string"},creator:{type:"string"},durationSeconds:{type:"integer",minimum:1},thumb:{type:"string"}},required:["url","title","durationSeconds"],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute(input){const track=normalizeTrack({url:input.url,title:input.title,creator:input.creator,duration:input.durationSeconds,thumb:input.thumb});if(!track)throw new Error("올바른 클립 정보가 필요합니다.");addTrack(track);return{added:true,count:tracks.length}}})).catch(report)}
    restoreCache(searchCache,searchCacheKey,SEARCH_MAX_CACHE);
    restoreCache(clipCache,clipCacheKey,CLIP_MAX_CACHE);
    tracks=loadTracks();
    setRepeatMode(localStorage.getItem(repeatModeKey)||"off");
    recentSearches=loadRecentSearches();
    bindSeekElements();
    render();
    renderRecentSearches();
    registerWebTools();
  
