// Locked visual template for ALL WhatsApp dialogue shorts.
// New stories only change <story>.json + voices; they never change design tokens here.

export const TEMPLATE = {
  width: 720,
  height: 1280,
  fps: 30,
  colors: {
    ink: '#172621',
    muted: '#8a9892',
    green: '#087a58',
    outgoing: '#d9fdd3',
    incoming: '#ffffff',
    paper: '#efeae2',
    header: '#fbfcfa',
    line: '#e7ebe7',
    blue: '#51a8d4',
  },
  statusBarHeight: 45,
  headerHeight: 98,
  composerHeight: 90,
  homeBarHeight: 26,
  bubbleRadius: 13,
  gap: 10,
  deliveredAfterFrames: 13,
  readAfterFrames: 39,
  typingLeadFrames: 20,
  composeLeadFrames: 30,
  maxVisibleBubbles: 50, // no artificial bubble cap; thread scrolls under BUGÜN
};

// Platform overlays at 720x1280 (Reels / TikTok / Shorts):
// - top: 0..200      -> back/Reels title, Following/For You, search icons
// - bottom: 948..1280 -> profile handle, caption, audio track, Shorts channel bar
// - right: 606..720   -> like / comment / share / more action rail
export const SAFE_PRESETS = {
  reels: {
    topChrome: TEMPLATE.statusBarHeight + TEMPLATE.headerHeight, // 143
    bottomChrome: TEMPLATE.composerHeight + TEMPLATE.homeBarHeight, // 116
    messageTop: 206,      // fills right up under BUGÜN badge (~166..200), then scrolls
    messageBottom: 944,   // no bubble below y=944 (336px clear for captions/profile)
    paddingLeft: 34,
    paddingRight: 122,    // outgoing bubbles end at x<=606: clear of right action rail (incl. bubble tail)
    fontSize: 23,
    lineHeightPx: 30,
    bubbleMetaPx: 47,
    maxLineUnits: 37.5,
    maxBubbleRatio: 0.92,
    unsafe: {top: 200, bottom: 948, rightRailX: 606, rightRailTop: 460},
  },
  full: {
    topChrome: TEMPLATE.statusBarHeight + TEMPLATE.headerHeight,
    bottomChrome: TEMPLATE.composerHeight + TEMPLATE.homeBarHeight,
    messageTop: 206,
    messageBottom: 1132,
    paddingLeft: 38,
    paddingRight: 38,
    fontSize: 25,
    lineHeightPx: 33,
    bubbleMetaPx: 47,
    maxLineUnits: 43.5,
    maxBubbleRatio: 0.82,
    unsafe: null,
  },
};

export const getPreset = (storyData) => SAFE_PRESETS[storyData?.preset || 'reels'] || SAFE_PRESETS.reels;
