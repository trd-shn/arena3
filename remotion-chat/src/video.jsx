import React from 'react';
import {AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio as MediaAudio} from '@remotion/media';
import story from './phone-story.json';
import {TEMPLATE, getPreset} from './template.config.js';
import {getSkin} from './skins.js';
import WALLPAPERS from './wallpapers.json';

// Shared, word-checked speech timeline. The visual additions never move or trim a spoken turn.
export const FPS = story.fps;
export const VIDEO_DURATION = story.durationInFrames;

const colors = TEMPLATE.colors;

function Glyph({name, size=24, color='currentColor', style={}}) {
  const paths = {
    back: <path d="m15 18-6-6 6-6"/>,
    video: <><rect x="2.5" y="5.5" width="13" height="13" rx="3"/><path d="m15.5 10 5-3v10l-5-3"/></>,
    phone: <path d="M4.2 3.7 8.6 3l2.1 4.5-2.4 2c1.1 2.5 3 4.4 5.5 5.6l2-2.4 4.5 2.1-.8 4.4c-.2 1-1 1.7-2 1.7C10.2 21 3 13.8 3 5.7c0-1 .5-1.8 1.2-2Z"/>,
    dots: <><circle cx="5" cy="12" r="1.25" fill={color} stroke="none"/><circle cx="12" cy="12" r="1.25" fill={color} stroke="none"/><circle cx="19" cy="12" r="1.25" fill={color} stroke="none"/></>,
    info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></>,
    heart: <path d="M12 20.3 4.8 13.4a4.8 4.8 0 0 1 6.8-6.8l.4.4.4-.4a4.8 4.8 0 0 1 6.8 6.8Z"/>,
    thumb: <path d="M7.5 10.5v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zm0 0 3.6-6.7c.3-.6 1-1 1.7-.8 1.2.3 1.9 1.5 1.6 2.7L13.5 9h4.9a2.2 2.2 0 0 1 2.2 2.6l-1.2 7a2.5 2.5 0 0 1-2.5 2H7.5"/>,
    wifi: <><path d="M2 8c6.5-6 13.5-6 20 0M5.5 12c4.4-4 8.6-4 13 0M9 16c2-2 4-2 6 0"/><circle cx="12" cy="19" r="1" fill={color} stroke="none"/></>,
    signal: <path d="M3 19h3v-3H3zm5 0h3v-6H8zm5 0h3V9h-3zm5 0h3V5h-3z" fill={color} stroke="none"/>,
    battery: <><rect x="2" y="6" width="18" height="12" rx="2.4"/><path d="M21 10v4"/><rect x="4.5" y="8.5" width="12" height="7" rx="1" fill={color} stroke="none"/></>,
    smile: <><circle cx="12" cy="12" r="9"/><path d="M8 14c2.3 3 5.7 3 8 0M8.6 9.5h.01M15.4 9.5h.01" strokeLinecap="round"/></>,
    plus: <path d="M12 4v16M4 12h16"/>,
    camera: <><path d="M3 8h4l1.5-2h7L17 8h4v11H3z"/><circle cx="12" cy="13.5" r="3.1"/></>,
    mic: <><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4m-4 0h8"/></>,
    send: <path d="m3 21 19-9L3 3l2.5 7.5L14 12l-8.5 1.5z"/>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} style={{display:'block',flexShrink:0,...style}} fill="none" stroke={color} strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function StatusBar({time,hasNotification,skin}) {
  return <div style={{height:45,background:skin.statusBg,display:'flex',alignItems:'center',padding:'0 38px',gap:10,color:skin.statusInk,fontSize:20,fontWeight:650,letterSpacing:'-.5px'}}>
    <span>{time}</span>
    {hasNotification && <div style={{display:'flex',alignItems:'center',gap:4,marginLeft:8,opacity:.75}}><span style={{width:15,height:15,border:'1.8px solid currentColor',borderRadius:5,display:'grid',placeItems:'center',fontSize:9,lineHeight:1}}><svg viewBox="0 0 12 12" width="9" height="9" aria-hidden="true"><path d="M2.5 9.5L9.5 2.5M4 2.5h5.5V8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></span><span style={{height:5,width:5,borderRadius:'50%',background:skin.accent}}/></div>}
    <div style={{flex:1}}/>
    <Glyph name="signal" size={21}/><Glyph name="wifi" size={21}/>
    <span style={{fontSize:17,marginLeft:2}}>84</span><Glyph name="battery" size={22}/>
  </div>;
}

function DefaultAvatar() {
  return <svg viewBox="0 0 63 63" width="100%" height="100%" aria-hidden="true"><rect width="63" height="63" fill="#dfe5e7"/><path d="M31.5 31.5c6.2 0 11.2-5 11.2-11.2S37.7 9.1 31.5 9.1s-11.2 5-11.2 11.2 5 11.2 11.2 11.2zm0 5.6c-7.5 0-22.4 3.8-22.4 11.2v5.6h44.8v-5.6c0-7.4-14.9-11.2-22.4-11.2z" fill="#aebac1"/></svg>;
}

function ChatHeader({typing,contactName='Ali',avatarSrc='assets/ali-avatar.jpg',skin}) {
  const compact=skin.composerKind!=='whatsapp';
  return <div style={{height:98,background:skin.headerBg,borderBottom:`1px solid ${skin.headerLine}`,boxShadow:skin.headerShadow,display:'flex',alignItems:'center',padding:'0 34px',gap:compact?12:15,zIndex:3,position:'relative'}}>
    <Glyph name="back" size={35} color={skin.backInk} style={{marginRight:-8}}/>
    <div style={{width:compact?56:63,height:compact?56:63,borderRadius:'50%',background:skin.avatarBg,boxShadow:`0 0 0 2px ${skin.avatarRing}`,flexShrink:0,position:'relative'}}>
      <div style={{width:'100%',height:'100%',borderRadius:'50%',overflow:'hidden'}}>
        {avatarSrc?<Img src={staticFile(avatarSrc)} style={{width:'100%',height:'100%',objectFit:'cover'}} />:<DefaultAvatar/>}
      </div>
      {skin.activeDot&&<span style={{position:'absolute',right:-1,bottom:1,width:15,height:15,borderRadius:'50%',background:'#31a24c',border:`2.5px solid ${skin.headerBg}`}}/>}
    </div>
    <div style={{flex:1,minWidth:0}}>
      <div style={{fontSize:compact?26:28,letterSpacing:'-.7px',lineHeight:1.16,fontWeight:compact?700:650,color:skin.nameInk}}>{contactName}</div>
      <div style={{fontSize:17,marginTop:3,color:typing?skin.activeInk:skin.subInk,fontWeight:typing?600:400}}>{typing?skin.typingText:skin.onlineText}</div>
    </div>
    {skin.headerIcons.map((ic,i)=><Glyph key={ic} name={ic} size={ic==='dots'?27:28} color={skin.iconInk} style={{marginRight:i<skin.headerIcons.length-1?9:0}}/>)}
  </div>;
}

function CheckMarks({delivered,read,skin}) {
  const stroke=read?skin.readBlue:skin.tickGray;
  return <svg aria-hidden="true" width={delivered?29:18} height="16" viewBox="0 0 29 16" fill="none" style={{display:'block',marginTop:1}}>
    <path d="m1.7 8.3 4.2 4 8.5-9.1" stroke={stroke} strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round" />
    {delivered&&<path d="m8.7 8.2 4.3 4.1 12-10.5" stroke={stroke} strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round" />}
  </svg>;
}

const EMOJI_RE=/([\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}][\u{FE0E}\u{FE0F}]?(?:\u200D[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}][\u{FE0E}\u{FE0F}]?)*)/gu;
const emojiCp=t=>[...t].filter(c=>c!=='\uFE0F'&&c!=='\uFE0E').map(c=>c.codePointAt(0).toString(16)).join('-');
function EmojiImg({token,size='1.15em',style={}}) {
  return <Img src={staticFile(`assets/emoji/${emojiCp(token)}.svg`)} style={{width:size,height:size,verticalAlign:'-0.18em',display:'inline-block',margin:'0 1px',...style}}/>;
}
function renderRichText(text) {
  return text.split(EMOJI_RE).map((part,i)=>part.length>0&&part.codePointAt(0)>0x2500&&!['◈','↗'].includes(part)?<EmojiImg key={i} token={part}/>:part);
}

function Bubble({outMetaInk,message,frame,preset,skin,isLastOut,avatarSrc}) {
  const {fps}=useVideoConfig();
  const age=Math.max(0,frame-message.startFrame);
  const arrival=spring({frame:age,fps,config:{damping:19,stiffness:215,mass:.55}});
  const opacity=interpolate(age,[0,8],[0,1],{extrapolateRight:'clamp'});
  const outgoing=message.side==='out';
  const bg=outgoing?skin.outBg:skin.inBg;
  const ink=outgoing?skin.outInk:skin.inInk;
  const showSeen=skin.metaLayout==='below'&&outgoing&&isLastOut&&age>=TEMPLATE.deliveredAfterFrames;
  return <div style={{alignSelf:outgoing?'flex-end':'flex-start',maxWidth:`${Math.round(preset.maxBubbleRatio*100)}%`,minWidth:skin.metaLayout==='inside'?160:90,position:'relative',transform:`translateY(${Math.round((1-arrival)*18)}px) scale(${.985+.015*arrival})`,transformOrigin:outgoing?'right bottom':'left bottom',opacity,filter:skin.bubbleShadow,marginLeft:!outgoing&&skin.incomingAvatar?38:0}}>
    {!outgoing&&skin.incomingAvatar&&<div style={{position:'absolute',left:-38,bottom:2,width:29,height:29,borderRadius:'50%',overflow:'hidden',background:skin.avatarBg}}>{avatarSrc?<Img src={staticFile(avatarSrc)} style={{width:'100%',height:'100%',objectFit:'cover'}}/>:<DefaultAvatar/>}</div>}
    {skin.tail&&<div style={{position:'absolute',top:0,[outgoing?'right':'left']:-7,width:17,height:16,background:bg,clipPath:outgoing?'polygon(0 0,100% 0,0 100%)':'polygon(0 0,100% 0,100% 100%)'}}/>}
    <div style={{position:'relative',background:bg,borderRadius:outgoing?skin.radiusOut:skin.radiusIn,padding:skin.bubblePadding,color:ink}}>
      <div style={{fontSize:preset.fontSize,lineHeight:Number((preset.lineHeightPx/preset.fontSize).toFixed(3)),fontWeight:400,letterSpacing:skin.metaLayout==='inside'?'-.38px':'-.2px',overflowWrap:'break-word'}}>{renderRichText(message.text)}</div>
      {skin.metaLayout==='inside'&&<div style={{height:22,display:'flex',alignItems:'end',justifyContent:'flex-end',gap:5,color:outgoing?skin.outMetaInk:skin.metaInk,marginTop:3,fontSize:16,fontWeight:400,lineHeight:1}}><span>{message.time}</span>{outgoing&&<CheckMarks delivered={age>=TEMPLATE.deliveredAfterFrames} read={age>=TEMPLATE.readAfterFrames} skin={skin}/>}</div>}
    </div>
    {skin.metaLayout==='below'&&outgoing&&isLastOut&&<div style={{height:18,marginTop:3,textAlign:'right',fontSize:13,fontWeight:500,color:outMetaInk||skin.outMetaInk,opacity:showSeen?1:0,lineHeight:'15px'}}>{showSeen?`Görüldü ${message.time}`:''}</div>}
  </div>;
}

function TypingBubble({frame,skin}) {
  return <div style={{alignSelf:'flex-start',background:skin.typingBg,height:49,width:89,borderRadius:skin.tail?'4px 19px 19px 19px':'22px',boxShadow:skin.tail?'0 2px 4px #303d2814':'none',display:'flex',alignItems:'center',justifyContent:'center',gap:6,position:'relative',marginTop:1,marginLeft:skin.incomingAvatar?38:1}}>
    {skin.tail&&<div style={{position:'absolute',left:-7,top:0,width:15,height:13,background:skin.typingBg,clipPath:'polygon(0 0,100% 0,100% 100%)'}}/>}
    {[0,1,2].map((index)=>{const cycle=(frame-index*6)*.27; const lift=Math.max(0,Math.sin(cycle))*5;return <span key={index} style={{width:9,height:9,borderRadius:'50%',background:skin.typingDot,transform:`translateY(-${lift}px)`,opacity:.56+Math.max(0,Math.sin(cycle))*.43}}/>;})}
  </div>;
}

function Composer({next,frame,skin}) {
  const composing=next?.side==='out' && next.startFrame-frame<=TEMPLATE.typingLeadFrames && next.startFrame-frame>0;
  const typed=composing?next.text.slice(0,Math.max(1,Math.min(29,Math.round((32-(next.startFrame-frame))/32*29)))):'';
  const textNode=<span style={{flex:1,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'clip',color:composing?skin.inputInk:skin.placeholderInk,fontSize:composing?19:20}}>{composing?<>{typed}<span style={{color:skin.caret,opacity:frame%17<10?1:.25}}>|</span></>:skin.placeholder}</span>;

  if(skin.composerKind==='instagram'){
    return <div style={{height:90,position:'absolute',bottom:26,left:0,right:0,background:skin.composerBg,display:'flex',alignItems:'center',padding:'10px 34px',borderTop:`1px solid ${skin.composerLine}`,zIndex:4}}>
      <div style={{height:58,flex:1,background:skin.inputBg,border:`1.5px solid ${skin.inputBorder}`,borderRadius:30,display:'flex',alignItems:'center',gap:12,padding:'0 16px',overflow:'hidden'}}>
        <Glyph name="smile" size={27} color={skin.composerIcon}/>
        {textNode}
        {composing
          ? <span style={{color:skin.accent,fontWeight:700,fontSize:19,flexShrink:0}}>Gönder</span>
          : <div style={{display:'flex',gap:14,alignItems:'center',flexShrink:0}}><Glyph name="mic" size={24} color={skin.composerIcon}/><Glyph name="camera" size={25} color={skin.composerIcon}/><Glyph name="heart" size={25} color={skin.composerIcon}/></div>}
      </div>
    </div>;
  }

  if(skin.composerKind==='messenger'){
    return <div style={{height:90,position:'absolute',bottom:26,left:0,right:0,background:skin.composerBg,display:'flex',alignItems:'center',gap:12,padding:'10px 34px',borderTop:`1px solid ${skin.composerLine}`,zIndex:4}}>
      <Glyph name="camera" size={28} color={skin.composerIcon}/>
      <div style={{height:54,flex:1,background:skin.inputBg,borderRadius:28,display:'flex',alignItems:'center',gap:10,padding:'0 16px',overflow:'hidden'}}>
        {textNode}
        <Glyph name="smile" size={25} color={skin.composerIcon}/>
      </div>
      <Glyph name={composing?'send':'thumb'} size={29} color={skin.composerIcon}/>
    </div>;
  }

  return <div style={{height:90,position:'absolute',bottom:26,left:0,right:0,background:skin.composerBg,display:'flex',alignItems:'center',gap:13,padding:'10px 34px',borderTop:`1px solid ${skin.composerLine}`,zIndex:4}}>
    <Glyph name="plus" size={29} color={skin.composerIcon} style={{marginRight:2}}/>
    <div style={{height:57,flex:1,background:skin.inputBg,borderRadius:31,display:'flex',alignItems:'center',gap:10,padding:'0 17px',boxShadow:'0 1px 2px #28382d10',overflow:'hidden',color:skin.placeholderInk,fontSize:20}}>
      <Glyph name="smile" size={25} color={skin.composerIcon}/>
      {textNode}
      {!composing&&<Glyph name="camera" size={25} color={skin.composerIcon}/>}
    </div>
    <div style={{width:53,height:53,borderRadius:'50%',background:skin.accent,display:'grid',placeItems:'center',boxShadow:'0 2px 4px #08735522'}}><Glyph name={composing?'send':'mic'} size={26} color="#fff" /></div>
  </div>;
}

function estimateLines(text,preset,skin) {
  const maxUnits=preset.maxLineUnits-(skin.incomingAvatar?1.5:0)-(skin.metaLayout==='below'?1.5:0);
  const weight=ch=>{
    if(ch.codePointAt(0)>0xffff) return 1.35;
    if(' ilıtfj.,;:!\'’'.includes(ch)) return 0.62;
    if(ch===' ') return 0.52;
    if(ch===ch.toUpperCase()&&ch!==ch.toLowerCase()) return 1.28;
    if('mwMWğĞüÜşŞöÖçÇ'.includes(ch)) return 1.12;
    return 1.0;
  };
  let lines=1,cur=0;
  for(const word of text.split(/\s+/)){
    const w=[...word].reduce((a,c)=>a+weight(c),0);
    const space=cur>0?0.52:0;
    if(cur+space+w>maxUnits&&cur>0){lines++;cur=w;}
    else cur+=space+w;
  }
  return lines;
}

function lastOutIndex(list) {
  for(let i=list.length-1;i>=0;i--) if(list[i].side==='out') return i;
  return -1;
}

function estimateStackHeight(list,preset,skin,withTyping) {
  if(!list.length&&!withTyping) return 0;
  const gap=TEMPLATE.gap;
  const lastOut=skin.metaLayout==='below'?lastOutIndex(list):-1;
  const padV=skin.metaLayout==='inside'?preset.bubbleMetaPx:24;
  let h=list.reduce((sum,m,i)=>sum+Math.round(estimateLines(m.text,preset,skin)*preset.lineHeightPx+padV+(i===lastOut?19:0)),0);
  if(list.length) h+=(list.length-1)*gap;
  if(withTyping) h+=(list.length?gap:0)+49;
  return h;
}

function resolveWallpaper(wallpaper,skin) {
  if(!wallpaper||wallpaper==='default') {
    return skin.defaultWallpaper?{src:staticFile(skin.defaultWallpaper),tile:true}:null;
  }
  const found=WALLPAPERS.find(w=>w.id===wallpaper);
  if(found) return {src:staticFile(found.src),tile:false};
  if(/\.(jpg|jpeg|png|webp)$/i.test(wallpaper)) return {src:staticFile(wallpaper),tile:false};
  return skin.defaultWallpaper?{src:staticFile(skin.defaultWallpaper),tile:true}:null;
}

function Thread({frame,visible,typing,preset,next,skin,wallpaper,wallpaperDim,wallpaperVeil,avatarSrc}) {
  const {fps}=useVideoConfig();
  const gap=TEMPLATE.gap;
  const showEncryption=skin.encryption&&visible.length<4;
  const baseTop=preset.messageTop-preset.topChrome;
  const clipTop=showEncryption?Math.max(baseTop,146):baseTop;
  const viewportH=Math.max(120,preset.messageBottom-preset.topChrome-clipTop);
  const currH=estimateStackHeight(visible,preset,skin,typing);
  const currScroll=Math.max(0,currH-viewportH);
  const lastOut=skin.metaLayout==='below'?lastOutIndex(visible):-1;
  const wp=resolveWallpaper(wallpaper,skin);

  let shiftY=0;
  let changeFrame=0,prevH=currH;
  const newest=visible.at(-1);
  if(typing&&next&&next.startFrame-frame<=TEMPLATE.typingLeadFrames){
    changeFrame=Math.max(0,next.startFrame-TEMPLATE.typingLeadFrames);
    prevH=estimateStackHeight(visible,preset,skin,false);
  }else if(newest&&frame>=newest.startFrame){
    changeFrame=newest.startFrame;
    prevH=estimateStackHeight(visible.slice(0,-1),preset,skin,newest.side==='in');
  }
  const prevScroll=Math.max(0,prevH-viewportH);
  const delta=currScroll-prevScroll;
  if(delta!==0&&frame>=changeFrame&&frame-changeFrame<28){
    const sp=spring({frame:frame-changeFrame,fps,config:{damping:21,stiffness:220,mass:.55}});
    shiftY=(1-sp)*delta;
  }

  const topFade=wp&&!wp.tile
    ? `linear-gradient(${wallpaperVeil==='light'?'rgba(255,255,255,.55)':'rgba(0,0,0,.55)'} 0%, ${wallpaperVeil==='light'?'rgba(255,255,255,0)':'rgba(0,0,0,0)'})`
    : skin.topFade;

  return <div style={{position:'absolute',top:preset.topChrome,bottom:preset.bottomChrome,left:0,right:0,overflow:'hidden',background:skin.paper,backgroundImage:wp?.tile?`url("${wp.src}")`:undefined,backgroundSize:wp?.tile?skin.wallpaperTile:undefined}}>
    {wp&&!wp.tile&&<>
      <Img src={wp.src} style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'cover'}}/>
      {wallpaperDim>0&&<div style={{position:'absolute',inset:0,background:wallpaperVeil==='light'?`rgba(255,255,255,${wallpaperDim})`:`rgba(0,0,0,${wallpaperDim})`}}/>}
    </>}
    <div style={{position:'absolute',top:20,left:0,right:0,display:'flex',flexDirection:'column',alignItems:'center',gap:15,zIndex:4,pointerEvents:'none'}}>
      <div style={{padding:'8px 18px',background:skin.pillBg,color:skin.pillInk,fontSize:17,fontWeight:600,letterSpacing:'.02em',borderRadius:10,boxShadow:skin.pillShadow}}>{skin.todayText}</div>
      {showEncryption&&<div style={{width:500,padding:'13px 16px',borderRadius:10,background:skin.encBg,boxShadow:'0 1px 1px #4c461716',textAlign:'center',fontSize:16,lineHeight:1.3,color:skin.encInk}}><span style={{color:skin.encIcon,marginRight:5}}>◈</span> Bu sohbetteki mesajlar ve aramalar uçtan uca şifrelidir.</div>}
    </div>
    <div style={{position:'absolute',left:0,right:0,top:clipTop,height:viewportH,overflow:'hidden',padding:`0 ${preset.paddingRight}px 0 ${preset.paddingLeft}px`,zIndex:2}}>
      <div style={{height:'100%',display:'flex',flexDirection:'column',justifyContent:'flex-end',gap,transform:shiftY?`translateY(${shiftY}px)`:undefined}}>
        {visible.map((m,i)=><Bubble outMetaInk={wp&&!wp.tile?(wallpaperVeil==='light'?'#4b5563':'#d1d5db'):skin.outMetaInk} key={m.id} message={m} frame={frame} preset={preset} skin={skin} isLastOut={i===lastOut} avatarSrc={avatarSrc}/>)}
        {typing&&<TypingBubble frame={frame} skin={skin}/>}
      </div>
    </div>
    <div style={{position:'absolute',top:clipTop-1,left:0,right:0,height:24,background:topFade,zIndex:3,pointerEvents:'none'}}/>
  </div>;
}

