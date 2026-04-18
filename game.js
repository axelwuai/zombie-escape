const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const body = document.body;
const root = document.documentElement;
const viewportMeta = document.getElementById("viewportMeta");
const shell = document.querySelector(".shell");
const hudCard = document.querySelector(".hud-card");

const overlay = document.getElementById("overlay");
const startButton = document.getElementById("startButton");
const continueLevelButton = document.getElementById("continueLevelButton");
const panelBadge = document.getElementById("panelBadge");
const panelTitle = document.getElementById("panelTitle");
const panelText = document.getElementById("panelText");
const deviceHint = document.getElementById("deviceHint");
const touchControls = document.getElementById("touchControls");
const gameArea = document.getElementById("gameArea");
const tipsSection = document.getElementById("tipsSection");

const healthText = document.getElementById("healthText");
const ammoText = document.getElementById("ammoText");
const levelText = document.getElementById("levelText");
const zombieText = document.getElementById("zombieText");
const scoreText = document.getElementById("scoreText");
const weaponText = document.getElementById("weaponText");
const timeText = document.getElementById("timeText");
const missionText = document.getElementById("missionText");
const statusText = document.getElementById("statusText");
const joystickBase = document.getElementById("joystickBase");
const joystickKnob = document.getElementById("joystickKnob");
const shootButton = document.getElementById("shootButton");
const reloadButton = document.getElementById("reloadButton");
const pauseButton = document.getElementById("pauseButton");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const keysDown = new Set();
const capabilityQueries = {
  coarse: window.matchMedia("(pointer: coarse)"),
  fine: window.matchMedia("(pointer: fine)"),
  anyCoarse: window.matchMedia("(any-pointer: coarse)"),
  hover: window.matchMedia("(hover: hover)"),
  anyHover: window.matchMedia("(any-hover: hover)")
};

let animationFrameId = 0;
let layoutFrameId = 0;
let lastTick = 0;
let mousePosition = { x: WIDTH / 2, y: HEIGHT / 2 };
let audioContext = null;
let musicTimer = 0;
let nextMusicAt = 0;
let joystickPointerId = null;
let lastTouchEndAt = 0;
let lockedScrollTop = 0;
let overlayActions = { primary: "start", secondary: "none" };
const touchMove = { x: 0, y: 0, active: false };
let inputProfile = {
  touchSupport: false,
  coarsePointer: false,
  finePointer: true,
  canHover: true,
  touchControlsEnabled: false
};
const viewportPresets = {
  default: "width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover",
  locked: "width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover"
};

const musicThemes = {
  calm: {
    tempo: 88,
    bass: ["C2", "G2", "A2", "G2"],
    lead: ["E4", "G4", "A4", "G4", "E4", "D4", "C4", "D4"],
    wave: "triangle"
  },
  hunt: {
    tempo: 104,
    bass: ["D2", "D2", "F2", "G2"],
    lead: ["A4", "G4", "A4", "C5", "A4", "G4", "F4", "G4"],
    wave: "sawtooth"
  },
  panic: {
    tempo: 124,
    bass: ["E2", "E2", "G2", "B1"],
    lead: ["E5", "D5", "E5", "G5", "E5", "D5", "B4", "D5"],
    wave: "square"
  },
  nightmare: {
    tempo: 142,
    bass: ["F2", "E2", "D2", "C2"],
    lead: ["A4", "C5", "B4", "D5", "C5", "E5", "D5", "F5"],
    wave: "sawtooth"
  },
  finale: {
    tempo: 156,
    bass: ["G1", "G1", "Bb1", "D2"],
    lead: ["G5", "F5", "G5", "Bb5", "A5", "G5", "F5", "D5"],
    wave: "square"
  }
};

const noteFrequencies = {
  C2: 65.41,
  D2: 73.42,
  E2: 82.41,
  F2: 87.31,
  G2: 98.0,
  A2: 110.0,
  B1: 61.74,
  Bb1: 58.27,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  Bb5: 932.33
};

function detectInputProfile() {
  const touchSupport = navigator.maxTouchPoints > 0 || "ontouchstart" in window;
  const coarsePointer = capabilityQueries.coarse.matches || capabilityQueries.anyCoarse.matches;
  const finePointer = capabilityQueries.fine.matches;
  const canHover = capabilityQueries.hover.matches || capabilityQueries.anyHover.matches;
  const touchControlsEnabled = touchSupport && (coarsePointer || !finePointer || !canHover);

  return {
    touchSupport,
    coarsePointer,
    finePointer,
    canHover,
    touchControlsEnabled
  };
}

function getControlGuideText() {
  if (inputProfile.touchControlsEnabled) {
    return "iPad 模式：左下摇杆移动，右下射击，右上暂停，右侧换弹。";
  }
  return "桌面模式：WASD 移动，鼠标瞄准，点击或空格射击，R 换弹，P 暂停。";
}

function shouldLockTouchViewport() {
  return inputProfile.touchControlsEnabled && (state.screen === "playing" || state.screen === "paused");
}

function applyViewportMode(locked) {
  if (!viewportMeta) {
    return;
  }
  viewportMeta.setAttribute("content", locked ? viewportPresets.locked : viewportPresets.default);
}

function lockPageScroll() {
  if (body.classList.contains("scroll-lock")) {
    return;
  }
  lockedScrollTop = 0;
  window.scrollTo(0, 0);
  root.classList.add("scroll-lock");
  body.classList.add("scroll-lock");
  body.style.top = "0";
  requestAnimationFrame(() => {
    window.scrollTo(0, 0);
  });
}

function unlockPageScroll() {
  if (!body.classList.contains("scroll-lock")) {
    return;
  }
  body.classList.remove("scroll-lock");
  root.classList.remove("scroll-lock");
  body.style.top = "";
  window.scrollTo(0, lockedScrollTop);
}

function updateInteractionLocks() {
  const locked = shouldLockTouchViewport();
  applyViewportMode(locked);
  if (locked) {
    lockPageScroll();
    return;
  }
  unlockPageScroll();
}

function clearGameViewportLayout() {
  gameArea.style.height = "";
  canvas.style.width = "";
  canvas.style.height = "";
  touchControls.style.width = "";
  touchControls.style.height = "";
  touchControls.style.left = "";
  touchControls.style.right = "";
  touchControls.style.top = "";
  touchControls.style.bottom = "";
  touchControls.style.transform = "";
}

function getViewportSize() {
  if (window.visualViewport) {
    return {
      width: window.visualViewport.width,
      height: window.visualViewport.height
    };
  }

  return {
    width: window.innerWidth,
    height: window.innerHeight
  };
}

function updateGameViewportLayout() {
  const touchGameActive = inputProfile.touchControlsEnabled && (state.screen === "playing" || state.screen === "paused");
  if (!touchGameActive) {
    clearGameViewportLayout();
    return;
  }

  const viewport = getViewportSize();
  const gameRect = gameArea.getBoundingClientRect();
  const hudRect = hudCard.getBoundingClientRect();
  const shellStyles = window.getComputedStyle(shell);
  const shellBottomPadding = parseFloat(shellStyles.paddingBottom) || 0;
  const visualOffsetTop = window.visualViewport ? window.visualViewport.offsetTop : 0;
  const gameTopInViewport = Math.max(0, gameRect.top - visualOffsetTop);
  const touchLandscape = body.classList.contains("touch-landscape");
  const overlayHudReserve = touchLandscape ? 8 : Math.ceil(hudRect.height * 0.04);
  const spareSpace = overlayHudReserve + shellBottomPadding;
  const availableHeight = Math.max(220, viewport.height - gameTopInViewport - spareSpace);
  const availableWidth = Math.max(280, gameRect.width);
  const widthLimitedHeight = (availableWidth * HEIGHT) / WIDTH;
  const targetHeight = Math.floor(Math.min(availableHeight, widthLimitedHeight));
  const targetWidth = Math.floor((targetHeight * WIDTH) / HEIGHT);

  gameArea.style.height = `${targetHeight}px`;
  canvas.style.width = `${targetWidth}px`;
  canvas.style.height = `${targetHeight}px`;
  touchControls.style.width = `${targetWidth}px`;
  touchControls.style.height = `${targetHeight}px`;
  touchControls.style.left = "50%";
  touchControls.style.right = "auto";
  touchControls.style.top = "0";
  touchControls.style.bottom = "auto";
  touchControls.style.transform = "translateX(-50%)";

  // If the compact HUD still grows too tall, tighten the game gap by syncing to actual top offset.
  body.style.setProperty("--touch-hud-height", `${Math.ceil(hudRect.height)}px`);
  body.style.setProperty("--touch-game-height", `${targetHeight}px`);
}

function scheduleGameViewportLayout() {
  cancelAnimationFrame(layoutFrameId);
  layoutFrameId = requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      updateGameViewportLayout();
    });
  });
}

function updateTouchUiAccessibility() {
  const touchActive = inputProfile.touchControlsEnabled && state.screen === "playing";
  touchControls.setAttribute("aria-hidden", String(!touchActive));
  shootButton.disabled = !touchActive;
  reloadButton.disabled = !touchActive;
  pauseButton.disabled = !touchActive;
}

function updateLayoutMode() {
  const isInGame = state.screen === "playing" || state.screen === "paused";
  const viewport = getViewportSize();
  const touchLandscape = inputProfile.touchControlsEnabled && viewport.width > viewport.height;
  body.classList.toggle("device-touch-ui", inputProfile.touchControlsEnabled);
  body.classList.toggle("device-desktop-ui", !inputProfile.touchControlsEnabled);
  body.classList.toggle("touch-landscape", touchLandscape);
  body.classList.toggle("touch-portrait", inputProfile.touchControlsEnabled && !touchLandscape);
  body.classList.toggle("mode-menu", !isInGame);
  body.classList.toggle("mode-ingame", isInGame);
  body.classList.toggle("mode-paused", state.screen === "paused");
  gameArea.dataset.inputMode = inputProfile.touchControlsEnabled ? "touch" : "desktop";
  tipsSection.setAttribute("aria-hidden", String(isInGame));
  updateTouchUiAccessibility();
  updateInteractionLocks();
  scheduleGameViewportLayout();
}

