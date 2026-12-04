/**
 * Passable Room Card
 * Version: 1.6.0
 * GitHub: https://github.com/GBear09/passable-room-card
 *
 * Dynamic Home Assistant Room Overview & Control Custom Card.
 * Auto-discovers room devices by HA Area and renders Material 3 Expressive
 * Compact (with Expanded-in-Popup) or inline Expanded views.
 */

const CARD_VERSION = "1.6.0";

console.info(
  `%c PASSABLE-ROOM-CARD %c v${CARD_VERSION} IS LOADED `,
  "color: white; background: #0284c7; font-weight: bold; padding: 2px 6px; border-radius: 4px 0 0 4px;",
  "color: #0284c7; background: #e0f2fe; font-weight: bold; padding: 2px 6px; border-radius: 0 4px 4px 0;"
);

const LitElement = Object.getPrototypeOf(
  customElements.get("ha-panel-lovelace") ||
    customElements.get("hui-entities-card") ||
    customElements.get("hui-masonry-view") ||
    customElements.get("hc-main")
);
const html = LitElement.prototype.html;
const css = LitElement.prototype.css;

const ROOM_ICON_KEYWORDS = [
  ["living", "mdi:sofa"],
  ["family", "mdi:sofa"],
  ["den", "mdi:sofa"],
  ["foyer", "mdi:door-open"],
  ["entry", "mdi:door-open"],
  ["hall", "mdi:door-open"],
  ["kitchen", "mdi:silverware-fork-knife"],
  ["dining", "mdi:table-chair"],
  ["bedroom", "mdi:bed-king"],
  ["master", "mdi:bed-king"],
  ["primary", "mdi:bed-king"],
  ["guest", "mdi:bed"],
  ["kids", "mdi:bed-single"],
  ["office", "mdi:desk"],
  ["study", "mdi:desk"],
  ["bath", "mdi:shower"],
  ["laundry", "mdi:washing-machine"],
  ["garage", "mdi:garage"],
  ["basement", "mdi:stairs-down"],
  ["playroom", "mdi:toy-brick"],
  ["patio", "mdi:deck"],
  ["porch", "mdi:porch"],
];

const KNOWN_SPEAKER_SETTING_SUFFIXES = new Set([
  "audio_delay", "balance", "bass", "treble", "sub_gain", "subwoofer_gain",
  "subwoofer_level", "surround_level", "music_surround_level", "dialog_level",
  "center_level", "height_level", "crossfade", "loudness", "night_sound",
  "night_mode", "speech_enhancement", "dialog_enhancer", "subwoofer_enabled",
  "surround_enabled", "surround_music_full_volume", "tv_autoplay",
  "ungroup_on_autoplay", "touch_controls", "status_light", "bass_boost",
  "dynamic_volume", "dynamic_eq", "pure_direct", "sound_mode", "equalizer",
  "eq_preset", "audio_mode", "listening_mode",
]);

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

class PassableRoomCard extends LitElement {
  static get properties() {
    return {
      hass: {},
      config: {},
      _modalOpen: { state: true },
      _modalClosing: { state: true },
      _modalTab: { state: true },
      _lightMode: { state: true },
      _selectedMediaId: { state: true },
      _speakerSettingsOpen: { state: true },
      _draggingSliders: { state: true },
      _artworkPalette: { state: true },
      _nowTick: { state: true },
      _toastMessage: { state: true },
      _toastVisible: { state: true },
    };
  }

  constructor() {
    super();
    this._modalOpen = false;
    this._modalClosing = false;
    this._closeModalTimer = null;
    this._modalTab = "controls";
    this._lightMode = "group";
    this._selectedMediaId = null;
    this._speakerSettingsOpen = false;
    this._draggingSliders = {};
    this._artworkPalette = null;
    this._lastArtUrl = null;
    this._nowTick = 0;
    this._tickInterval = null;
    this._toastMessage = "";
    this._toastVisible = false;
    this._toastTimer = null;
    this._onKeyDown = (ev) => {
      if (ev.key === "Escape" && this._modalOpen) {
        this._closeModal();
      }
    };
  }

  setConfig(config) {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this.config = {
      layout: "compact",
      show_header: true,
      default_light_mode: "group",
      exclude_entities: [],
      pinned_entities: [],
      ...config,
    };
    this._lightMode = this.config.default_light_mode === "individual" ? "individual" : "group";
  }

  getCardSize() {
    return this.config?.layout === "expanded" ? 5 : 3;
  }

  getGridOptions() {
    const isExpanded = this.config?.layout === "expanded";
    return {
      columns: isExpanded ? 12 : 6,
      min_columns: isExpanded ? 6 : 4,
      rows: "auto",
      min_rows: isExpanded ? 3 : 2,
    };
  }

  static getConfigElement() {
    return document.createElement("passable-room-card-editor");
  }