function SafeGuides({preset}) {
  const u=preset.unsafe;
  if(!u) return null;
  const label={fontSize:15,fontWeight:800,letterSpacing:'.06em',color:'#ffb3b3',textAlign:'center',textShadow:'0 1px 3px #000'};
  return <div style={{position:'absolute',inset:0,zIndex:20,pointerEvents:'none',fontFamily:'Arial, sans-serif'}}>
    <div style={{position:'absolute',top:0,left:0,right:0,height:u.top,background:'rgba(220,38,38,.30)',borderBottom:'2px dashed #ef4444',display:'flex',alignItems:'flex-end',justifyContent:'center',paddingBottom:3}}><span style={{...label,fontSize:11,background:'rgba(127,29,29,.8)',padding:'2px 8px',borderRadius:6}}>ÜST ARAYÜZ ALANI (0–{u.top})</span></div>
    <div style={{position:'absolute',top:u.bottom,left:0,right:0,bottom:0,background:'rgba(220,38,38,.34)',borderTop:'2px dashed #ef4444',display:'flex',flexDirection:'column',alignItems:'center',paddingTop:12,gap:6}}>
      <span style={label}>@profil adın · Açıklama metni · ♫ Ses adı</span>
      <span style={{...label,fontSize:13,color:'#ffd5d5'}}>ALT AÇIKLAMA ALANI ({u.bottom}–1280) — MESAJ YOK</span>
    </div>
    <div style={{position:'absolute',left:u.rightRailX,right:0,top:u.rightRailTop,height:u.bottom-u.rightRailTop,background:'rgba(220,38,38,.28)',borderLeft:'2px dashed #ef4444',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'space-evenly'}}>
      {['♥','💬','↗','⋯'].map(ic=><div key={ic} style={{width:46,height:46,borderRadius:'50%',background:'rgba(0,0,0,.35)',display:'grid',placeItems:'center',color:'#fff',fontSize:24}}>{ic==='💬'?<EmojiImg token={ic} size='24px' style={{margin:0,verticalAlign:0}}/>:ic}</div>)}
    </div>
    <div style={{position:'absolute',left:preset.paddingLeft,right:preset.paddingRight,top:preset.messageTop,bottom:1280-preset.messageBottom,border:'2px solid rgba(34,197,94,.85)',borderRadius:8}}/>
  </div>;
}