function syncAdaptiveUi() {
  inputProfile = detectInputProfile();
  deviceHint.textContent = getControlGuideText();
  if (!overlay.classList.contains("hidden") && state.screen === "menu") {
    panelText.textContent = getStartOverlayText();
  }
  updateLayoutMode();
  scheduleGameViewportLayout();
}

function bindMediaQueryChange(mediaQueryList, handler) {
  if (typeof mediaQueryList.addEventListener === "function") {
    mediaQueryList.addEventListener("change", handler);
    return;
  }
  mediaQueryList.addListener(handler);
}

const levelConfigs = [
  {
    name: "封锁操场",
    mission: "找到 2 个能源核心，打开操场外侧的撤离门。",
    difficulty: "新手热身",
    music: "calm",
    palette: {
      top: "#23485a",
      bottom: "#0b1a22",
      stripe: "rgba(255, 255, 255, 0.035)",
      glow: "rgba(123, 231, 255, 0.04)",
      wall: "#314650"
    },
    playerSpawn: { x: 86, y: 88 },
    exit: { x: 890, y: 514, size: 46 },
    walls: [
      { x: 125, y: 120, w: 230, h: 28 },
      { x: 125, y: 120, w: 28, h: 190 },
      { x: 220, y: 280, w: 260, h: 28 },
      { x: 390, y: 80, w: 28, h: 220 },
      { x: 575, y: 140, w: 210, h: 28 },
      { x: 730, y: 140, w: 28, h: 210 },
      { x: 620, y: 390, w: 210, h: 28 },
      { x: 180, y: 458, w: 28, h: 98 },
      { x: 180, y: 525, w: 250, h: 28 }
    ],
    cores: [
      { x: 824, y: 88, radius: 14 },
      { x: 114, y: 535, radius: 14 }
    ],
    ammoCrates: [
      { x: 488, y: 520, radius: 14, ammo: 8 },
      { x: 850, y: 300, radius: 14, ammo: 10 }
    ],
    medkits: [{ x: 312, y: 350, radius: 14, heal: 1 }],
    zombies: [
      { x: 770, y: 520, speed: 92, hp: 2, radius: 18 },
      { x: 520, y: 500, speed: 104, hp: 2, radius: 18 },
      { x: 665, y: 250, speed: 100, hp: 2, radius: 18 },
      { x: 325, y: 385, speed: 86, hp: 2, radius: 18 },
      { x: 875, y: 200, speed: 98, hp: 2, radius: 18 }
    ],
    boss: {
      name: "裂口看守",
      x: 782,
      y: 520,
      speed: 118,
      hp: 14,
      radius: 28,
      color: "#84ff7a",
      skills: ["jump"],
      contactDamage: 2,
      surgeMultiplier: 1.7,
      surgeDuration: 1.1,
      surgeInterval: 2.4,
      jumpDistance: 138,
      jumpHazardRadius: 24,
      jumpHazardDamage: 1,
      jumpCooldownMin: 2.6,
      jumpCooldownMax: 0.9
    }
  },
  {
    name: "实验楼追逐",
    mission: "深入实验楼，收集 3 个能源核心，再冲向电梯井出口。",
    difficulty: "中级追逐",
    music: "hunt",
    palette: {
      top: "#35263f",
      bottom: "#120b19",
      stripe: "rgba(255, 255, 255, 0.03)",
      glow: "rgba(214, 116, 255, 0.045)",
      wall: "#473657"
    },
    playerSpawn: { x: 80, y: 520 },
    exit: { x: 840, y: 60, size: 48 },
    walls: [
      { x: 110, y: 118, w: 28, h: 340 },
      { x: 110, y: 118, w: 220, h: 28 },
      { x: 240, y: 210, w: 28, h: 280 },
      { x: 310, y: 210, w: 260, h: 28 },
      { x: 310, y: 210, w: 28, h: 160 },
      { x: 380, y: 370, w: 28, h: 190 },
      { x: 520, y: 120, w: 28, h: 220 },
      { x: 520, y: 312, w: 160, h: 28 },
      { x: 610, y: 120, w: 220, h: 28 },
      { x: 700, y: 210, w: 28, h: 240 },
      { x: 560, y: 500, w: 240, h: 28 },
      { x: 770, y: 370, w: 130, h: 28 }
    ],
    cores: [
      { x: 182, y: 548, radius: 14 },
      { x: 455, y: 80, radius: 14 },
      { x: 872, y: 514, radius: 14 }
    ],
    ammoCrates: [
      { x: 330, y: 170, radius: 14, ammo: 10 },
      { x: 646, y: 460, radius: 14, ammo: 12 }
    ],
    medkits: [
      { x: 470, y: 535, radius: 14, heal: 1 },
      { x: 760, y: 170, radius: 14, heal: 1 }
    ],
    zombies: [
      { x: 190, y: 80, speed: 106, hp: 2, radius: 18 },
      { x: 360, y: 302, speed: 112, hp: 2, radius: 18 },
      { x: 470, y: 150, speed: 114, hp: 2, radius: 18 },
      { x: 625, y: 535, speed: 110, hp: 2, radius: 18 },
      { x: 840, y: 285, speed: 118, hp: 2, radius: 18 },
      { x: 880, y: 430, speed: 120, hp: 2, radius: 18 },
      { x: 540, y: 60, speed: 108, hp: 2, radius: 18 }
    ],
    boss: {
      name: "长臂实验体",
      x: 868,
      y: 460,
      speed: 130,
      hp: 18,
      radius: 30,
      color: "#c58cff",
      skills: ["poison"],
      contactDamage: 2,
      surgeMultiplier: 1.78,
      surgeDuration: 1.2,
      surgeInterval: 2.2,
      poisonProjectileSpeed: 300,
      poisonHazardRadius: 48,
      poisonHazardDamage: 1,
      poisonCooldownMin: 3.2,
      poisonCooldownMax: 0.8
    }
  },
  {
    name: "屋顶终局",
    mission: "启动 3 个能源核心，击退僵尸群，从直升机平台撤离。",
    difficulty: "终极围困",
    music: "panic",
    palette: {
      top: "#4b2b23",
      bottom: "#160b09",
      stripe: "rgba(255, 240, 200, 0.03)",
      glow: "rgba(255, 145, 77, 0.05)",
      wall: "#5a3b31"
    },
    playerSpawn: { x: 90, y: 90 },
    exit: { x: 870, y: 500, size: 52 },
    walls: [
      { x: 110, y: 145, w: 250, h: 28 },
      { x: 360, y: 145, w: 28, h: 165 },
      { x: 235, y: 310, w: 250, h: 28 },
      { x: 470, y: 210, w: 28, h: 160 },
      { x: 560, y: 90, w: 28, h: 220 },
      { x: 620, y: 90, w: 200, h: 28 },
      { x: 700, y: 210, w: 28, h: 240 },
      { x: 510, y: 420, w: 240, h: 28 },
      { x: 160, y: 470, w: 220, h: 28 },
      { x: 160, y: 470, w: 28, h: 92 },
      { x: 760, y: 430, w: 28, h: 130 },
      { x: 620, y: 270, w: 180, h: 28 }
    ],
    cores: [
      { x: 838, y: 98, radius: 14 },
      { x: 470, y: 548, radius: 14 },
      { x: 132, y: 545, radius: 14 }
    ],
    ammoCrates: [
      { x: 430, y: 90, radius: 14, ammo: 14 },
      { x: 844, y: 360, radius: 14, ammo: 14 },
      { x: 288, y: 402, radius: 14, ammo: 10 }
    ],
    medkits: [{ x: 596, y: 520, radius: 14, heal: 2 }],
    zombies: [
      { x: 760, y: 505, speed: 122, hp: 3, radius: 19 },
      { x: 690, y: 460, speed: 126, hp: 3, radius: 19 },
      { x: 590, y: 250, speed: 124, hp: 3, radius: 19 },
      { x: 510, y: 540, speed: 116, hp: 3, radius: 19 },
      { x: 350, y: 240, speed: 119, hp: 3, radius: 19 },
      { x: 840, y: 260, speed: 130, hp: 3, radius: 19 },
      { x: 855, y: 150, speed: 128, hp: 3, radius: 19 },
      { x: 150, y: 270, speed: 120, hp: 3, radius: 19 },
      { x: 280, y: 540, speed: 121, hp: 3, radius: 19 }
    ],
    boss: {
      name: "屋顶撕咬者",
      x: 820,
      y: 300,
      speed: 138,
      hp: 22,
      radius: 31,
      color: "#ff9f63",
      skills: ["jump", "summon"],
      contactDamage: 3,
      surgeMultiplier: 1.85,
      surgeDuration: 1.25,
      surgeInterval: 2.05,
      jumpDistance: 150,
      jumpHazardRadius: 26,
      jumpHazardDamage: 2,
      jumpCooldownMin: 2.3,
      jumpCooldownMax: 0.7,
      summonCount: 2,
      summonCooldownMin: 5.1,
      summonCooldownMax: 1.1
    }
  },
  {
    name: "地下停机库",
    mission: "穿过停机库封锁线，收集 4 个能源核心，冲过双层尸潮。",
    difficulty: "噩梦突围",
    music: "nightmare",
    palette: {
      top: "#223226",
      bottom: "#07110b",
      stripe: "rgba(209, 255, 171, 0.03)",
      glow: "rgba(124, 255, 129, 0.05)",
      wall: "#31453a"
    },
    playerSpawn: { x: 78, y: 540 },
    exit: { x: 860, y: 56, size: 52 },
    walls: [
      { x: 96, y: 112, w: 28, h: 340 },
      { x: 96, y: 112, w: 240, h: 28 },
      { x: 220, y: 220, w: 28, h: 250 },
      { x: 220, y: 442, w: 210, h: 28 },
      { x: 330, y: 220, w: 260, h: 28 },
      { x: 430, y: 320, w: 28, h: 170 },
      { x: 520, y: 120, w: 28, h: 170 },
      { x: 520, y: 290, w: 220, h: 28 },
      { x: 640, y: 120, w: 28, h: 160 },
      { x: 700, y: 390, w: 28, h: 160 },
      { x: 610, y: 520, w: 210, h: 28 },
      { x: 780, y: 180, w: 120, h: 28 }
    ],
    cores: [
      { x: 176, y: 540, radius: 14 },
      { x: 388, y: 170, radius: 14 },
      { x: 590, y: 368, radius: 14 },
      { x: 878, y: 502, radius: 14 }
    ],
    ammoCrates: [
      { x: 274, y: 524, radius: 14, ammo: 10 },
      { x: 600, y: 84, radius: 14, ammo: 12 },
      { x: 804, y: 332, radius: 14, ammo: 10 }
    ],
    medkits: [{ x: 492, y: 548, radius: 14, heal: 1 }],
    zombies: [
      { x: 160, y: 88, speed: 132, hp: 3, radius: 19 },
      { x: 300, y: 320, speed: 135, hp: 3, radius: 19 },
      { x: 390, y: 540, speed: 130, hp: 3, radius: 19 },
      { x: 548, y: 220, speed: 138, hp: 4, radius: 20 },
      { x: 640, y: 360, speed: 136, hp: 4, radius: 20 },
      { x: 760, y: 520, speed: 140, hp: 4, radius: 20 },
      { x: 860, y: 420, speed: 142, hp: 4, radius: 20 },
      { x: 860, y: 160, speed: 146, hp: 4, radius: 20 },
      { x: 710, y: 90, speed: 144, hp: 3, radius: 19 },
      { x: 470, y: 90, speed: 138, hp: 3, radius: 19 },
      { x: 120, y: 250, speed: 134, hp: 3, radius: 19 }
    ],
    boss: {
      name: "扭曲重甲尸",
      x: 820,
      y: 140,
      speed: 145,
      hp: 30,
      radius: 33,
      color: "#9dff95",
      skills: ["poison", "summon"],
      contactDamage: 3,
      surgeMultiplier: 1.95,
      surgeDuration: 1.35,
      surgeInterval: 1.85,
      poisonProjectileSpeed: 330,
      poisonHazardRadius: 52,
      poisonHazardDamage: 2,
      poisonCooldownMin: 2.8,
      poisonCooldownMax: 0.6,
      summonCount: 3,
      summonCooldownMin: 4.4,
      summonCooldownMax: 0.9
    }
  },
  {
    name: "感染核心",
    mission: "夺回 5 个能源核心，突破最终尸王区，从坍塌核心室逃出生天。",
    difficulty: "地狱终章",
    music: "finale",
    palette: {
      top: "#401616",
      bottom: "#120404",
      stripe: "rgba(255, 180, 180, 0.03)",
      glow: "rgba(255, 89, 89, 0.06)",
      wall: "#5d2d2d"
    },
    playerSpawn: { x: 76, y: 80 },
    exit: { x: 864, y: 502, size: 56 },
    walls: [
      { x: 100, y: 120, w: 250, h: 28 },
      { x: 100, y: 120, w: 28, h: 180 },
      { x: 220, y: 240, w: 250, h: 28 },
      { x: 348, y: 120, w: 28, h: 180 },
      { x: 430, y: 80, w: 28, h: 220 },
      { x: 520, y: 80, w: 240, h: 28 },
      { x: 610, y: 170, w: 28, h: 220 },
      { x: 300, y: 390, w: 340, h: 28 },
      { x: 260, y: 500, w: 260, h: 28 },
      { x: 260, y: 500, w: 28, h: 84 },
      { x: 720, y: 170, w: 180, h: 28 },
      { x: 780, y: 250, w: 28, h: 180 },
      { x: 680, y: 470, w: 180, h: 28 },
      { x: 520, y: 290, w: 170, h: 28 }
    ],
    cores: [
      { x: 164, y: 350, radius: 14 },
      { x: 488, y: 150, radius: 14 },
      { x: 692, y: 126, radius: 14 },
      { x: 584, y: 544, radius: 14 },
      { x: 886, y: 430, radius: 14 }
    ],
    ammoCrates: [
      { x: 394, y: 346, radius: 14, ammo: 12 },
      { x: 740, y: 548, radius: 14, ammo: 12 }
    ],
    medkits: [{ x: 108, y: 540, radius: 14, heal: 1 }],
    zombies: [
      { x: 210, y: 82, speed: 145, hp: 4, radius: 20 },
      { x: 266, y: 324, speed: 148, hp: 4, radius: 20 },
      { x: 350, y: 560, speed: 142, hp: 4, radius: 20 },
      { x: 480, y: 540, speed: 146, hp: 5, radius: 21 },
      { x: 540, y: 214, speed: 150, hp: 5, radius: 21 },
      { x: 664, y: 318, speed: 152, hp: 5, radius: 21 },
      { x: 740, y: 220, speed: 154, hp: 5, radius: 21 },
      { x: 844, y: 302, speed: 156, hp: 5, radius: 21 },
      { x: 864, y: 528, speed: 158, hp: 5, radius: 21 },
      { x: 888, y: 140, speed: 160, hp: 5, radius: 21 },
      { x: 110, y: 452, speed: 148, hp: 4, radius: 20 },
      { x: 600, y: 88, speed: 150, hp: 4, radius: 20 },
      { x: 770, y: 420, speed: 156, hp: 5, radius: 21 }
    ],
    boss: {
      name: "核心吞噬者",
      x: 830,
      y: 520,
      speed: 162,
      hp: 42,
      radius: 36,
      color: "#ff6767",
      skills: ["jump", "poison", "summon"],
      contactDamage: 4,
      surgeMultiplier: 2.1,
      surgeDuration: 1.55,
      surgeInterval: 1.5,
      jumpDistance: 172,
      jumpHazardRadius: 30,
      jumpHazardDamage: 2,
      jumpCooldownMin: 1.9,
      jumpCooldownMax: 0.45,
      poisonProjectileSpeed: 360,
      poisonHazardRadius: 58,
      poisonHazardDamage: 2,
      poisonCooldownMin: 2.3,
      poisonCooldownMax: 0.45,
      summonCount: 4,
      summonCooldownMin: 3.6,
      summonCooldownMax: 0.75
    }
  }
];

