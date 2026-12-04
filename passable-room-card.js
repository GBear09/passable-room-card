/**
 * Passable Room Card
 * Version: 1.0.0
 * GitHub: https://github.com/GBear09/passable-room-card
 *
 * Dynamic Home Assistant Room Overview & Control Custom Card.
 * Auto-discovers room devices by HA Area and renders Material 3 Expressive
 * Compact (with Expanded-in-Popup) or inline Expanded views.
 */

const CARD_VERSION = "1.0.0";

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

class PassableRoomCard extends LitElement {
  static get properties() {
    return {
      hass: {},
      config: {},
      _modalOpen: { state: true },
      _modalTab: { state: true },
      _lightMode: { state: true },
      _toastMessage: { state: true },
      _toastVisible: { state: true },
    };
  }

  constructor() {
    super();
    this._modalOpen = false;
    this._modalTab = "controls";
    this._lightMode = "group";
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
    this._modalTab = tab;
    this._modalOpen = true;
  }

  _closeModal(ev) {
    if (ev) ev.stopPropagation();
    this._modalOpen = false;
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

    // Also ensure explicitly configured override entities are known
    [c.temperature_entity, c.humidity_entity, c.lux_entity, c.presence_entity, c.light_group]
      .filter((eid) => eid && states[eid] && !seen.has(eid))
      .forEach((eid) => {
        seen.add(eid);
        areaEntityIds.push(eid);
      });

    const activeIds = areaEntityIds.filter((eid) => !excluded.has(eid));

    // Helper to find sibling battery sensor for a device
    const findBatteryForEntity = (entityId) => {
      const reg = entitiesReg[entityId];
      if (!reg?.device_id) return null;
      const batId = areaEntityIds.find((otherId) => {
        if (!otherId.startsWith("sensor.")) return false;
        const otherReg = entitiesReg[otherId];
        if (otherReg?.device_id !== reg.device_id) return false;
        const st = states[otherId];
        return st?.attributes?.device_class === "battery";
      });
      if (!batId || !this._isValidState(states[batId])) return null;
      const val = parseFloat(states[batId].state);
      return Number.isFinite(val) ? Math.round(val) : null;
    };

    // Categorize entities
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

    // Resolve Temperature (override -> area sensor -> climate fallback)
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

    // Resolve Humidity (override -> area sensor -> climate fallback)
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

    // Resolve Illuminance / Lux (override -> area sensor)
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

    // Resolve Presence / Occupancy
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

    // Prioritize Media Player: playing > paused > buffering > on > idle > standby/off
    const mediaPriority = { playing: 5, paused: 4, buffering: 3, on: 2, idle: 1 };
    const sortedMedia = [...mediaPlayers].sort(
      (a, b) => (mediaPriority[b.state] || 0) - (mediaPriority[a.state] || 0)
    );
    const primaryMediaObj = sortedMedia[0] || null;
    const primaryMedia = primaryMediaObj ? this._buildMediaModel(primaryMediaObj) : null;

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
      primaryMedia,
      allMedia: sortedMedia.map((m) => this._buildMediaModel(m)),
      contacts,
      openContacts,
      safety,
      hasSafetyAlert,
      alertLevel,
      allDiscoveredIds: areaEntityIds,
      excludedSet: excluded,
    };
  }

  _buildMediaModel(st) {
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
      : [attrs.media_artist, attrs.media_album_name].filter(Boolean).join(" · ") || this._friendlyName(st.entity_id, st);

    const badgeText = appOrChannel
      ? appOrChannel.slice(0, 5).toUpperCase()
      : (isTv ? "TV" : "MEDIA");

    return {
      id: st.entity_id,
      name: this._friendlyName(st.entity_id, st),
      state: st.state,
      playing,
      paused,
      isTv,
      title,
      subtitle,
      appOrChannel,
      badgeText,
      artworkUrl,
      volume: attrs.volume_level != null ? Math.round(attrs.volume_level * 100) : null,
      muted: Boolean(attrs.is_volume_muted),
    };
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

  _setGroupBrightness(room, pct) {
    if (!this.hass || room.lights.length === 0) return;
    const brightnessPct = parseInt(pct, 10);
    const target = room.lightGroupId || room.lights.map((l) => l.id);
    if (brightnessPct <= 0) {
      this.hass.callService("light", "turn_off", { entity_id: target });
    } else {
      this.hass.callService("light", "turn_on", { entity_id: target, brightness_pct: brightnessPct });
    }
  }

  _toggleSingleLight(light, ev) {
    if (ev) ev.stopPropagation();
    if (!this.hass) return;
    this.hass.callService("light", light.on ? "turn_off" : "turn_on", { entity_id: light.id });
  }

  _setSingleLightBrightness(light, pct) {
    if (!this.hass) return;
    const brightnessPct = parseInt(pct, 10);
    if (brightnessPct <= 0) {
      this.hass.callService("light", "turn_off", { entity_id: light.id });
    } else {
      this.hass.callService("light", "turn_on", { entity_id: light.id, brightness_pct: brightnessPct });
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

  _renderExpandedBody(room, inModal = false) {
    const anyLights = room.onLights.length > 0;
    const pinnedLights = room.lights.filter((l) => l.pinned);
    const primaryFan = room.fans[0] || null;
    const hasEnv = Boolean(room.temperature || room.humidity || room.lux || primaryFan);

    return html`
      <div class="expanded-body ${inModal ? "in-modal" : ""}">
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
                      <div class="seg-group" role="group" aria-label="Light Dimming Mode">
                        <button
                          type="button"
                          class="seg-btn ${this._lightMode === "group" ? "active" : ""}"
                          @click=${() => { this._lightMode = "group"; }}
                        >Group</button>
                        <button
                          type="button"
                          class="seg-btn ${this._lightMode === "individual" ? "active" : ""}"
                          @click=${() => { this._lightMode = "individual"; }}
                        >Individual</button>
                      </div>
                      <button
                        type="button"
                        class="m3-pill compact-pill ${anyLights ? "lights-on" : ""}"
                        @click=${(e) => this._toggleAllLights(room, e)}
                      >${anyLights ? "Off" : "On"}</button>
                    </div>
                  </div>

                  ${this._lightMode === "group"
                    ? html`
                        <div class="slider-row">
                          <span class="slider-label">Group</span>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            .value=${String(anyLights ? room.avgBrightness : 0)}
                            class="m3-slider amber"
                            aria-label="Room Group Brightness"
                            @change=${(e) => this._setGroupBrightness(room, e.target.value)}
                          />
                          <span class="slider-val">${anyLights ? room.avgBrightness : 0}%</span>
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
                                      <span>${l.name}${l.on && l.supportsDimming ? ` · ${l.brightness}%` : ""}</span>
                                    </button>
                                  `
                                )}
                              </div>
                            `
                          : nothingTemplate}
                      `
                    : html`
                        <div class="individual-lights">
                          ${room.lights.map(
                            (l) => html`
                              <div class="ind-light-row">
                                <button
                                  type="button"
                                  class="m3-pill compact-pill ind-name ${l.on ? "lights-on" : ""}"
                                  @click=${(e) => this._toggleSingleLight(l, e)}
                                >
                                  <span class="pill-truncate">${l.name}</span>
                                </button>
                                ${l.supportsDimming
                                  ? html`
                                      <input
                                        type="range"
                                        min="0"
                                        max="100"
                                        .value=${String(l.on ? l.brightness : 0)}
                                        class="m3-slider amber"
                                        aria-label="${l.name} Brightness"
                                        @change=${(e) => this._setSingleLightBrightness(l, e.target.value)}
                                      />
                                      <span class="slider-val">${l.on ? l.brightness : 0}%</span>
                                    `
                                  : html`<span class="onoff-label">${l.on ? "On" : "Off"}</span>`}
                              </div>
                            `
                          )}
                        </div>
                      `}
                </div>
              `
            : nothingTemplate}

          ${room.primaryMedia
            ? html`
                <div class="m3-tile ${room.primaryMedia.playing ? "media-active" : ""} media-tile">
                  <div class="media-top">
                    <div class="media-info clickable" @click=${(e) => this._openMoreInfo(room.primaryMedia.id, e)}>
                      ${this._renderMediaThumb(room.primaryMedia, false)}
                      <div class="media-text">
                        <div class="media-title">${room.primaryMedia.title}</div>
                        <div class="media-sub">${room.primaryMedia.subtitle}</div>
                        ${room.primaryMedia.appOrChannel && !room.primaryMedia.isTv
                          ? html`<div class="media-sub">${room.primaryMedia.appOrChannel}</div>`
                          : nothingTemplate}
                      </div>
                    </div>

                    <div class="media-transport">
                      <button
                        type="button"
                        class="m3-circle-btn sm"
                        aria-label="Previous"
                        @click=${(e) => this._mediaAction(room.primaryMedia, "media_previous_track", {}, e)}
                      >
                        <ha-icon icon="mdi:skip-previous"></ha-icon>
                      </button>
                      <button
                        type="button"
                        class="m3-circle-btn sm ${room.primaryMedia.playing ? "active" : ""}"
                        aria-label="Play or Pause"
                        @click=${(e) => this._mediaAction(room.primaryMedia, "media_play_pause", {}, e)}
                      >
                        <ha-icon icon="${room.primaryMedia.playing ? "mdi:pause" : "mdi:play"}"></ha-icon>
                      </button>
                      <button
                        type="button"
                        class="m3-circle-btn sm"
                        aria-label="Next"
                        @click=${(e) => this._mediaAction(room.primaryMedia, "media_next_track", {}, e)}
                      >
                        <ha-icon icon="mdi:skip-next"></ha-icon>
                      </button>
                    </div>
                  </div>

                  ${room.primaryMedia.volume != null
                    ? html`
                        <div class="slider-row">
                          <ha-icon class="vol-icon" icon="${room.primaryMedia.muted ? "mdi:volume-off" : "mdi:volume-high"}"></ha-icon>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            .value=${String(room.primaryMedia.volume)}
                            class="m3-slider"
                            aria-label="Media Volume"
                            @change=${(e) =>
                              this._mediaAction(
                                room.primaryMedia,
                                "volume_set",
                                { volume_level: parseInt(e.target.value, 10) / 100 },
                                e
                              )}
                          />
                          <span class="slider-val">${room.primaryMedia.volume}%</span>
                        </div>
                      `
                    : nothingTemplate}
                </div>
              `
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
                    <ha-icon icon="mdi:tune-variant"></ha-icon>
                  </button>
                </div>
              </div>
            `
          : nothingTemplate}

        <div class="card-content ${this.config?.show_header === false ? "no-header" : ""}">
          ${this._renderExpandedBody(room, false)}
        </div>
      </ha-card>
    `;
  }

  _renderModal(room) {
    if (!this._modalOpen) return nothingTemplate;
    const anyLights = room.onLights.length > 0;
    const iconWrapClass = room.alertLevel === "danger" ? "alert" : (anyLights ? "lights-on" : "");
    const envText = this._formatEnvParts(room);

    return html`
      <div class="m3-modal-backdrop" @click=${(e) => { if (e.target === e.currentTarget) this._closeModal(e); }}>
        <div class="m3-modal-sheet" role="dialog" aria-modal="true" aria-label="${room.roomName} Room Overview">
          <div class="modal-header">
            <div class="header-left">
              <div class="room-icon-wrap ${iconWrapClass}">
                <ha-icon icon="${room.roomIcon}"></ha-icon>
              </div>
              <div class="identity-text">
                <h2 class="title">${room.roomName}</h2>
                <div class="subtitle">
                  ${envText || `Area: ${room.areaId || "unassigned"}`}
                  ${room.presence ? ` · ${room.presence.occupied ? "Occupied" : "Clear"}` : ""}
                </div>
              </div>
            </div>

            <div class="header-right">
              ${this.config?.navigation_path
                ? html`
                    <button
                      type="button"
                      class="m3-circle-btn"
                      title="Open Room Subview"
                      @click=${(e) => this._navigate(this.config.navigation_path, e)}
                    >
                      <ha-icon icon="mdi:open-in-new"></ha-icon>
                    </button>
                  `
                : nothingTemplate}
              <button
                type="button"
                class="m3-circle-btn"
                aria-label="Close"
                @click=${(e) => this._closeModal(e)}
              >
                <ha-icon icon="mdi:close"></ha-icon>
              </button>
            </div>
          </div>

          <div class="modal-tabs">
            <button
              type="button"
              class="m3-pill compact-pill ${this._modalTab === "controls" ? "primary" : ""}"
              @click=${() => { this._modalTab = "controls"; }}
            >Room Overview</button>
            <button
              type="button"
              class="m3-pill compact-pill ${this._modalTab === "discovery" ? "primary" : ""}"
              @click=${() => { this._modalTab = "discovery"; }}
            >Auto-Discovered (${room.allDiscoveredIds.length})</button>
          </div>

          <div class="modal-scroll">
            ${this._modalTab === "controls"
              ? this._renderExpandedBody(room, true)
              : html`
                  <div class="discovery-list">
                    <div class="subtitle" style="margin-bottom: 8px;">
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

    return html`
      ${this.config.layout === "expanded"
        ? this._renderExpandedCard(room)
        : this._renderCompact(room)}
      ${this._renderModal(room)}
      <div class="toast ${this._toastVisible ? "show" : ""}" role="status" aria-live="polite">
        ${this._toastMessage}
      </div>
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

        /* Focus */
        --m3-focus-ring: var(--wa-focus-ring, 3px solid var(--md-sys-color-secondary, var(--m3-primary)));
      }

      button:focus-visible, input:focus-visible {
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
      .m3-tile.media-active {
        background: color-mix(in srgb, var(--m3-primary) 9%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-primary) 35%, transparent);
      }

      .env-strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
      .env-metrics { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
      .env-item { display: flex; align-items: center; gap: 8px; }
      .env-icon { --mdc-icon-size: 20px; }
      .env-icon.info { color: var(--m3-info); }
      .env-icon.amber { color: var(--m3-light-amber); }
      .env-label { font-size: 12px; color: var(--m3-on-surface-variant); font-weight: 600; }
      .env-val { font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }

      .expanded-grid { display: grid; gap: 12px; }
      .expanded-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .expanded-grid.cols-1 { grid-template-columns: 1fr; }
      @container (max-width: 560px) { .expanded-grid.cols-2 { grid-template-columns: 1fr; } }

      .lights-tile, .media-tile, .locks-tile { display: flex; flex-direction: column; justify-content: space-between; gap: 12px; }
      .tile-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
      .tile-title-row { display: flex; align-items: center; gap: 8px; }
      .tile-icon { --mdc-icon-size: 20px; color: var(--m3-on-surface-variant); }
      .tile-icon.amber { color: var(--m3-light-amber); }
      .tile-kicker { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--m3-on-surface-variant); }
      .tile-heading { font-size: 14px; font-weight: 700; color: var(--m3-on-surface); }
      .tile-heading.excluded { text-decoration: line-through; opacity: 0.6; }

      .light-controls-header { display: flex; align-items: center; gap: 6px; }
      .seg-group {
        display: inline-flex;
        padding: 2px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
      }
      .seg-btn {
        border: none;
        background: transparent;
        color: var(--m3-on-surface-variant);
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: var(--m3-radius-full);
        cursor: pointer;
      }
      .seg-btn.active {
        background: var(--m3-primary);
        color: var(--m3-on-primary);
      }

      .slider-row { display: flex; align-items: center; gap: 10px; }
      .slider-label { font-size: 12px; font-weight: 600; color: var(--m3-on-surface-variant); width: 52px; }
      .slider-val { font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; width: 38px; text-align: right; }
      .onoff-label { font-size: 12px; font-weight: 600; color: var(--m3-on-surface-variant); margin-left: auto; }
      .vol-icon { --mdc-icon-size: 18px; color: var(--m3-on-surface-variant); }

      input[type="range"].m3-slider {
        -webkit-appearance: none;
        appearance: none;
        flex: 1;
        min-width: 60px;
        height: 8px;
        border-radius: 9999px;
        background: var(--m3-surface-highest);
        outline: none;
        cursor: pointer;
      }
      input[type="range"].m3-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 18px;
        height: 18px;
        border-radius: 9999px;
        background: var(--m3-primary);
        border: 2px solid var(--m3-surface-low);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
        transition: transform var(--m3-spatial-fast);
      }
      input[type="range"].m3-slider.amber::-webkit-slider-thumb {
        background: var(--m3-light-amber);
      }

      .individual-lights { display: flex; flex-direction: column; gap: 8px; }
      .ind-light-row { display: flex; align-items: center; gap: 10px; }
      .ind-name { width: 130px; justify-content: flex-start; flex-shrink: 0; }

      .media-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .media-info { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
      .media-text { min-width: 0; flex: 1; }
      .media-title { font-size: 14px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .media-sub { font-size: 12px; color: var(--m3-on-surface-variant); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .media-transport { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }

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
        letter-spacing: 0.03em;
        background: linear-gradient(135deg, var(--m3-primary), #6366f1);
      }
      .media-thumb.badge.tv {
        background: linear-gradient(135deg, #e11d48, #334155);
      }

      .locks-list { display: flex; flex-direction: column; gap: 10px; }
      .lock-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .status-footer-tile { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }

      /* Modal Sheet */
      .m3-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.56);
        backdrop-filter: blur(4px);
        z-index: 9999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      .m3-modal-sheet {
        width: 100%;
        max-width: 680px;
        max-height: 88vh;
        border-radius: var(--m3-radius-card);
        background: var(--ha-card-background, var(--m3-surface-low));
        color: var(--m3-on-surface);
        box-shadow: var(--md-sys-elevation-level3, 0 16px 40px rgba(0, 0, 0, 0.35));
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 65%, transparent);
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .modal-header {
        padding: 14px 16px;
        border-bottom: 1px solid var(--m3-outline-variant);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .modal-tabs {
        padding: 10px 16px;
        border-bottom: 1px solid var(--m3-outline-variant);
        display: flex;
        gap: 8px;
      }
      .modal-scroll {
        padding: 14px 16px;
        overflow-y: auto;
        container-type: inline-size;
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
        max-width: calc(100vw - 32px);
        box-shadow: var(--md-sys-elevation-level3, 0 8px 24px rgba(0, 0, 0, 0.28));
      }
      .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }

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
