/**
 * Passable Room Card
 * Version: 1.8.2
 * GitHub: https://github.com/GBear09/passable-room-card
 *
 * Dynamic Home Assistant Room Overview & Control Custom Card.
 * Auto-discovers room devices by HA Area and renders Material 3 Expressive
 * Compact (with Expanded-in-Popup) or inline Expanded views.
 */

const CARD_VERSION = "1.8.2";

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

const PRESENCE_BLOCK_COUNT = 24;
const PRESENCE_RANGE_OPTIONS = [1, 3, 6, 12, 24];
const PRESENCE_HISTORY_TTL_MS = 45000;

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

function formatPresenceDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "";
  const totalMin = Math.floor(ms / 60000);
  if (totalMin < 1) return "< 1 m";
  if (totalMin < 60) return `${totalMin} m`;
  const totalHr = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  if (totalHr < 24) {
    return remMin > 0 ? `${totalHr} h ${remMin} m` : `${totalHr} h`;
  }
  const days = Math.floor(totalHr / 24);
  const remHr = totalHr % 24;
  return remHr > 0 ? `${days} d ${remHr} h` : `${days} d`;
}

function formatBlockDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "0s";
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m < 60) return s > 0 ? `${m}m ${s}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}h ${remM}m` : `${h}h`;
}