  static getStubConfig(hass) {
    const areas = hass?.areas ? Object.keys(hass.areas) : [];
    return {
      type: "custom:passable-room-card",
      area: areas[0] || "",
      layout: "compact",
    };
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener("keydown", this._onKeyDown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("keydown", this._onKeyDown);
    if (this._toastTimer) clearTimeout(this._toastTimer);
    if (this._closeModalTimer) clearTimeout(this._closeModalTimer);
    this._stopTicker();
  }

  _startTicker() {
    if (this._tickInterval) return;
    this._tickInterval = setInterval(() => {
      this._nowTick = Date.now();
    }, 1000);
  }

  _stopTicker() {
    if (this._tickInterval) {
      clearInterval(this._tickInterval);
      this._tickInterval = null;
    }
  }

  _extractArtworkColors(url) {
    if (!url) {
      this._lastArtUrl = null;
      this._artworkPalette = null;
      return;
    }
    if (url === this._lastArtUrl) return;
    this._lastArtUrl = url;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;

        const buckets = new Map();
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
          if (l < 12 || l > 92) continue;
          const bucketKey = Math.floor(h / 15) * 15;
          const cur = buckets.get(bucketKey) || { score: 0, hSum: 0, sSum: 0, count: 0 };
          const weight = 1 + (s / 40);
          cur.score += weight;
          cur.hSum += h;
          cur.sSum += s;
          cur.count += 1;
          buckets.set(bucketKey, cur);
        }

        if (buckets.size === 0) {
          this._artworkPalette = null;
          return;
        }

        let best = null;
        buckets.forEach((b) => {
          if (!best || b.score > best.score) best = b;
        });

        const avgH = Math.round(best.hSum / best.count);
        const avgS = Math.round(best.sSum / best.count);
        const isDark = this.hass?.themes?.darkMode !== false;

        if (isDark) {
          const bgS = Math.max(14, Math.min(32, avgS));
          const accS = Math.max(35, Math.min(68, avgS));
          this._artworkPalette = {
            url,
            bg: `hsl(${avgH}, ${bgS}%, 11%)`,
            accent: `hsl(${avgH}, ${accS}%, 76%)`,
            trackBg: `hsl(${avgH}, ${Math.max(16, Math.min(32, avgS))}%, 24%)`,
            onBg: `hsl(${avgH}, 20%, 92%)`,
          };
        } else {
          const bgS = Math.max(18, Math.min(35, avgS));
          const accS = Math.max(45, Math.min(68, avgS));
          this._artworkPalette = {
            url,
            bg: `hsl(${avgH}, ${bgS}%, 94%)`,
            accent: `hsl(${avgH}, ${accS}%, 36%)`,
            trackBg: `hsl(${avgH}, ${bgS}%, 82%)`,
            onBg: `hsl(${avgH}, 25%, 14%)`,
          };
        }
      } catch (_e) {
        // CORS or canvas failure falls back cleanly to standard M3 surface
        this._artworkPalette = null;
      }
    };
    img.onerror = () => {
      this._artworkPalette = null;
    };
    img.src = url;
  }

  _showToast(msg) {
    this._toastMessage = msg;
    this._toastVisible = true;
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this._toastVisible = false;
    }, 2400);
  }

  _openMoreInfo(entityId, ev) {
    if (ev) ev.stopPropagation();
    if (!entityId) return;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId },
        bubbles: true,
        composed: true,
      })
    );
  }

  _navigate(path, ev) {
    if (ev) ev.stopPropagation();
    if (!path) return;
    window.history.pushState(null, "", path);
    window.dispatchEvent(new CustomEvent("location-changed", { bubbles: true, composed: true }));
    this._closeModal();
  }

  _openModal(tab = "controls", ev) {
    if (ev) ev.stopPropagation();
    if (this._closeModalTimer) clearTimeout(this._closeModalTimer);
    this._modalClosing = false;
    this._modalTab = tab;
    this._modalOpen = true;
  }

  _closeModal(ev) {
    if (ev) ev.stopPropagation();
    if (!this._modalOpen || this._modalClosing) return;
    this._modalClosing = true;
    this._closeModalTimer = setTimeout(() => {
      this._modalOpen = false;
      this._modalClosing = false;
    }, 160);
  }

  _isValidState(stateObj) {
    return Boolean(
      stateObj &&
      stateObj.state !== undefined &&
      stateObj.state !== "unavailable" &&
      stateObj.state !== "unknown"
    );
  }

  _friendlyName(entityId, stateObj) {
    if (stateObj?.attributes?.friendly_name) {
      return stateObj.attributes.friendly_name;
    }
    return (entityId || "").split(".").pop().replace(/_/g, " ");
  }

  _guessRoomIcon(areaObj, name) {
    if (this.config?.icon) return this.config.icon;
    if (areaObj?.icon) return areaObj.icon;
    const lower = (name || "").toLowerCase();
    for (const [kw, icon] of ROOM_ICON_KEYWORDS) {
      if (lower.includes(kw)) return icon;
    }
    return "mdi:home-outline";
  }

  _discoverSpeakerSettings(mediaEntityId, allAreaIds) {
    const hass = this.hass;
    const states = hass?.states || {};
    const entitiesReg = hass?.entities || {};
    const mediaReg = entitiesReg[mediaEntityId];
    const mediaState = states[mediaEntityId];
    const mediaName = this._friendlyName(mediaEntityId, mediaState);
    const deviceId = mediaReg?.device_id || null;

    const numbers = [];
    const switches = [];
    const selects = [];

    const candidateIds = deviceId
      ? Object.keys(entitiesReg).filter((eid) => {
          const reg = entitiesReg[eid];
          return reg && !reg.disabled_by && !reg.hidden && reg.entity_category !== "diagnostic" && reg.device_id === deviceId;
        })
      : allAreaIds.filter((eid) => {
          const suffix = eid.split(".").slice(1).join(".");
          return Array.from(KNOWN_SPEAKER_SETTING_SUFFIXES).some((s) => suffix.endsWith(`_${s}`) || suffix === s);
        });

    const cleanLabel = (eid, st) => {
      let label = this._friendlyName(eid, st);
      if (mediaName && label.toLowerCase().startsWith(mediaName.toLowerCase())) {
        const stripped = label.slice(mediaName.length).replace(/^[\s\-:_]+/, "").trim();
        if (stripped) label = stripped;
      }
      return label;
    };

    candidateIds.forEach((eid) => {
      const st = states[eid];
      if (!st || !this._isValidState(st)) return;
      const domain = eid.split(".")[0];
      const suffix = eid.split(".").slice(1).join(".");
      if (st.attributes?.device_class === "battery" || suffix.includes("firmware") || suffix.includes("update")) return;

      if (domain === "number") {
        numbers.push({
          id: eid,
          label: cleanLabel(eid, st),
          value: parseFloat(st.state),
          min: st.attributes?.min ?? 0,
          max: st.attributes?.max ?? 100,
          step: st.attributes?.step ?? 1,
          unit: st.attributes?.unit_of_measurement || "",
        });
      } else if (domain === "switch") {
        switches.push({
          id: eid,
          label: cleanLabel(eid, st),
          on: st.state === "on",
        });
      } else if (domain === "select" && Array.isArray(st.attributes?.options)) {
        selects.push({
          id: eid,
          label: cleanLabel(eid, st),
          value: st.state,
          options: st.attributes.options,
        });
      }
    });

    return {
      numbers,
      switches,
      selects,
      hasAny: numbers.length > 0 || switches.length > 0 || selects.length > 0,
    };
  }

  _findMusicAssistantEntity(mediaEntityId, allAreaIds) {
    const hass = this.hass;
    const entitiesReg = hass?.entities || {};
    const states = hass?.states || {};
    const reg = entitiesReg[mediaEntityId];
    if (reg?.platform === "music_assistant" || /_ma$/i.test(mediaEntityId)) {
      return mediaEntityId;
    }
    const maCandidate = `${mediaEntityId}_ma`;
    if (states[maCandidate]) return maCandidate;
    if (reg?.device_id) {
      const sibling = allAreaIds.find(
        (eid) => eid.startsWith("media_player.") && entitiesReg[eid]?.device_id === reg.device_id && entitiesReg[eid]?.platform === "music_assistant"
      );
      if (sibling) return sibling;
    }
    return null;
  }

  _discoverRoom() {
    const hass = this.hass;
    const c = this.config || {};
    const areaId = c.area || "";
    const areaObj = hass?.areas?.[areaId] || null;
    const roomName = c.name || areaObj?.name || (areaId ? areaId.replace(/_/g, " ") : "Select an Area");
    const roomIcon = this._guessRoomIcon(areaObj, roomName);

    const excluded = new Set(Array.isArray(c.exclude_entities) ? c.exclude_entities : []);
    const pinnedSet = new Set(Array.isArray(c.pinned_entities) ? c.pinned_entities : []);

    const entitiesReg = hass?.entities || {};
    const devicesReg = hass?.devices || {};
    const states = hass?.states || {};

    const areaEntityIds = [];
    const seen = new Set();

    if (areaId) {
      Object.keys(entitiesReg).forEach((entityId) => {
        const reg = entitiesReg[entityId];
        if (!reg || reg.disabled_by || reg.hidden_by) return;
        const devArea = reg.device_id ? devicesReg[reg.device_id]?.area_id : null;
        const effectiveArea = reg.area_id || devArea;
        if (effectiveArea === areaId && states[entityId] && !seen.has(entityId)) {
          seen.add(entityId);
          areaEntityIds.push(entityId);
        }
      });
    }

    [c.temperature_entity, c.humidity_entity, c.lux_entity, c.presence_entity, c.light_group]
      .filter((eid) => eid && states[eid] && !seen.has(eid))
      .forEach((eid) => {
        seen.add(eid);
        areaEntityIds.push(eid);
      });

    const activeIds = areaEntityIds.filter((eid) => !excluded.has(eid));

    const findBatteryForEntity = (entityId) => {
      const reg = entitiesReg[entityId];
      if (!reg?.device_id) return null;
      const batId = areaEntityIds.find((otherId) => {
        if (!otherId.startsWith("sensor.")) return false;
        const otherReg = entitiesReg[otherId];
        if (otherReg?.device_id !== reg.device_id) return false;
        return states[otherId]?.attributes?.device_class === "battery";
      });
      if (!batId || !this._isValidState(states[batId])) return null;
      const val = parseFloat(states[batId].state);
      return Number.isFinite(val) ? Math.round(val) : null;
    };

    const lights = [];
    const fans = [];
    const locks = [];
    const mediaPlayers = [];
    const contacts = [];
    const safety = [];
    const presenceSensors = [];
    const tempSensors = [];
    const humiditySensors = [];
    const luxSensors = [];
    const climates = [];

    activeIds.forEach((entityId) => {
      const st = states[entityId];
      if (!st) return;
      const domain = entityId.split(".")[0];
      const dc = st.attributes?.device_class || "";

      if (domain === "light") {
        if (c.light_group && entityId === c.light_group) return;
        const briRaw = st.attributes?.brightness;
        const brightness = st.state === "on"
          ? (briRaw != null ? Math.round((briRaw / 255) * 100) : 100)
          : 0;
        lights.push({
          id: entityId,
          name: this._friendlyName(entityId, st),
          on: st.state === "on",
          brightness,
          supportsDimming: Array.isArray(st.attributes?.supported_color_modes)
            ? st.attributes.supported_color_modes.some((m) => m !== "onoff")
            : briRaw != null,
          pinned: pinnedSet.size > 0 ? pinnedSet.has(entityId) : lights.length < 3,
          stateObj: st,
        });
      } else if (domain === "fan") {
        const pct = st.attributes?.percentage;
        fans.push({
          id: entityId,
          name: this._friendlyName(entityId, st),
          on: st.state === "on",
          percentage: pct != null ? Math.round(pct) : (st.state === "on" ? 100 : 0),
          supportsPct: pct !== undefined,
          stateObj: st,
        });
      } else if (domain === "lock") {
        locks.push({
          id: entityId,
          name: this._friendlyName(entityId, st),
          state: st.state,
          locked: st.state === "locked",
          unlocked: st.state === "unlocked" || st.state === "jammed",
          battery: findBatteryForEntity(entityId),
          stateObj: st,
        });
      } else if (domain === "media_player") {
        mediaPlayers.push(st);
      } else if (domain === "climate") {
        climates.push(st);
      } else if (domain === "binary_sensor") {
        if (["occupancy", "presence", "motion"].includes(dc)) {
          presenceSensors.push(st);
        } else if (["door", "window", "garage_door", "opening"].includes(dc)) {
          contacts.push({
            id: entityId,
            name: this._friendlyName(entityId, st),
            open: st.state === "on",
            deviceClass: dc,
            stateObj: st,
          });
        } else if (["smoke", "carbon_monoxide", "gas", "moisture", "safety"].includes(dc)) {
          safety.push({
            id: entityId,
            name: this._friendlyName(entityId, st),
            alert: st.state === "on",
            deviceClass: dc,
            stateObj: st,
          });
        }
      } else if (domain === "sensor") {
        if (dc === "temperature") tempSensors.push(st);
        else if (dc === "humidity") humiditySensors.push(st);
        else if (dc === "illuminance") luxSensors.push(st);
      }
    });

    // Temperature
    let temperature = null;
    const tempSource = (c.temperature_entity && states[c.temperature_entity]) ||
      tempSensors.find((s) => this._isValidState(s));
    if (tempSource && this._isValidState(tempSource)) {
      const val = parseFloat(tempSource.state);
      if (Number.isFinite(val)) {
        temperature = {
          id: tempSource.entity_id,
          value: val,
          unit: tempSource.attributes?.unit_of_measurement || hass?.config?.unit_system?.temperature || "°F",
        };
      }
    } else if (climates.length > 0 && climates[0].attributes?.current_temperature != null) {
      const val = parseFloat(climates[0].attributes.current_temperature);
      if (Number.isFinite(val)) {
        temperature = {
          id: climates[0].entity_id,
          value: val,
          unit: hass?.config?.unit_system?.temperature || "°F",
        };
      }
    }

    // Humidity
    let humidity = null;
    const humSource = (c.humidity_entity && states[c.humidity_entity]) ||
      humiditySensors.find((s) => this._isValidState(s));
    if (humSource && this._isValidState(humSource)) {
      const val = parseFloat(humSource.state);
      if (Number.isFinite(val)) {
        humidity = { id: humSource.entity_id, value: Math.round(val), unit: "%" };
      }
    } else if (climates.length > 0 && climates[0].attributes?.current_humidity != null) {
      const val = parseFloat(climates[0].attributes.current_humidity);
      if (Number.isFinite(val)) {
        humidity = { id: climates[0].entity_id, value: Math.round(val), unit: "%" };
      }
    }

    // Lux
    let lux = null;
    const luxSource = (c.lux_entity && states[c.lux_entity]) ||
      luxSensors.find((s) => this._isValidState(s));
    if (luxSource && this._isValidState(luxSource)) {
      const val = parseFloat(luxSource.state);
      if (Number.isFinite(val)) {
        lux = {
          id: luxSource.entity_id,
          value: Math.round(val),
          unit: luxSource.attributes?.unit_of_measurement || "lx",
        };
      }
    }

    // Presence
    let presence = null;
    if (c.presence_entity && states[c.presence_entity]) {
      const ps = states[c.presence_entity];
      presence = {
        id: ps.entity_id,
        occupied: ps.state === "on",
        name: this._friendlyName(ps.entity_id, ps),
      };
    } else if (presenceSensors.length > 0) {
      const activeSensor = presenceSensors.find((s) => s.state === "on") || presenceSensors[0];
      presence = {
        id: activeSensor.entity_id,
        occupied: presenceSensors.some((s) => s.state === "on"),
        name: this._friendlyName(activeSensor.entity_id, activeSensor),
      };
    }

    // Media Players
    const mediaPriority = { playing: 5, paused: 4, buffering: 3, on: 2, idle: 1 };
    const sortedMedia = [...mediaPlayers].sort(
      (a, b) => (mediaPriority[b.state] || 0) - (mediaPriority[a.state] || 0)
    );
    const allMedia = sortedMedia.map((m) => this._buildMediaModel(m, areaEntityIds));
    const selectedMedia =
      (this._selectedMediaId && allMedia.find((m) => m.id === this._selectedMediaId)) ||
      allMedia[0] ||
      null;

    // Light Summary
    const onLights = lights.filter((l) => l.on);
    const avgBrightness = onLights.length
      ? Math.round(onLights.reduce((sum, l) => sum + l.brightness, 0) / onLights.length)
      : 0;

    // Alert State
    const hasSafetyAlert = safety.some((s) => s.alert);
    const openContacts = contacts.filter((ct) => ct.open);
    const unlockedLocks = locks.filter((lk) => lk.unlocked);
    const alertLevel = hasSafetyAlert
      ? "danger"
      : (openContacts.length > 0 || unlockedLocks.length > 0 ? "warn" : "none");

    return {
      areaId,
      roomName,
      roomIcon,
      temperature,
      humidity,
      lux,
      presence,
      lights,
      onLights,
      avgBrightness,
      lightGroupId: c.light_group && states[c.light_group] ? c.light_group : null,
      fans,
      locks,
      primaryMedia: selectedMedia,
      allMedia,
      contacts,
      openContacts,
      safety,
      hasSafetyAlert,
      alertLevel,
      allDiscoveredIds: areaEntityIds,
      excludedSet: excluded,
    };
  }

  _buildMediaModel(st, areaEntityIds) {
    const attrs = st.attributes || {};
    const isTv = attrs.device_class === "tv" || Boolean(attrs.source && !attrs.media_artist);
    const appOrChannel = attrs.app_name || attrs.source || "";
    const picRaw = attrs.entity_picture_local || attrs.entity_picture || "";
    const artworkUrl = picRaw && this.hass?.hassUrl ? this.hass.hassUrl(picRaw) : picRaw;
    const playing = st.state === "playing";
    const paused = st.state === "paused";
    const title = attrs.media_title || (playing ? "Playing" : paused ? "Paused" : this._friendlyName(st.entity_id, st));
    const subtitle = isTv
      ? [appOrChannel, attrs.media_series_title].filter(Boolean).join(" · ") || this._friendlyName(st.entity_id, st)
      : [attrs.media_album_name, attrs.media_artist].filter(Boolean).join(" • ") || this._friendlyName(st.entity_id, st);

    const badgeText = appOrChannel
      ? appOrChannel.slice(0, 5).toUpperCase()
      : (isTv ? "TV" : "MEDIA");

    // Elapsed time calculation
    const duration = typeof attrs.media_duration === "number" && attrs.media_duration > 0 ? attrs.media_duration : 0;
    let position = typeof attrs.media_position === "number" ? attrs.media_position : 0;
    if (playing && attrs.media_position_updated_at && duration > 0) {
      const updatedMs = new Date(attrs.media_position_updated_at).getTime();
      if (Number.isFinite(updatedMs)) {
        const deltaSec = Math.max(0, (Date.now() - updatedMs) / 1000);
        position = Math.min(duration, position + deltaSec);
      }
    }

    const maEntityId = this._findMusicAssistantEntity(st.entity_id, areaEntityIds);
    const speakerSettings = this._discoverSpeakerSettings(st.entity_id, areaEntityIds);
    const sourceList = Array.isArray(attrs.source_list) ? attrs.source_list : [];

    return {
      id: st.entity_id,
      name: this._friendlyName(st.entity_id, st),
      state: st.state,
      playing,
      paused,
      isTv,
      title,
      subtitle,
      rawTitle: attrs.media_title || "",
      rawArtist: attrs.media_artist || "",
      appOrChannel,
      badgeText,
      artworkUrl,
      duration,
      position,
      shuffle: Boolean(attrs.shuffle),
      repeat: attrs.repeat || "off",
      volume: attrs.volume_level != null ? Math.round(attrs.volume_level * 100) : null,
      muted: Boolean(attrs.is_volume_muted),
      sourceList,
      currentSource: attrs.source || "",
      maEntityId,
      canRadioMix: Boolean((maEntityId || this.hass?.services?.music_assistant) && (attrs.media_title || attrs.media_artist)),
      speakerSettings,
    };
  }

  // --- Slider Drag Helpers ---
  _getSliderValue(key, fallback) {
    if (this._draggingSliders && this._draggingSliders[key] !== undefined) {
      return this._draggingSliders[key];
    }
    return fallback;
  }

  _onSliderInput(key, ev) {
    const val = parseFloat(ev.target.value);
    this._draggingSliders = { ...this._draggingSliders, [key]: val };
  }

  _clearSliderDrag(key) {
    const next = { ...this._draggingSliders };
    delete next[key];
    this._draggingSliders = next;
  }

  // --- Service Call Actions ---
  _toggleAllLights(room, ev) {
    if (ev) ev.stopPropagation();
    if (!this.hass || room.lights.length === 0) return;
    const turnOn = room.onLights.length === 0;
    const target = room.lightGroupId || room.lights.map((l) => l.id);
    this.hass.callService("light", turnOn ? "turn_on" : "turn_off", { entity_id: target });
    this._showToast(`${room.roomName}: Turning ${turnOn ? "on" : "off"} lights`);
  }

  _onGroupSliderChange(room, ev) {
    const pct = parseInt(ev.target.value, 10);
    this._clearSliderDrag("__group__");
    if (!this.hass || room.lights.length === 0) return;
    const target = room.lightGroupId || room.lights.map((l) => l.id);
    if (pct <= 0) {
      this.hass.callService("light", "turn_off", { entity_id: target });
    } else {
      this.hass.callService("light", "turn_on", { entity_id: target, brightness_pct: pct });
    }
  }

  _toggleSingleLight(light, ev) {
    if (ev) ev.stopPropagation();
    if (!this.hass) return;
    this.hass.callService("light", light.on ? "turn_off" : "turn_on", { entity_id: light.id });
  }

  _onSingleLightSliderChange(light, ev) {
    const pct = parseInt(ev.target.value, 10);
    this._clearSliderDrag(light.id);
    if (!this.hass) return;
    if (pct <= 0) {
      this.hass.callService("light", "turn_off", { entity_id: light.id });
    } else {
      this.hass.callService("light", "turn_on", { entity_id: light.id, brightness_pct: pct });
    }
  }

  _cycleFan(fan, ev) {
    if (ev) ev.stopPropagation();
    if (!this.hass || !fan) return;
    if (!fan.supportsPct) {
      this.hass.callService("fan", fan.on ? "turn_off" : "turn_on", { entity_id: fan.id });
      this._showToast(`${fan.name}: ${fan.on ? "Off" : "On"}`);
      return;
    }
    const cur = fan.on ? fan.percentage : 0;
    const next = cur === 0 ? 33 : cur <= 40 ? 66 : cur <= 75 ? 100 : 0;
    if (next === 0) {
      this.hass.callService("fan", "turn_off", { entity_id: fan.id });
      this._showToast(`${fan.name}: Off`);
    } else {
      this.hass.callService("fan", "set_percentage", { entity_id: fan.id, percentage: next });
      this._showToast(`${fan.name}: ${next}%`);
    }
  }

  _toggleLock(lock, ev) {
    if (ev) ev.stopPropagation();
    if (!this.hass || !lock) return;
    const service = lock.locked ? "unlock" : "lock";
    this.hass.callService("lock", service, { entity_id: lock.id });
    this._showToast(`${lock.name}: ${lock.locked ? "Unlocking..." : "Locking..."}`);
  }

  _mediaAction(media, service, data = {}, ev) {
    if (ev) ev.stopPropagation();
    if (!this.hass || !media) return;
    this.hass.callService("media_player", service, { entity_id: media.id, ...data });
  }

  _onSeekClick(media, ev) {
    if (!this.hass || !media || !media.duration) return;
    const rect = ev.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    const seekPos = Math.round(ratio * media.duration);
    this.hass.callService("media_player", "media_seek", {
      entity_id: media.id,
      seek_position: seekPos,
    });
  }

  _cycleRepeat(media, ev) {
    const order = ["off", "all", "one"];
    const next = order[(order.indexOf(media.repeat) + 1) % order.length];
    this._mediaAction(media, "repeat_set", { repeat: next }, ev);
  }

  _onVolumeSliderChange(media, ev) {
    const pct = parseInt(ev.target.value, 10);
    this._clearSliderDrag(`vol:${media.id}`);
    if (!this.hass) return;
    this.hass.callService("media_player", "volume_set", {
      entity_id: media.id,
      volume_level: pct / 100,
    });
  }

  _startRadioMix(media, ev) {
    if (ev) ev.stopPropagation();
    if (!this.hass || !media) return;
    const seed = media.rawTitle || media.rawArtist;
    if (!seed) {
      this._showToast("Play a track or artist first to start Radio Mix");
      return;
    }
    const mediaType = media.rawTitle ? "track" : "artist";
    const targetId = media.maEntityId || media.id;
    this.hass.callService(
      "music_assistant",
      "play_media",
      {
        media_id: seed,
        media_type: mediaType,
        radio_mode: true,
        enqueue: "replace_next",
      },
      { entity_id: targetId }
    );
    this._showToast(`Starting Radio Mix from "${seed}"`);
  }

  _onSettingNumberChange(num, ev) {
    const val = parseFloat(ev.target.value);
    this._clearSliderDrag(`num:${num.id}`);
    if (!this.hass) return;
    this.hass.callService("number", "set_value", { entity_id: num.id, value: val });
  }

  _renderMediaThumb(media, compact = false) {
    const cls = compact ? "media-thumb compact" : "media-thumb";
    if (media.artworkUrl) {
      return html`<img class="${cls}" src="${media.artworkUrl}" alt="" />`;
    }
    return html`
      <div class="${cls} badge ${media.isTv ? "tv" : "music"}">
        ${compact
          ? html`<ha-icon icon="${media.isTv ? "mdi:television" : "mdi:music"}"></ha-icon>`
          : html`<span>${media.badgeText}</span>`}
      </div>
    `;
  }

  _formatEnvParts(room) {
    const parts = [];
    if (room.temperature) parts.push(`${room.temperature.value.toFixed(1)}${room.temperature.unit}`);
    if (room.humidity) parts.push(`${room.humidity.value}%`);
    if (room.lux) parts.push(`${room.lux.value} ${room.lux.unit}`);
    return parts.join(" · ");
  }

  _renderCompact(room) {
    const anyLights = room.onLights.length > 0;
    const cardAlertClass = room.alertLevel === "danger" ? "state-alert" : (room.alertLevel === "warn" ? "state-warn" : "");
    const iconWrapClass = room.alertLevel === "danger" ? "alert" : (anyLights ? "lights-on" : "");
    const envText = this._formatEnvParts(room);
    const primaryFan = room.fans[0] || null;

    return html`
      <ha-card class="${cardAlertClass}">
        <div class="compact-wrap">
          <div class="compact-header">
            <div class="compact-identity" @click=${(e) => this._openModal("controls", e)}>
              <div class="room-icon-wrap ${iconWrapClass}">
                <ha-icon icon="${room.roomIcon}"></ha-icon>
              </div>
              <div class="identity-text">
                <div class="room-title">${room.roomName}</div>
                <div class="room-meta">
                  ${room.presence
                    ? html`
                        <span class="meta-occ">
                          <span class="status-dot ${room.presence.occupied ? "occupied" : "clear"}"></span>
                          <span>${room.presence.occupied ? "Occupied" : "Clear"}</span>
                        </span>
                      `
                    : nothingTemplate}
                  ${room.presence && envText ? html`<span class="meta-sep">·</span>` : nothingTemplate}
                  ${envText ? html`<span class="meta-env">${envText}</span>` : nothingTemplate}
                </div>
              </div>
            </div>

            <button
              type="button"
              class="m3-circle-btn"
              title="Open Expanded Room View"
              aria-label="Open ${room.roomName} Details"
              @click=${(e) => this._openModal("controls", e)}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:tune-variant"></ha-icon>
            </button>
          </div>

          <div class="pill-strip">
            ${room.lights.length > 0
              ? html`
                  <button
                    type="button"
                    class="m3-pill ${anyLights ? "lights-on" : ""}"
                    @click=${(e) => this._toggleAllLights(room, e)}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="${anyLights ? "mdi:lightbulb-on" : "mdi:lightbulb-outline"}"></ha-icon>
                    <span>
                      ${anyLights
                        ? `${room.onLights.length}/${room.lights.length} On · ${room.avgBrightness}%`
                        : "Lights Off"}
                    </span>
                  </button>
                `
              : nothingTemplate}

            ${room.locks.map(
              (lk) => html`
                <button
                  type="button"
                  class="m3-pill ${lk.locked ? "good" : "warn"}"
                  @click=${(e) => this._toggleLock(lk, e)}
                >
                  <ha-ripple></ha-ripple>
                  <ha-icon icon="${lk.locked ? "mdi:lock" : "mdi:lock-open-variant"}"></ha-icon>
                  <span>${lk.name}: ${lk.locked ? "Locked" : "Unlocked"}</span>
                </button>
              `
            )}

            ${primaryFan
              ? html`
                  <button
                    type="button"
                    class="m3-pill ${primaryFan.on ? "primary" : ""}"
                    @click=${(e) => this._cycleFan(primaryFan, e)}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:fan"></ha-icon>
                    <span>${primaryFan.on ? `Fan ${primaryFan.percentage}%` : "Fan Off"}</span>
                  </button>
                `
              : nothingTemplate}

            ${room.primaryMedia
              ? html`
                  <button
                    type="button"
                    class="m3-pill media-pill ${room.primaryMedia.playing ? "primary" : ""}"
                    @click=${(e) => this._mediaAction(room.primaryMedia, "media_play_pause", {}, e)}
                  >
                    <ha-ripple></ha-ripple>
                    ${this._renderMediaThumb(room.primaryMedia, true)}
                    <ha-icon icon="${room.primaryMedia.playing ? "mdi:pause" : "mdi:play"}"></ha-icon>
                    <span class="pill-truncate">
                      ${room.primaryMedia.playing
                        ? (room.primaryMedia.appOrChannel && room.primaryMedia.isTv
                            ? `${room.primaryMedia.appOrChannel} · ${room.primaryMedia.title}`
                            : room.primaryMedia.title)
                        : room.primaryMedia.name}
                    </span>
                  </button>
                `
              : nothingTemplate}

            ${room.hasSafetyAlert
              ? html`
                  <button
                    type="button"
                    class="m3-pill danger"
                    @click=${(e) => this._openModal("controls", e)}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:shield-alert"></ha-icon>
                    <span>Safety Alert</span>
                  </button>
                `
              : room.openContacts.length > 0
                ? html`
                    <button
                      type="button"
                      class="m3-pill warn"
                      @click=${(e) => this._openModal("controls", e)}
                    >
                      <ha-ripple></ha-ripple>
                      <ha-icon icon="mdi:window-open-variant"></ha-icon>
                      <span>${room.openContacts.length} Open</span>
                    </button>
                  `
                : nothingTemplate}
          </div>
        </div>
      </ha-card>
    `;
  }

  _renderMediaTile(room) {
    const media = room.primaryMedia;
    if (!media) return nothingTemplate;
    const volPct = media.volume != null ? Math.round(this._getSliderValue(`vol:${media.id}`, media.volume)) : null;
    const progressPct = media.duration > 0 ? Math.max(0, Math.min(100, (media.position / media.duration) * 100)) : 0;

    const palette = this._artworkPalette && this._artworkPalette.url === media.artworkUrl ? this._artworkPalette : null;
    const tileStyle = palette
      ? `--mp-bg: ${palette.bg}; --mp-accent: ${palette.accent}; --mp-track-bg: ${palette.trackBg}; --mp-on-bg: ${palette.onBg}; background: var(--mp-bg); color: var(--mp-on-bg);`
      : "";

    const repeatIcon = media.repeat === "one" ? "mdi:repeat-once" : (media.repeat === "all" ? "mdi:repeat" : "mdi:repeat-off");

    return html`
      <div class="m3-tile media-tile ${palette ? "has-art-theme" : ""}" style="${tileStyle}">
        <!-- Top Player Bar -->
        <div class="mp-top-bar">
          <div class="mp-player-id clickable" @click=${(e) => this._openMoreInfo(media.id, e)}>
            <ha-icon icon="${media.isTv ? "mdi:television" : "mdi:speaker"}"></ha-icon>
            <span>${media.name}</span>
          </div>
          <button
            type="button"
            class="mp-icon-btn"
            aria-label="Player Details"
            @click=${(e) => this._openMoreInfo(media.id, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="mdi:dots-vertical"></ha-icon>
          </button>
        </div>

        ${room.allMedia.length > 1
          ? html`
              <div class="m3-seg-tabs" role="tablist" aria-label="Room Media Players">
                ${room.allMedia.map(
                  (mp) => html`
                    <button
                      type="button"
                      class="m3-seg-tab ${mp.id === media.id ? "active-tab" : ""}"
                      @click=${() => {
                        this._selectedMediaId = mp.id;
                        this._speakerSettingsOpen = false;
                      }}
                    >
                      <ha-ripple></ha-ripple>
                      <span>${mp.name}</span>
                    </button>
                  `
                )}
              </div>
            `
          : nothingTemplate}

        <!-- Centered Square Album Art / Speaker Placeholder -->
        <div class="mp-art-frame clickable" @click=${(e) => this._openMoreInfo(media.id, e)}>
          ${media.artworkUrl
            ? html`<img class="mp-art-img" src="${media.artworkUrl}" alt="${media.title}" />`
            : html`
                <div class="mp-art-placeholder">
                  <ha-icon icon="${media.isTv ? "mdi:television" : "mdi:speaker"}"></ha-icon>
                </div>
              `}
        </div>

        <!-- Centered Title/Subtitle Flanked by Heart & Radio Mix -->
        <div class="mp-meta-row">
          <button
            type="button"
            class="mp-icon-btn"
            title="View Media Info"
            aria-label="View Media Info"
            @click=${(e) => this._openMoreInfo(media.id, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="mdi:heart-outline"></ha-icon>
          </button>

          <div class="mp-meta-center">
            <div class="mp-title">${media.title}</div>
            <div class="mp-subtitle">${media.subtitle}</div>
          </div>

          <button
            type="button"
            class="mp-icon-btn ${media.canRadioMix ? "" : "muted-icon"}"
            title="Start Radio & Similar Music Mix"
            aria-label="Start Radio Mix"
            @click=${(e) => this._startRadioMix(media, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="mdi:broadcast"></ha-icon>
          </button>
        </div>

        <!-- Elapsed Time Progress Bar (Wavy when playing, Straight when paused) -->
        ${media.duration > 0
          ? html`
              <div class="mp-progress-wrap">
                <div
                  class="progress-hit-area"
                  role="slider"
                  aria-label="Seek Position"
                  aria-valuemin="0"
                  aria-valuemax="${Math.round(media.duration)}"
                  aria-valuenow="${Math.round(media.position)}"
                  @click=${(e) => this._onSeekClick(media, e)}
                >
                  <div class="progress-root">
                    <div class="inactive-track" style="width:calc(${100 - progressPct}% - 4px);"></div>
                    ${media.playing
                      ? html`
                          <div class="active-wave-clip" style="width:${progressPct}%;">
                            <svg class="active-wave-svg" viewBox="0 0 200 12" preserveAspectRatio="none">
                              <defs>
                                <pattern id="mp-wave-${media.id.replace(/[^a-zA-Z0-9]/g, "")}" width="20" height="12" patternUnits="userSpaceOnUse">
                                  <path d="M 0 6 Q 5 1, 10 6 T 20 6" fill="none" stroke="var(--mp-accent, var(--m3-primary))" stroke-width="2.5" stroke-linecap="round"></path>
                                </pattern>
                              </defs>
                              <rect class="active-wave-rect" x="0" y="0" width="240" height="12" fill="url(#mp-wave-${media.id.replace(/[^a-zA-Z0-9]/g, "")})"></rect>
                            </svg>
                          </div>
                        `
                      : html`<div class="active-straight" style="width:${progressPct}%;"></div>`}
                    <div class="progress-thumb" style="left:${progressPct}%;"></div>
                    <div class="progress-stop-dot"></div>
                  </div>
                </div>
                <div class="progress-times">
                  <span>${formatDuration(media.position)}</span>
                  <span>${formatDuration(media.duration)}</span>
                </div>
              </div>
            `
          : nothingTemplate}

        <!-- Centered 5-Button Transport Row with Large 60px Play/Pause -->
        <div class="mp-transport-row">
          <button
            type="button"
            class="mp-icon-btn ${media.shuffle ? "accent" : ""}"
            aria-label="Shuffle"
            title="Shuffle"
            @click=${(e) => this._mediaAction(media, "shuffle_set", { shuffle: !media.shuffle }, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="mdi:shuffle-variant"></ha-icon>
          </button>

          <button
            type="button"
            class="mp-icon-btn lg"
            aria-label="Previous"
            title="Previous"
            @click=${(e) => this._mediaAction(media, "media_previous_track", {}, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="mdi:skip-previous"></ha-icon>
          </button>

          <button
            type="button"
            class="play-hero-btn"
            aria-label="Play or Pause"
            title="Play / Pause"
            @click=${(e) => this._mediaAction(media, "media_play_pause", {}, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="${media.playing ? "mdi:pause" : "mdi:play"}"></ha-icon>
          </button>

          <button
            type="button"
            class="mp-icon-btn lg"
            aria-label="Next"
            title="Next"
            @click=${(e) => this._mediaAction(media, "media_next_track", {}, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="mdi:skip-next"></ha-icon>
          </button>

          <button
            type="button"
            class="mp-icon-btn ${media.repeat !== "off" ? "accent" : ""}"
            aria-label="Repeat"
            title="Repeat (${media.repeat})"
            @click=${(e) => this._cycleRepeat(media, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="${repeatIcon}"></ha-icon>
          </button>
        </div>

        <!-- Volume Slider (- / + inside track) + Power -->
        <div class="mp-vol-row">
          <button
            type="button"
            class="mp-icon-btn"
            aria-label="Mute or Unmute"
            @click=${(e) => this._mediaAction(media, "volume_mute", { is_volume_muted: !media.muted }, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="${media.muted ? "mdi:volume-off" : "mdi:volume-high"}"></ha-icon>
          </button>

          ${volPct != null
            ? html`
                <div class="slider-track vol-track">
                  <div class="slider-fill mp" style="width:${media.muted ? 0 : volPct}%;"></div>
                  <span class="vol-sign left">−</span>
                  <span class="vol-sign right">+</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    .value=${String(media.muted ? 0 : volPct)}
                    class="dimmer-range mp"
                    aria-label="Media Volume"
                    @input=${(e) => this._onSliderInput(`vol:${media.id}`, e)}
                    @change=${(e) => this._onVolumeSliderChange(media, e)}
                  />
                </div>
              `
            : html`<div class="flex-1"></div>`}

          <button
            type="button"
            class="mp-icon-btn"
            aria-label="Power"
            title="Toggle Power"
            @click=${(e) => this._mediaAction(media, "toggle", {}, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="mdi:power"></ha-icon>
          </button>
        </div>

        <!-- Bottom Utility Bar (Speaker Settings, Source, More/Queue) -->
        <div class="mp-bottom-bar">
          ${media.speakerSettings.hasAny
            ? html`
                <button
                  type="button"
                  class="mp-util-btn ${this._speakerSettingsOpen ? "active" : ""}"
                  title="Speaker Settings"
                  @click=${(e) => {
                    e.stopPropagation();
                    this._speakerSettingsOpen = !this._speakerSettingsOpen;
                  }}
                >
                  <ha-ripple></ha-ripple>
                  <ha-icon icon="mdi:tune-variant"></ha-icon>
                  <span>Settings</span>
                </button>
              `
            : nothingTemplate}

          ${media.sourceList.length > 0
            ? html`
                <select
                  class="media-source-select"
                  aria-label="Select Source"
                  .value=${media.currentSource}
                  @change=${(e) => this._mediaAction(media, "select_source", { source: e.target.value }, e)}
                >
                  <option value="" disabled>Source</option>
                  ${media.sourceList.map(
                    (src) => html`<option value="${src}" ?selected=${src === media.currentSource}>${src}</option>`
                  )}
                </select>
              `
            : nothingTemplate}

          <button
            type="button"
            class="mp-util-btn"
            title="Media Details & Queue"
            @click=${(e) => this._openMoreInfo(media.id, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="mdi:playlist-music"></ha-icon>
            <span>Queue</span>
          </button>
        </div>

        <!-- Inline Speaker Settings Tray -->
        ${this._speakerSettingsOpen && media.speakerSettings.hasAny
          ? html`
              <div class="speaker-settings-tray">
                <div class="tray-title">Speaker Settings</div>
                ${media.speakerSettings.numbers.map((num) => {
                  const curVal = this._getSliderValue(`num:${num.id}`, num.value);
                  const pct = num.max > num.min
                    ? Math.max(0, Math.min(100, ((curVal - num.min) / (num.max - num.min)) * 100))
                    : 0;
                  return html`
                    <div class="slider-row">
                      <span class="slider-label wide">${num.label}</span>
                      <div class="slider-track">
                        <div class="slider-fill mp" style="width:${pct}%;"></div>
                        <input
                          type="range"
                          min="${num.min}"
                          max="${num.max}"
                          step="${num.step}"
                          .value=${String(curVal)}
                          class="dimmer-range mp"
                          aria-label="${num.label}"
                          @input=${(e) => this._onSliderInput(`num:${num.id}`, e)}
                          @change=${(e) => this._onSettingNumberChange(num, e)}
                        />
                      </div>
                      <span class="slider-val">${curVal}${num.unit}</span>
                    </div>
                  `;
                })}

                ${media.speakerSettings.switches.length > 0
                  ? html`
                      <div class="chip-wrap">
                        ${media.speakerSettings.switches.map(
                          (sw) => html`
                            <button
                              type="button"
                              class="m3-pill compact-pill ${sw.on ? "primary" : ""}"
                              @click=${(e) => {
                                e.stopPropagation();
                                this.hass.callService("switch", "toggle", { entity_id: sw.id });
                              }}
                            >
                              <ha-ripple></ha-ripple>
                              <span>${sw.label}: ${sw.on ? "On" : "Off"}</span>
                            </button>
                          `
                        )}
                      </div>
                    `
                  : nothingTemplate}

                ${media.speakerSettings.selects.map(
                  (sel) => html`
                    <div class="select-row">
                      <span class="slider-label wide">${sel.label}</span>
                      <select
                        class="media-source-select flex-1"
                        .value=${sel.value}
                        @change=${(e) => {
                          e.stopPropagation();
                          this.hass.callService("select", "select_option", {
                            entity_id: sel.id,
                            option: e.target.value,
                          });
                        }}
                      >
                        ${sel.options.map(
                          (opt) => html`<option value="${opt}" ?selected=${opt === sel.value}>${opt}</option>`
                        )}
                      </select>
                    </div>
                  `
                )}
              </div>
            `
          : nothingTemplate}
      </div>
    `;
  }

  _renderExpandedBody(room) {
    const anyLights = room.onLights.length > 0;
    const pinnedLights = room.lights.filter((l) => l.pinned);
    const primaryFan = room.fans[0] || null;
    const hasEnv = Boolean(room.temperature || room.humidity || room.lux || primaryFan);
    const groupPct = Math.round(this._getSliderValue("__group__", anyLights ? room.avgBrightness : 0));

    return html`
      <div class="expanded-body">
        ${hasEnv
          ? html`
              <div class="m3-tile env-strip">
                <div class="env-metrics">
                  ${room.temperature
                    ? html`
                        <div class="env-item clickable" @click=${(e) => this._openMoreInfo(room.temperature.id, e)}>
                          <ha-icon class="env-icon info" icon="mdi:thermometer"></ha-icon>
                          <div>
                            <div class="env-label">Temperature</div>
                            <div class="env-val">${room.temperature.value.toFixed(1)}${room.temperature.unit}</div>
                          </div>
                        </div>
                      `
                    : nothingTemplate}
                  ${room.humidity
                    ? html`
                        <div class="env-item clickable" @click=${(e) => this._openMoreInfo(room.humidity.id, e)}>
                          <ha-icon class="env-icon info" icon="mdi:water-percent"></ha-icon>
                          <div>
                            <div class="env-label">Humidity</div>
                            <div class="env-val">${room.humidity.value}%</div>
                          </div>
                        </div>
                      `
                    : nothingTemplate}
                  ${room.lux
                    ? html`
                        <div class="env-item clickable" @click=${(e) => this._openMoreInfo(room.lux.id, e)}>
                          <ha-icon class="env-icon amber" icon="mdi:brightness-6"></ha-icon>
                          <div>
                            <div class="env-label">Illuminance</div>
                            <div class="env-val">${room.lux.value} ${room.lux.unit}</div>
                          </div>
                        </div>
                      `
                    : nothingTemplate}
                </div>

                ${primaryFan
                  ? html`
                      <button
                        type="button"
                        class="m3-pill ${primaryFan.on ? "primary" : ""}"
                        @click=${(e) => this._cycleFan(primaryFan, e)}
                      >
                        <ha-ripple></ha-ripple>
                        <ha-icon icon="mdi:fan"></ha-icon>
                        <span>${primaryFan.name}: ${primaryFan.on ? `${primaryFan.percentage}%` : "Off"}</span>
                      </button>
                    `
                  : nothingTemplate}
              </div>
            `
          : nothingTemplate}

        <div class="expanded-grid ${room.lights.length > 0 && (room.primaryMedia || room.locks.length > 0) ? "cols-2" : "cols-1"}">
          ${room.lights.length > 0
            ? html`
                <div class="m3-tile ${anyLights ? "lights-active" : ""} lights-tile">
                  <div class="tile-top">
                    <div class="tile-title-row">
                      <ha-icon class="tile-icon ${anyLights ? "amber" : ""}" icon="${anyLights ? "mdi:lightbulb-on" : "mdi:lightbulb-outline"}"></ha-icon>
                      <div>
                        <div class="tile-kicker">Lighting</div>
                        <div class="tile-heading">
                          ${anyLights
                            ? `${room.onLights.length} of ${room.lights.length} On · ${room.avgBrightness}%`
                            : `All ${room.lights.length} Off`}
                        </div>
                      </div>
                    </div>

                    <div class="light-controls-header">
                      <div class="m3-seg-tabs" role="group" aria-label="Light Dimming Mode">
                        <button
                          type="button"
                          class="m3-seg-tab ${this._lightMode === "group" ? "active-tab" : ""}"
                          @click=${() => { this._lightMode = "group"; }}
                        >
                          <ha-ripple></ha-ripple>
                          <span>Group</span>
                        </button>
                        <button
                          type="button"
                          class="m3-seg-tab ${this._lightMode === "individual" ? "active-tab" : ""}"
                          @click=${() => { this._lightMode = "individual"; }}
                        >
                          <ha-ripple></ha-ripple>
                          <span>Individual</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        class="m3-pill compact-pill ${anyLights ? "lights-on" : ""}"
                        @click=${(e) => this._toggleAllLights(room, e)}
                      >
                        <ha-ripple></ha-ripple>
                        <span>${anyLights ? "Off" : "On"}</span>
                      </button>
                    </div>
                  </div>

                  ${this._lightMode === "group"
                    ? html`
                        <div class="slider-row">
                          <span class="slider-label">Group</span>
                          <div class="slider-track">
                            <div class="slider-fill master" style="width:${groupPct}%;"></div>
                            <input
                              type="range"
                              min="0"
                              max="100"
                              .value=${String(groupPct)}
                              class="dimmer-range"
                              aria-label="Room Group Brightness"
                              @input=${(e) => this._onSliderInput("__group__", e)}
                              @change=${(e) => this._onGroupSliderChange(room, e)}
                            />
                          </div>
                          <span class="slider-val ${anyLights ? "lit" : ""}">${anyLights ? `${groupPct}%` : "Off"}</span>
                        </div>
                        ${pinnedLights.length > 0
                          ? html`
                              <div class="chip-wrap">
                                ${pinnedLights.map(
                                  (l) => html`
                                    <button
                                      type="button"
                                      class="m3-pill compact-pill ${l.on ? "lights-on" : ""}"
                                      @click=${(e) => this._toggleSingleLight(l, e)}
                                    >
                                      <ha-ripple></ha-ripple>
                                      <span>${l.name}${l.on && l.supportsDimming ? ` · ${l.brightness}%` : ""}</span>
                                    </button>
                                  `
                                )}
                              </div>
                            `
                          : nothingTemplate}
                      `
                    : html`
                        <!-- Passable-Lighting-Card style Individual Light Rows -->
                        <div class="individual-lights">
                          ${room.lights.map((l) => {
                            const lPct = Math.round(this._getSliderValue(l.id, l.on ? l.brightness : 0));
                            return html`
                              <div class="light-item-row ${l.on ? "lit" : ""}">
                                <div class="light-item-main">
                                  <div class="light-item-left">
                                    <button
                                      type="button"
                                      class="bulb-toggle-btn ${l.on ? "lit" : ""}"
                                      aria-label="Toggle ${l.name}"
                                      @click=${(e) => this._toggleSingleLight(l, e)}
                                    >
                                      <ha-ripple></ha-ripple>
                                      <ha-icon icon="${l.on ? "mdi:lightbulb" : "mdi:lightbulb-outline"}"></ha-icon>
                                    </button>
                                    <div class="light-item-text">
                                      <button
                                        type="button"
                                        class="light-name-btn ${l.on ? "lit" : ""}"
                                        @click=${(e) => this._openMoreInfo(l.id, e)}
                                      >${l.name}</button>
                                      <div class="light-item-sub">${room.roomName}</div>
                                    </div>
                                  </div>

                                  ${l.supportsDimming
                                    ? html`
                                        <div class="light-item-right">
                                          <div class="slider-track small-light">
                                            <div class="slider-fill" style="width:${lPct}%;"></div>
                                            <input
                                              type="range"
                                              min="0"
                                              max="100"
                                              .value=${String(lPct)}
                                              class="dimmer-range"
                                              aria-label="${l.name} Brightness"
                                              @input=${(e) => this._onSliderInput(l.id, e)}
                                              @change=${(e) => this._onSingleLightSliderChange(l, e)}
                                            />
                                          </div>
                                          <span class="slider-val ${l.on ? "lit" : ""}">${lPct}%</span>
                                        </div>
                                      `
                                    : html`<span class="onoff-label">${l.on ? "On" : "Off"}</span>`}
                                </div>
                              </div>
                            `;
                          })}
                        </div>
                      `}
                </div>
              `
            : nothingTemplate}

          ${room.primaryMedia
            ? this._renderMediaTile(room)
            : room.locks.length > 0
              ? html`
                  <div class="m3-tile locks-tile">
                    <div class="tile-kicker">Access & Locks</div>
                    <div class="locks-list">
                      ${room.locks.map(
                        (lk) => html`
                          <div class="lock-row">
                            <div class="clickable" @click=${(e) => this._openMoreInfo(lk.id, e)}>
                              <div class="tile-heading">${lk.name}</div>
                              <div class="env-label">
                                ${lk.battery != null ? `Battery ${lk.battery}% · ` : ""}Smart Lock
                              </div>
                            </div>
                            <button
                              type="button"
                              class="m3-pill ${lk.locked ? "good" : "warn"}"
                              @click=${(e) => this._toggleLock(lk, e)}
                            >
                              <ha-ripple></ha-ripple>
                              <ha-icon icon="${lk.locked ? "mdi:lock" : "mdi:lock-open-variant"}"></ha-icon>
                              <span>${lk.locked ? "Locked" : "Unlocked"}</span>
                            </button>
                          </div>
                        `
                      )}
                    </div>
                  </div>
                `
              : nothingTemplate}
        </div>

        ${room.presence || (room.primaryMedia && room.locks.length > 0) || room.contacts.length > 0 || room.safety.length > 0
          ? html`
              <div class="m3-tile status-footer-tile">
                <div class="chip-wrap">
                  ${room.presence
                    ? html`
                        <button
                          type="button"
                          class="m3-pill ${room.presence.occupied ? "good" : ""}"
                          @click=${(e) => this._openMoreInfo(room.presence.id, e)}
                        >
                          <ha-ripple></ha-ripple>
                          <ha-icon icon="mdi:motion-sensor"></ha-icon>
                          <span>${room.presence.occupied ? "Occupied" : "Clear"}</span>
                        </button>
                      `
                    : nothingTemplate}

                  ${room.primaryMedia && room.locks.length > 0
                    ? room.locks.map(
                        (lk) => html`
                          <button
                            type="button"
                            class="m3-pill ${lk.locked ? "good" : "warn"}"
                            @click=${(e) => this._toggleLock(lk, e)}
                          >
                            <ha-ripple></ha-ripple>
                            <ha-icon icon="${lk.locked ? "mdi:lock" : "mdi:lock-open-variant"}"></ha-icon>
                            <span>${lk.name}: ${lk.locked ? "Locked" : "Unlocked"}${lk.battery != null ? ` (${lk.battery}%)` : ""}</span>
                          </button>
                        `
                      )
                    : nothingTemplate}

                  ${room.contacts.map(
                    (ct) => html`
                      <button
                        type="button"
                        class="m3-pill ${ct.open ? "warn" : ""}"
                        @click=${(e) => this._openMoreInfo(ct.id, e)}
                      >
                        <ha-ripple></ha-ripple>
                        <ha-icon icon="${ct.deviceClass === "door" ? (ct.open ? "mdi:door-open" : "mdi:door-closed") : (ct.open ? "mdi:window-open-variant" : "mdi:window-closed-variant")}"></ha-icon>
                        <span>${ct.name}: ${ct.open ? "Open" : "Closed"}</span>
                      </button>
                    `
                  )}
                </div>

                ${room.safety.length > 0
                  ? html`
                      <button
                        type="button"
                        class="m3-pill ${room.hasSafetyAlert ? "danger" : "good"}"
                        @click=${(e) => this._openMoreInfo(room.safety[0].id, e)}
                      >
                        <ha-ripple></ha-ripple>
                        <ha-icon icon="${room.hasSafetyAlert ? "mdi:shield-alert" : "mdi:shield-check"}"></ha-icon>
                        <span>${room.hasSafetyAlert ? "Safety Alert" : "Safety Clear"}</span>
                      </button>
                    `
                  : nothingTemplate}
              </div>
            `
          : nothingTemplate}
      </div>
    `;
  }

  _renderExpandedCard(room) {
    const anyLights = room.onLights.length > 0;
    const cardAlertClass = room.alertLevel === "danger" ? "state-alert" : (room.alertLevel === "warn" ? "state-warn" : "");
    const iconWrapClass = room.alertLevel === "danger" ? "alert" : (anyLights ? "lights-on" : "");

    return html`
      <ha-card class="${cardAlertClass}">
        ${this.config?.show_header !== false
          ? html`
              <div class="header">
                <div class="header-left">
                  <div class="room-icon-wrap ${iconWrapClass}">
                    <ha-icon icon="${room.roomIcon}"></ha-icon>
                  </div>
                  <div class="identity-text">
                    <div class="title-row">
                      <h2 class="title">${room.roomName}</h2>
                      ${room.presence
                        ? html`
                            <span class="m3-pill compact-pill ${room.presence.occupied ? "good" : ""}">
                              <span class="status-dot ${room.presence.occupied ? "occupied" : "clear"}"></span>
                              <span>${room.presence.occupied ? "Occupied" : "Clear"}</span>
                            </span>
                          `
                        : nothingTemplate}
                    </div>
                    <div class="subtitle">Area: ${room.areaId || "unassigned"}</div>
                  </div>
                </div>
                <div class="header-right">
                  ${room.lights.length > 0
                    ? html`
                        <button
                          type="button"
                          class="m3-circle-btn ${anyLights ? "active" : ""}"
                          title="Toggle All Room Lights"
                          @click=${(e) => this._toggleAllLights(room, e)}
                        >
                          <ha-ripple></ha-ripple>
                          <ha-icon icon="mdi:power"></ha-icon>
                        </button>
                      `
                    : nothingTemplate}
                  <button
                    type="button"
                    class="m3-circle-btn"
                    title="Auto-Discovered Entities"
                    @click=${(e) => this._openModal("discovery", e)}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:tune-variant"></ha-icon>
                  </button>
                </div>
              </div>
            `
          : nothingTemplate}

        <div class="card-content ${this.config?.show_header === false ? "no-header" : ""}">
          ${this._renderExpandedBody(room)}
        </div>
      </ha-card>
    `;
  }

  _renderModal(room) {
    if (!this._modalOpen) return nothingTemplate;
    const anyLights = room.onLights.length > 0;
    const badgeTone = room.alertLevel === "danger" ? "danger" : (room.alertLevel === "warn" ? "warning" : (anyLights ? "lights-on" : "safe"));
    const envText = this._formatEnvParts(room);

    return html`
      <div
        class="popup-overlay ${this._modalClosing ? "closing" : ""}"
        @click=${(ev) => {
          if (ev.target === ev.currentTarget) this._closeModal(ev);
        }}
      >
        <div
          class="popup-content ${this._modalClosing ? "closing" : ""}"
          role="dialog"
          aria-modal="true"
          aria-label="${room.roomName} Room Overview"
          @click=${(ev) => ev.stopPropagation()}
        >
          <div class="drag-handle"></div>
          <div class="toast ${this._toastVisible ? "show" : ""}" role="status" aria-live="polite">
            <ha-icon icon="mdi:check-circle" style="--mdc-icon-size:16px;"></ha-icon>
            <span>${this._toastMessage}</span>
          </div>

          <div class="popup-header">
            <button
              type="button"
              class="close-button"
              @click=${(e) => this._closeModal(e)}
              aria-label="Close"
              title="Close"
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:close"></ha-icon>
            </button>

            <div class="popup-header-left">
              <div class="popup-badge-icon ${badgeTone}">
                <ha-icon icon="${room.roomIcon}" style="--mdc-icon-size:20px;"></ha-icon>
              </div>
              <div class="popup-title-stack">
                <h3>${room.roomName}</h3>
                <div class="popup-header-sub">
                  ${envText || `Area: ${room.areaId || "unassigned"}`}
                  ${room.presence ? ` • ${room.presence.occupied ? "Occupied" : "Clear"}` : ""}
                </div>
              </div>
            </div>

            ${this.config?.navigation_path
              ? html`
                  <button
                    type="button"
                    class="close-button"
                    title="Open Room Subview"
                    aria-label="Open Room Subview"
                    @click=${(e) => this._navigate(this.config.navigation_path, e)}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:open-in-new"></ha-icon>
                  </button>
                `
              : nothingTemplate}
          </div>

          <div class="popup-tabs" role="tablist">
            <button
              type="button"
              class="popup-tab ${this._modalTab === "controls" ? "active-tab" : ""}"
              @click=${() => { this._modalTab = "controls"; }}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:view-dashboard-outline"></ha-icon>
              <span>Room Overview</span>
            </button>
            <button
              type="button"
              class="popup-tab ${this._modalTab === "discovery" ? "active-tab" : ""}"
              @click=${() => { this._modalTab = "discovery"; }}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:radar"></ha-icon>
              <span>Auto-Discovered (${room.allDiscoveredIds.length})</span>
            </button>
          </div>

          <div class="modal-scroll-area thin-scroll">
            ${this._modalTab === "controls"
              ? this._renderExpandedBody(room)
              : html`
                  <div class="discovery-list">
                    <div class="subtitle" style="margin-bottom: 4px;">
                      Entities discovered in area <code>${room.areaId || "none"}</code>. Tap any entity to open Home Assistant details.
                    </div>
                    ${room.allDiscoveredIds.map((eid) => {
                      const st = this.hass?.states?.[eid];
                      const isExcluded = room.excludedSet.has(eid);
                      return html`
                        <div class="m3-tile discovery-row clickable" @click=${(e) => this._openMoreInfo(eid, e)}>
                          <div class="identity-text">
                            <div class="tile-heading ${isExcluded ? "excluded" : ""}">
                              ${this._friendlyName(eid, st)}
                            </div>
                            <div class="subtitle">${eid}</div>
                          </div>
                          <span class="m3-pill compact-pill ${isExcluded ? "warn" : ""}">
                            ${isExcluded ? "Excluded" : (st?.state || "unknown")}
                          </span>
                        </div>
                      `;
                    })}
                  </div>
                `}
          </div>
        </div>
      </div>
    `;
  }

  render() {
    if (!this.hass || !this.config) return html``;
    const room = this._discoverRoom();

    const showExpanded = this.config.layout === "expanded" || (this._modalOpen && this._modalTab === "controls");
    if (showExpanded && room.primaryMedia?.playing && room.primaryMedia.duration > 0) {
      this._startTicker();
    } else {
      this._stopTicker();
    }

    if (showExpanded && room.primaryMedia?.artworkUrl) {
      this._extractArtworkColors(room.primaryMedia.artworkUrl);
    } else if (!room.primaryMedia?.artworkUrl && this._lastArtUrl) {
      this._lastArtUrl = null;
      this._artworkPalette = null;
    }

    return html`
      ${this.config.layout === "expanded"
        ? this._renderExpandedCard(room)
        : this._renderCompact(room)}
      ${this._renderModal(room)}
      ${!this._modalOpen
        ? html`
            <div class="toast ${this._toastVisible ? "show" : ""}" role="status" aria-live="polite">
              <ha-icon icon="mdi:check-circle" style="--mdc-icon-size:16px;"></ha-icon>
              <span>${this._toastMessage}</span>
            </div>
          `
        : nothingTemplate}
    `;
  }

  static get styles() {
    return css`
      :host {
        display: block;
        width: 100%;
        box-sizing: border-box;
        font-family: var(--ha-font-family-body, var(--font-family, inherit));

        /* Material 3 Expressive Surface Hierarchy (Nerwyn Material You v5 + HA fallbacks) */
        --m3-surface-low: var(--md-sys-color-surface-container-low, var(--card-background-color, #fff));
        --m3-surface: var(--md-sys-color-surface-container, rgba(128, 128, 128, 0.08));
        --m3-surface-high: var(--md-sys-color-surface-container-high, rgba(128, 128, 128, 0.12));
        --m3-surface-highest: var(--md-sys-color-surface-container-highest, rgba(128, 128, 128, 0.16));
        --m3-on-surface: var(--md-sys-color-on-surface, var(--primary-text-color));
        --m3-on-surface-variant: var(--md-sys-color-on-surface-variant, var(--secondary-text-color));
        --m3-outline-variant: var(--md-sys-color-outline-variant, var(--divider-color, rgba(128, 128, 128, 0.22)));

        /* Material 3 Accent Roles */
        --m3-primary: var(--md-sys-color-primary, var(--primary-color, #03a9f4));
        --m3-on-primary: var(--md-sys-color-on-primary, var(--text-primary-color, #fff));
        --m3-primary-container: var(--md-sys-color-primary-container, color-mix(in srgb, var(--m3-primary) 18%, transparent));
        --m3-on-primary-container: var(--md-sys-color-on-primary-container, var(--m3-primary));
        --m3-secondary-container: var(--md-sys-color-secondary-container, color-mix(in srgb, var(--m3-primary) 14%, var(--m3-surface-high)));
        --m3-on-secondary-container: var(--md-sys-color-on-secondary-container, var(--m3-on-surface));
        --m3-error: var(--md-sys-color-error, var(--error-color, #dc2626));

        /* Harmonized Semantic Colors */
        --m3-good: var(--success-color, #16a34a);
        --m3-warn: var(--warning-color, #d97706);
        --m3-danger: var(--error-color, #dc2626);
        --m3-info: var(--info-color, #0284c7);
        --m3-light-amber: var(--amber-color, #f59e0b);

        /* Material 3 Expressive Shape Scale */
        --m3-radius-card: var(--ha-card-border-radius, var(--md-sys-shape-corner-extra-large, 28px));
        --m3-radius-inner: clamp(16px, calc(var(--ha-card-border-radius, 28px) - 8px), 20px);
        --m3-radius-lg: var(--md-sys-shape-corner-large, 16px);
        --m3-radius-md: var(--md-sys-shape-corner-medium, 12px);
        --m3-radius-sm: var(--md-sys-shape-corner-small, 8px);
        --m3-radius-full: var(--md-sys-shape-corner-full, 9999px);

        /* Material 3 Expressive Spring Motion */
        --m3-spatial-fast: var(--md-sys-motion-expressive-spatial-fast, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
        --m3-spatial-default: var(--md-sys-motion-expressive-spatial-default, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
        --m3-effects-fast: var(--md-sys-motion-expressive-effects-fast, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
        --m3-effects-default: var(--md-sys-motion-expressive-effects-default, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));

        /* State Layers & Focus */
        --m3-state-hover: color-mix(in srgb, var(--m3-on-surface) 8%, transparent);
        --m3-state-press: color-mix(in srgb, var(--m3-on-surface) 12%, transparent);
        --m3-focus-ring: var(--wa-focus-ring, 3px solid var(--md-sys-color-secondary, var(--m3-primary)));
      }

      button:focus-visible, input:focus-visible, select:focus-visible {
        outline: var(--m3-focus-ring);
        outline-offset: 2px;
      }

      ha-card {
        border-radius: var(--m3-radius-card);
        background: var(--ha-card-background, var(--m3-surface-low));
        box-shadow: var(--ha-card-box-shadow, var(--md-sys-elevation-level1, 0 2px 4px rgba(0, 0, 0, 0.1)));
        color: var(--m3-on-surface);
        position: relative;
        overflow: hidden;
        box-sizing: border-box;
        transition: box-shadow var(--m3-effects-default), border-color var(--m3-effects-fast), background var(--m3-effects-default);
      }
      ha-card.state-warn {
        border: 1px solid color-mix(in srgb, var(--m3-warn) 48%, transparent);
        background: color-mix(in srgb, var(--m3-warn) 6%, var(--ha-card-background, var(--m3-surface-low)));
      }
      ha-card.state-alert {
        border: 1px solid color-mix(in srgb, var(--m3-danger) 55%, transparent);
        background: color-mix(in srgb, var(--m3-danger) 8%, var(--ha-card-background, var(--m3-surface-low)));
      }

      .clickable { cursor: pointer; }

      .compact-wrap {
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .compact-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
      }
      .compact-identity {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        flex: 1;
        cursor: pointer;
      }
      .identity-text { min-width: 0; flex: 1; }
      .room-title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: 16px;
        font-weight: 700;
        color: var(--m3-on-surface);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .room-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-top: 2px;
        font-size: 12px;
        color: var(--m3-on-surface-variant);
      }
      .meta-occ { display: inline-flex; align-items: center; gap: 5px; }
      .meta-env { font-weight: 600; color: var(--m3-on-surface); font-variant-numeric: tabular-nums; }
      .meta-sep { opacity: 0.5; }

      .room-icon-wrap {
        width: 44px;
        height: 44px;
        border-radius: var(--m3-radius-md);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        background: var(--m3-surface-highest);
        color: var(--m3-on-surface-variant);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        --mdc-icon-size: 22px;
        transition: background var(--m3-effects-default), color var(--m3-effects-default), border-color var(--m3-effects-fast), box-shadow var(--m3-effects-default);
      }
      .room-icon-wrap.lights-on {
        background: color-mix(in srgb, var(--m3-light-amber) 18%, transparent);
        color: var(--m3-light-amber);
        border-color: color-mix(in srgb, var(--m3-light-amber) 45%, transparent);
        box-shadow: 0 0 14px color-mix(in srgb, var(--m3-light-amber) 24%, transparent);
      }
      .room-icon-wrap.alert {
        background: color-mix(in srgb, var(--m3-danger) 18%, transparent);
        color: var(--m3-danger);
        border-color: color-mix(in srgb, var(--m3-danger) 55%, transparent);
        box-shadow: 0 0 14px color-mix(in srgb, var(--m3-danger) 28%, transparent);
      }

      .status-dot {
        width: 8px;
        height: 8px;
        border-radius: var(--m3-radius-full);
        flex-shrink: 0;
      }
      .status-dot.occupied {
        background: var(--m3-good);
        box-shadow: 0 0 6px color-mix(in srgb, var(--m3-good) 60%, transparent);
      }
      .status-dot.clear {
        background: var(--m3-on-surface-variant);
        opacity: 0.55;
      }

      .pill-strip, .chip-wrap {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }

      .m3-circle-btn {
        position: relative;
        overflow: hidden;
        width: 36px;
        height: 36px;
        border-radius: var(--m3-radius-full);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--m3-surface-highest);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        color: var(--m3-on-surface);
        cursor: pointer;
        padding: 0;
        flex-shrink: 0;
        --mdc-icon-size: 18px;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .m3-circle-btn:hover {
        border-color: var(--m3-primary);
        background: color-mix(in srgb, var(--m3-primary) 12%, var(--m3-surface-highest));
      }
      .m3-circle-btn:active { border-radius: var(--m3-radius-md); transform: scale(0.92); }
      .m3-circle-btn.active {
        background: var(--m3-primary-container);
        color: var(--m3-on-primary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 45%, transparent);
      }

      .m3-pill {
        position: relative;
        overflow: hidden;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 32px;
        padding: 4px 12px;
        border-radius: var(--m3-radius-full);
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        cursor: pointer;
        user-select: none;
        max-width: 100%;
        --mdc-icon-size: 16px;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .m3-pill.compact-pill { min-height: 28px; padding: 2px 10px; }
      .m3-pill.media-pill { padding-left: 6px; }
      .m3-pill:hover { border-color: color-mix(in srgb, var(--m3-primary) 45%, transparent); }
      .m3-pill:active { border-radius: var(--m3-radius-sm); transform: scale(0.95); }
      .m3-pill.lights-on {
        background: color-mix(in srgb, var(--m3-light-amber) 16%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-light-amber) 42%, transparent);
        color: var(--m3-light-amber);
      }
      .m3-pill.good {
        background: color-mix(in srgb, var(--m3-good) 14%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-good) 38%, transparent);
        color: var(--m3-good);
      }
      .m3-pill.warn {
        background: color-mix(in srgb, var(--m3-warn) 16%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-warn) 42%, transparent);
        color: var(--m3-warn);
      }
      .m3-pill.danger {
        background: color-mix(in srgb, var(--m3-danger) 18%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-danger) 48%, transparent);
        color: var(--m3-danger);
      }
      .m3-pill.primary {
        background: var(--m3-primary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 45%, transparent);
        color: var(--m3-on-primary-container);
      }
      .pill-truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 170px; }

      /* M3 EXPRESSIVE CONNECTED SEGMENTED BUTTON GROUP */
      .m3-seg-tabs {
        display: inline-flex;
        gap: 2px;
        background: transparent;
      }
      .m3-seg-tab {
        position: relative;
        overflow: hidden;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        min-height: 28px;
        padding: 4px 10px;
        border-radius: 8px;
        background: var(--m3-surface-highest);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 45%, transparent);
        color: var(--m3-on-surface-variant);
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        user-select: none;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .m3-seg-tab:first-child {
        border-start-start-radius: var(--m3-radius-full);
        border-end-start-radius: var(--m3-radius-full);
      }
      .m3-seg-tab:last-child {
        border-start-end-radius: var(--m3-radius-full);
        border-end-end-radius: var(--m3-radius-full);
      }
      .m3-seg-tab:hover { color: var(--m3-on-surface); background: var(--m3-state-hover); }
      .m3-seg-tab:active { border-radius: 10px; transform: scale(0.96); }
      .m3-seg-tab.active-tab {
        border-radius: var(--m3-radius-full);
        background: var(--m3-secondary-container);
        color: var(--m3-on-secondary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 40%, transparent);
        font-weight: 700;
        box-shadow: var(--md-sys-elevation-level1, 0 2px 6px rgba(0, 0, 0, 0.14));
      }

      /* Expanded Header */
      .header {
        padding: 16px 16px 14px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        border-bottom: 1px solid var(--m3-outline-variant);
      }
      .header-left { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1; }
      .header-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
      .title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: 20px;
        font-weight: 600;
        margin: 0;
        color: var(--m3-on-surface);
      }
      .subtitle {
        font-size: 12px;
        color: var(--m3-on-surface-variant);
        margin-top: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .card-content { padding: 14px; container-type: inline-size; }
      .card-content.no-header { padding: 12px; }
      .expanded-body { display: flex; flex-direction: column; gap: 12px; }

      .m3-tile {
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        border-radius: var(--m3-radius-inner);
        padding: 12px 14px;
        transition: background var(--m3-effects-default), border-color var(--m3-effects-fast);
      }
      .m3-tile.lights-active {
        background: color-mix(in srgb, var(--m3-light-amber) 9%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-light-amber) 35%, transparent);
      }

      .env-strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
      .env-metrics { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
      .env-item { display: flex; align-items: center; gap: 8px; }
      .env-icon { --mdc-icon-size: 20px; }
      .env-icon.info { color: var(--m3-info); }
      .env-icon.amber { color: var(--m3-light-amber); }
      .env-label { font-size: 12px; color: var(--m3-on-surface-variant); font-weight: 600; }
      .env-val { font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }

      .expanded-grid { display: grid; gap: 12px; align-items: start; }
      .expanded-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .expanded-grid.cols-1 { grid-template-columns: 1fr; }
      @container (max-width: 560px) { .expanded-grid.cols-2 { grid-template-columns: 1fr; } }

      .lights-tile, .locks-tile { display: flex; flex-direction: column; gap: 12px; }
      .tile-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
      .tile-title-row { display: flex; align-items: center; gap: 8px; }
      .tile-icon { --mdc-icon-size: 20px; color: var(--m3-on-surface-variant); }
      .tile-icon.amber { color: var(--m3-light-amber); }
      .tile-kicker { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--m3-on-surface-variant); }
      .tile-heading { font-size: 14px; font-weight: 700; color: var(--m3-on-surface); }
      .tile-heading.excluded { text-decoration: line-through; opacity: 0.6; }

      .light-controls-header { display: flex; align-items: center; gap: 6px; }

      /* PASSABLE-LIGHTING-CARD INDIVIDUAL LIGHT ROWS (Exact match) */
      .individual-lights { display: flex; flex-direction: column; gap: 8px; }
      .light-item-row {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 8px 10px;
        border-radius: var(--m3-radius-md);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface);
        transition: background var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .light-item-row.lit {
        border-color: color-mix(in srgb, var(--m3-light-amber) 38%, transparent);
        background: color-mix(in srgb, var(--m3-light-amber) 12%, var(--m3-surface));
      }
      .light-item-main {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
      }
      .light-item-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
      }
      .bulb-toggle-btn {
        position: relative;
        overflow: hidden;
        width: 34px;
        height: 34px;
        border-radius: var(--m3-radius-full);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 65%, transparent);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface-variant);
        cursor: pointer;
        --mdc-icon-size: 18px;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), border-color var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .bulb-toggle-btn:hover { background: var(--m3-surface-highest); color: var(--m3-on-surface); }
      .bulb-toggle-btn:active { border-radius: var(--m3-radius-sm); transform: scale(0.9); }
      .bulb-toggle-btn.lit {
        background: var(--m3-light-amber);
        border-color: var(--m3-light-amber);
        color: #ffffff;
      }
      .light-item-text { min-width: 0; flex: 1; }
      .light-name-btn {
        background: none;
        border: none;
        padding: 0;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 600;
        color: var(--m3-on-surface-variant);
        cursor: pointer;
        text-align: left;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 100%;
        display: block;
      }
      .light-name-btn.lit { color: var(--m3-on-surface); }
      .light-name-btn:hover { text-decoration: underline; }
      .light-item-sub {
        font-size: 12px;
        color: var(--m3-on-surface-variant);
        opacity: 0.85;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .light-item-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }

      /* M3 EXPRESSIVE SLIDER TRACK */
      .slider-row { display: flex; align-items: center; gap: 10px; }
      .slider-label { font-size: 12px; font-weight: 600; color: var(--m3-on-surface-variant); width: 48px; flex-shrink: 0; }
      .slider-label.wide { width: 92px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .slider-val {
        font-size: 12.5px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--m3-on-surface-variant);
        width: 38px;
        text-align: right;
        flex-shrink: 0;
      }
      .slider-val.lit { color: var(--m3-light-amber); }
      .onoff-label { font-size: 12px; font-weight: 600; color: var(--m3-on-surface-variant); margin-left: auto; }

      .slider-track {
        position: relative;
        flex: 1;
        min-width: 64px;
        height: 16px;
        border-radius: 8px;
        background: var(--md-sys-color-secondary-container, var(--m3-surface-highest));
        display: flex;
        align-items: center;
      }
      .slider-track.small-light {
        width: 88px;
        flex: none;
      }
      .slider-track.vol-track {
        background: var(--mp-track-bg, var(--md-sys-color-secondary-container, var(--m3-surface-highest)));
      }
      .slider-track::after {
        content: "";
        position: absolute;
        right: 6px;
        top: 50%;
        transform: translateY(-50%);
        width: 4px;
        height: 4px;
        border-radius: 50%;
        background: var(--m3-primary);
        pointer-events: none;
        z-index: 1;
      }
      .slider-track.vol-track::after { display: none; }
      .vol-sign {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        font-size: 12px;
        font-weight: 800;
        pointer-events: none;
        z-index: 2;
        opacity: 0.75;
      }
      .vol-sign.left { left: 7px; color: var(--mp-on-bg, var(--m3-on-surface)); }
      .vol-sign.right { right: 7px; color: var(--mp-accent, var(--m3-primary)); }

      .slider-fill {
        height: 100%;
        border-radius: 8px 2px 2px 8px;
        background: var(--m3-light-amber);
        pointer-events: none;
        z-index: 1;
      }
      .slider-fill.master {
        background: linear-gradient(90deg, var(--m3-light-amber), color-mix(in srgb, var(--m3-light-amber) 75%, #fff));
      }
      .slider-fill.mp {
        background: var(--mp-accent, var(--m3-primary));
      }
      .dimmer-range {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        -webkit-appearance: none;
        appearance: none;
        background: transparent;
        cursor: pointer;
        z-index: 3;
      }
      .dimmer-range::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 4px;
        height: 26px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-light-amber);
        border: none;
        box-shadow: 0 0 0 3px var(--m3-surface-low);
        transition: width var(--m3-effects-fast), height var(--m3-effects-fast);
      }
      .dimmer-range.mp::-webkit-slider-thumb {
        background: var(--mp-accent, var(--m3-primary));
        box-shadow: 0 0 0 3px var(--mp-bg, var(--m3-surface-low));
      }
      .dimmer-range:active::-webkit-slider-thumb { width: 2px; height: 30px; }
      .dimmer-range::-moz-range-thumb {
        width: 4px;
        height: 26px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-light-amber);
        border: none;
        box-shadow: 0 0 0 3px var(--m3-surface-low);
      }
      .dimmer-range.mp::-moz-range-thumb {
        background: var(--mp-accent, var(--m3-primary));
        box-shadow: 0 0 0 3px var(--mp-bg, var(--m3-surface-low));
      }
      .dimmer-range:active::-moz-range-thumb { width: 2px; height: 30px; }

      /* PASSABLE-MULTI-MEDIA-PLAYER CARD STYLING */
      .media-tile {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 14px;
      }
      .mp-top-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .mp-player-id {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        font-weight: 600;
        min-width: 0;
        --mdc-icon-size: 18px;
      }
      .mp-player-id span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .mp-art-frame {
        width: 100%;
        max-width: 210px;
        aspect-ratio: 1 / 1;
        margin: 0 auto;
        border-radius: var(--m3-radius-lg);
        overflow: hidden;
        background: color-mix(in srgb, var(--m3-on-surface) 14%, transparent);
        box-shadow: var(--md-sys-elevation-level2, 0 4px 12px rgba(0, 0, 0, 0.2));
      }
      .mp-art-img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .mp-art-placeholder {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--m3-on-surface-variant);
        --mdc-icon-size: 52px;
      }

      .mp-meta-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .mp-meta-center {
        flex: 1;
        min-width: 0;
        text-align: center;
      }
      .mp-title {
        font-size: 15px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .mp-subtitle {
        font-size: 12px;
        opacity: 0.78;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin-top: 2px;
      }

      /* WAVY / STRAIGHT ELAPSED PROGRESS BAR */
      .mp-progress-wrap { display: flex; flex-direction: column; gap: 4px; }
      .progress-hit-area {
        position: relative;
        width: 100%;
        padding: 8px 0;
        margin: -8px 0;
        cursor: pointer;
        display: flex;
        align-items: center;
        min-height: 24px;
      }
      .progress-root {
        position: relative;
        height: 12px;
        width: 100%;
        display: flex;
        align-items: center;
      }
      .inactive-track {
        position: absolute;
        right: 0;
        top: 50%;
        transform: translateY(-50%);
        height: 4px;
        border-radius: 2px;
        background: var(--mp-track-bg, var(--md-sys-color-secondary-container, var(--m3-surface-highest)));
        pointer-events: none;
      }
      .active-straight {
        position: absolute;
        left: 0;
        top: 50%;
        transform: translateY(-50%);
        height: 4px;
        border-radius: 2px;
        background: var(--mp-accent, var(--m3-primary));
        pointer-events: none;
      }
      .active-wave-clip {
        position: absolute;
        left: 0;
        top: 50%;
        transform: translateY(-50%);
        height: 12px;
        overflow: hidden;
        pointer-events: none;
      }
      .active-wave-svg { display: block; width: 100%; height: 12px; }
      @keyframes wave-scroll {
        0% { transform: translateX(0); }
        100% { transform: translateX(-20px); }
      }
      .active-wave-rect { animation: wave-scroll 0.9s linear infinite; }
      .progress-thumb {
        position: absolute;
        top: 50%;
        width: 4px;
        height: 16px;
        border-radius: 9999px;
        background: var(--mp-accent, var(--m3-primary));
        transform: translate(-50%, -50%);
        pointer-events: none;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
        z-index: 2;
      }
      .progress-stop-dot {
        position: absolute;
        right: 0;
        top: 50%;
        transform: translateY(-50%);
        width: 4px;
        height: 4px;
        border-radius: 50%;
        background: var(--mp-accent, var(--m3-primary));
        pointer-events: none;
      }
      .progress-times {
        display: flex;
        justify-content: space-between;
        font-size: 12px;
        opacity: 0.78;
        font-variant-numeric: tabular-nums;
      }

      /* 5-BUTTON TRANSPORT ROW WITH 60px HERO PLAY/PAUSE */
      .mp-transport-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 12px;
      }
      .mp-icon-btn {
        position: relative;
        overflow: hidden;
        width: 36px;
        height: 36px;
        border-radius: var(--m3-radius-full);
        border: none;
        background: transparent;
        color: inherit;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        --mdc-icon-size: 20px;
        transition: background var(--m3-effects-fast), transform var(--m3-spatial-fast);
      }
      .mp-icon-btn.lg { width: 42px; height: 42px; --mdc-icon-size: 26px; }
      .mp-icon-btn.accent { color: var(--mp-accent, var(--m3-primary)); }
      .mp-icon-btn.muted-icon { opacity: 0.45; }
      .mp-icon-btn:hover { background: color-mix(in srgb, currentColor 12%, transparent); }
      .mp-icon-btn:active { transform: scale(0.9); }

      .play-hero-btn {
        position: relative;
        overflow: hidden;
        width: 60px;
        height: 60px;
        border-radius: var(--m3-radius-full);
        border: none;
        background: var(--mp-on-bg, var(--m3-on-surface));
        color: var(--mp-bg, var(--m3-surface-low));
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        --mdc-icon-size: 32px;
        box-shadow: var(--md-sys-elevation-level2, 0 4px 12px rgba(0, 0, 0, 0.24));
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast);
      }
      .play-hero-btn:active { border-radius: 18px; transform: scale(0.94); }

      .mp-vol-row { display: flex; align-items: center; gap: 10px; }
      .mp-bottom-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding-top: 6px;
        border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
      }
      .mp-util-btn {
        position: relative;
        overflow: hidden;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-height: 30px;
        padding: 4px 10px;
        border-radius: var(--m3-radius-full);
        border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
        background: transparent;
        color: inherit;
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        --mdc-icon-size: 16px;
      }
      .mp-util-btn.active {
        background: color-mix(in srgb, var(--mp-accent, var(--m3-primary)) 22%, transparent);
        border-color: var(--mp-accent, var(--m3-primary));
        color: var(--mp-accent, var(--m3-primary));
      }

      .media-source-select {
        min-height: 30px;
        padding: 2px 10px;
        border-radius: var(--m3-radius-full);
        border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
        background: color-mix(in srgb, currentColor 8%, transparent);
        color: inherit;
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .flex-1 { flex: 1; }

      .speaker-settings-tray {
        border-top: 1px solid color-mix(in srgb, currentColor 16%, transparent);
        padding-top: 10px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .tray-title {
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        opacity: 0.78;
      }
      .select-row { display: flex; align-items: center; gap: 10px; }

      .media-thumb {
        width: 44px;
        height: 44px;
        border-radius: var(--m3-radius-md);
        object-fit: cover;
        flex-shrink: 0;
      }
      .media-thumb.compact {
        width: 20px;
        height: 20px;
        border-radius: 6px;
        --mdc-icon-size: 13px;
      }
      .media-thumb.badge {
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        font-size: 11px;
        font-weight: 800;
        background: linear-gradient(135deg, var(--m3-primary), #6366f1);
      }
      .media-thumb.badge.tv { background: linear-gradient(135deg, #e11d48, #334155); }

      .locks-list { display: flex; flex-direction: column; gap: 10px; }
      .lock-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .status-footer-tile { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }

      /* M3 EXPRESSIVE POPUP OVERLAY & SHEET */
      @keyframes ha-popup-backdrop-fade-in { from { opacity: 0; } to { opacity: 1; } }
      @keyframes ha-popup-backdrop-fade-out { from { opacity: 1; } to { opacity: 0; } }
      @keyframes ha-popup-dialog-in {
        from { opacity: 0; transform: scale(0.94) translateY(10px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      @keyframes ha-popup-dialog-out {
        from { opacity: 1; transform: scale(1) translateY(0); }
        to { opacity: 0; transform: scale(0.96) translateY(8px); }
      }
      @keyframes ha-popup-sheet-in {
        from { opacity: 0; transform: translateY(100%); }
        to { opacity: 1; transform: translateY(0); }
      }
      @keyframes ha-popup-sheet-out {
        from { opacity: 1; transform: translateY(0); }
        to { opacity: 0; transform: translateY(100%); }
      }

      .popup-overlay {
        position: fixed;
        inset: 0;
        background-color: var(--mdc-dialog-scrim-color, var(--dialog-backdrop-background, rgba(0, 0, 0, 0.32)));
        backdrop-filter: var(--ha-dialog-scrim-backdrop-filter, var(--dialog-backdrop-filter, none));
        -webkit-backdrop-filter: var(--ha-dialog-scrim-backdrop-filter, var(--dialog-backdrop-filter, none));
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        box-sizing: border-box;
        overscroll-behavior: contain;
        z-index: 9999;
        animation: ha-popup-backdrop-fade-in var(--m3-effects-default) forwards;
      }
      .popup-overlay.closing { animation: ha-popup-backdrop-fade-out var(--m3-effects-fast) forwards; }
      .popup-content {
        background-color: var(--ha-dialog-surface-background, var(--m3-surface-high));
        color: var(--m3-on-surface);
        border: none;
        border-radius: var(--ha-dialog-border-radius, var(--m3-radius-card));
        width: 100%;
        max-width: 680px;
        max-height: 90vh;
        padding: 16px 18px 20px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        box-shadow: var(--md-sys-elevation-level3, 0 16px 40px rgba(0, 0, 0, 0.35));
        box-sizing: border-box;
        overscroll-behavior: contain;
        animation: ha-popup-dialog-in var(--m3-spatial-default) forwards;
      }
      .popup-content.closing { animation: ha-popup-dialog-out var(--m3-effects-fast) forwards; }
      .drag-handle { display: none; }

      .popup-header {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 10px;
        padding-bottom: 10px;
        border-bottom: 1px solid var(--m3-outline-variant);
        flex-shrink: 0;
      }
      .popup-header-left { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
      .popup-badge-icon {
        width: 36px;
        height: 36px;
        border-radius: var(--m3-radius-md);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .popup-badge-icon.safe { background: color-mix(in srgb, var(--m3-good) 16%, transparent); color: var(--m3-good); }
      .popup-badge-icon.lights-on { background: color-mix(in srgb, var(--m3-light-amber) 18%, transparent); color: var(--m3-light-amber); }
      .popup-badge-icon.warning { background: color-mix(in srgb, var(--m3-warn) 18%, transparent); color: var(--m3-warn); }
      .popup-badge-icon.danger { background: color-mix(in srgb, var(--m3-danger) 20%, transparent); color: var(--m3-danger); }

      .popup-title-stack { min-width: 0; flex: 1; }
      .popup-title-stack h3 {
        margin: 0;
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: var(--md-sys-typescale-title-large-size, 1.15rem);
        font-weight: var(--md-sys-typescale-emphasized-title-large-weight, 600);
        line-height: var(--md-sys-typescale-title-large-line-height, 1.3);
        color: var(--ha-dialog-header-title-color, var(--m3-on-surface));
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .popup-header-sub { font-size: 12px; color: var(--m3-on-surface-variant); font-variant-numeric: tabular-nums; }

      .close-button {
        position: relative;
        overflow: hidden;
        background: transparent;
        border: none;
        width: 40px;
        height: 40px;
        padding: 0;
        border-radius: var(--m3-radius-full);
        color: var(--m3-on-surface-variant);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .close-button:hover { background-color: var(--m3-state-hover); color: var(--m3-on-surface); }
      .close-button:active { background-color: var(--m3-state-press); border-radius: var(--m3-radius-md); transform: scale(0.92); }
      .close-button ha-icon { --mdc-icon-size: 20px; }

      .popup-tabs {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        background: transparent;
        padding: 0;
        gap: 2px;
        width: 100%;
        box-sizing: border-box;
        flex-shrink: 0;
      }
      .popup-tab {
        position: relative;
        overflow: hidden;
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
        padding: 8px 4px;
        min-height: 40px;
        border-radius: 8px;
        background: var(--m3-surface-highest);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 45%, transparent);
        color: var(--m3-on-surface-variant);
        font-family: inherit;
        font-size: 0.75rem;
        line-height: 1.15;
        font-weight: 600;
        text-align: center;
        cursor: pointer;
        user-select: none;
        box-sizing: border-box;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .popup-tab:first-child { border-start-start-radius: var(--m3-radius-full); border-end-start-radius: var(--m3-radius-full); }
      .popup-tab:last-child { border-start-end-radius: var(--m3-radius-full); border-end-end-radius: var(--m3-radius-full); }
      .popup-tab ha-icon { --mdc-icon-size: 16px; flex-shrink: 0; }
      .popup-tab:hover { color: var(--m3-on-surface); background: var(--m3-state-hover); }
      .popup-tab:active { border-radius: 10px; transform: scale(0.96); }
      .popup-tab.active-tab {
        border-radius: var(--m3-radius-full);
        background: var(--m3-secondary-container);
        color: var(--m3-on-secondary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 40%, transparent);
        font-weight: 700;
        box-shadow: var(--md-sys-elevation-level1, 0 2px 6px rgba(0, 0, 0, 0.14));
      }
      .popup-tab.active-tab ha-icon { color: var(--m3-on-secondary-container); }

      .modal-scroll-area {
        overflow-y: auto;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
        touch-action: pan-y;
        max-height: 68vh;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding-right: 3px;
        container-type: inline-size;
      }
      .thin-scroll::-webkit-scrollbar { width: 5px; }
      .thin-scroll::-webkit-scrollbar-thumb {
        background: color-mix(in srgb, var(--m3-on-surface-variant) 35%, transparent);
        border-radius: var(--m3-radius-full);
      }

      .discovery-list { display: flex; flex-direction: column; gap: 8px; }
      .discovery-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; }

      .toast {
        position: fixed;
        bottom: max(18px, env(safe-area-inset-bottom, 18px));
        left: 50%;
        transform: translateX(-50%) translateY(14px);
        background: var(--md-sys-color-inverse-surface, #313033);
        color: var(--md-sys-color-inverse-on-surface, #f4eff4);
        padding: 10px 16px;
        border-radius: var(--md-sys-shape-corner-extra-small, 4px);
        font-size: 13px;
        font-weight: 600;
        pointer-events: none;
        opacity: 0;
        transition: opacity var(--m3-effects-default), transform var(--m3-spatial-fast);
        z-index: 10005;
        display: flex;
        align-items: center;
        gap: 8px;
        max-width: calc(100vw - 32px);
        box-shadow: var(--md-sys-elevation-level3, 0 8px 24px rgba(0, 0, 0, 0.28));
      }
      .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }

      @media (max-width: 768px) {
        .popup-overlay { align-items: flex-end; padding: 0; }
        .popup-content {
          width: 100%;
          max-width: 100%;
          border-radius: var(--ha-dialog-border-radius, 28px) var(--ha-dialog-border-radius, 28px) 0 0;
          padding-bottom: max(24px, env(safe-area-inset-bottom, 24px));
          animation: ha-popup-sheet-in var(--m3-spatial-default) forwards;
        }
        .popup-content.closing { animation: ha-popup-sheet-out var(--m3-effects-fast) forwards; }
        .drag-handle {
          display: block;
          width: 36px;
          height: 4px;
          border-radius: 2px;
          background: color-mix(in srgb, var(--m3-on-surface-variant) 40%, transparent);
          margin: 0 auto 4px;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation-duration: 0.01ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.01ms !important;
        }
      }
    `;
  }
}