function createZombie(definition) {
  return {
    x: definition.x,
    y: definition.y,
    speed: definition.speed,
    radius: definition.radius,
    hp: definition.hp,
    maxHp: definition.hp,
    kind: definition.kind || "normal",
    name: definition.name || "",
    color: definition.color || null,
    skills: definition.skills || [],
    hitCooldown: 0,
    wanderAngle: Math.random() * Math.PI * 2,
    surgeTimer: 1.8 + Math.random() * 0.8,
    surgeCooldown: 0,
    surgeMultiplier: definition.surgeMultiplier || 1.65,
    surgeDuration: definition.surgeDuration || 0.9,
    surgeInterval: definition.surgeInterval || 2.3,
    jumpCooldown: definition.jumpCooldownMin || 3.2,
    jumpCooldownMin: definition.jumpCooldownMin || 3,
    jumpCooldownMax: definition.jumpCooldownMax || 1.2,
    jumpDistance: definition.jumpDistance || 130,
    jumpHazardRadius: definition.jumpHazardRadius || 22,
    jumpHazardDamage: definition.jumpHazardDamage || 1,
    poisonCooldown: definition.poisonCooldownMin || 4.2,
    poisonCooldownMin: definition.poisonCooldownMin || 3.8,
    poisonCooldownMax: definition.poisonCooldownMax || 1.1,
    poisonProjectileSpeed: definition.poisonProjectileSpeed || 260,
    poisonHazardRadius: definition.poisonHazardRadius || 40,
    poisonHazardDamage: definition.poisonHazardDamage || 1,
    summonCooldown: definition.summonCooldownMin || 6.5,
    summonCooldownMin: definition.summonCooldownMin || 6,
    summonCooldownMax: definition.summonCooldownMax || 1.8,
    summonCount: definition.summonCount || 2,
    contactDamage: definition.contactDamage || 1,
    stuckTime: 0
  };
}

function getWeaponProfile(level) {
  const profiles = [
    { name: "Lv.1 脉冲器", damage: 1, pellets: 1, spread: 0, fireCooldown: 0.18, bulletSpeed: 560, color: "#ffd66d" },
    { name: "Lv.2 双发器", damage: 1, pellets: 2, spread: 0.08, fireCooldown: 0.2, bulletSpeed: 580, color: "#ffe082" },
    { name: "Lv.3 穿甲脉冲", damage: 2, pellets: 1, spread: 0, fireCooldown: 0.16, bulletSpeed: 630, color: "#7be7ff" },
    { name: "Lv.4 电弧三连", damage: 2, pellets: 3, spread: 0.14, fireCooldown: 0.22, bulletSpeed: 620, color: "#c6ff5c" },
    { name: "Lv.5 终焉风暴", damage: 3, pellets: 3, spread: 0.1, fireCooldown: 0.15, bulletSpeed: 680, color: "#ff8b8b" }
  ];
  return profiles[Math.min(level - 1, profiles.length - 1)];
}

function createPickup(item, kind) {
  return {
    ...item,
    kind,
    collected: false
  };
}

const state = {
  screen: "menu",
  paused: false,
  levelIndex: 0,
  totalTime: 0,
  score: 0,
  status: "待命",
  player: {},
  walls: [],
  zombies: [],
  bullets: [],
  enemyProjectiles: [],
  hazards: [],
  particles: [],
  pickups: [],
  exit: {},
  currentPalette: levelConfigs[0].palette,
  bossSpawned: false,
  bossDefeated: false,
  failedLevelIndex: 0,
  coresNeeded: 0,
  coresCollected: 0,
  lastShotAt: 0
};

function freshPlayer() {
  return {
    x: 90,
    y: 90,
    radius: 16,
    speed: 225,
    health: 14,
    maxHealth: 14,
    clip: 12,
    clipSize: 12,
    reserveAmmo: 36,
    weaponLevel: 1,
    weaponProfile: getWeaponProfile(1),
    fireCooldown: 0,
    reloadTimer: 0,
    invincible: 0,
    facingAngle: 0
  };
}