export const ChatVideo=({dialogueSrc='audio/phone-master.wav',storyData=story,uiSounds=true,contactName='Ali',showSafeGuides=false,useMediaAudio=false,platform:platformProp,theme:themeProp,wallpaper:wallpaperProp,wallpaperDim:dimProp,wallpaperVeil:veilProp,muteAudio=false})=>{
  const UniversalAudio=useMediaAudio?MediaAudio:Audio;
  const frame=useCurrentFrame();
  const messages=storyData.messages;
  const masterSrc=storyData.masterAudio||dialogueSrc;
  const preset=getPreset(storyData);
  const platform=platformProp??storyData.platform??'whatsapp';
  const theme=themeProp??storyData.theme??'light';
  const skin=getSkin(platform,theme);
  const wallpaper=wallpaperProp??storyData.wallpaper??'default';
  const wallpaperDim=Math.max(0,Math.min(0.85,dimProp??storyData.wallpaperDim??(theme==='dark'?0.55:skin.defaultDim)));
  const wallpaperVeil=veilProp??storyData.wallpaperVeil??(theme==='dark'?'dark':'light');
  const visible=messages.filter(m=>frame>=m.startFrame);
  const next=messages.find(m=>frame<m.startFrame);
  const typing=Boolean(next?.side==='in'&&next.startFrame-frame<=TEMPLATE.typingLeadFrames);
  const currentTime=visible.at(-1)?.time || messages[0]?.time || '03:14';
  const recentIncoming=visible.at(-1)?.side==='in'&&frame-visible.at(-1).startFrame<60;
  const revealMsg=[...visible].reverse().find(m=>m.revealContact);
  const activeName=revealMsg?.revealContact?.name ?? storyData.contactName ?? contactName;
  const defaultAvatar=storyData.contactAvatar!==undefined?storyData.contactAvatar:'assets/ali-avatar.jpg';
  const activeAvatar=revealMsg?(revealMsg.revealContact.avatar??null):defaultAvatar;
  return <AbsoluteFill style={{background:skin.paper,fontFamily:skin.fontFamily,overflow:'hidden'}}>
    <StatusBar time={currentTime} hasNotification={recentIncoming} skin={skin}/>
    <ChatHeader typing={typing} contactName={activeName} avatarSrc={activeAvatar} skin={skin}/>
    <Thread frame={frame} visible={visible} typing={typing} preset={preset} next={next} skin={skin} wallpaper={wallpaper} wallpaperDim={wallpaperDim} wallpaperVeil={wallpaperVeil} avatarSrc={activeAvatar}/>
    {showSafeGuides&&<SafeGuides preset={preset}/>}
    <Composer next={next} frame={frame} skin={skin}/>
    <div style={{height:26,position:'absolute',bottom:0,left:0,right:0,display:'grid',placeItems:'center',background:skin.homeBg,zIndex:5}}><div style={{width:112,height:5,borderRadius:10,background:skin.homeBar}}/></div>
    {masterSrc&&!muteAudio&&<UniversalAudio src={staticFile(masterSrc)} />}
    {uiSounds&&!storyData.masterAudioIncludesUi&&messages.map(m=><Sequence key={`sound-${m.id}`} from={m.startFrame} durationInFrames={14}><UniversalAudio src={staticFile(m.side==='out'?'audio/soft-send.wav':'audio/soft-receive.wav')} volume={m.side==='out' ? 0.15 : 0.17}/></Sequence>)}
  </AbsoluteFill>;
};