function formatClockTime(tsMs) {
  if (!Number.isFinite(tsMs)) return "";
  try {
    return new Date(tsMs).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch (_e) {
    const d = new Date(tsMs);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
}

function getPresenceBlockStepLabel(hours) {
  switch (hours) {
    case 1: return "2.5 min / block";
    case 6: return "15 min / block";
    case 12: return "30 min / block";
    case 24: return "1 hr / block";
    default: return "7.5 min / block";
  }
}

function getPresenceAxisLabels(hours) {
  switch (hours) {
    case 1: return ["1 h ago", "40 m ago", "20 m ago", "now"];
    case 6: return ["6 h ago", "4 h ago", "2 h ago", "now"];
    case 12: return ["12 h ago", "8 h ago", "4 h ago", "now"];
    case 24: return ["24 h ago", "16 h ago", "8 h ago", "now"];
    default: return ["3 h ago", "2 h ago", "1 h ago", "now"];
  }
}

function isPresenceStateActive(state) {
  if (state == null) return false;
  const s = String(state).toLowerCase();
  return s === "on" || s === "detected" || s === "occupied" || s === "home" || s === "true";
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
      _presenceRangeHours: { state: true },
      _presenceSensorsExpanded: { state: true },
      _presenceHistory: { state: true },
      _presenceHistoryLoading: { state: true },
      _presenceHistoryError: { state: true },
      _presenceHoverBlock: { state: true },
      _presencePinnedBlock: { state: true },
    };
  }

  constructor() {
    super();
    this._modalOpen = false;
    this._modalClosing = false;
    this._closeModalTimer = null;
    this._swipeResetTimer = null;
    this._scrollLockedElements = null;
    this._scrollGuardOverlay = null;
    this._modalOpenedAt = 0;
    this._modalTab = "controls";
    this._lightMode = "group";
    this._selectedMediaId = null;
    this._speakerSettingsOpen = false;
    this._draggingSliders = {};
    this._artworkPalette = null;
    this._lastArtUrl = null;
    this._nowTick = 0;
    this._tickInterval = null;
    this._embeddedMediaEl = null;
    this._embeddedMediaKey = null;
    this._embeddedLightsEl = null;
    this._embeddedLightsKey = null;
    this._lastRenderedRoom = null;
    this._toastMessage = "";
    this._toastVisible = false;
    this._toastTimer = null;
    this._presenceRangeHours = 3;
    this._presenceSensorsExpanded = false;
    this._presenceHistory = null;
    this._presenceHistoryLoading = false;
    this._presenceHistoryError = false;
    this._presenceHoverBlock = null;
    this._presencePinnedBlock = null;
    this._presenceFetchSeq = 0;
    this._presenceFetchInFlightKey = null;
    this._presenceRefreshTimer = null;
    this._onOverlayWheel = this._onOverlayWheel.bind(this);
    this._onOverlayTouchStart = this._onOverlayTouchStart.bind(this);
    this._onOverlayTouchMove = this._onOverlayTouchMove.bind(this);
    this._handlePopupTouchStart = this._handlePopupTouchStart.bind(this);
    this._handlePopupTouchMove = this._handlePopupTouchMove.bind(this);
    this._handlePopupTouchEnd = this._handlePopupTouchEnd.bind(this);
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
    const prevDefaultHours = this.config?.presence_timeline_hours;
    this.config = {
      layout: "compact",
      square_media_style: "split",
      square_rail_action: "toggle",
      show_entity_count: false,
      show_discovery_tab: false,
      filter_indicator_lights: true,
      embed_passable_cards: true,
      show_presence_timeline: true,
      presence_timeline_hours: 3,
      show_header: true,
      default_light_mode: "group",
      exclude_entities: [],
      pinned_entities: [],
      ...config,
    };
    this.config.square_media_style = ["split", "dock", "wash"].includes(this.config.square_media_style)
      ? this.config.square_media_style
      : "split";
    this.config.square_rail_action = this.config.square_rail_action === "popup" ? "popup" : "toggle";
    this.config.show_entity_count = Boolean(this.config.show_entity_count);
    this.config.show_discovery_tab = this.config.show_discovery_tab === true;
    this.config.filter_indicator_lights = this.config.filter_indicator_lights !== false;
    this.config.embed_passable_cards = this.config.embed_passable_cards !== false;
    this.config.show_presence_timeline = this.config.show_presence_timeline !== false;
    const rawHours = Number(this.config.presence_timeline_hours);
    this.config.presence_timeline_hours = PRESENCE_RANGE_OPTIONS.includes(rawHours) ? rawHours : 3;
    if (prevDefaultHours !== this.config.presence_timeline_hours || !this._presenceRangeHours) {
      this._presenceRangeHours = this.config.presence_timeline_hours;
    }
    this._lightMode = this.config.default_light_mode === "individual" ? "individual" : "group";
  }

  getCardSize() {
    if (this.config?.layout === "expanded") return 5;
    if (this.config?.layout === "square") return 3;
    return 3;
  }

  getGridOptions() {
    const isExpanded = this.config?.layout === "expanded";
    const isSquare = this.config?.layout === "square";
    return {
      columns: isExpanded ? 12 : 6,
      min_columns: isExpanded ? 6 : (isSquare ? 3 : 4),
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

  updated() {
    if (this._modalOpen) {
      this._attachOverlayScrollGuard();
    } else {
      this._detachOverlayScrollGuard();
    }
    this._syncEmbeddedCards();
    this._syncPresenceHistoryLifecycle();
  }

  _canEmbedMedia() {
    return this.config?.embed_passable_cards !== false && Boolean(customElements.get("passable-media-player-card"));
  }

  _canEmbedLights() {
    return this.config?.embed_passable_cards !== false && Boolean(customElements.get("passable-lighting-card")?.supportsRoomEmbed);
  }

  _syncEmbeddedCards() {
    const room = this._lastRenderedRoom;
    if (!room || !this.hass || !this.renderRoot) return;

    const mediaHost = this.renderRoot.querySelector(".embedded-media-host");
    if (mediaHost && room.primaryMedia && this._canEmbedMedia()) {
      const media = room.primaryMedia;
      const key = JSON.stringify([media.id, media.maEntityId || "", media.name]);
      if (!this._embeddedMediaEl) {
        this._embeddedMediaEl = document.createElement("passable-media-player-card");
      }
      if (this._embeddedMediaKey !== key) {
        try {
          this._embeddedMediaEl.setConfig({
            type: "custom:passable-media-player-card",
            entity_id: media.id,
            name: media.name,
            use_art_colors: true,
            tap_opens_popup: true,
            ...(media.maEntityId ? { ma_entity_id: media.maEntityId } : {}),
            options: {
              always_show_power_button: true,
              show_volume_step_buttons: true,
            },
          });
          this._embeddedMediaKey = key;
        } catch (_e) {
          this._embeddedMediaEl = null;
          this._embeddedMediaKey = null;
        }
      }
      if (this._embeddedMediaEl) {
        this._embeddedMediaEl.hass = this.hass;
        if (mediaHost.firstElementChild !== this._embeddedMediaEl) {
          mediaHost.replaceChildren(this._embeddedMediaEl);
        }
      }
    }

    const lightsHost = this.renderRoot.querySelector(".embedded-lights-host");
    if (lightsHost && room.lights.length > 0 && this._canEmbedLights()) {
      const entityIds = room.lights.map((l) => l.id);
      const key = JSON.stringify([room.roomName, ...entityIds]);
      if (!this._embeddedLightsEl) {
        this._embeddedLightsEl = document.createElement("passable-lighting-card");
      }
      if (this._embeddedLightsKey !== key) {
        try {
          this._embeddedLightsEl.setConfig({
            type: "custom:passable-lighting-card",
            display_mode: "room_embed",
            room_name: room.roomName,
            embed_entities: entityIds,
          });
          this._embeddedLightsKey = key;
        } catch (_e) {
          this._embeddedLightsEl = null;
          this._embeddedLightsKey = null;
        }
      }
      if (this._embeddedLightsEl) {
        this._embeddedLightsEl.hass = this.hass;
        if (lightsHost.firstElementChild !== this._embeddedLightsEl) {
          lightsHost.replaceChildren(this._embeddedLightsEl);
        }
      }
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("keydown", this._onKeyDown);
    if (this._toastTimer) clearTimeout(this._toastTimer);
    if (this._closeModalTimer) clearTimeout(this._closeModalTimer);
    if (this._swipeResetTimer) clearTimeout(this._swipeResetTimer);
    this._stopTicker();
    this._stopPresenceRefreshTimer();
    this._detachOverlayScrollGuard();
    this._unlockBackgroundScroll();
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

  _fireHaptic(type = "light") {
    this.dispatchEvent(new CustomEvent("haptic", { detail: type, bubbles: true, composed: true }));
  }

  _openModal(tab = "controls", ev) {
    if (ev) ev.stopPropagation();
    this._fireHaptic("light");
    if (this._closeModalTimer) clearTimeout(this._closeModalTimer);
    if (this._swipeResetTimer) clearTimeout(this._swipeResetTimer);
    this._modalOpenedAt = Date.now();
    this._modalClosing = false;
    this._modalTab = tab;
    this._modalOpen = true;
    this._presenceHoverBlock = null;
    this._presencePinnedBlock = null;
    this._lockBackgroundScroll();
  }

  _closeModal(ev) {
    if (ev) ev.stopPropagation();
    if (!this._modalOpen || this._modalClosing) return;
    this._fireHaptic("light");
    if (this._swipeResetTimer) clearTimeout(this._swipeResetTimer);
    this._modalClosing = true;
    this._presenceHoverBlock = null;
    this._presencePinnedBlock = null;
    const overlay = this.shadowRoot?.querySelector(".popup-overlay");
    const content = this.shadowRoot?.querySelector(".popup-content");
    if (overlay) overlay.classList.add("closing");
    if (content) content.classList.add("closing");
    if (this._closeModalTimer) clearTimeout(this._closeModalTimer);
    this._closeModalTimer = setTimeout(() => {
      this._modalOpen = false;
      this._modalClosing = false;
      this._stopPresenceRefreshTimer();
      this._detachOverlayScrollGuard();
      this._unlockBackgroundScroll();
    }, 180);
  }

  // --- Presence History & Timeline Engine ---
  _isPresenceTimelineVisible() {
    const room = this._lastRenderedRoom;
    if (!room || !room.presenceSensors || room.presenceSensors.length === 0) return false;
    if (this.config?.show_presence_timeline === false) return false;
    return this.config?.layout === "expanded" || (this._modalOpen && (this.config?.show_discovery_tab !== true || this._modalTab === "controls"));
  }

  _syncPresenceHistoryLifecycle() {
    if (this._isPresenceTimelineVisible()) {
      this._ensurePresenceHistory(false);
      this._startPresenceRefreshTimer();
    } else {
      this._stopPresenceRefreshTimer();
    }
  }

  _startPresenceRefreshTimer() {
    if (this._presenceRefreshTimer) return;
    this._presenceRefreshTimer = setInterval(() => {
      if (this._isPresenceTimelineVisible()) {
        this._ensurePresenceHistory(true);
      } else {
        this._stopPresenceRefreshTimer();
      }
    }, 60000);
  }

  _stopPresenceRefreshTimer() {
    if (this._presenceRefreshTimer) {
      clearInterval(this._presenceRefreshTimer);
      this._presenceRefreshTimer = null;
    }
  }

  _setPresenceRange(hours, ev) {
    if (ev) ev.stopPropagation();
    if (!PRESENCE_RANGE_OPTIONS.includes(hours) || hours === this._presenceRangeHours) return;
    this._fireHaptic("selection");
    this._presenceRangeHours = hours;
    this._presenceHoverBlock = null;
    this._presencePinnedBlock = null;
    this._ensurePresenceHistory(true);
  }

  _togglePresenceSensors(ev) {
    if (ev) ev.stopPropagation();
    this._fireHaptic("light");
    this._presenceSensorsExpanded = !this._presenceSensorsExpanded;
    if (!this._presenceSensorsExpanded && this._presencePinnedBlock?.rowId !== "__overall__") {
      this._presencePinnedBlock = null;
      this._presenceHoverBlock = null;
    }
  }

  _presenceEntityIdsForRoom(room) {
    if (!room || !Array.isArray(room.presenceSensors)) return [];
    const ids = room.presenceSensors.map((s) => s.id).filter(Boolean);
    if (room.presence?.id && !ids.includes(room.presence.id)) {
      ids.unshift(room.presence.id);
    }
    return ids;
  }

  _ensurePresenceHistory(force = false) {
    const room = this._lastRenderedRoom;
    if (!this.hass || !room) return;
    const entityIds = this._presenceEntityIdsForRoom(room);
    if (entityIds.length === 0) return;

    const hours = this._presenceRangeHours || 3;
    const key = `${entityIds.slice().sort().join(",")}|${hours}`;
    const cache = this._presenceHistory;
    const isFresh = cache && cache.key === key && (Date.now() - cache.fetchedAt) < PRESENCE_HISTORY_TTL_MS;
    if (!force && isFresh) return;
    if (this._presenceFetchInFlightKey === key && !force) return;

    this._fetchPresenceHistory(entityIds, hours, key);
  }

  async _fetchPresenceHistory(entityIds, hours, key) {
    const seq = ++this._presenceFetchSeq;
    this._presenceFetchInFlightKey = key;
    const hasSameKey = this._presenceHistory?.key === key;
    if (!hasSameKey) {
      this._presenceHistoryLoading = true;
    }
    this._presenceHistoryError = false;

    const endMs = Date.now();
    const startMs = endMs - hours * 3600 * 1000;
    const startIso = new Date(startMs).toISOString();
    const endIso = new Date(endMs).toISOString();

    try {
      let byEntity = null;
      if (typeof this.hass.callWS === "function") {
        try {
          const wsResp = await this.hass.callWS({
            type: "history/history_during_period",
            start_time: startIso,
            end_time: endIso,
            entity_ids: entityIds,
            minimal_response: true,
            no_attributes: true,
            significant_changes_only: false,
          });
          if (wsResp && typeof wsResp === "object") {
            byEntity = {};
            entityIds.forEach((eid) => {
              const raw = Array.isArray(wsResp[eid]) ? wsResp[eid] : [];
              byEntity[eid] = raw.map((pt) => this._parseHistoryPoint(pt)).filter(Boolean);
            });
          }
        } catch (_wsErr) {
          byEntity = null;
        }
      }

      if (!byEntity && typeof this.hass.callApi === "function") {
        const apiResp = await this.hass.callApi(
          "GET",
          `history/period/${encodeURIComponent(startIso)}?filter_entity_id=${encodeURIComponent(entityIds.join(","))}&end_time=${encodeURIComponent(endIso)}&minimal_response&no_attributes`
        );
        byEntity = {};
        entityIds.forEach((eid) => { byEntity[eid] = []; });
        if (Array.isArray(apiResp)) {
          apiResp.forEach((series) => {
            if (!Array.isArray(series) || series.length === 0) return;
            const eid = series[0]?.entity_id;
            if (!eid) return;
            byEntity[eid] = series.map((pt) => this._parseHistoryPoint(pt)).filter(Boolean);
          });
        }
      }

      if (seq !== this._presenceFetchSeq) return;
      this._presenceFetchInFlightKey = null;
      this._presenceHistory = {
        key,
        hours,
        fetchedAt: Date.now(),
        endMs,
        byEntity: byEntity || {},
      };
      this._presenceHistoryLoading = false;
      this._presenceHistoryError = false;
    } catch (_err) {
      if (seq !== this._presenceFetchSeq) return;
      this._presenceFetchInFlightKey = null;
      this._presenceHistoryLoading = false;
      this._presenceHistoryError = true;
    }
  }

  _parseHistoryPoint(pt) {
    if (!pt || typeof pt !== "object") return null;
    const state = pt.s !== undefined ? pt.s : pt.state;
    let tsMs = NaN;
    if (typeof pt.lc === "number") tsMs = pt.lc * 1000;
    else if (typeof pt.lu === "number") tsMs = pt.lu * 1000;
    else if (pt.last_changed) tsMs = new Date(pt.last_changed).getTime();
    else if (pt.last_updated) tsMs = new Date(pt.last_updated).getTime();
    if (!Number.isFinite(tsMs)) return null;
    return { state, tsMs };
  }

  _buildEntityOccupiedIntervals(entityId, startMs, endMs) {
    const cache = this._presenceHistory;
    const rawPoints = (cache && cache.hours === this._presenceRangeHours && Array.isArray(cache.byEntity?.[entityId]))
      ? cache.byEntity[entityId]
      : null;
    const st = this.hass?.states?.[entityId];
    const liveActive = st ? isPresenceStateActive(st.state) : false;
    const liveChangedMs = st?.last_changed ? new Date(st.last_changed).getTime() : NaN;

    const points = rawPoints ? rawPoints.slice().sort((a, b) => a.tsMs - b.tsMs) : [];

    if (points.length === 0) {
      if (!st) return [];
      if (liveActive) {
        const s = Number.isFinite(liveChangedMs) ? Math.max(startMs, liveChangedMs) : startMs;
        return s < endMs ? [[s, endMs]] : [];
      }
      return [];
    }

    // Splice in any live state transition newer than the cached history snapshot
    if (st) {
      const last = points[points.length - 1];
      const liveStateStr = st.state;
      if (Number.isFinite(liveChangedMs) && liveChangedMs > last.tsMs + 500) {
        points.push({ state: liveStateStr, tsMs: liveChangedMs });
      } else if (isPresenceStateActive(last.state) !== liveActive) {
        const transitionMs = Number.isFinite(liveChangedMs) && liveChangedMs >= last.tsMs ? liveChangedMs : endMs;
        points.push({ state: liveStateStr, tsMs: transitionMs });
      }
    }

    const intervals = [];
    for (let i = 0; i < points.length; i++) {
      const cur = points[i];
      if (!isPresenceStateActive(cur.state)) continue;
      const segStart = Math.max(startMs, cur.tsMs);
      const nextTs = i + 1 < points.length ? points[i + 1].tsMs : endMs;
      const segEnd = Math.min(endMs, nextTs);
      if (segEnd > segStart) {
        intervals.push([segStart, segEnd]);
      }
    }
    return this._mergeIntervals(intervals);
  }

  _mergeIntervals(intervals) {
    if (!intervals || intervals.length === 0) return [];
    const sorted = intervals
      .filter((iv) => Array.isArray(iv) && iv[1] > iv[0])
      .sort((a, b) => a[0] - b[0]);
    if (sorted.length === 0) return [];
    const merged = [[sorted[0][0], sorted[0][1]]];
    for (let i = 1; i < sorted.length; i++) {
      const [s, e] = sorted[i];
      const last = merged[merged.length - 1];
      if (s <= last[1]) {
        if (e > last[1]) last[1] = e;
      } else {
        merged.push([s, e]);
      }
    }
    return merged;
  }

  _bucketizeIntervals(intervals, startMs, endMs, currentlyOccupied) {
    const totalMs = Math.max(1, endMs - startMs);
    const bucketMs = totalMs / PRESENCE_BLOCK_COUNT;
    const blocks = [];
    let totalOccupiedMs = 0;

    for (let i = 0; i < PRESENCE_BLOCK_COUNT; i++) {
      const bStart = startMs + i * bucketMs;
      const bEnd = bStart + bucketMs;
      let occupiedMs = 0;
      for (let j = 0; j < intervals.length; j++) {
        const [s, e] = intervals[j];
        if (e <= bStart) continue;
        if (s >= bEnd) break;
        occupiedMs += Math.min(e, bEnd) - Math.max(s, bStart);
      }
      occupiedMs = Math.max(0, Math.min(bucketMs, occupiedMs));
      totalOccupiedMs += occupiedMs;
      const ratio = occupiedMs / bucketMs;
      const active = occupiedMs > 0;
      const alpha = active
        ? (ratio >= 0.99 ? 1 : Number((0.14 + ratio * 0.86).toFixed(3)))
        : 0;
      blocks.push({
        index: i,
        startMs: bStart,
        endMs: bEnd,
        occupiedMs,
        ratio,
        active,
        alpha,
        solid: ratio >= 0.99,
        isLiveSolid: Boolean(currentlyOccupied && i === PRESENCE_BLOCK_COUNT - 1 && ratio >= 0.99),
      });
    }

    return {
      blocks,
      totalOccupiedMs,
      activePct: Math.round((totalOccupiedMs / totalMs) * 100),
    };
  }

  _computePresenceStateDuration(occupied, intervals, sensors, startMs, endMs) {
    if (occupied) {
      const trailing = intervals.length > 0 && intervals[intervals.length - 1][1] >= endMs - 2000
        ? intervals[intervals.length - 1]
        : null;
      if (trailing && trailing[0] > startMs + 1000) {
        return Math.max(0, endMs - trailing[0]);
      }
      const onTimestamps = sensors
        .filter((s) => s.occupied && s.lastChanged)
        .map((s) => new Date(s.lastChanged).getTime())
        .filter((t) => Number.isFinite(t));
      if (onTimestamps.length > 0) {
        return Math.max(0, endMs - Math.min(...onTimestamps));
      }
      return trailing ? Math.max(0, endMs - trailing[0]) : 0;
    }

    if (intervals.length > 0) {
      const lastEnd = intervals[intervals.length - 1][1];
      if (lastEnd < endMs) {
        return Math.max(0, endMs - lastEnd);
      }
    }
    const allTimestamps = sensors
      .filter((s) => s.lastChanged)
      .map((s) => new Date(s.lastChanged).getTime())
      .filter((t) => Number.isFinite(t));
    if (allTimestamps.length > 0) {
      return Math.max(0, endMs - Math.max(...allTimestamps));
    }
    return 0;
  }

  _presenceIconForClass(dc) {
    if (dc === "motion") return "mdi:motion-sensor";
    if (dc === "presence") return "mdi:account-check-outline";
    return "mdi:home-account";
  }

  _selectPresenceBlock(rowId, rowLabel, blk, pin, ev) {
    if (ev) ev.stopPropagation();
    const payload = {
      rowId,
      rowLabel,
      index: blk.index,
      startMs: blk.startMs,
      endMs: blk.endMs,
      occupiedMs: blk.occupiedMs,
      ratio: blk.ratio,
      active: blk.active,
    };
    if (pin) {
      if (this._presencePinnedBlock && this._presencePinnedBlock.rowId === rowId && this._presencePinnedBlock.index === blk.index) {
        this._presencePinnedBlock = null;
      } else {
        this._fireHaptic("selection");
        this._presencePinnedBlock = payload;
      }
    } else {
      this._presenceHoverBlock = payload;
    }
  }

  _clearHoverPresenceBlock() {
    if (this._presenceHoverBlock) {
      this._presenceHoverBlock = null;
    }
  }

  _lockBackgroundScroll() {
    if (this._scrollLockedElements) return;
    const lockMap = (window.__passableScrollLocks =
      window.__passableScrollLocks || new Map());
    const targets = new Set();
    if (document.documentElement) targets.add(document.documentElement);
    if (document.body) targets.add(document.body);
    if (document.scrollingElement) targets.add(document.scrollingElement);

    let node = this.parentNode;
    while (node) {
      if (node.nodeType === 1) {
        const oy = window.getComputedStyle(node).overflowY;
        if (oy === "auto" || oy === "scroll" || oy === "overlay" || node.id === "view") {
          targets.add(node);
        }
      }
      node = node.parentNode || node.host || null;
    }

    const locked = [];
    targets.forEach((el) => {
      let entry = lockMap.get(el);
      if (!entry) {
        entry = {
          count: 0,
          overflow: el.style.overflow,
          overflowY: el.style.overflowY,
          overscrollBehavior: el.style.overscrollBehavior,
        };
        lockMap.set(el, entry);
      }
      if (entry.count === 0) {
        el.style.overflowY = "hidden";
        el.style.overscrollBehavior = "none";
      }
      entry.count += 1;
      locked.push(el);
    });
    this._scrollLockedElements = locked;
  }

  _unlockBackgroundScroll() {
    if (!this._scrollLockedElements) return;
    const lockMap = window.__passableScrollLocks;
    this._scrollLockedElements.forEach((el) => {
      const entry = lockMap && lockMap.get(el);
      if (!entry) return;
      entry.count -= 1;
      if (entry.count <= 0) {
        el.style.overflow = entry.overflow;
        el.style.overflowY = entry.overflowY;
        el.style.overscrollBehavior = entry.overscrollBehavior;
        lockMap.delete(el);
      }
    });
    this._scrollLockedElements = null;
  }

  _attachOverlayScrollGuard() {
    const overlay = this.shadowRoot?.querySelector(".popup-overlay");
    if (overlay === this._scrollGuardOverlay) return;
    this._detachOverlayScrollGuard();
    if (!overlay) return;
    overlay.addEventListener("wheel", this._onOverlayWheel, { passive: false });
    overlay.addEventListener("touchstart", this._onOverlayTouchStart, { passive: true });
    overlay.addEventListener("touchmove", this._onOverlayTouchMove, { passive: false });
    this._scrollGuardOverlay = overlay;
  }

  _detachOverlayScrollGuard() {
    if (!this._scrollGuardOverlay) return;
    this._scrollGuardOverlay.removeEventListener("wheel", this._onOverlayWheel);
    this._scrollGuardOverlay.removeEventListener("touchstart", this._onOverlayTouchStart);
    this._scrollGuardOverlay.removeEventListener("touchmove", this._onOverlayTouchMove);
    this._scrollGuardOverlay = null;
  }

  _findModalScrollContainer(ev, overlay) {
    const path = typeof ev.composedPath === "function" ? ev.composedPath() : [];
    const contentEl = overlay ? overlay.querySelector(".popup-content") : null;
    if (!contentEl || !path.includes(contentEl)) return null;
    for (const el of path) {
      if (el === overlay) break;
      if (!el || el.nodeType !== 1 || !contentEl.contains(el)) continue;
      const oy = window.getComputedStyle(el).overflowY;
      if ((oy === "auto" || oy === "scroll" || oy === "overlay") && el.scrollHeight > el.clientHeight + 1) {
        return el;
      }
    }
    return null;
  }

  _onOverlayWheel(ev) {
    const scroller = this._findModalScrollContainer(ev, this._scrollGuardOverlay);
    if (!scroller) {
      if (ev.cancelable) ev.preventDefault();
      return;
    }
    const atTop = scroller.scrollTop <= 0;
    const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    if ((ev.deltaY < 0 && atTop) || (ev.deltaY > 0 && atBottom)) {
      if (ev.cancelable) ev.preventDefault();
    }
  }

  _onOverlayTouchStart(ev) {
    if (ev.touches && ev.touches.length === 1) {
      this._guardTouchY = ev.touches[0].clientY;
      this._guardTouchX = ev.touches[0].clientX;
    }
  }

  _onOverlayTouchMove(ev) {
    if (!ev.touches || ev.touches.length !== 1) return;
    const path = typeof ev.composedPath === "function" ? ev.composedPath() : [];
    if (path.some((el) => el?.tagName === "INPUT" && el.type === "range")) return;
    const curY = ev.touches[0].clientY;
    const curX = ev.touches[0].clientX;
    const dy = curY - this._guardTouchY;
    const dx = curX - this._guardTouchX;
    this._guardTouchY = curY;
    this._guardTouchX = curX;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 4) return;
    const scroller = this._findModalScrollContainer(ev, this._scrollGuardOverlay);
    if (!scroller) {
      if (ev.cancelable) ev.preventDefault();
      return;
    }
    const atTop = scroller.scrollTop <= 0;
    const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    if ((dy > 0 && atTop) || (dy < 0 && atBottom)) {
      if (ev.cancelable) ev.preventDefault();
    }
  }

  _handlePopupTouchStart(e) {
    if (!e.touches || e.touches.length !== 1) return;
    const path = typeof e.composedPath === "function" ? e.composedPath() : [];
    if (path.some((el) => el?.tagName === "INPUT" || el?.tagName === "SELECT")) return;
    const popupContent = e.currentTarget;
    const scrollArea = popupContent.querySelector(".modal-scroll-area");
    if (scrollArea && e.target && scrollArea.contains(e.target) && scrollArea.scrollTop > 0) return;
    clearTimeout(this._swipeResetTimer);
    this._popupTouchStartY = e.touches[0].clientY;
    this._popupTouchStartX = e.touches[0].clientX;
    this._popupTouchCurrentY = this._popupTouchStartY;
    this._popupTouchTarget = popupContent;
    this._popupTouchDragging = false;
    this._popupTouchLockedHorizontal = false;
  }

  _handlePopupTouchMove(e) {
    if (this._popupTouchStartY === undefined || !this._popupTouchTarget || this._popupTouchLockedHorizontal) return;
    if (!e.touches || e.touches.length !== 1) return;
    const popupContent = this._popupTouchTarget;
    const curY = e.touches[0].clientY;
    const curX = e.touches[0].clientX;
    const dy = curY - this._popupTouchStartY;
    const dx = curX - (this._popupTouchStartX ?? curX);
    if (!this._popupTouchDragging) {
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
        this._popupTouchLockedHorizontal = true;
        return;
      }
      if (dy > 6) {
        this._popupTouchDragging = true;
        popupContent.style.animation = "none";
        popupContent.style.transition = "none";
      } else {
        return;
      }
    }
    if (dy > 0) {
      if (e.cancelable) e.preventDefault();
      this._popupTouchCurrentY = curY;
      popupContent.style.transform = `translateY(${dy}px)`;
      const overlay = this.shadowRoot?.querySelector(".popup-overlay");
      if (overlay) {
        overlay.style.animation = "none";
        overlay.style.opacity = String(Math.max(0.2, 1 - dy / 360));
      }
    }
  }

  _handlePopupTouchEnd() {
    if (this._popupTouchStartY === undefined || !this._popupTouchTarget) return;
    const popupContent = this._popupTouchTarget;
    const overlay = this.shadowRoot?.querySelector(".popup-overlay");
    const deltaY = this._popupTouchDragging && this._popupTouchCurrentY !== undefined
      ? this._popupTouchCurrentY - this._popupTouchStartY
      : 0;
    const wasDragging = this._popupTouchDragging;
    this._popupTouchStartY = undefined;
    this._popupTouchStartX = undefined;
    this._popupTouchCurrentY = undefined;
    this._popupTouchTarget = null;
    this._popupTouchDragging = false;
    this._popupTouchLockedHorizontal = false;

    if (deltaY > 80) {
      this._fireHaptic("light");
      popupContent.style.transition = "transform 180ms ease-in, opacity 180ms ease-in";
      popupContent.style.transform = "translateY(100%)";
      popupContent.style.opacity = "0";
      if (overlay) {
        overlay.style.transition = "opacity 180ms ease-in";
        overlay.style.opacity = "0";
      }
      clearTimeout(this._closeModalTimer);
      this._closeModalTimer = setTimeout(() => {
        this._modalOpen = false;
        this._modalClosing = false;
        this._detachOverlayScrollGuard();
        this._unlockBackgroundScroll();
        this.requestUpdate();
      }, 180);
    } else if (wasDragging) {
      popupContent.style.transition = "transform 250ms cubic-bezier(0.2, 0, 0, 1)";
      popupContent.style.transform = "translateY(0px)";
      if (overlay) {
        overlay.style.transition = "opacity 250ms cubic-bezier(0.2, 0, 0, 1)";
        overlay.style.opacity = "1";
      }
      this._swipeResetTimer = setTimeout(() => {
        popupContent.style.transition = "";
        popupContent.style.transform = "";
        popupContent.style.animation = "";
        if (overlay) {
          overlay.style.transition = "";
          overlay.style.opacity = "";
          overlay.style.animation = "";
        }
      }, 250);
    }
  }

  _isIndicatorLight(entityId, stateObj, reg, dev) {
    if (reg?.entity_category === "config" || reg?.entity_category === "diagnostic") {
      return true;
    }
    const label = `${entityId} ${stateObj?.attributes?.friendly_name || ""}`;
    if (/\b(status[\s_-]*(light|led)|indicator|rgb[\s_-]*light|led[\s_-]*(ring|bar|indicator)|radar[\s_-]*sensor|presence[\s_-]*sensor|motion[\s_-]*sensor|eero|router|access[\s_-]*point|gateway|hub[\s_-]*light|backlight|keypad|button[\s_-]*led|screen[\s_-]*backlight)\b/i.test(label)) {
      return true;
    }
    const devText = `${dev?.manufacturer || ""} ${dev?.model || ""} ${dev?.name_by_user || dev?.name || ""}`;
    if (/\b(eero|ubiquiti|unifi|netgear|asus|tp-link\s*deco|apollo|screek|everything\s*presence|fp2|mmwave|radar)\b/i.test(devText)) {
      return true;
    }
    return false;
  }

  _isValidState(stateObj) {
    return Boolean(
      stateObj &&
      stateObj.state !== undefined &&
      stateObj.state !== "unavailable" &&
      stateObj.state !== "unknown"
    );
  }

  _stripRoomName(name, roomNames) {
    if (!name || typeof name !== "string") return name;
    const candidates = Array.from(
      new Set(
        (Array.isArray(roomNames) ? roomNames : this._currentRoomNames || [])
          .map((n) => (typeof n === "string" ? n.trim() : ""))
          .filter(Boolean)
      )
    ).sort((a, b) => b.length - a.length);

    if (!candidates.length) return name;

    let result = name.trim();
    for (const rn of candidates) {
      const parts = rn
        .split(/[\s_-]+/)
        .filter(Boolean)
        .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      if (!parts.length) continue;
      const pat = parts.join("[\\s_-]+");

      // Remove parenthetical or bracketed room name anywhere
      const parenRe = new RegExp(`\\s*[\\(\\[]\\s*${pat}\\s*[\\)\\]]\\s*`, "gi");
      const withoutParen = result.replace(parenRe, " ").replace(/\s{2,}/g, " ").trim();
      if (withoutParen) result = withoutParen;

      // Remove leading room name prefix (with optional 's and separator/space)
      const prefixRe = new RegExp(`^${pat}(?:['’]s)?(?:\\s*[-–—:·•/|]\\s*|\\s+)`, "i");
      const withoutPrefix = result.replace(prefixRe, "").trim();
      if (withoutPrefix) result = withoutPrefix;

      // Remove trailing room name suffix (with separator/space)
      const suffixRe = new RegExp(`(?:\\s*[-–—:·•/|]\\s*|\\s+)${pat}$`, "i");
      const withoutSuffix = result.replace(suffixRe, "").trim();
      if (withoutSuffix) result = withoutSuffix;
    }

    result = result
      .replace(/\s{2,}/g, " ")
      .replace(/^[-–—:·•/|]+\s*|\s*[-–—:·•/|]+$/g, "")
      .trim();

    return result || name;
  }

  _friendlyName(entityId, stateObj, { stripRoom = true } = {}) {
    const raw = stateObj?.attributes?.friendly_name
      ? stateObj.attributes.friendly_name
      : (entityId || "").split(".").pop().replace(/_/g, " ");
    return stripRoom ? this._stripRoomName(raw, this._currentRoomNames) : raw;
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
    const rawMediaName = this._friendlyName(mediaEntityId, mediaState, { stripRoom: false });
    const strippedMediaName = this._friendlyName(mediaEntityId, mediaState);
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
      let label = this._friendlyName(eid, st, { stripRoom: false });
      for (const prefix of [rawMediaName, strippedMediaName]) {
        if (prefix && label.toLowerCase().startsWith(prefix.toLowerCase())) {
          const stripped = label.slice(prefix.length).replace(/^[\s\-:_]+/, "").trim();
          if (stripped) {
            label = stripped;
            break;
          }
        }
      }
      return this._stripRoomName(label, this._currentRoomNames);
    };

    candidateIds.forEach((eid) => {
      const st = states[eid];
      if (!st || !this._isValidState(st)) return;
      const domain = eid.split(".")[0];
      const suffix = eid.split(".").slice(1).join(".");
      // Exclude unrelated device entities unless on same device & not battery/firmware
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
    // Check sibling entity on same device or `_ma` suffix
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
    this._currentRoomNames = Array.from(
      new Set([roomName, areaObj?.name].filter((n) => typeof n === "string" && n.trim()))
    );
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

    if (c.light_group && Array.isArray(states[c.light_group]?.attributes?.entity_id)) {
      states[c.light_group].attributes.entity_id.forEach((mid) => {
        if (mid && states[mid] && !seen.has(mid)) {
          seen.add(mid);
          areaEntityIds.push(mid);
        }
      });
    }

    const activeIds = areaEntityIds.filter((eid) => !excluded.has(eid));
    const deviceCount = areaId
      ? Object.values(devicesReg).filter((d) => d && !d.disabled_by && d.area_id === areaId).length
      : 0;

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
        const reg = entitiesReg[entityId];
        const dev = reg?.device_id ? devicesReg[reg.device_id] : null;
        if (c.filter_indicator_lights !== false && !pinnedSet.has(entityId) && this._isIndicatorLight(entityId, st, reg, dev)) {
          return;
        }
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
    if (c.presence_entity && states[c.presence_entity] && !presenceSensors.some((s) => s.entity_id === c.presence_entity)) {
      presenceSensors.unshift(states[c.presence_entity]);
    }
    const classRank = { occupancy: 3, presence: 2, motion: 1 };
    const presenceSensorModels = presenceSensors
      .map((st) => {
        const dc = st.attributes?.device_class || "";
        return {
          id: st.entity_id,
          name: this._friendlyName(st.entity_id, st),
          occupied: isPresenceStateActive(st.state),
          deviceClass: dc || "occupancy",
          icon: st.attributes?.icon || this._presenceIconForClass(dc),
          lastChanged: st.last_changed || st.last_updated || null,
          isPrimary: Boolean(c.presence_entity && st.entity_id === c.presence_entity),
          stateObj: st,
        };
      })
      .sort((a, b) => {
        if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
        if (a.occupied !== b.occupied) return a.occupied ? -1 : 1;
        const rc = (classRank[b.deviceClass] || 0) - (classRank[a.deviceClass] || 0);
        if (rc !== 0) return rc;
        return a.name.localeCompare(b.name);
      });

    let presence = null;
    if (c.presence_entity && states[c.presence_entity]) {
      const ps = states[c.presence_entity];
      presence = {
        id: ps.entity_id,
        occupied: isPresenceStateActive(ps.state),
        name: this._friendlyName(ps.entity_id, ps),
        lastChanged: ps.last_changed || ps.last_updated || null,
        isExplicitOverride: true,
      };
    } else if (presenceSensorModels.length > 0) {
      const activeSensor = presenceSensorModels.find((s) => s.occupied) || presenceSensorModels[0];
      presence = {
        id: activeSensor.id,
        occupied: presenceSensorModels.some((s) => s.occupied),
        name: activeSensor.name,
        lastChanged: activeSensor.lastChanged,
        isExplicitOverride: false,
      };
    }

    // Media Players (prioritize playing > paused > buffering > on > idle)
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
      presenceSensors: presenceSensorModels,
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
      deviceCount,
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

  // --- Slider Drag Helpers (Matches passable-lighting-card) ---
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

  _renderSquare(room) {
    const anyLights = room.onLights.length > 0;
    const isOccupied = Boolean(room.presence?.occupied);
    const cardAlertClass = room.alertLevel === "danger" ? "state-alert" : (room.alertLevel === "warn" ? "state-warn" : "");
    const iconTone = room.alertLevel === "danger" ? "alert" : (anyLights ? "lit" : "");
    const popupOnly = this.config?.square_rail_action === "popup";
    const mediaStyle = this.config?.square_media_style || "split";
    const media = room.primaryMedia;
    const mediaActive = Boolean(media && (media.playing || media.paused));
    const primaryFan = room.fans[0] || null;
    const unlockedLock = room.locks.find((lk) => lk.unlocked) || null;
    const firstLock = unlockedLock || room.locks[0] || null;

    // Zone 2 Hero Primary Readout
    let heroVal = room.lights.length > 0 ? "All Off" : "Ready";
    let heroTone = "";
    if (room.temperature) {
      heroVal = `${room.temperature.value.toFixed(1)}°`;
    } else if (anyLights) {
      heroVal = `${room.avgBrightness}%`;
      heroTone = "lit";
    } else if (room.presence) {
      heroVal = isOccupied ? "Occupied" : "Clear";
      if (isOccupied) heroTone = "occ";
    }

    // Zone 2 Sub-meta Line
    const envMeta = [];
    if (room.lux) envMeta.push(`${room.lux.value} ${room.lux.unit}`);
    if (room.humidity) envMeta.push(`${room.humidity.value}%`);

    let alertNote = "";
    let alertNoteTone = "";
    if (room.hasSafetyAlert) {
      alertNote = "Alert";
      alertNoteTone = "danger";
    } else if (room.openContacts.length > 0) {
      alertNote = `${room.openContacts.length} Open`;
      alertNoteTone = "warn";
    } else if (unlockedLock) {
      alertNote = "Unlocked";
      alertNoteTone = "warn";
    }

    const handleMediaClick = (e) => {
      if (popupOnly) {
        this._openModal("controls", e);
      } else {
        this._mediaAction(media, "media_play_pause", {}, e);
      }
    };

    // Zone 3 Bottom Connected Action Dock (max 2 cells)
    const dockBtns = [];
    if (room.lights.length > 0) {
      dockBtns.push({
        key: "lights",
        tone: anyLights ? "lit" : "",
        icon: anyLights ? "mdi:lightbulb-on" : "mdi:lightbulb-outline",
        label: anyLights ? `${room.onLights.length}/${room.lights.length}` : "Off",
        pct: anyLights ? room.avgBrightness : 0,
        title: popupOnly ? "Room Lights (Open Details)" : (anyLights ? "Turn Off Room Lights" : "Turn On Room Lights"),
        onClick: (e) => (popupOnly ? this._openModal("controls", e) : this._toggleAllLights(room, e)),
      });
    }

    if (room.hasSafetyAlert || room.openContacts.length > 0) {
      dockBtns.push({
        key: "alert",
        tone: room.hasSafetyAlert ? "danger" : "warn",
        icon: room.hasSafetyAlert ? "mdi:shield-alert" : "mdi:window-open-variant",
        label: room.hasSafetyAlert ? "Alert" : `${room.openContacts.length} Open`,
        title: "Open Room Details",
        onClick: (e) => this._openModal("controls", e),
      });
    } else if (unlockedLock) {
      dockBtns.push({
        key: "lock",
        tone: "warn",
        icon: "mdi:lock-open-variant",
        label: "Open",
        title: popupOnly ? `${unlockedLock.name}: Unlocked` : `Lock ${unlockedLock.name}`,
        onClick: (e) => (popupOnly ? this._openModal("controls", e) : this._toggleLock(unlockedLock, e)),
      });
    } else if (mediaActive) {
      const mTone = media.playing ? "playing" : "";
      if (mediaStyle === "dock") {
        dockBtns.push({
          key: "media",
          tone: mTone,
          flexGrow: 1.35,
          thumbUrl: media.artworkUrl,
          icon: media.playing ? "mdi:pause" : "mdi:play",
          label: media.playing ? "Pause" : "Play",
          title: popupOnly ? `${media.name} (${media.state})` : `${media.playing ? "Pause" : "Play"} ${media.name}`,
          onClick: handleMediaClick,
        });
      } else if (mediaStyle === "wash") {
        dockBtns.push({
          key: "media",
          tone: mTone,
          thumbUrl: media.artworkUrl,
          icon: media.playing ? "mdi:pause" : "mdi:play",
          label: "",
          title: popupOnly ? `${media.name} (${media.state})` : `${media.playing ? "Pause" : "Play"} ${media.name}`,
          onClick: handleMediaClick,
        });
      } else {
        // "split" style: artwork is in Zone 2; dock shows compact media title/app pill
        dockBtns.push({
          key: "media",
          tone: mTone,
          icon: media.playing ? "mdi:music-note" : "mdi:pause",
          label: media.rawTitle || media.appOrChannel || media.name,
          title: popupOnly ? `${media.name} (${media.state})` : `${media.playing ? "Pause" : "Play"} ${media.name}`,
          onClick: handleMediaClick,
        });
      }
    } else if (primaryFan) {
      dockBtns.push({
        key: "fan",
        tone: primaryFan.on ? "playing" : "",
        icon: "mdi:fan",
        label: primaryFan.on ? `${primaryFan.percentage}%` : "Off",
        title: popupOnly ? primaryFan.name : `Cycle ${primaryFan.name}`,
        onClick: (e) => (popupOnly ? this._openModal("controls", e) : this._cycleFan(primaryFan, e)),
      });
    } else if (firstLock) {
      dockBtns.push({
        key: "lock",
        tone: "good",
        icon: "mdi:lock",
        label: "Locked",
        title: popupOnly ? `${firstLock.name}: Locked` : `Unlock ${firstLock.name}`,
        onClick: (e) => (popupOnly ? this._openModal("controls", e) : this._toggleLock(firstLock, e)),
      });
    } else if (media) {
      dockBtns.push({
        key: "media",
        tone: "",
        icon: media.isTv ? "mdi:television" : "mdi:play",
        label: media.appOrChannel || media.name,
        title: popupOnly ? `${media.name} (${media.state})` : `Play ${media.name}`,
        onClick: handleMediaClick,
      });
    }

    return html`
      <ha-card
        class="square-card ${cardAlertClass} ${isOccupied ? "state-occupied" : ""} ${anyLights ? "state-lit" : ""}"
        @click=${(e) => this._openModal("controls", e)}
      >
        <ha-ripple></ha-ripple>
        ${mediaStyle === "wash" && mediaActive && media.artworkUrl
          ? html`<div class="bento-art-wash ${media.playing ? "playing" : "paused"}" style="background-image:url('${media.artworkUrl}');"></div>`
          : nothingTemplate}

        <div class="bento-inner">
          <!-- Zone 1: Room Identity -->
          <div class="bento-header">
            <div class="bento-room-icon ${iconTone}">
              <ha-icon icon="${room.roomIcon}"></ha-icon>
              ${room.presence
                ? html`<span class="bento-occ-dot ${isOccupied ? "on" : ""}" title="${isOccupied ? "Occupied" : "Clear"}"></span>`
                : nothingTemplate}
            </div>
            <div class="bento-title-col">
              <div class="bento-room-name">${room.roomName}</div>
              ${this.config?.show_entity_count
                ? html`<div class="bento-counts">${room.deviceCount} devices · ${room.allDiscoveredIds.length} entities</div>`
                : nothingTemplate}
            </div>
          </div>

          <!-- Zone 2: Center Hero Readout (+ Optional Split Cover Art) -->
          <div class="bento-hero">
            <div class="bento-hero-left">
              <div class="bento-hero-val ${heroTone}">${heroVal}</div>
              <div class="bento-hero-sub">
                ${mediaStyle === "wash" && mediaActive
                  ? html`<span class="bento-sub-truncate">♪ ${media.title}</span>`
                  : html`
                      ${envMeta.length > 0 ? html`<span>${envMeta.join(" · ")}</span>` : nothingTemplate}
                      ${alertNote
                        ? html`<span class="bento-alert-txt ${alertNoteTone}">${envMeta.length > 0 ? " · " : ""}${alertNote}</span>`
                        : nothingTemplate}
                    `}
              </div>
            </div>

            ${mediaStyle === "split" && mediaActive
              ? html`
                  <button
                    type="button"
                    class="bento-art-hero"
                    title="${popupOnly ? `${media.name} (Open Details)` : `${media.playing ? "Pause" : "Play"} ${media.title}`}"
                    aria-label="${media.playing ? "Pause" : "Play"} ${media.title}"
                    @click=${handleMediaClick}
                  >
                    <ha-ripple></ha-ripple>
                    ${media.artworkUrl
                      ? html`<img class="bento-art-img" src="${media.artworkUrl}" alt="" />`
                      : html`<div class="bento-art-fallback ${media.isTv ? "tv" : ""}">${media.badgeText}</div>`}
                    <div class="bento-art-overlay">
                      <ha-icon icon="${media.playing ? "mdi:pause" : "mdi:play"}"></ha-icon>
                    </div>
                  </button>
                `
              : nothingTemplate}
          </div>

          <!-- Zone 3: Bottom M3E Connected Action Dock -->
          ${dockBtns.length > 0
            ? html`
                <div class="bento-dock">
                  ${dockBtns.map((btn, idx) => {
                    const posClass = dockBtns.length === 1 ? "solo" : (idx === 0 ? "left" : "right");
                    return html`
                      <button
                        type="button"
                        class="bento-dock-btn ${posClass} ${btn.tone}"
                        style="${btn.flexGrow ? `flex:${btn.flexGrow} 1 0;` : ""}"
                        title="${btn.title}"
                        aria-label="${btn.title}"
                        @click=${btn.onClick}
                      >
                        <ha-ripple></ha-ripple>
                        ${btn.thumbUrl ? html`<img class="bento-dock-thumb" src="${btn.thumbUrl}" alt="" />` : nothingTemplate}
                        <ha-icon icon="${btn.icon}"></ha-icon>
                        ${btn.label ? html`<span class="bento-dock-label">${btn.label}</span>` : nothingTemplate}
                        ${btn.pct > 0 ? html`<span class="bento-dock-bar" style="width:${btn.pct}%;"></span>` : nothingTemplate}
                      </button>
                    `;
                  })}
                </div>
              `
            : nothingTemplate}
        </div>
      </ha-card>
    `;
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

    const renderSwitcher = () =>
      room.allMedia.length === 2
        ? html`
            <div class="m3-seg-tabs media-switcher-tabs" role="tablist" aria-label="Room Media Players">
              ${room.allMedia.map(
                (mp) => html`
                  <button
                    type="button"
                    class="m3-seg-tab ${mp.id === media.id ? "active-tab" : ""}"
                    title="${mp.name}"
                    @click=${() => {
                      this._selectedMediaId = mp.id;
                      this._speakerSettingsOpen = false;
                    }}
                  >
                    <ha-ripple></ha-ripple>
                    <span class="media-tab-label">${mp.name}</span>
                  </button>
                `
              )}
            </div>
          `
        : room.allMedia.length >= 3
          ? html`
              <div class="m3-select-wrap">
                <ha-icon icon="mdi:speaker-multiple" class="m3-select-icon"></ha-icon>
                <select
                  class="media-source-select with-leading-icon"
                  aria-label="Select Room Media Player"
                  .value=${media.id}
                  @change=${(e) => {
                    this._selectedMediaId = e.target.value;
                    this._speakerSettingsOpen = false;
                  }}
                >
                  ${room.allMedia.map(
                    (mp) => html`<option value="${mp.id}" ?selected=${mp.id === media.id}>${mp.name} (${mp.state})</option>`
                  )}
                </select>
                <ha-icon icon="mdi:chevron-down" class="m3-select-chevron"></ha-icon>
              </div>
            `
          : nothingTemplate;

    if (this._canEmbedMedia()) {
      const hasSwitcher = room.allMedia.length > 1;
      return html`
        <div class="m3-tile embedded-media-tile ${hasSwitcher ? "" : "bare"}">
          ${renderSwitcher()}
          <div class="embedded-card-host embedded-media-host"></div>
        </div>
      `;
    }

    const volPct = media.volume != null ? Math.round(this._getSliderValue(`vol:${media.id}`, media.volume)) : null;
    const progressPct = media.duration > 0 ? Math.max(0, Math.min(100, (media.position / media.duration) * 100)) : 0;

    const palette = this._artworkPalette && this._artworkPalette.url === media.artworkUrl ? this._artworkPalette : null;
    const tileStyle = palette
      ? `--mp-bg: ${palette.bg}; --mp-accent: ${palette.accent}; --mp-track-bg: ${palette.trackBg}; --mp-on-bg: ${palette.onBg}; background: var(--mp-bg); color: var(--mp-on-bg);`
      : "";

    const repeatIcon = media.repeat === "one" ? "mdi:repeat-once" : (media.repeat === "all" ? "mdi:repeat" : "mdi:repeat-off");

    return html`
      <div class="m3-tile media-tile ${palette ? "has-art-theme" : ""}" style="${tileStyle}">
        ${renderSwitcher()}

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
                            <svg class="active-wave-svg" aria-hidden="true">
                              <defs>
                                <pattern id="mp-wave-${media.id.replace(/[^a-zA-Z0-9]/g, "")}" width="28" height="12" patternUnits="userSpaceOnUse">
                                  <path d="M -14 6 Q -7 11, 0 6 T 14 6 T 28 6 T 42 6" fill="none" stroke="var(--mp-accent, var(--m3-primary))" stroke-width="2.5" stroke-linecap="round"></path>
                                </pattern>
                              </defs>
                              <rect class="active-wave-rect" x="0" y="0" width="100%" height="12" fill="url(#mp-wave-${media.id.replace(/[^a-zA-Z0-9]/g, "")})"></rect>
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

        <!-- Bottom Utility Bar (Speaker Settings, Source, Queue) -->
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
                <div class="m3-select-wrap" style="width: auto; min-width: 110px;">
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
                  <ha-icon icon="mdi:chevron-down" class="m3-select-chevron"></ha-icon>
                </div>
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

        <!-- Inline Speaker Settings Tray (from passable-media-player-card) -->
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
                      <div class="slider-track small-flex">
                        <div class="slider-fill primary" style="width:${pct}%;"></div>
                        <input
                          type="range"
                          min="${num.min}"
                          max="${num.max}"
                          step="${num.step}"
                          .value=${String(curVal)}
                          class="dimmer-range primary"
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

  _renderPresenceRow({ rowId, name, icon, occupied, durationMs, blocks, entityId, isSensor = false, isLoading = false, activeBlock }) {
    const durText = formatPresenceDuration(durationMs);
    return html`
      <div class="presence-row ${occupied ? "occupied" : "clear"} ${isSensor ? "sensor-row" : ""}">
        <div class="presence-row-icon-wrap">
          <button
            type="button"
            class="presence-row-icon ${occupied ? "occupied" : ""}"
            title="Inspect ${name}"
            aria-label="Inspect ${name}"
            @click=${(e) => this._openMoreInfo(entityId, e)}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="${icon}"></ha-icon>
          </button>
          ${occupied ? html`<span class="presence-row-dot" aria-hidden="true"></span>` : nothingTemplate}
        </div>

        <div class="presence-row-body">
          <div class="presence-row-meta">
            <button
              type="button"
              class="presence-row-name"
              title="${name}"
              @click=${(e) => this._openMoreInfo(entityId, e)}
            >${name}</button>
            <span class="presence-row-status ${occupied ? "occupied" : "clear"}">
              ${occupied
                ? `occupied${durText ? ` · for ${durText}` : ""}`
                : `clear${durText ? ` for ${durText}` : ""}`}
            </span>
          </div>

          <div
            class="presence-blocks"
            role="group"
            aria-label="${name} ${this._presenceRangeHours} hour presence timeline"
            @mouseleave=${() => this._clearHoverPresenceBlock()}
          >
            ${blocks.map((blk) => {
              const isSelected = Boolean(
                activeBlock && activeBlock.rowId === rowId && activeBlock.index === blk.index
              );
              const rangeLabel = `${formatClockTime(blk.startMs)} – ${formatClockTime(blk.endMs)}`;
              const statusDesc = blk.active
                ? `Occupied ${Math.round(blk.ratio * 100)}% (${formatBlockDuration(blk.occupiedMs)})`
                : "Clear";
              return html`
                <button
                  type="button"
                  class="presence-block ${blk.active ? "active" : "clear"} ${blk.isLiveSolid ? "live-solid" : ""} ${isSelected ? "selected" : ""} ${isLoading ? "loading" : ""}"
                  style="--blk-alpha:${blk.alpha};"
                  title="${name} · ${rangeLabel} · ${statusDesc}"
                  aria-label="${name}, ${rangeLabel}, ${statusDesc}"
                  aria-pressed="${isSelected ? "true" : "false"}"
                  @mouseenter=${() => this._selectPresenceBlock(rowId, name, blk, false)}
                  @focus=${() => this._selectPresenceBlock(rowId, name, blk, false)}
                  @blur=${() => this._clearHoverPresenceBlock()}
                  @click=${(e) => this._selectPresenceBlock(rowId, name, blk, true, e)}
                ></button>
              `;
            })}
          </div>
        </div>
      </div>
    `;
  }

  _renderPresenceSummary(room) {
    if (this.config?.show_presence_timeline === false) return nothingTemplate;
    if (!room.presence || !room.presenceSensors || room.presenceSensors.length === 0) return nothingTemplate;

    const hours = this._presenceRangeHours || 3;
    const endMs = Date.now();
    const startMs = endMs - hours * 3600 * 1000;
    const sensors = room.presenceSensors;
    const hasMultiple = sensors.length > 1;
    const activeSensorCount = sensors.filter((s) => s.occupied).length;
    const isLoading = Boolean(this._presenceHistoryLoading && (!this._presenceHistory || this._presenceHistory.hours !== hours));

    // Build per-sensor intervals
    const sensorIntervalsMap = new Map();
    sensors.forEach((s) => {
      sensorIntervalsMap.set(s.id, this._buildEntityOccupiedIntervals(s.id, startMs, endMs));
    });

    // Overall room intervals: explicit presence_entity override if configured, otherwise union of all room sensors
    const overallIntervals = room.presence.isExplicitOverride
      ? this._buildEntityOccupiedIntervals(room.presence.id, startMs, endMs)
      : this._mergeIntervals(Array.from(sensorIntervalsMap.values()).flat());

    const overallBucket = this._bucketizeIntervals(overallIntervals, startMs, endMs, room.presence.occupied);
    const overallDurationMs = this._computePresenceStateDuration(
      room.presence.occupied,
      overallIntervals,
      room.presence.isExplicitOverride
        ? sensors.filter((s) => s.id === room.presence.id)
        : sensors,
      startMs,
      endMs
    );

    const activeBlock = this._presenceHoverBlock || this._presencePinnedBlock;
    const axisLabels = getPresenceAxisLabels(hours);

    const subtitleText = hasMultiple
      ? (activeSensorCount > 0
          ? `${activeSensorCount} of ${sensors.length} sensors active${overallBucket.activePct > 0 ? ` · ${overallBucket.activePct}% in ${hours}h` : ""}`
          : `All ${sensors.length} sensors clear${overallBucket.activePct > 0 ? ` · ${overallBucket.activePct}% in ${hours}h` : ""}`)
      : (overallBucket.activePct > 0
          ? `${overallBucket.activePct}% active over last ${hours} h`
          : `No activity in last ${hours} h`);

    return html`
      <div class="m3-tile presence-tile ${room.presence.occupied ? "presence-occupied" : ""}">
        <div class="presence-header">
          <div class="presence-header-left">
            <div class="presence-header-icon ${room.presence.occupied ? "occupied" : ""}">
              <ha-icon icon="mdi:motion-sensor"></ha-icon>
            </div>
            <div class="presence-header-text">
              <div class="presence-title">Presence</div>
              <div class="presence-subtitle">${subtitleText}</div>
            </div>
          </div>

          <div class="presence-header-right">
            ${hasMultiple
              ? html`
                  <button
                    type="button"
                    class="presence-count-pill clickable ${room.presence.occupied ? "occupied" : ""} ${this._presenceSensorsExpanded ? "expanded" : ""}"
                    aria-expanded="${this._presenceSensorsExpanded ? "true" : "false"}"
                    title="${this._presenceSensorsExpanded ? "Hide individual sensors" : "Show individual room sensors"}"
                    @click=${(e) => this._togglePresenceSensors(e)}
                  >
                    <ha-ripple></ha-ripple>
                    <span class="presence-pill-dot ${room.presence.occupied ? "occupied" : ""}"></span>
                    <span>${activeSensorCount}/${sensors.length} Sensors</span>
                    <ha-icon icon="${this._presenceSensorsExpanded ? "mdi:chevron-up" : "mdi:chevron-down"}"></ha-icon>
                  </button>
                `
              : html`
                  <span class="presence-count-pill ${room.presence.occupied ? "occupied" : ""}">
                    <span class="presence-pill-dot ${room.presence.occupied ? "occupied" : ""}"></span>
                    <span>${room.presence.occupied ? "Occupied" : "Clear"}</span>
                  </span>
                `}
          </div>
        </div>

        <div class="presence-toolbar">
          <div class="m3-seg-tabs presence-range-tabs" role="group" aria-label="Presence Timeline Range">
            ${PRESENCE_RANGE_OPTIONS.map(
              (h) => html`
                <button
                  type="button"
                  class="m3-seg-tab presence-range-btn ${hours === h ? "active-tab" : ""}"
                  @click=${(e) => this._setPresenceRange(h, e)}
                >
                  <ha-ripple></ha-ripple>
                  <span>${h}h</span>
                </button>
              `
            )}
          </div>

          ${this._presenceHistoryError
            ? html`
                <button
                  type="button"
                  class="m3-pill compact-pill warn"
                  title="Retry loading presence history"
                  @click=${(e) => { e.stopPropagation(); this._ensurePresenceHistory(true); }}
                >
                  <ha-ripple></ha-ripple>
                  <ha-icon icon="mdi:refresh"></ha-icon>
                  <span>Retry</span>
                </button>
              `
            : nothingTemplate}
        </div>

        <div class="presence-rows">
          ${this._renderPresenceRow({
            rowId: "__overall__",
            name: hasMultiple && this._presenceSensorsExpanded ? `${room.roomName} · Overall` : room.roomName,
            icon: room.roomIcon,
            occupied: room.presence.occupied,
            durationMs: overallDurationMs,
            blocks: overallBucket.blocks,
            entityId: room.presence.id,
            isSensor: false,
            isLoading,
            activeBlock,
          })}

          ${hasMultiple && this._presenceSensorsExpanded
            ? html`
                <div class="presence-sensors-divider">
                  <span>Individual Sensors (${sensors.length})</span>
                </div>
                ${sensors.map((sensor) => {
                  const sIntervals = sensorIntervalsMap.get(sensor.id) || [];
                  const sBucket = this._bucketizeIntervals(sIntervals, startMs, endMs, sensor.occupied);
                  const sDurationMs = this._computePresenceStateDuration(
                    sensor.occupied,
                    sIntervals,
                    [sensor],
                    startMs,
                    endMs
                  );
                  return this._renderPresenceRow({
                    rowId: sensor.id,
                    name: sensor.name,
                    icon: sensor.icon,
                    occupied: sensor.occupied,
                    durationMs: sDurationMs,
                    blocks: sBucket.blocks,
                    entityId: sensor.id,
                    isSensor: true,
                    isLoading,
                    activeBlock,
                  });
                })}
              `
            : nothingTemplate}
        </div>

        <div class="presence-inspector ${activeBlock ? "active" : "idle"}" role="status" aria-live="polite">
          ${activeBlock
            ? html`
                <span class="presence-pill-dot ${activeBlock.active ? "occupied" : ""}"></span>
                <span class="presence-inspector-text">
                  ${hasMultiple && this._presenceSensorsExpanded
                    ? html`<strong class="presence-inspector-label">${activeBlock.rowLabel}</strong><span class="meta-sep">·</span>`
                    : nothingTemplate}
                  <span class="presence-inspector-time">${formatClockTime(activeBlock.startMs)} – ${formatClockTime(activeBlock.endMs)}</span>
                  <span class="meta-sep">·</span>
                  <span class="${activeBlock.active ? "presence-inspector-occ" : "presence-inspector-clear-txt"}">
                    ${activeBlock.active
                      ? `Occupied ${Math.round(activeBlock.ratio * 100)}% (${formatBlockDuration(activeBlock.occupiedMs)})`
                      : "Clear"}
                  </span>
                </span>
                ${this._presencePinnedBlock
                  ? html`
                      <button
                        type="button"
                        class="presence-inspector-clear"
                        aria-label="Clear selected time block"
                        @click=${(e) => { e.stopPropagation(); this._presencePinnedBlock = null; this._presenceHoverBlock = null; }}
                      >
                        <ha-icon icon="mdi:close"></ha-icon>
                      </button>
                    `
                  : nothingTemplate}
              `
            : html`
                <span class="presence-inspector-hint">Hover or tap a block to inspect</span>
                <span class="presence-inspector-step">${getPresenceBlockStepLabel(hours)}</span>
              `}
        </div>

        <div class="presence-axis" aria-hidden="true">
          ${axisLabels.map((lbl) => html`<span>${lbl}</span>`)}
        </div>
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
                              <div class="lights-quick-list">
                                ${pinnedLights.map(
                                  (l) => html`
                                    <button
                                      type="button"
                                      class="m3-pill compact-pill light-quick-row ${l.on ? "lights-on" : ""}"
                                      @click=${(e) => this._toggleSingleLight(l, e)}
                                    >
                                      <ha-ripple></ha-ripple>
                                      <span class="light-quick-name">${l.name}</span>
                                      <span class="light-quick-state">${l.on ? (l.supportsDimming ? `${l.brightness}%` : "On") : "Off"}</span>
                                    </button>
                                  `
                                )}
                              </div>
                            `
                          : nothingTemplate}
                      `
                    : this._canEmbedLights()
                      ? html`<div class="embedded-card-host embedded-lights-host"></div>`
                      : html`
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

        ${this._renderPresenceSummary(room)}

        ${((room.presence && this.config?.show_presence_timeline === false) || (room.primaryMedia && room.locks.length > 0) || room.contacts.length > 0 || room.safety.length > 0)
          ? html`
              <div class="m3-tile status-footer-tile">
                <span class="tile-kicker">Room Status</span>
                <div class="chip-wrap">
                  ${room.presence && this.config?.show_presence_timeline === false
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
                  ${this.config?.show_discovery_tab === true
                    ? html`
                        <button
                          type="button"
                          class="m3-circle-btn"
                          title="Auto-Discovered Entities"
                          @click=${(e) => this._openModal("discovery", e)}
                        >
                          <ha-ripple></ha-ripple>
                          <ha-icon icon="mdi:tune-variant"></ha-icon>
                        </button>
                      `
                    : nothingTemplate}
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
          if (ev.target === ev.currentTarget && Date.now() - (this._modalOpenedAt || 0) >= 250) {
            this._closeModal(ev);
          }
        }}
      >
        <div
          class="popup-content ${this._modalClosing ? "closing" : ""}"
          role="dialog"
          aria-modal="true"
          aria-label="${room.roomName} Room Overview"
          @click=${(ev) => ev.stopPropagation()}
          @touchstart=${this._handlePopupTouchStart}
          @touchmove=${this._handlePopupTouchMove}
          @touchend=${this._handlePopupTouchEnd}
          @touchcancel=${this._handlePopupTouchEnd}
        >
          <div class="drag-handle"></div>
          <div class="toast ${this._toastVisible ? "show" : ""}" role="status" aria-live="polite">
            <ha-icon icon="mdi:check-circle" style="--mdc-icon-size:16px;"></ha-icon>
            <span>${this._toastMessage}</span>
          </div>

          <!-- Passable M3 Expressive Popup Header (Close X on LEFT) -->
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

          ${this.config?.show_discovery_tab === true
            ? html`
                <!-- Passable M3 Expressive Connected Tabs -->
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
              `
            : nothingTemplate}

          <div class="modal-scroll-area thin-scroll">
            ${this.config?.show_discovery_tab !== true || this._modalTab === "controls"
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
    this._lastRenderedRoom = room;

    const showExpanded = this.config.layout === "expanded" || (this._modalOpen && this._modalTab === "controls");
    const useBuiltInMedia = !this._canEmbedMedia();
    if (useBuiltInMedia && showExpanded && room.primaryMedia?.playing && room.primaryMedia.duration > 0) {
      this._startTicker();
    } else {
      this._stopTicker();
    }

    if (useBuiltInMedia && showExpanded && room.primaryMedia?.artworkUrl) {
      this._extractArtworkColors(room.primaryMedia.artworkUrl);
    } else if ((!useBuiltInMedia || !room.primaryMedia?.artworkUrl) && this._lastArtUrl) {
      this._lastArtUrl = null;
      this._artworkPalette = null;
    }

    return html`
      ${this.config.layout === "expanded"
        ? this._renderExpandedCard(room)
        : this.config.layout === "square"
          ? this._renderSquare(room)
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
        container-type: inline-size;
      }
      @container (max-width: 240px) {
        .compact-wrap { padding: 12px; gap: 10px; }
        .compact-header .m3-circle-btn { display: none; }
        .room-icon-wrap { width: 38px; height: 38px; --mdc-icon-size: 20px; }
        .room-title { font-size: 14px; }
      }

      /* AUTO-SCALING M3E STRUCTURED BENTO SQUARE TILE */
      ha-card.square-card {
        container-type: inline-size;
        aspect-ratio: 1 / 1;
        cursor: pointer;
        position: relative;
        overflow: hidden;
      }
      ha-card.square-card:active {
        transform: scale(0.985);
      }
      ha-card.square-card.state-occupied:not(.state-alert):not(.state-warn) {
        border-color: color-mix(in srgb, var(--m3-primary) 60%, transparent);
        box-shadow: 0 0 0 1px color-mix(in srgb, var(--m3-primary) 24%, transparent), var(--md-sys-elevation-level1, 0 2px 10px color-mix(in srgb, var(--m3-primary) 14%, transparent));
      }
      .bento-art-wash {
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        background-size: cover;
        background-position: center;
        opacity: 0.24;
        -webkit-mask-image: radial-gradient(circle at 82% 52%, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.35) 55%, rgba(0, 0, 0, 0) 92%);
        mask-image: radial-gradient(circle at 82% 52%, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.35) 55%, rgba(0, 0, 0, 0) 92%);
        transition: opacity var(--m3-effects-default);
      }
      .bento-art-wash.paused { opacity: 0.12; }
      .bento-inner {
        position: relative;
        z-index: 1;
        width: 100%;
        height: 100%;
        aspect-ratio: 1 / 1;
        padding: clamp(10px, 7cqi, 16px);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: clamp(6px, 3.5cqi, 10px);
        box-sizing: border-box;
      }
      .bento-header {
        display: flex;
        align-items: center;
        gap: clamp(6px, 4cqi, 10px);
        min-width: 0;
      }
      .bento-room-icon {
        position: relative;
        width: clamp(28px, 19cqi, 38px);
        height: clamp(28px, 19cqi, 38px);
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        background: color-mix(in srgb, var(--m3-on-surface) 8%, transparent);
        color: var(--m3-on-surface-variant);
        --mdc-icon-size: clamp(16px, 10.5cqi, 21px);
        transition: border-radius var(--m3-spatial-fast), background var(--m3-effects-default), color var(--m3-effects-default);
      }
      .bento-room-icon.lit {
        border-radius: var(--m3-radius-full);
        background: color-mix(in srgb, var(--m3-light-amber) 20%, transparent);
        color: var(--m3-light-amber);
      }
      .bento-room-icon.alert {
        border-radius: var(--m3-radius-full);
        background: color-mix(in srgb, var(--m3-danger) 20%, transparent);
        color: var(--m3-danger);
      }
      .bento-occ-dot {
        position: absolute;
        right: -2px;
        bottom: -2px;
        width: clamp(8px, 5cqi, 11px);
        height: clamp(8px, 5cqi, 11px);
        border-radius: var(--m3-radius-full);
        border: 2px solid var(--m3-surface-low);
        background: var(--m3-on-surface-variant);
        opacity: 0.45;
        transition: background var(--m3-effects-fast), opacity var(--m3-effects-fast), box-shadow var(--m3-effects-fast);
      }
      .bento-occ-dot.on {
        background: var(--m3-good);
        opacity: 1;
        box-shadow: 0 0 6px color-mix(in srgb, var(--m3-good) 75%, transparent);
      }
      .bento-title-col { min-width: 0; flex: 1; }
      .bento-room-name {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: clamp(12.5px, 8cqi, 17px);
        font-weight: 700;
        line-height: 1.15;
        color: var(--m3-on-surface);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bento-counts {
        font-size: clamp(10px, 5cqi, 11.5px);
        font-weight: 600;
        color: var(--m3-on-surface-variant);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bento-hero {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: clamp(6px, 4cqi, 10px);
        min-width: 0;
        margin: auto 0;
      }
      .bento-hero-left {
        display: flex;
        flex-direction: column;
        gap: clamp(2px, 1.5cqi, 4px);
        min-width: 0;
        flex: 1;
      }
      .bento-hero-val {
        font-size: clamp(21px, 16.5cqi, 36px);
        font-weight: 800;
        line-height: 1.05;
        letter-spacing: -0.03em;
        font-variant-numeric: tabular-nums;
        color: var(--m3-on-surface);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bento-hero-val.lit { color: var(--m3-light-amber); }
      .bento-hero-val.occ { color: var(--m3-primary); }
      .bento-hero-sub {
        font-size: clamp(10px, 5.8cqi, 12.5px);
        font-weight: 600;
        color: var(--m3-on-surface-variant);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        min-height: 1.15em;
      }
      .bento-sub-truncate {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .bento-alert-txt { font-weight: 700; }
      .bento-alert-txt.warn { color: var(--m3-warn); }
      .bento-alert-txt.danger { color: var(--m3-danger); }

      .bento-art-hero {
        position: relative;
        width: clamp(40px, 27cqi, 58px);
        height: clamp(40px, 27cqi, 58px);
        border-radius: clamp(10px, 6.5cqi, 14px);
        overflow: hidden;
        border: 1px solid color-mix(in srgb, var(--m3-primary) 45%, transparent);
        padding: 0;
        flex-shrink: 0;
        cursor: pointer;
        background: var(--m3-surface-high);
        box-shadow: var(--md-sys-elevation-level1, 0 3px 10px rgba(0, 0, 0, 0.22));
        transition: transform var(--m3-spatial-fast), border-color var(--m3-effects-fast);
      }
      .bento-art-hero:active { transform: scale(0.93); }
      .bento-art-img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .bento-art-fallback {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        font-size: clamp(10px, 5.5cqi, 12px);
        font-weight: 800;
        background: linear-gradient(135deg, var(--m3-primary), #6366f1);
      }
      .bento-art-fallback.tv { background: linear-gradient(135deg, #e11d48, #334155); }
      .bento-art-overlay {
        position: absolute;
        inset: 0;
        background: rgba(0, 0, 0, 0.34);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        --mdc-icon-size: clamp(16px, 11cqi, 22px);
        transition: background var(--m3-effects-fast);
      }
      .bento-art-hero:hover .bento-art-overlay { background: rgba(0, 0, 0, 0.5); }

      .bento-dock {
        display: flex;
        gap: 2px;
        width: 100%;
        min-width: 0;
      }
      .bento-dock-btn {
        position: relative;
        overflow: hidden;
        flex: 1 1 0;
        min-width: 0;
        height: clamp(30px, 19cqi, 38px);
        padding: 0 clamp(6px, 3.8cqi, 10px);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 48%, transparent);
        background: var(--m3-surface-highest);
        color: var(--m3-on-surface-variant);
        font-family: inherit;
        font-size: clamp(10px, 5.8cqi, 12px);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: clamp(3px, 2cqi, 5px);
        cursor: pointer;
        --mdc-icon-size: clamp(13px, 8cqi, 16px);
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .bento-dock-btn:active { transform: scale(0.95); }
      .bento-dock-btn.left { border-radius: var(--m3-radius-full) 8px 8px var(--m3-radius-full); }
      .bento-dock-btn.right { border-radius: 8px var(--m3-radius-full) var(--m3-radius-full) 8px; }
      .bento-dock-btn.solo { border-radius: var(--m3-radius-full); }
      .bento-dock-btn.lit {
        border-radius: var(--m3-radius-full);
        background: color-mix(in srgb, var(--m3-light-amber) 22%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-light-amber) 52%, transparent);
        color: var(--m3-light-amber);
      }
      .bento-dock-btn.playing {
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 50%, transparent);
        color: var(--m3-on-primary-container);
      }
      .bento-dock-btn.good {
        border-radius: var(--m3-radius-full);
        background: color-mix(in srgb, var(--m3-good) 20%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-good) 48%, transparent);
        color: var(--m3-good);
      }
      .bento-dock-btn.warn {
        border-radius: var(--m3-radius-full);
        background: color-mix(in srgb, var(--m3-warn) 20%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-warn) 48%, transparent);
        color: var(--m3-warn);
      }
      .bento-dock-btn.danger {
        border-radius: var(--m3-radius-full);
        background: color-mix(in srgb, var(--m3-danger) 20%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-danger) 55%, transparent);
        color: var(--m3-danger);
      }
      .bento-dock-thumb {
        width: clamp(16px, 11cqi, 22px);
        height: clamp(16px, 11cqi, 22px);
        border-radius: var(--m3-radius-full);
        object-fit: cover;
        flex-shrink: 0;
      }
      .bento-dock-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
      }
      .bento-dock-bar {
        position: absolute;
        left: 0;
        bottom: 0;
        height: 2.5px;
        background: var(--m3-light-amber);
        opacity: 0.85;
        pointer-events: none;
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
      .m3-circle-btn.sm { width: 32px; height: 32px; --mdc-icon-size: 16px; }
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
      .m3-seg-tab:hover {
        color: var(--m3-on-surface);
        background: var(--m3-state-hover);
      }
      .m3-seg-tab:active {
        border-radius: 10px;
        transform: scale(0.96);
      }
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
      .expanded-body { display: flex; flex-direction: column; gap: 12px; min-width: 0; width: 100%; max-width: 100%; box-sizing: border-box; }

      .m3-tile {
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        border-radius: var(--m3-radius-inner);
        padding: 12px 14px;
        min-width: 0;
        max-width: 100%;
        box-sizing: border-box;
        transition: background var(--m3-effects-default), border-color var(--m3-effects-fast);
      }
      .m3-tile.lights-active {
        background: color-mix(in srgb, var(--m3-light-amber) 9%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-light-amber) 35%, transparent);
      }
      .m3-tile.media-active {
        background: color-mix(in srgb, var(--m3-primary) 9%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-primary) 35%, transparent);
      }

      .env-strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
      .env-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 12px; flex: 1; width: 100%; align-items: center; }
      .env-item { display: flex; align-items: center; justify-content: center; gap: 8px; }
      .env-icon { --mdc-icon-size: 20px; }
      .env-icon.info { color: var(--m3-info); }
      .env-icon.amber { color: var(--m3-light-amber); }
      .env-label { font-size: 12px; color: var(--m3-on-surface-variant); font-weight: 600; }
      .env-val { font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }

      .expanded-grid { display: grid; gap: 12px; align-items: start; min-width: 0; width: 100%; max-width: 100%; }
      .expanded-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .expanded-grid.cols-1 { grid-template-columns: minmax(0, 1fr); }
      @container (max-width: 680px) { .expanded-grid.cols-2 { grid-template-columns: minmax(0, 1fr); } }
      @media (max-width: 720px) { .expanded-grid.cols-2 { grid-template-columns: minmax(0, 1fr); } }

      .embedded-card-host {
        width: 100%;
        min-width: 0;
        display: block;
      }
      .embedded-media-tile {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 8px;
        overflow: hidden;
      }
      .embedded-media-tile.bare {
        padding: 0;
        background: transparent;
        border: none;
      }
      .embedded-media-host passable-media-player-card {
        display: block;
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
        --ha-card-box-shadow: none;
        --ha-card-border-width: 0;
      }
      .lights-tile, .media-tile, .locks-tile { display: flex; flex-direction: column; gap: 12px; height: 100%; box-sizing: border-box; }
      .tile-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
      .tile-title-row { display: flex; align-items: center; gap: 8px; }
      .tile-icon { --mdc-icon-size: 20px; color: var(--m3-on-surface-variant); }
      .tile-icon.amber { color: var(--m3-light-amber); }
      .tile-kicker { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--m3-on-surface-variant); }
      .tile-heading { font-size: 14px; font-weight: 700; color: var(--m3-on-surface); }
      .tile-heading.excluded { text-decoration: line-through; opacity: 0.6; }

      .light-controls-header { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 8px; }
      .lights-quick-list { display: flex; flex-direction: column; gap: 6px; width: 100%; }
      .light-quick-row {
        width: 100%;
        justify-content: space-between;
        text-align: left;
        padding: 7px 12px;
        min-height: 36px;
        box-sizing: border-box;
      }
      .light-quick-name {
        min-width: 0;
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .light-quick-state {
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
        opacity: 0.9;
      }

      /* M3 EXPRESSIVE SLIDER TRACK (Exact match to passable-lighting-card.js) */
      .slider-row { display: flex; align-items: center; gap: 10px; }
      .slider-label { font-size: 12px; font-weight: 600; color: var(--m3-on-surface-variant); width: 48px; flex-shrink: 0; }
      .slider-label.wide { width: 92px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .slider-val {
        font-size: 12.5px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--m3-on-surface-variant);
        width: 40px;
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
      .slider-fill.primary {
        background: var(--m3-primary);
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
        z-index: 2;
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
      .dimmer-range.primary::-webkit-slider-thumb {
        background: var(--m3-primary);
      }
      .dimmer-range:active::-webkit-slider-thumb {
        width: 2px;
        height: 30px;
      }
      .dimmer-range::-moz-range-thumb {
        width: 4px;
        height: 26px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-light-amber);
        border: none;
        box-shadow: 0 0 0 3px var(--m3-surface-low);
      }
      .dimmer-range.primary::-moz-range-thumb {
        background: var(--m3-primary);
      }
      .dimmer-range:active::-moz-range-thumb {
        width: 2px;
        height: 30px;
      }

      .slider-track.small-light {
        width: 88px;
        flex: none;
      }
      .slider-track.vol-track {
        background: var(--mp-track-bg, var(--md-sys-color-secondary-container, var(--m3-surface-highest)));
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
      .slider-fill.mp { background: var(--mp-accent, var(--m3-primary)); }
      .dimmer-range.mp::-webkit-slider-thumb {
        background: var(--mp-accent, var(--m3-primary));
        box-shadow: 0 0 0 3px var(--mp-bg, var(--m3-surface-low));
      }
      .dimmer-range.mp::-moz-range-thumb {
        background: var(--mp-accent, var(--m3-primary));
        box-shadow: 0 0 0 3px var(--mp-bg, var(--m3-surface-low));
      }

      /* PASSABLE-LIGHTING-CARD INDIVIDUAL LIGHT ROWS */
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
      .light-item-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

      /* PASSABLE-MULTI-MEDIA-PLAYER EXPANDED CONTROLS */
      .mp-top-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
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
      .mp-meta-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .mp-meta-center { flex: 1; min-width: 0; text-align: center; }
      .mp-title { font-size: 15px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .mp-subtitle { font-size: 12px; opacity: 0.78; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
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
      .progress-root { position: relative; height: 12px; width: 100%; display: flex; align-items: center; }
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
      .active-wave-svg {
        display: block;
        width: calc(100% + 28px);
        height: 12px;
        animation: wave-scroll 1s linear infinite;
        will-change: transform;
      }
      @keyframes wave-scroll {
        0% { transform: translateX(0); }
        100% { transform: translateX(-28px); }
      }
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
      .progress-times { display: flex; justify-content: space-between; font-size: 12px; opacity: 0.78; font-variant-numeric: tabular-nums; }
      .mp-transport-row { display: flex; align-items: center; justify-content: center; gap: 12px; }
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

      /* MEDIA TILE */
      .media-switcher-tabs {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        width: 100%;
        min-width: 0;
        max-width: 100%;
        box-sizing: border-box;
        gap: 2px;
      }
      .media-switcher-tabs .m3-seg-tab {
        min-width: 0;
        min-height: 34px;
        padding: 6px 10px;
      }
      .media-tab-label {
        display: block;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .media-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .media-info { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
      .media-text { min-width: 0; flex: 1; }
      .media-title { font-size: 14px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .media-sub { font-size: 12px; color: var(--m3-on-surface-variant); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .media-actions-row {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 10px;
        width: 100%;
      }
      .media-transport { display: flex; align-items: center; justify-content: center; gap: 12px; width: 100%; }
      .media-extras {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
        gap: 8px;
        width: 100%;
      }
      .media-extras .m3-pill {
        width: 100%;
        justify-content: center;
        min-height: 34px;
        box-sizing: border-box;
      }
      .m3-select-wrap {
        position: relative;
        width: 100%;
        display: flex;
        align-items: center;
      }
      .m3-select-icon {
        position: absolute;
        left: 11px;
        top: 50%;
        transform: translateY(-50%);
        --mdc-icon-size: 16px;
        color: var(--m3-on-surface-variant);
        pointer-events: none;
      }
      .m3-select-chevron {
        position: absolute;
        right: 10px;
        top: 50%;
        transform: translateY(-50%);
        --mdc-icon-size: 18px;
        color: var(--m3-on-surface-variant);
        pointer-events: none;
      }
      .media-source-select {
        width: 100%;
        min-height: 36px;
        padding: 6px 34px 6px 12px;
        -webkit-appearance: none;
        appearance: none;
        border-radius: var(--m3-radius-md);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
        box-sizing: border-box;
      }
      .media-source-select.with-leading-icon {
        padding-left: 34px;
      }
      .media-vol-row { margin-top: auto; }
      .flex-1 { flex: 1; }

      .speaker-settings-tray {
        border-top: 1px solid var(--m3-outline-variant);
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
        color: var(--m3-on-surface-variant);
      }
      .select-row { display: flex; align-items: center; gap: 10px; }

      .media-thumb {
        width: 48px;
        height: 48px;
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
        letter-spacing: 0.03em;
        background: linear-gradient(135deg, var(--m3-primary), #6366f1);
      }
      .media-thumb.badge.tv {
        background: linear-gradient(135deg, #e11d48, #334155);
      }

      .locks-list { display: flex; flex-direction: column; gap: 10px; }
      .lock-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .status-footer-tile { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
      .status-footer-tile .chip-wrap { justify-content: flex-end; }

      /* PRESENCE SUMMARY & BLOCK TIMELINE (m3-cards inspired, Passable M3 Expressive) */
      @keyframes presence-block-pulse {
        0%, 100% { opacity: 0.45; }
        50% { opacity: 0.85; }
      }
      .presence-tile {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .presence-tile.presence-occupied {
        background: color-mix(in srgb, var(--m3-good) 6%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-good) 28%, transparent);
      }
      .presence-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-width: 0;
      }
      .presence-header-left {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        flex: 1;
      }
      .presence-header-icon {
        width: 40px;
        height: 40px;
        border-radius: var(--m3-radius-md);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        background: var(--m3-surface-highest);
        color: var(--m3-on-surface-variant);
        --mdc-icon-size: 21px;
        transition: background var(--m3-effects-default), color var(--m3-effects-default);
      }
      .presence-header-icon.occupied {
        background: color-mix(in srgb, var(--m3-good) 18%, var(--m3-surface-high));
        color: var(--m3-good);
      }
      .presence-header-text { min-width: 0; flex: 1; }
      .presence-title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: 15px;
        font-weight: 700;
        line-height: 1.2;
        color: var(--m3-on-surface);
      }
      .presence-subtitle {
        font-size: 12px;
        color: var(--m3-on-surface-variant);
        margin-top: 2px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .presence-header-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .presence-count-pill {
        position: relative;
        overflow: hidden;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 30px;
        padding: 4px 11px;
        border-radius: var(--m3-radius-full);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        background: var(--m3-surface-highest);
        color: var(--m3-on-surface-variant);
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        --mdc-icon-size: 16px;
        user-select: none;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .presence-count-pill.clickable { cursor: pointer; }
      .presence-count-pill.clickable:hover {
        border-color: color-mix(in srgb, var(--m3-good) 50%, transparent);
        color: var(--m3-on-surface);
      }
      .presence-count-pill.clickable:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .presence-count-pill.occupied {
        background: color-mix(in srgb, var(--m3-good) 16%, var(--m3-surface-high));
        border-color: color-mix(in srgb, var(--m3-good) 36%, transparent);
        color: var(--m3-good);
      }
      .presence-count-pill.expanded {
        background: var(--m3-secondary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 42%, transparent);
        color: var(--m3-on-secondary-container);
      }
      .presence-pill-dot {
        width: 7px;
        height: 7px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-on-surface-variant);
        opacity: 0.55;
        flex-shrink: 0;
      }
      .presence-pill-dot.occupied {
        background: var(--m3-good);
        opacity: 1;
        box-shadow: 0 0 6px color-mix(in srgb, var(--m3-good) 65%, transparent);
      }
      .presence-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .presence-range-tabs {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        width: 100%;
        max-width: 280px;
      }
      .presence-range-btn {
        min-height: 26px;
        padding: 3px 6px;
        font-size: 11.5px;
        font-variant-numeric: tabular-nums;
      }
      .presence-rows {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .presence-sensors-divider {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 2px 4px 0;
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--m3-on-surface-variant);
      }
      .presence-sensors-divider::after {
        content: "";
        flex: 1;
        height: 1px;
        background: color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
      }
      .presence-row {
        display: flex;
        align-items: center;
        gap: 11px;
        padding: 10px 12px;
        border-radius: var(--m3-radius-lg);
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 35%, transparent);
        min-width: 0;
        box-sizing: border-box;
        transition: background var(--m3-effects-default), border-color var(--m3-effects-fast);
      }
      .presence-row.occupied {
        background: color-mix(in srgb, var(--m3-good) 11%, var(--m3-surface-high));
        border-color: color-mix(in srgb, var(--m3-good) 28%, transparent);
      }
      .presence-row.sensor-row {
        padding: 9px 11px;
      }
      .presence-row-icon-wrap {
        position: relative;
        flex-shrink: 0;
        display: inline-flex;
      }
      .presence-row-icon {
        position: relative;
        overflow: hidden;
        width: 38px;
        height: 38px;
        padding: 0;
        border: none;
        border-radius: 11px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        cursor: pointer;
        background: color-mix(in srgb, var(--m3-on-surface) 9%, transparent);
        color: var(--m3-on-surface-variant);
        --mdc-icon-size: 19px;
        transition: transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .presence-row-icon:active { transform: scale(0.93); }
      .presence-row-icon.occupied {
        background: color-mix(in srgb, var(--m3-good) 20%, transparent);
        color: var(--m3-good);
      }
      .presence-row-dot {
        position: absolute;
        top: -3px;
        right: -3px;
        width: 9px;
        height: 9px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-good);
        border: 2px solid var(--m3-surface-high);
        box-shadow: 0 0 6px color-mix(in srgb, var(--m3-good) 70%, transparent);
        pointer-events: none;
      }
      .presence-row-body {
        display: flex;
        flex-direction: column;
        gap: 7px;
        min-width: 0;
        flex: 1;
      }
      .presence-row-meta {
        display: flex;
        align-items: baseline;
        gap: 8px;
        min-width: 0;
        flex-wrap: nowrap;
      }
      .presence-row-name {
        background: none;
        border: none;
        padding: 0;
        margin: 0;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 700;
        line-height: 1.2;
        color: var(--m3-on-surface);
        cursor: pointer;
        text-align: left;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
        flex-shrink: 1;
      }
      .presence-row-name:hover { text-decoration: underline; }
      .presence-row-status {
        font-size: 12px;
        font-weight: 500;
        line-height: 1.2;
        color: var(--m3-on-surface-variant);
        white-space: nowrap;
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      .presence-row-status.occupied {
        color: var(--m3-good);
        font-weight: 600;
      }
      .presence-blocks {
        display: grid;
        grid-template-columns: repeat(24, minmax(0, 1fr));
        gap: 3px;
        width: 100%;
        min-width: 0;
        align-items: center;
      }
      .presence-block {
        position: relative;
        overflow: hidden;
        appearance: none;
        -webkit-appearance: none;
        padding: 0;
        margin: 0;
        border: none;
        width: 100%;
        height: 14px;
        border-radius: 4px;
        cursor: pointer;
        background: color-mix(in srgb, var(--m3-on-surface) 11%, transparent);
        transition: transform var(--m3-spatial-fast), box-shadow var(--m3-effects-fast);
      }
      .presence-block::before {
        content: "";
        position: absolute;
        inset: 0;
        background: var(--m3-good);
        opacity: var(--blk-alpha, 0);
        pointer-events: none;
        transition: opacity var(--m3-effects-fast);
      }
      .presence-block.loading {
        animation: presence-block-pulse 1.2s ease-in-out infinite;
      }
      .presence-block.live-solid {
        box-shadow: 0 0 8px color-mix(in srgb, var(--m3-good) 45%, transparent);
      }
      .presence-block:hover,
      .presence-block:focus-visible,
      .presence-block.selected {
        transform: scaleY(1.22) scaleX(1.06);
        outline: 2px solid var(--m3-on-surface);
        outline-offset: 1px;
        z-index: 2;
      }
      .presence-inspector {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        height: 30px;
        min-height: 30px;
        max-height: 30px;
        padding: 0 10px;
        box-sizing: border-box;
        border-radius: var(--m3-radius-md);
        background: color-mix(in srgb, var(--m3-surface-highest) 55%, transparent);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 35%, transparent);
        font-size: 12px;
        color: var(--m3-on-surface-variant);
        font-variant-numeric: tabular-nums;
        overflow: hidden;
        transition: background var(--m3-effects-fast), border-color var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .presence-inspector.active {
        background: var(--m3-surface-highest);
        border-color: color-mix(in srgb, var(--m3-outline-variant) 60%, transparent);
        color: var(--m3-on-surface);
      }
      .presence-inspector-hint {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
        flex: 1;
        font-size: 11.5px;
      }
      .presence-inspector-step {
        white-space: nowrap;
        flex-shrink: 0;
        font-size: 11.5px;
        font-weight: 600;
        opacity: 0.85;
      }
      .presence-inspector-text {
        display: flex;
        flex-wrap: nowrap;
        align-items: center;
        gap: 5px;
        min-width: 0;
        flex: 1;
        overflow: hidden;
        white-space: nowrap;
      }
      .presence-inspector-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
        flex-shrink: 1;
      }
      .presence-inspector-time {
        font-weight: 600;
        color: var(--m3-on-surface);
        white-space: nowrap;
        flex-shrink: 0;
      }
      .presence-inspector-occ {
        font-weight: 700;
        color: var(--m3-good);
        white-space: nowrap;
        flex-shrink: 0;
      }
      .presence-inspector-clear-txt {
        white-space: nowrap;
        flex-shrink: 0;
        color: var(--m3-on-surface-variant);
      }
      .presence-inspector-clear {
        background: transparent;
        border: none;
        padding: 0;
        width: 22px;
        height: 22px;
        border-radius: var(--m3-radius-full);
        color: var(--m3-on-surface-variant);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        --mdc-icon-size: 15px;
      }
      .presence-inspector-clear:hover {
        background: var(--m3-state-hover);
        color: var(--m3-on-surface);
      }
      .presence-axis {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 4px;
        font-size: 11px;
        font-weight: 500;
        color: var(--m3-on-surface-variant);
        font-variant-numeric: tabular-nums;
      }
      @container (max-width: 440px) {
        .presence-row { gap: 9px; padding: 9px 10px; }
        .presence-row-icon { width: 34px; height: 34px; --mdc-icon-size: 17px; }
        .presence-blocks { gap: 2px; }
        .presence-block { height: 11px; border-radius: 3px; }
        .presence-range-tabs { max-width: 100%; }
      }

      /* M3 EXPRESSIVE POPUP OVERLAY & SHEET (Exact match to passable-safety-card.js) */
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
      .popup-overlay.closing {
        animation: ha-popup-backdrop-fade-out var(--m3-effects-fast) forwards;
      }
      .popup-content {
        background-color: var(--ha-dialog-surface-background, var(--m3-surface-high));
        color: var(--m3-on-surface);
        border: none;
        border-radius: var(--ha-dialog-border-radius, var(--m3-radius-card));
        width: 100%;
        max-width: 780px;
        max-height: 90vh;
        padding: 16px 18px 20px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        box-shadow: var(--md-sys-elevation-level3, 0 16px 40px rgba(0, 0, 0, 0.35));
        box-sizing: border-box;
        overflow-x: hidden;
        overscroll-behavior: contain;
        animation: ha-popup-dialog-in var(--m3-spatial-default) forwards;
      }
      .popup-content.closing {
        animation: ha-popup-dialog-out var(--m3-effects-fast) forwards;
      }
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
      .popup-header-left {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        flex: 1;
      }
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
      .popup-header-sub {
        font-size: 12px;
        color: var(--m3-on-surface-variant);
        font-variant-numeric: tabular-nums;
      }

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
      .close-button:hover {
        background-color: var(--m3-state-hover);
        color: var(--m3-on-surface);
      }
      .close-button:active {
        background-color: var(--m3-state-press);
        border-radius: var(--m3-radius-md);
        transform: scale(0.92);
      }
      .close-button ha-icon { --mdc-icon-size: 20px; }

      /* M3 EXPRESSIVE POPUP TABS (Exact match to passable-safety-card.js) */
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
      .popup-tab:first-child {
        border-start-start-radius: var(--m3-radius-full);
        border-end-start-radius: var(--m3-radius-full);
      }
      .popup-tab:last-child {
        border-start-end-radius: var(--m3-radius-full);
        border-end-end-radius: var(--m3-radius-full);
      }
      .popup-tab ha-icon { --mdc-icon-size: 16px; flex-shrink: 0; }
      .popup-tab:hover {
        color: var(--m3-on-surface);
        background: var(--m3-state-hover);
      }
      .popup-tab:active {
        border-radius: 10px;
        transform: scale(0.96);
      }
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
        overflow-x: hidden;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
        touch-action: pan-y;
        max-height: 64vh;
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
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

      /* Toast */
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
        .popup-overlay {
          align-items: flex-end;
          padding: 0;
        }
        .popup-content {
          width: 100%;
          max-width: 100%;
          border-radius: var(--ha-dialog-border-radius, 28px) var(--ha-dialog-border-radius, 28px) 0 0;
          padding-bottom: max(24px, env(safe-area-inset-bottom, 24px));
          animation: ha-popup-sheet-in var(--m3-spatial-default) forwards;
        }
        .popup-content.closing {
          animation: ha-popup-sheet-out var(--m3-effects-fast) forwards;
        }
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

    if (configValue === "presence_timeline_hours" && newValue !== "" && newValue !== undefined && newValue !== null) {
      newValue = Number(newValue);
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
                  <option value="square">Square Tile (Best for Mobile & Grids)</option>
                  <option value="compact">Compact (Horizontal + Popup)</option>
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

            ${(c.layout || "compact") === "square"
              ? html`
                  <div class="grid-2">
                    <div class="field-col">
                      <label class="field-label">Media Display Style (Square)</label>
                      <select class="input-select" .value=${c.square_media_style || "split"} .configValue=${"square_media_style"} @change=${this._valueChanged}>
                        <option value="split">Center Split Artwork</option>
                        <option value="dock">Connected Dock Art Pill</option>
                        <option value="wash">Ambient Art Wash + Mini Dock</option>
                      </select>
                    </div>
                    <div class="field-col">
                      <label class="field-label">Controls Tap Action (Square)</label>
                      <select class="input-select" .value=${c.square_rail_action || "toggle"} .configValue=${"square_rail_action"} @change=${this._valueChanged}>
                        <option value="toggle">Quick Toggle (Lights / Media / Lock / Fan)</option>
                        <option value="popup">Status Only (Open Room Popup)</option>
                      </select>
                    </div>
                  </div>
                  <div class="toggle-row">
                    <span>Show Device & Entity Count (Square Tile)</span>
                    <ha-switch
                      .checked=${c.show_entity_count === true}
                      .configValue=${"show_entity_count"}
                      @change=${this._valueChanged}
                    ></ha-switch>
                  </div>
                `
              : ""}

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
            <div class="toggle-row">
              <span>Show Auto-Discovered Entities Tab</span>
              <ha-switch
                .checked=${c.show_discovery_tab === true}
                .configValue=${"show_discovery_tab"}
                @change=${this._valueChanged}
              ></ha-switch>
            </div>
            <div class="toggle-row">
              <span>Embed Passable Lighting & Media Cards</span>
              <ha-switch
                .checked=${c.embed_passable_cards !== false}
                .configValue=${"embed_passable_cards"}
                @change=${this._valueChanged}
              ></ha-switch>
            </div>
            <div class="toggle-row">
              <span>Show Presence Summary & Block Timeline</span>
              <ha-switch
                .checked=${c.show_presence_timeline !== false}
                .configValue=${"show_presence_timeline"}
                @change=${this._valueChanged}
              ></ha-switch>
            </div>
            ${c.show_presence_timeline !== false
              ? html`
                  <div class="field-col">
                    <label class="field-label">Default Presence Timeline Window</label>
                    <select
                      class="input-select"
                      .value=${String(c.presence_timeline_hours || 3)}
                      .configValue=${"presence_timeline_hours"}
                      @change=${this._valueChanged}
                    >
                      <option value="1">1 Hour (2.5m blocks)</option>
                      <option value="3">3 Hours (7.5m blocks)</option>
                      <option value="6">6 Hours (15m blocks)</option>
                      <option value="12">12 Hours (30m blocks)</option>
                      <option value="24">24 Hours (1h blocks)</option>
                    </select>
                  </div>
                `
              : ""}
          </div>
        </details>

        <details class="section-card">
          <summary class="section-header">Entity Overrides & Filtering</summary>
          <div class="section-content">
            <div class="toggle-row">
              <span>Auto-Filter Indicator & Sensor LEDs</span>
              <ha-switch
                .checked=${c.filter_indicator_lights !== false}
                .configValue=${"filter_indicator_lights"}
                @change=${this._valueChanged}
              ></ha-switch>
            </div>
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