function resetCampaign() {
  state.levelIndex = 0;
  state.totalTime = 0;
  state.score = 0;
  state.player = freshPlayer();
  loadLevel(state.levelIndex);
}

function loadLevel(index) {
  const level = levelConfigs[index];
  state.levelIndex = index;
  state.walls = level.walls.map((wall) => ({ ...wall }));
  state.exit = { ...level.exit, unlocked: false };
  state.currentPalette = level.palette;
  state.player.x = level.playerSpawn.x;
  state.player.y = level.playerSpawn.y;
  state.player.weaponLevel = Math.min(index + 1, 5);
  state.player.weaponProfile = getWeaponProfile(state.player.weaponLevel);
  state.player.clip = state.player.clipSize;
  state.player.invincible = 1.1;
  state.player.reloadTimer = 0;
  state.bullets = [];
  state.enemyProjectiles = [];
  state.hazards = [];
  state.particles = [];
  state.zombies = level.zombies.map(createZombie);
  state.zombies.forEach(placeZombieSafely);
  state.bossSpawned = false;
  state.bossDefeated = false;
  state.pickups = [
    ...level.cores.map((item) => createPickup(item, "core")),
    ...level.ammoCrates.map((item) => createPickup(item, "ammo")),
    ...level.medkits.map((item) => createPickup(item, "medkit"))
  ];
  state.coresNeeded = level.cores.length;
  state.coresCollected = 0;
  state.status = `第 ${index + 1} 关开始 ${level.difficulty}`;
  missionText.textContent = level.mission;
  levelText.textContent = `${index + 1} / ${levelConfigs.length}`;
  startMusicForLevel(level);
  updateHud();
}

function ensureAudioContext() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return null;
    }
    audioContext = new AudioContextClass();
  }

  if (audioContext.state === "suspended") {
    audioContext.resume();
  }

  return audioContext;
}

function playTone(time, frequency, duration, type, volume) {
  if (!audioContext || !frequency) {
    return;
  }

  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, time);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(time);
  oscillator.stop(time + duration + 0.03);
}

function scheduleMusic(theme, fromTime) {
  const beat = 60 / theme.tempo;
  for (let i = 0; i < 4; i += 1) {
    const bassNote = theme.bass[(musicTimer + i) % theme.bass.length];
    playTone(fromTime + i * beat, noteFrequencies[bassNote], beat * 0.9, "triangle", 0.035);
  }

  for (let i = 0; i < 8; i += 1) {
    const leadNote = theme.lead[(musicTimer * 2 + i) % theme.lead.length];
    playTone(fromTime + i * (beat / 2), noteFrequencies[leadNote], beat * 0.32, theme.wave, 0.02);
  }

  musicTimer += 4;
  nextMusicAt = fromTime + beat * 4;
}

function startMusicForLevel(level) {
  const ctxRef = ensureAudioContext();
  if (!ctxRef) {
    return;
  }

  musicTimer = 0;
  nextMusicAt = ctxRef.currentTime;
  scheduleMusic(musicThemes[level.music], nextMusicAt);
}

function stopMusic() {
  if (!audioContext) {
    return;
  }
  nextMusicAt = audioContext.currentTime + 999;
}

function updateHud() {
  healthText.textContent = `${state.player.health} / ${state.player.maxHealth}`;
  ammoText.textContent = `${state.player.clip} / ${state.player.reserveAmmo}`;
  zombieText.textContent = String(state.zombies.length);
  scoreText.textContent = String(state.score);
  weaponText.textContent = state.player.weaponProfile.name;
  timeText.textContent = `${state.totalTime.toFixed(1)} 秒`;
  statusText.textContent = state.paused ? "已暂停" : state.status;
}

function showOverlay(badge, title, text, buttonLabel, options = {}) {
  panelBadge.textContent = badge;
  panelTitle.textContent = title;
  panelText.textContent = text;
  startButton.textContent = buttonLabel;
  overlayActions = {
    primary: options.primaryAction || "start",
    secondary: options.secondaryAction || "none"
  };
  if (options.secondaryLabel) {
    continueLevelButton.textContent = options.secondaryLabel;
    continueLevelButton.classList.remove("hidden");
  } else {
    continueLevelButton.classList.add("hidden");
  }
  overlay.classList.remove("hidden");
  updateLayoutMode();
}

function hideOverlay() {
  overlay.classList.add("hidden");
  updateLayoutMode();
}

function getStartOverlayText() {
  if (inputProfile.touchControlsEnabled) {
    return "穿过 5 个危险区域，收集能源核心，清空小怪并击败每关精英怪。左下摇杆移动，右下射击，右侧换弹，右上暂停。";
  }
  return "穿过 5 个危险区域，收集能源核心，清空小怪并击败每关精英怪。WASD 移动，鼠标瞄准，点击或空格射击，R 换弹，P 暂停。";
}

function startGame() {
  ensureAudioContext();
  resetCampaign();
  state.screen = "playing";
  state.paused = false;
  hideOverlay();
  updateLayoutMode();
  lastTick = performance.now();
  cancelAnimationFrame(animationFrameId);
  animationFrameId = requestAnimationFrame(gameLoop);
}

function restartFromFailedLevel() {
  ensureAudioContext();
  const targetLevel = Math.max(0, Math.min(state.failedLevelIndex, levelConfigs.length - 1));
  state.totalTime = 0;
  state.score = 0;
  state.player = freshPlayer();
  loadLevel(targetLevel);
  state.screen = "playing";
  state.paused = false;
  hideOverlay();
  updateLayoutMode();
  lastTick = performance.now();
  cancelAnimationFrame(animationFrameId);
  animationFrameId = requestAnimationFrame(gameLoop);
}

function pauseGame() {
  if (state.screen !== "playing") {
    return;
  }

  state.paused = true;
  state.screen = "paused";
  state.status = "战术暂停";
  stopMusic();
  updateHud();
  showOverlay("暂停中", "战术暂停", "按 P 继续，或者点击按钮重新回到战场。", "继续游戏", {
    primaryAction: "resume"
  });
  updateLayoutMode();
}

function resumeGame() {
  if (state.screen !== "paused") {
    return;
  }

  state.paused = false;
  state.screen = "playing";
  state.status = `继续 ${levelConfigs[state.levelIndex].name}`;
  startMusicForLevel(levelConfigs[state.levelIndex]);
  updateHud();
  hideOverlay();
  updateLayoutMode();
  lastTick = performance.now();
  cancelAnimationFrame(animationFrameId);
  animationFrameId = requestAnimationFrame(gameLoop);
}

function endGame(won) {
  state.failedLevelIndex = state.levelIndex;
  state.screen = "menu";
  state.paused = false;
  stopMusic();
  cancelAnimationFrame(animationFrameId);
  updateLayoutMode();

  if (won) {
    showOverlay(
      "全部完成",
      "你成功撤离了整座校园",
      `总用时 ${state.totalTime.toFixed(1)} 秒，最终分数 ${state.score}。你已经是一名真正的僵尸逃生高手。`,
      "再次挑战",
      { primaryAction: "start" }
    );
    return;
  }

  showOverlay(
    "任务失败",
    "你被僵尸包围了",
    `你坚持到了第 ${state.levelIndex + 1} 关，分数 ${state.score}。再试一次，这次我们可以走得更远。`,
    "重新开始",
    {
      primaryAction: "start",
      secondaryAction: "restart-level",
      secondaryLabel: `从第 ${state.levelIndex + 1} 关开始`
    }
  );
}

function nextLevel() {
  if (state.levelIndex >= levelConfigs.length - 1) {
    endGame(true);
    return;
  }

  const healthBonus = Math.min(state.player.maxHealth, state.player.health + 2);
  state.player.health = healthBonus;
  state.player.reserveAmmo += 6;
  loadLevel(state.levelIndex + 1);
}

function maybeSpawnBoss() {
  const level = levelConfigs[state.levelIndex];
  if (
    state.bossSpawned ||
    state.zombies.length > 0 ||
    state.coresCollected < state.coresNeeded
  ) {
    return;
  }

  state.bossSpawned = true;
  state.status = `${level.boss.name} 出现了`;
  const boss = createZombie({ ...level.boss, kind: "boss" });
  placeZombieSafely(boss);
  state.zombies.push(boss);
}

function spawnMinion(x, y) {
  const minion = createZombie({
    x,
    y,
    speed: 118 + state.levelIndex * 5,
    hp: 2 + Math.floor(state.levelIndex / 2),
    radius: 16,
    color: "#b8ff7b",
    kind: "normal"
  });
  placeZombieSafely(minion);
  state.zombies.push(minion);
}

function createHazard(x, y, radius, duration, damage, color) {
  state.hazards.push({ x, y, radius, life: duration, damage, color, tick: 0 });
}

function damagePlayer(amount, sourceText) {
  if (state.player.invincible > 0) {
    return;
  }

  state.player.invincible = 1.05;
  state.player.health -= amount;
  state.status = sourceText;
  createParticle(state.player.x, state.player.y, "#ff6b6b");
  if (state.player.health <= 0) {
    updateHud();
    endGame(false);
  }
}

function circleHitsRect(circle, rect) {
  const nearestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.w));
  const nearestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.h));
  const dx = circle.x - nearestX;
  const dy = circle.y - nearestY;
  return dx * dx + dy * dy < circle.radius * circle.radius;
}

function collidesWithWalls(circle) {
  return state.walls.some((rect) => circleHitsRect(circle, rect));
}

function moveCircle(entity, dx, dy) {
  const originalX = entity.x;
  const originalY = entity.y;

  entity.x += dx;
  if (
    entity.x - entity.radius < 0 ||
    entity.x + entity.radius > WIDTH ||
    collidesWithWalls(entity)
  ) {
    entity.x = originalX;
  }

  entity.y += dy;
  if (
    entity.y - entity.radius < 0 ||
    entity.y + entity.radius > HEIGHT ||
    collidesWithWalls(entity)
  ) {
    entity.y = originalY;
  }
}