const nothingTemplate = html``;

// --- VISUAL UI EDITOR ---
class PassableRoomCardEditor extends LitElement {
  static get properties() {
    return {
      hass: {},
      config: {},
    };
  }

  setConfig(config) {
    this.config = { ...config };
  }

  _valueChanged(ev) {
    if (!this.config || !this.hass) return;
    const target = ev.target;
    const configValue = target.configValue;
    if (!configValue) return;

    let newValue;
    if (ev.detail && ev.detail.value !== undefined) {
      newValue = ev.detail.value;
    } else if (target.type === "checkbox" || target.tagName === "HA-SWITCH") {
      newValue = target.checked;
    } else {
      newValue = target.value;
    }

    const updated = { ...this.config };
    if (newValue === "" || newValue === undefined || newValue === null) {
      delete updated[configValue];
    } else {
      updated[configValue] = newValue;
    }
    this.config = updated;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: this.config },
        bubbles: true,
        composed: true,
      })
    );
  }

  render() {
    if (!this.hass || !this.config) return html``;
    const c = this.config;

    return html`
      <div class="editor-container">
        <details class="section-card" open>
          <summary class="section-header">Room & Layout</summary>
          <div class="section-content">
            <ha-selector
              .hass=${this.hass}
              .selector=${{ area: {} }}
              .value=${c.area || ""}
              .label=${"Room / Area"}
              .configValue=${"area"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <div class="grid-2">
              <div class="field-col">
                <label class="field-label">Layout Mode</label>
                <select class="input-select" .value=${c.layout || "compact"} .configValue=${"layout"} @change=${this._valueChanged}>
                  <option value="compact">Compact (Popup on Click)</option>
                  <option value="expanded">Expanded (Inline)</option>
                </select>
              </div>
              <div class="field-col">
                <label class="field-label">Default Light Mode</label>
                <select class="input-select" .value=${c.default_light_mode || "group"} .configValue=${"default_light_mode"} @change=${this._valueChanged}>
                  <option value="group">Group Dimmer</option>
                  <option value="individual">Individual Dimmers</option>
                </select>
              </div>
            </div>

            <div class="grid-2">
              <div class="field-col">
                <label class="field-label">Custom Title (Optional)</label>
                <input class="input-text" type="text" .value=${c.name || ""} placeholder="Auto from Area" .configValue=${"name"} @change=${this._valueChanged} />
              </div>
              <div class="field-col">
                <label class="field-label">Navigation Path (Optional)</label>
                <input class="input-text" type="text" .value=${c.navigation_path || ""} placeholder="/lovelace/living-room" .configValue=${"navigation_path"} @change=${this._valueChanged} />
              </div>
            </div>

            <ha-selector
              .hass=${this.hass}
              .selector=${{ icon: {} }}
              .value=${c.icon || ""}
              .label=${"Custom Icon (Optional)"}
              .configValue=${"icon"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <div class="toggle-row">
              <span>Show Card Header (Expanded Mode)</span>
              <ha-switch
                .checked=${c.show_header !== false}
                .configValue=${"show_header"}
                @change=${this._valueChanged}
              ></ha-switch>
            </div>
          </div>
        </details>

        <details class="section-card">
          <summary class="section-header">Entity Overrides & Filtering</summary>
          <div class="section-content">
            <ha-selector
              .hass=${this.hass}
              .selector=${{ entity: { domain: "sensor", device_class: "temperature" } }}
              .value=${c.temperature_entity || ""}
              .label=${"Temperature Sensor Override"}
              .configValue=${"temperature_entity"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <ha-selector
              .hass=${this.hass}
              .selector=${{ entity: { domain: "sensor", device_class: "humidity" } }}
              .value=${c.humidity_entity || ""}
              .label=${"Humidity Sensor Override"}
              .configValue=${"humidity_entity"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <ha-selector
              .hass=${this.hass}
              .selector=${{ entity: { domain: "sensor", device_class: "illuminance" } }}
              .value=${c.lux_entity || ""}
              .label=${"Illuminance (Lux) Sensor Override"}
              .configValue=${"lux_entity"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <ha-selector
              .hass=${this.hass}
              .selector=${{ entity: { domain: "binary_sensor" } }}
              .value=${c.presence_entity || ""}
              .label=${"Presence / Occupancy Override"}
              .configValue=${"presence_entity"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <ha-selector
              .hass=${this.hass}
              .selector=${{ entity: { domain: "light" } }}
              .value=${c.light_group || ""}
              .label=${"Light Group Entity (Optional)"}
              .configValue=${"light_group"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <ha-selector
              .hass=${this.hass}
              .selector=${{ entity: { domain: "light", multiple: true } }}
              .value=${c.pinned_entities || []}
              .label=${"Pinned Light Chips (Group Mode)"}
              .configValue=${"pinned_entities"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <ha-selector
              .hass=${this.hass}
              .selector=${{ entity: { multiple: true } }}
              .value=${c.exclude_entities || []}
              .label=${"Exclude Entities"}
              .configValue=${"exclude_entities"}
              @value-changed=${this._valueChanged}
            ></ha-selector>
          </div>
        </details>
      </div>
    `;
  }

  static get styles() {
    return css`
      :host {
        font-family: var(--ha-font-family-body, var(--font-family, inherit));
        --m3-surface: var(--md-sys-color-surface-container, rgba(128, 128, 128, 0.08));
        --m3-on-surface: var(--md-sys-color-on-surface, var(--primary-text-color));
        --m3-on-surface-variant: var(--md-sys-color-on-surface-variant, var(--secondary-text-color));
        --m3-outline-variant: var(--md-sys-color-outline-variant, var(--divider-color, rgba(128, 128, 128, 0.22)));
        --m3-primary: var(--md-sys-color-primary, var(--primary-color, #03a9f4));
        --m3-radius-lg: var(--md-sys-shape-corner-large, 16px);
        --m3-focus-ring: var(--wa-focus-ring, 3px solid var(--md-sys-color-secondary, var(--m3-primary)));
      }
      select:focus-visible, input:focus-visible, summary:focus-visible { outline: var(--m3-focus-ring); outline-offset: 2px; }
      .editor-container { display: flex; flex-direction: column; gap: 10px; padding: 8px 0; color: var(--m3-on-surface); }
      .section-card { border: 1px solid var(--m3-outline-variant); border-radius: var(--m3-radius-lg); background: var(--m3-surface); overflow: hidden; }
      .section-header { padding: 12px 14px; font-weight: 700; font-size: 13px; cursor: pointer; color: var(--m3-on-surface); }
      .section-content { padding: 12px 14px; display: flex; flex-direction: column; gap: 12px; border-top: 1px solid var(--m3-outline-variant); }
      .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .field-col { display: flex; flex-direction: column; gap: 4px; }
      .field-label { font-size: 12px; font-weight: 600; color: var(--m3-on-surface-variant); }
      .input-select, .input-text {
        min-height: 40px;
        padding: 8px 10px;
        border-radius: var(--md-sys-shape-corner-extra-small, 4px);
        border: 1px solid var(--md-sys-color-outline, var(--m3-outline-variant));
        background: transparent;
        color: var(--m3-on-surface);
        font-family: inherit;
        box-sizing: border-box;
      }
      .toggle-row { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 500; }
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
      }
    `;
  }
}

if (!customElements.get("passable-room-card-editor")) {
  customElements.define("passable-room-card-editor", PassableRoomCardEditor);
}
PassableRoomCard.getConfigElement = () =>
  document.createElement("passable-room-card-editor");

if (!customElements.get("passable-room-card")) {
  customElements.define("passable-room-card", PassableRoomCard);
}

window.customCards = window.customCards || [];
window.customCards.push({
  type: "passable-room-card",
  name: "Passable Room Card",
  preview: true,
  description:
    "Auto-discovering Material 3 Expressive room overview card with Compact (Expanded-in-Popup) and Expanded layouts, group/individual light dimming, rich media, and smart locks.",
  documentationURL: "https://github.com/GBear09/passable-room-card",
});