function findOpenPosition(entity) {
  if (!collidesWithWalls(entity)) {
    return { x: entity.x, y: entity.y };
  }

  const originX = entity.x;
  const originY = entity.y;
  const angleSteps = 16;

  for (let radius = 16; radius <= 176; radius += 16) {
    for (let step = 0; step < angleSteps; step += 1) {
      const angle = (Math.PI * 2 * step) / angleSteps;
      const candidate = {
        ...entity,
        x: originX + Math.cos(angle) * radius,
        y: originY + Math.sin(angle) * radius
      };
      if (
        candidate.x - candidate.radius >= 0 &&
        candidate.x + candidate.radius <= WIDTH &&
        candidate.y - candidate.radius >= 0 &&
        candidate.y + candidate.radius <= HEIGHT &&
        !collidesWithWalls(candidate)
      ) {
        return { x: candidate.x, y: candidate.y };
      }
    }
  }

  return { x: originX, y: originY };
}

function placeZombieSafely(zombie) {
  const openPosition = findOpenPosition(zombie);
  zombie.x = openPosition.x;
  zombie.y = openPosition.y;
}

function segmentIntersectsRect(x1, y1, x2, y2, rect) {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);

  if (maxX < rect.x || minX > rect.x + rect.w || maxY < rect.y || minY > rect.y + rect.h) {
    return false;
  }

  const steps = 18;
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    if (px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h) {
      return true;
    }
  }

  return false;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function createParticle(x, y, color, options = {}) {
  state.particles.push({
    x,
    y,
    vx: options.vx ?? (Math.random() - 0.5) * 120,
    vy: options.vy ?? (Math.random() - 0.5) * 120,
    life: options.life ?? 0.45,
    maxLife: options.life ?? 0.45,
    color,
    size: options.size ?? 3,
    growth: options.growth ?? 0,
    drag: options.drag ?? 0,
    shape: options.shape ?? "dot",
    lineWidth: options.lineWidth ?? 2
  });
}

function createDeathBurst(zombie) {
  const burstColor = zombie.color || (zombie.kind === "boss" ? "#ffd166" : "#9ce36f");
  const burstCount = zombie.kind === "boss" ? 22 : 12;
  const shockRadius = zombie.kind === "boss" ? zombie.radius + 22 : zombie.radius + 10;

  for (let i = 0; i < burstCount; i += 1) {
    const angle = (Math.PI * 2 * i) / burstCount + Math.random() * 0.3;
    const speed = (zombie.kind === "boss" ? 150 : 95) + Math.random() * (zombie.kind === "boss" ? 110 : 70);
    createParticle(zombie.x, zombie.y, burstColor, {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: zombie.kind === "boss" ? 0.8 : 0.58,
      size: zombie.kind === "boss" ? 5 : 4,
      growth: -1.3,
      drag: 2.2,
      shape: i % 3 === 0 ? "square" : "dot"
    });
  }

  createParticle(zombie.x, zombie.y, burstColor, {
    life: zombie.kind === "boss" ? 0.52 : 0.38,
    size: shockRadius,
    growth: zombie.kind === "boss" ? 85 : 52,
    shape: "ring",
    lineWidth: zombie.kind === "boss" ? 6 : 4
  });

  createParticle(zombie.x, zombie.y, "#ff6b6b", {
    life: zombie.kind === "boss" ? 0.48 : 0.34,
    size: zombie.radius * 0.9,
    growth: zombie.kind === "boss" ? 42 : 26,
    shape: "ring",
    lineWidth: 3
  });
}

function collectPickup(pickup) {
  pickup.collected = true;

  if (pickup.kind === "core") {
    state.coresCollected += 1;
    state.score += 150;
    state.status = `能源核心 ${state.coresCollected} / ${state.coresNeeded}`;
    if (state.coresCollected >= state.coresNeeded && state.bossDefeated) {
      state.exit.unlocked = true;
      state.status = "撤离门已解锁";
    }
  }

  if (pickup.kind === "ammo") {
    state.player.reserveAmmo += pickup.ammo;
    state.score += 40;
    state.status = `弹药 +${pickup.ammo}`;
  }

  if (pickup.kind === "medkit") {
    const healAmount = pickup.heal + 1;
    state.player.health = Math.min(state.player.maxHealth, state.player.health + healAmount);
    state.score += 30;
    state.status = `生命恢复 +${healAmount}`;
  }

  createParticle(pickup.x, pickup.y, pickup.kind === "core" ? "#7be7ff" : "#c6ff5c");
}

function tryCollectPickups() {
  state.pickups.forEach((pickup) => {
    if (!pickup.collected && distance(state.player, pickup) < state.player.radius + pickup.radius + 4) {
      collectPickup(pickup);
    }
  });
}

function tryExitLevel() {
  const exitCenter = {
    x: state.exit.x + state.exit.size / 2,
    y: state.exit.y + state.exit.size / 2
  };

  if (state.exit.unlocked && distance(state.player, exitCenter) < state.player.radius + 18) {
    state.score += 250;
    state.status = "成功撤离当前区域";
    nextLevel();
  }
}

function beginReload() {
  if (
    state.player.reloadTimer > 0 ||
    state.player.clip >= state.player.clipSize ||
    state.player.reserveAmmo <= 0
  ) {
    return;
  }

  state.player.reloadTimer = 1.1;
  state.status = "正在换弹";
  updateHud();
}

function shoot() {
  if (state.screen !== "playing" || state.paused) {
    return;
  }

  if (state.player.reloadTimer > 0) {
    return;
  }

  if (state.player.clip <= 0) {
    state.status = "没子弹了，快换弹";
    beginReload();
    updateHud();
    return;
  }

  if (state.player.fireCooldown > 0) {
    return;
  }

  state.player.clip -= 1;
  state.player.fireCooldown = state.player.weaponProfile.fireCooldown;
  state.lastShotAt = 0.06;
  state.status = "开火";

  const angle = state.player.facingAngle;
  const profile = state.player.weaponProfile;
  for (let shot = 0; shot < profile.pellets; shot += 1) {
    const offsetBase = shot - (profile.pellets - 1) / 2;
    const spreadOffset = offsetBase * profile.spread;
    const shotAngle = angle + spreadOffset;
    state.bullets.push({
      x: state.player.x + Math.cos(shotAngle) * 18,
      y: state.player.y + Math.sin(shotAngle) * 18,
      vx: Math.cos(shotAngle) * profile.bulletSpeed,
      vy: Math.sin(shotAngle) * profile.bulletSpeed,
      radius: profile.damage >= 3 ? 5 : 4,
      life: 0.85,
      damage: profile.damage,
      color: profile.color
    });
  }

  updateHud();
}

function aimAtNearestThreat() {
  if (state.zombies.length === 0) {
    return;
  }

  const nearest = [...state.zombies].sort(
    (a, b) => distance(a, state.player) - distance(b, state.player)
  )[0];

  mousePosition = {
    x: nearest.x,
    y: nearest.y
  };
  state.player.facingAngle = Math.atan2(nearest.y - state.player.y, nearest.x - state.player.x);
}

function updatePlayer(dt) {
  let moveX = 0;
  let moveY = 0;

  if (keysDown.has("arrowup") || keysDown.has("w")) {
    moveY -= 1;
  }
  if (keysDown.has("arrowdown") || keysDown.has("s")) {
    moveY += 1;
  }
  if (keysDown.has("arrowleft") || keysDown.has("a")) {
    moveX -= 1;
  }
  if (keysDown.has("arrowright") || keysDown.has("d")) {
    moveX += 1;
  }

  if (touchMove.active) {
    moveX += touchMove.x;
    moveY += touchMove.y;
  }

  if (moveX !== 0 || moveY !== 0) {
    const length = Math.hypot(moveX, moveY);
    moveCircle(
      state.player,
      (moveX / length) * state.player.speed * dt,
      (moveY / length) * state.player.speed * dt
    );
  }

  state.player.facingAngle = Math.atan2(mousePosition.y - state.player.y, mousePosition.x - state.player.x);

  if (state.player.invincible > 0) {
    state.player.invincible -= dt;
  }
  if (state.player.fireCooldown > 0) {
    state.player.fireCooldown -= dt;
  }
  if (state.player.reloadTimer > 0) {
    state.player.reloadTimer -= dt;
    if (state.player.reloadTimer <= 0) {
      const needed = state.player.clipSize - state.player.clip;
      const amount = Math.min(needed, state.player.reserveAmmo);
      state.player.clip += amount;
      state.player.reserveAmmo -= amount;
      state.status = "换弹完成";
    }
  }

  tryCollectPickups();
  tryExitLevel();
}

function hitPlayer(zombie, amount = 1, sourceText = "你被抓伤了") {
  if (state.player.invincible > 0) {
    return;
  }

  zombie.hitCooldown = 1;
  damagePlayer(amount, sourceText);
}

function updateZombie(zombie, dt) {
  const previousX = zombie.x;
  const previousY = zombie.y;
  const dx = state.player.x - zombie.x;
  const dy = state.player.y - zombie.y;
  const directDistance = Math.hypot(dx, dy) || 1;
  const canSeePlayer = !state.walls.some((wall) =>
    segmentIntersectsRect(zombie.x, zombie.y, state.player.x, state.player.y, wall)
  );

  let currentSpeed = zombie.speed;
  if (zombie.kind === "boss") {
    zombie.surgeTimer -= dt;
    if (zombie.surgeTimer <= 0) {
      zombie.surgeCooldown = zombie.surgeDuration;
      zombie.surgeTimer = zombie.surgeInterval;
    }
    if (zombie.surgeCooldown > 0) {
      zombie.surgeCooldown -= dt;
      currentSpeed *= zombie.surgeMultiplier;
    }

    if (zombie.skills.includes("jump")) {
      zombie.jumpCooldown -= dt;
      if (zombie.jumpCooldown <= 0 && directDistance > 120) {
        const leapDistance = Math.min(zombie.jumpDistance, directDistance - 20);
        const oldX = zombie.x;
        const oldY = zombie.y;
        moveCircle(zombie, (dx / directDistance) * leapDistance, (dy / directDistance) * leapDistance);
        createHazard(
          (oldX + zombie.x) / 2,
          (oldY + zombie.y) / 2,
          zombie.jumpHazardRadius,
          0.45,
          zombie.jumpHazardDamage,
          "rgba(255, 159, 99, 0.35)"
        );
        zombie.jumpCooldown = zombie.jumpCooldownMin + Math.random() * zombie.jumpCooldownMax;
        state.status = `${zombie.name} 发动跳扑`;
      }
    }

    if (zombie.skills.includes("poison")) {
      zombie.poisonCooldown -= dt;
      if (zombie.poisonCooldown <= 0) {
        state.enemyProjectiles.push({
          x: zombie.x,
          y: zombie.y,
          vx: (dx / directDistance) * zombie.poisonProjectileSpeed,
          vy: (dy / directDistance) * zombie.poisonProjectileSpeed,
          radius: 7,
          life: 2.6,
          color: zombie.color || "#91ff91",
          hazardRadius: zombie.poisonHazardRadius,
          hazardDamage: zombie.poisonHazardDamage
        });
        zombie.poisonCooldown = zombie.poisonCooldownMin + Math.random() * zombie.poisonCooldownMax;
        state.status = `${zombie.name} 吐出毒液`;
      }
    }

    if (zombie.skills.includes("summon")) {
      zombie.summonCooldown -= dt;
      if (zombie.summonCooldown <= 0) {
        for (let i = 0; i < zombie.summonCount; i += 1) {
          const angle = (Math.PI * 2 * i) / zombie.summonCount + Math.random() * 0.8;
          spawnMinion(zombie.x + Math.cos(angle) * 44, zombie.y + Math.sin(angle) * 44);
        }
        zombie.summonCooldown = zombie.summonCooldownMin + Math.random() * zombie.summonCooldownMax;
        state.status = `${zombie.name} 召来了小怪`;
      }
    }
  }

  if (canSeePlayer || directDistance < 130) {
    moveCircle(zombie, (dx / directDistance) * currentSpeed * dt, (dy / directDistance) * currentSpeed * dt);
  } else {
    zombie.wanderAngle += (Math.random() - 0.5) * 1.2 * dt;
    moveCircle(
      zombie,
      Math.cos(zombie.wanderAngle) * currentSpeed * 0.35 * dt,
      Math.sin(zombie.wanderAngle) * currentSpeed * 0.35 * dt
    );
  }

  if (zombie.hitCooldown > 0) {
    zombie.hitCooldown -= dt;
  }

  if (
    zombie.hitCooldown <= 0 &&
    distance(zombie, state.player) < zombie.radius + state.player.radius + 2
  ) {
    const damage = zombie.kind === "boss" ? zombie.contactDamage : 1;
    const sourceText = zombie.kind === "boss" ? `${zombie.name} 的重击命中了你` : "你被抓伤了";
    hitPlayer(zombie, damage, sourceText);
  }

  const movementDelta = Math.hypot(zombie.x - previousX, zombie.y - previousY);
  if (movementDelta < 1) {
    zombie.stuckTime += dt;
  } else {
    zombie.stuckTime = 0;
  }

  if (zombie.stuckTime > 0.6) {
    zombie.wanderAngle += Math.PI / 2;
    const openPosition = findOpenPosition(zombie);
    zombie.x = openPosition.x;
    zombie.y = openPosition.y;
    zombie.stuckTime = 0;
  }
}

function updateBullets(dt) {
  const nextBullets = [];

  state.bullets.forEach((bullet) => {
    const previousX = bullet.x;
    const previousY = bullet.y;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;

    const hitWall = state.walls.some((wall) =>
      segmentIntersectsRect(previousX, previousY, bullet.x, bullet.y, wall)
    );
    if (hitWall || bullet.life <= 0 || bullet.x < 0 || bullet.x > WIDTH || bullet.y < 0 || bullet.y > HEIGHT) {
      createParticle(bullet.x, bullet.y, "#ffb24a");
      return;
    }

    const hitZombie = state.zombies.find(
      (zombie) => distance(bullet, zombie) < zombie.radius + bullet.radius
    );

    if (hitZombie) {
      hitZombie.hp -= bullet.damage;
      createParticle(hitZombie.x, hitZombie.y, "#ff6b6b");
      if (hitZombie.hp <= 0) {
        createDeathBurst(hitZombie);
        state.zombies = state.zombies.filter((zombie) => zombie !== hitZombie);
        if (hitZombie.kind === "boss") {
          state.score += 400;
          state.bossDefeated = true;
          state.status = `${hitZombie.name} 已被击倒`;
          if (state.coresCollected >= state.coresNeeded) {
            state.exit.unlocked = true;
            state.status = "精英怪已消灭，撤离门开启";
          }
        } else {
          state.score += 100;
          state.status = "击倒一只僵尸";
          if (state.zombies.length === 0 && !state.bossSpawned) {
            state.status = "区域清空，等待精英怪现身";
          }
        }
      }
      return;
    }

    nextBullets.push(bullet);
  });

  state.bullets = nextBullets;
}

function updateParticles(dt) {
  state.particles = state.particles.filter((particle) => {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.size = Math.max(0, particle.size + particle.growth * dt);
    if (particle.drag > 0) {
      const slowdown = Math.max(0, 1 - particle.drag * dt);
      particle.vx *= slowdown;
      particle.vy *= slowdown;
    }
    return particle.life > 0;
  });
}

function updateEnemyProjectiles(dt) {
  const nextProjectiles = [];
  state.enemyProjectiles.forEach((projectile) => {
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;
    projectile.life -= dt;
    if (
      projectile.life <= 0 ||
      projectile.x < 0 ||
      projectile.x > WIDTH ||
      projectile.y < 0 ||
      projectile.y > HEIGHT ||
      state.walls.some((wall) => circleHitsRect(projectile, wall))
    ) {
      createHazard(
        projectile.x,
        projectile.y,
        projectile.hazardRadius,
        4.2,
        projectile.hazardDamage,
        "rgba(120, 255, 120, 0.28)"
      );
      return;
    }

    if (distance(projectile, state.player) < projectile.radius + state.player.radius) {
      createHazard(
        projectile.x,
        projectile.y,
        projectile.hazardRadius,
        4.2,
        projectile.hazardDamage,
        "rgba(120, 255, 120, 0.28)"
      );
      damagePlayer(1, "你被毒液击中了");
      return;
    }

    nextProjectiles.push(projectile);
  });
  state.enemyProjectiles = nextProjectiles;
}

function updateHazards(dt) {
  state.hazards = state.hazards.filter((hazard) => {
    hazard.life -= dt;
    hazard.tick -= dt;
    if (distance(hazard, state.player) < hazard.radius + state.player.radius && hazard.tick <= 0) {
      hazard.tick = 0.8;
      damagePlayer(hazard.damage, "你踩进了毒液");
    }
    return hazard.life > 0;
  });
}

function update(dt) {
  state.totalTime += dt;
  state.lastShotAt = Math.max(0, state.lastShotAt - dt);
  if (audioContext && state.screen === "playing") {
    const theme = musicThemes[levelConfigs[state.levelIndex].music];
    while (nextMusicAt !== 0 && nextMusicAt < audioContext.currentTime + 0.25) {
      scheduleMusic(theme, nextMusicAt);
    }
  }
  updatePlayer(dt);
  updateBullets(dt);
  state.zombies.forEach((zombie) => updateZombie(zombie, dt));
  maybeSpawnBoss();
  updateEnemyProjectiles(dt);
  updateHazards(dt);
  updateParticles(dt);
  updateHud();
}

function drawBackground() {
  const palette = state.currentPalette;
  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  gradient.addColorStop(0, palette.top);
  gradient.addColorStop(1, palette.bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = palette.stripe;
  for (let i = 0; i < 22; i += 1) {
    ctx.fillRect(i * 48, 0, 14, HEIGHT);
  }

  for (let i = 0; i < 12; i += 1) {
    ctx.beginPath();
    ctx.fillStyle = palette.glow;
    ctx.arc(70 + i * 80, 50 + (i % 3) * 170, 28, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGrid() {
  ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= WIDTH; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= HEIGHT; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
  }
}

function drawWalls() {
  state.walls.forEach((rect) => {
    ctx.fillStyle = state.currentPalette.wall;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 3;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  });
}

function drawExit() {
  const pulse = Math.sin(performance.now() / 220) * 0.5 + 0.5;
  const frameX = state.exit.x;
  const frameY = state.exit.y;
  const frameSize = state.exit.size;
  const framePadding = 10;
  const panelGap = state.exit.unlocked ? 12 + pulse * 4 : 0;
  const panelWidth = (frameSize - 18) / 2;
  const lightColor = state.exit.unlocked ? "#c6ff5c" : "#ff6b6b";
  const outerGlow = state.exit.unlocked
    ? `rgba(198, 255, 92, ${0.16 + pulse * 0.2})`
    : `rgba(255, 107, 107, ${0.14 + pulse * 0.12})`;

  ctx.save();

  ctx.fillStyle = outerGlow;
  ctx.fillRect(frameX - framePadding, frameY - framePadding, frameSize + framePadding * 2, frameSize + framePadding * 2);

  ctx.fillStyle = "rgba(7, 13, 18, 0.88)";
  ctx.fillRect(frameX - 4, frameY - 4, frameSize + 8, frameSize + 8);

  ctx.strokeStyle = state.exit.unlocked ? "rgba(198, 255, 92, 0.95)" : "rgba(109, 168, 255, 0.8)";
  ctx.lineWidth = 4;
  ctx.strokeRect(frameX, frameY, frameSize, frameSize);

  ctx.fillStyle = "#081118";
  ctx.fillRect(frameX + 6, frameY + 6, frameSize - 12, frameSize - 12);

  if (state.exit.unlocked) {
    const corridor = ctx.createLinearGradient(frameX, frameY, frameX + frameSize, frameY + frameSize);
    corridor.addColorStop(0, "rgba(123, 231, 255, 0.28)");
    corridor.addColorStop(0.5, `rgba(198, 255, 92, ${0.22 + pulse * 0.18})`);
    corridor.addColorStop(1, "rgba(123, 231, 255, 0.28)");
    ctx.fillStyle = corridor;
    ctx.fillRect(frameX + 8, frameY + 8, frameSize - 16, frameSize - 16);

    ctx.strokeStyle = `rgba(242, 247, 251, ${0.38 + pulse * 0.25})`;
    ctx.lineWidth = 2;
    for (let stripe = 0; stripe < 4; stripe += 1) {
      const y = frameY + 15 + stripe * 9;
      ctx.beginPath();
      ctx.moveTo(frameX + 12, y);
      ctx.lineTo(frameX + frameSize - 12, y);
      ctx.stroke();
    }
  }

  const leftPanelX = frameX + 8 - panelGap;
  const rightPanelX = frameX + frameSize - panelWidth - 8 + panelGap;
  const panelY = frameY + 8;
  const panelHeight = frameSize - 16;

  ctx.fillStyle = state.exit.unlocked ? "rgba(18, 33, 47, 0.82)" : "rgba(28, 47, 66, 0.96)";
  ctx.fillRect(leftPanelX, panelY, panelWidth, panelHeight);
  ctx.fillRect(rightPanelX, panelY, panelWidth, panelHeight);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 2;
  ctx.strokeRect(leftPanelX, panelY, panelWidth, panelHeight);
  ctx.strokeRect(rightPanelX, panelY, panelWidth, panelHeight);

  ctx.fillStyle = state.exit.unlocked ? "rgba(198, 255, 92, 0.22)" : "rgba(255, 107, 107, 0.26)";
  ctx.fillRect(leftPanelX + 6, panelY + 7, panelWidth - 12, 6);
  ctx.fillRect(rightPanelX + 6, panelY + 7, panelWidth - 12, 6);

  if (!state.exit.unlocked) {
    ctx.strokeStyle = `rgba(255, 107, 107, ${0.55 + pulse * 0.35})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(frameX + 12, frameY + frameSize - 14);
    ctx.lineTo(frameX + frameSize - 12, frameY + 14);
    ctx.moveTo(frameX + 12, frameY + 14);
    ctx.lineTo(frameX + frameSize - 12, frameY + frameSize - 14);
    ctx.stroke();
  } else {
    ctx.fillStyle = `rgba(242, 247, 251, ${0.7 + pulse * 0.25})`;
    for (let chevron = 0; chevron < 3; chevron += 1) {
      const arrowX = frameX + 14 + chevron * 12;
      ctx.beginPath();
      ctx.moveTo(arrowX, frameY + frameSize / 2 - 8);
      ctx.lineTo(arrowX + 8, frameY + frameSize / 2);
      ctx.lineTo(arrowX, frameY + frameSize / 2 + 8);
      ctx.lineTo(arrowX + 3, frameY + frameSize / 2 + 8);
      ctx.lineTo(arrowX + 11, frameY + frameSize / 2);
      ctx.lineTo(arrowX + 3, frameY + frameSize / 2 - 8);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.fillStyle = lightColor;
  for (let light = 0; light < 3; light += 1) {
    const offsetX = frameX + 10 + light * (frameSize / 2 - 4);
    ctx.beginPath();
    ctx.arc(offsetX, frameY - 8, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(offsetX, frameY + frameSize + 8, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPickups() {
  state.pickups.forEach((pickup) => {
    if (pickup.collected) {
      return;
    }

    ctx.save();
    ctx.translate(pickup.x, pickup.y);

    if (pickup.kind === "core") {
      ctx.fillStyle = "#7be7ff";
      ctx.beginPath();
      ctx.moveTo(0, -pickup.radius);
      ctx.lineTo(pickup.radius, 0);
      ctx.lineTo(0, pickup.radius);
      ctx.lineTo(-pickup.radius, 0);
      ctx.closePath();
      ctx.fill();
    }

    if (pickup.kind === "ammo") {
      ctx.fillStyle = "#ffd66d";
      ctx.fillRect(-12, -12, 24, 24);
      ctx.fillStyle = "#6a5119";
      ctx.fillRect(-3, -12, 6, 24);
    }

    if (pickup.kind === "medkit") {
      ctx.fillStyle = "#7ef0a0";
      ctx.fillRect(-13, -13, 26, 26);
      ctx.fillStyle = "#144a2b";
      ctx.fillRect(-4, -10, 8, 20);
      ctx.fillRect(-10, -4, 20, 8);
    }

    ctx.restore();
  });
}

function drawHazards() {
  state.hazards.forEach((hazard) => {
    ctx.fillStyle = hazard.color;
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawPlayer() {
  const blinking = state.player.invincible > 0 && Math.floor(state.player.invincible * 10) % 2 === 0;
  if (blinking) {
    return;
  }

  const angle = state.player.facingAngle;
  ctx.save();
  ctx.translate(state.player.x, state.player.y);
  ctx.rotate(angle);

  ctx.fillStyle = "#ffb24a";
  ctx.beginPath();
  ctx.arc(0, 0, state.player.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#10212f";
  ctx.fillRect(4, -3, 18, 6);
  ctx.fillStyle = "#fdf0d5";
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#10212f";
  ctx.beginPath();
  ctx.arc(-3, -2, 2.2, 0, Math.PI * 2);
  ctx.arc(4, -2, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (state.lastShotAt > 0) {
    ctx.strokeStyle = "rgba(255, 214, 109, 0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(state.player.x, state.player.y);
    ctx.lineTo(state.player.x + Math.cos(angle) * 28, state.player.y + Math.sin(angle) * 28);
    ctx.stroke();
  }
}

function getZombieHorrorTier(zombie) {
  const baseTier = Math.min(4, state.levelIndex);
  return Math.min(4, baseTier + (zombie.kind === "boss" ? 1 : 0));
}

function getZombieSkinColor(zombie, horrorTier) {
  if (zombie.color) {
    return zombie.color;
  }

  const palette = ["#9ce36f", "#88cd64", "#79b85d", "#8c7457", "#9a5454"];
  return palette[Math.min(horrorTier, palette.length - 1)];
}

function drawZombieFeatures(zombie, horrorTier) {
  const eyeColor = ["#20351f", "#ffef7a", "#ff9f43", "#ff6b6b", "#ff4d6d"][horrorTier];
  const woundColor = ["#20351f", "#2f241d", "#47241c", "#5b1717", "#760f18"][horrorTier];
  const pulse = Math.sin(performance.now() / 180 + zombie.x * 0.01) * 0.5 + 0.5;

  ctx.save();
  ctx.translate(zombie.x, zombie.y);

  ctx.fillStyle = `rgba(0, 0, 0, ${0.18 + horrorTier * 0.04})`;
  ctx.beginPath();
  ctx.ellipse(0, zombie.radius * 0.95, zombie.radius * 0.9, zombie.radius * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#20351f";
  ctx.beginPath();
  ctx.arc(-5, -4, 3, 0, Math.PI * 2);
  ctx.arc(5, -4, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = eyeColor;
  ctx.globalAlpha = 0.42 + pulse * 0.3;
  ctx.beginPath();
  ctx.arc(-5, -4, 4 + horrorTier * 0.35, 0, Math.PI * 2);
  ctx.arc(5, -4, 4 + horrorTier * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (horrorTier >= 2) {
    ctx.beginPath();
    ctx.arc(0, -11, 2.6 + horrorTier * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "#20351f";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-7, 7);
  ctx.lineTo(7, 7);
  ctx.stroke();

  if (horrorTier >= 1) {
    ctx.strokeStyle = woundColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-zombie.radius * 0.28, -zombie.radius * 0.1);
    ctx.lineTo(-zombie.radius * 0.05, zombie.radius * 0.22);
    ctx.moveTo(zombie.radius * 0.1, -zombie.radius * 0.26);
    ctx.lineTo(zombie.radius * 0.28, 0);
    ctx.stroke();
  }

  if (horrorTier >= 2) {
    ctx.fillStyle = woundColor;
    ctx.beginPath();
    ctx.moveTo(-9, 7);
    ctx.lineTo(-4, 12);
    ctx.lineTo(0, 7);
    ctx.lineTo(4, 12);
    ctx.lineTo(9, 7);
    ctx.closePath();
    ctx.fill();
  }

  if (horrorTier >= 3) {
    ctx.fillStyle = woundColor;
    for (let spike = 0; spike < 4; spike += 1) {
      const angle = -Math.PI / 2 + (spike - 1.5) * 0.45;
      const innerRadius = zombie.radius - 4;
      const outerRadius = zombie.radius + 8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle - 0.12) * innerRadius, Math.sin(angle - 0.12) * innerRadius);
      ctx.lineTo(Math.cos(angle) * outerRadius, Math.sin(angle) * outerRadius);
      ctx.lineTo(Math.cos(angle + 0.12) * innerRadius, Math.sin(angle + 0.12) * innerRadius);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (horrorTier >= 4) {
    ctx.strokeStyle = "rgba(118, 15, 24, 0.95)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-zombie.radius * 0.45, zombie.radius * 0.2);
    ctx.bezierCurveTo(-zombie.radius * 0.7, zombie.radius * 0.45, -zombie.radius * 0.55, zombie.radius * 0.7, -zombie.radius * 0.8, zombie.radius * 0.92);
    ctx.moveTo(zombie.radius * 0.38, zombie.radius * 0.16);
    ctx.bezierCurveTo(zombie.radius * 0.72, zombie.radius * 0.34, zombie.radius * 0.58, zombie.radius * 0.72, zombie.radius * 0.82, zombie.radius * 0.96);
    ctx.stroke();
  }

  ctx.restore();
}

function drawZombies() {
  state.zombies.forEach((zombie) => {
    const horrorTier = getZombieHorrorTier(zombie);
    ctx.fillStyle = getZombieSkinColor(zombie, horrorTier);
    ctx.beginPath();
    ctx.arc(zombie.x, zombie.y, zombie.radius, 0, Math.PI * 2);
    ctx.fill();

    if (horrorTier >= 1) {
      ctx.strokeStyle = `rgba(40, 18, 18, ${0.25 + horrorTier * 0.08})`;
      ctx.lineWidth = horrorTier >= 3 ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.arc(zombie.x, zombie.y, zombie.radius - 2, 0.2, Math.PI * 1.85);
      ctx.stroke();
    }

    if (zombie.kind === "boss") {
      ctx.strokeStyle = zombie.color || "#ff7a7a";
      ctx.lineWidth = 4;
      for (let arm = 0; arm < 6; arm += 1) {
        const angle = (Math.PI * 2 * arm) / 6 + performance.now() / 900;
        ctx.beginPath();
        ctx.moveTo(zombie.x + Math.cos(angle) * (zombie.radius - 4), zombie.y + Math.sin(angle) * (zombie.radius - 4));
        ctx.lineTo(zombie.x + Math.cos(angle) * (zombie.radius + 12), zombie.y + Math.sin(angle) * (zombie.radius + 12));
        ctx.stroke();
      }
    }

    drawZombieFeatures(zombie, horrorTier);

    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    const barWidth = zombie.kind === "boss" ? 52 : 32;
    ctx.fillRect(zombie.x - barWidth / 2, zombie.y - zombie.radius - 14, barWidth, 6);
    ctx.fillStyle = zombie.kind === "boss" ? "#ffd166" : "#ff6b6b";
    ctx.fillRect(
      zombie.x - barWidth / 2,
      zombie.y - zombie.radius - 14,
      (zombie.hp / zombie.maxHp) * barWidth,
      6
    );
  });
}

function drawBullets() {
  state.bullets.forEach((bullet) => {
    ctx.fillStyle = bullet.color || "#ffd66d";
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
    ctx.fill();
  });

  state.enemyProjectiles.forEach((bullet) => {
    ctx.fillStyle = bullet.color || "#9dff95";
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawParticles() {
  state.particles.forEach((particle) => {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    ctx.globalAlpha = alpha;

    if (particle.shape === "ring") {
      ctx.strokeStyle = particle.color;
      ctx.lineWidth = particle.lineWidth;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    ctx.fillStyle = particle.color;
    if (particle.shape === "square") {
      ctx.save();
      ctx.translate(particle.x, particle.y);
      ctx.rotate((1 - alpha) * Math.PI * 1.4);
      ctx.fillRect(-particle.size, -particle.size, particle.size * 2, particle.size * 2);
      ctx.restore();
      return;
    }

    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function drawTopLabels() {
  ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
  ctx.font = "700 16px 'Noto Sans SC'";
  ctx.fillText(levelConfigs[state.levelIndex].name, 24, 34);
  ctx.fillText(`${levelConfigs[state.levelIndex].difficulty}  能源核心 ${state.coresCollected} / ${state.coresNeeded}`, 24, 58);
  let objectiveText = "先收集全部能源核心";
  if (state.coresCollected >= state.coresNeeded && !state.bossSpawned) {
    objectiveText = "清空小怪，精英怪即将出现";
  } else if (state.bossSpawned && !state.bossDefeated) {
    objectiveText = "击败本关精英怪";
  } else if (state.exit.unlocked) {
    objectiveText = "撤离门已开启";
  }
  const controlText = inputProfile.touchControlsEnabled ? "右下射击  右侧换弹  右上暂停" : "按 R 换弹  按 P 暂停";
  ctx.fillText(objectiveText, 700, 34);
  ctx.fillText(controlText, 700, 58);
}

function render() {
  drawBackground();
  drawGrid();
  drawWalls();
  drawExit();
  drawHazards();
  drawPickups();
  drawBullets();
  drawZombies();
  drawPlayer();
  drawParticles();
  drawTopLabels();
}

function gameLoop(timestamp) {
  if (state.screen !== "playing") {
    render();
    return;
  }

  const dt = Math.min((timestamp - lastTick) / 1000, 0.032);
  lastTick = timestamp;
  update(dt);
  render();

  if (state.screen === "playing") {
    animationFrameId = requestAnimationFrame(gameLoop);
  }
}

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  keysDown.add(key);

  if (key === " " || event.code === "Space") {
    event.preventDefault();
    shoot();
  }

  if (key === "r") {
    beginReload();
  }

  if (key === "p") {
    if (state.screen === "playing") {
      pauseGame();
    } else if (state.screen === "paused") {
      resumeGame();
    }
  }
});

document.addEventListener("keyup", (event) => {
  keysDown.delete(event.key.toLowerCase());
});

canvas.addEventListener("mousemove", (event) => {
  const rect = canvas.getBoundingClientRect();
  mousePosition = {
    x: ((event.clientX - rect.left) / rect.width) * WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * HEIGHT
  };
});

canvas.addEventListener("mousedown", () => {
  shoot();
});

function isGameTouchTarget(target) {
  if (!(target instanceof Node)) {
    return false;
  }
  return gameArea.contains(target) || touchControls.contains(target);
}

function preventSafariViewportGestures(event) {
  if (!shouldLockTouchViewport()) {
    return;
  }
  if (event.cancelable) {
    event.preventDefault();
  }
}

function handleDocumentTouchStart(event) {
  if (!shouldLockTouchViewport()) {
    return;
  }
  if (event.touches.length > 1 && event.cancelable) {
    event.preventDefault();
  }
}

function handleDocumentTouchMove(event) {
  if (!shouldLockTouchViewport()) {
    return;
  }
  if (!isGameTouchTarget(event.target) && event.touches.length <= 1) {
    return;
  }
  if (event.cancelable) {
    event.preventDefault();
  }
}

function handleDocumentTouchEnd(event) {
  if (!shouldLockTouchViewport()) {
    return;
  }
  const now = Date.now();
  if (now - lastTouchEndAt < 320 && event.cancelable) {
    event.preventDefault();
  }
  lastTouchEndAt = now;
}

function updateJoystick(clientX, clientY) {
  const rect = joystickBase.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const maxDistance = rect.width * 0.32;
  const dx = clientX - centerX;
  const dy = clientY - centerY;
  const distanceToCenter = Math.hypot(dx, dy) || 1;
  const limitedDistance = Math.min(distanceToCenter, maxDistance);
  const normalizedX = (dx / distanceToCenter) * limitedDistance;
  const normalizedY = (dy / distanceToCenter) * limitedDistance;

  joystickKnob.style.transform = `translate(calc(-50% + ${normalizedX}px), calc(-50% + ${normalizedY}px))`;
  touchMove.x = normalizedX / maxDistance;
  touchMove.y = normalizedY / maxDistance;
  touchMove.active = true;
}

function resetJoystick() {
  joystickKnob.style.transform = "translate(-50%, -50%)";
  touchMove.x = 0;
  touchMove.y = 0;
  touchMove.active = false;
}

function shouldHandleTouchPointer(event) {
  if (!inputProfile.touchControlsEnabled) {
    return false;
  }
  return event.pointerType !== "mouse" || !inputProfile.canHover;
}

function handleJoystickPointerDown(event) {
  if (!shouldHandleTouchPointer(event)) {
    return;
  }
  event.preventDefault();
  joystickPointerId = event.pointerId;
  joystickBase.setPointerCapture?.(event.pointerId);
  updateJoystick(event.clientX, event.clientY);
}

function handleJoystickPointerMove(event) {
  if (event.pointerId !== joystickPointerId) {
    return;
  }
  event.preventDefault();
  updateJoystick(event.clientX, event.clientY);
}

function handleJoystickPointerEnd(event) {
  if (event.pointerId !== joystickPointerId) {
    return;
  }
  joystickPointerId = null;
  resetJoystick();
}

function handleTouchShoot(event) {
  if (!shouldHandleTouchPointer(event)) {
    return;
  }
  event.preventDefault();
  aimAtNearestThreat();
  shoot();
}

function handleTouchReload(event) {
  if (!shouldHandleTouchPointer(event)) {
    return;
  }
  event.preventDefault();
  beginReload();
}

function handleTouchPause(event) {
  if (!shouldHandleTouchPointer(event)) {
    return;
  }
  event.preventDefault();
  if (state.screen === "playing") {
    pauseGame();
  } else if (state.screen === "paused") {
    resumeGame();
  }
}

joystickBase.addEventListener("pointerdown", handleJoystickPointerDown);
joystickBase.addEventListener("pointermove", handleJoystickPointerMove);
joystickBase.addEventListener("pointerup", handleJoystickPointerEnd);
joystickBase.addEventListener("pointercancel", handleJoystickPointerEnd);
joystickBase.addEventListener("pointerleave", handleJoystickPointerEnd);

shootButton.addEventListener("pointerdown", handleTouchShoot);
reloadButton.addEventListener("pointerdown", handleTouchReload);
pauseButton.addEventListener("pointerdown", handleTouchPause);

document.addEventListener("touchstart", handleDocumentTouchStart, { passive: false });
document.addEventListener("touchmove", handleDocumentTouchMove, { passive: false });
document.addEventListener("touchend", handleDocumentTouchEnd, { passive: false });
document.addEventListener("gesturestart", preventSafariViewportGestures, { passive: false });
document.addEventListener("gesturechange", preventSafariViewportGestures, { passive: false });
document.addEventListener("gestureend", preventSafariViewportGestures, { passive: false });

startButton.addEventListener("click", () => {
  if (overlayActions.primary === "resume" || state.screen === "paused") {
    resumeGame();
    return;
  }

  startGame();
});

continueLevelButton.addEventListener("click", () => {
  if (overlayActions.secondary === "restart-level") {
    restartFromFailedLevel();
  }
});

window.addEventListener("resize", syncAdaptiveUi);
window.addEventListener("orientationchange", syncAdaptiveUi);
Object.values(capabilityQueries).forEach((query) => bindMediaQueryChange(query, syncAdaptiveUi));
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", scheduleGameViewportLayout);
  window.visualViewport.addEventListener("scroll", scheduleGameViewportLayout);
}

syncAdaptiveUi();
showOverlay(
  "准备出发",
  "撤离行动开始",
  getStartOverlayText(),
  "开始游戏",
  { primaryAction: "start" }
);
state.player = freshPlayer();
updateHud();
render();
