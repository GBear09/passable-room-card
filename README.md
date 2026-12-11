# Passable Room Card

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://github.com/hacs/default)
[![version](https://img.shields.io/badge/version-v1.8.1-blue.svg)](https://github.com/GBear09/passable-room-card/releases)
[![license](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

A dynamic, auto-discovering Room Overview & Control card for Home Assistant aligned with the Passable Material 3 Expressive design system (`passable-safety-card`, `passable-appliance-card`, `passable-hvac-card`, and `passable-status-summary-card`).

Point the card at any Home Assistant **Area** and it automatically discovers and organizes the room's key devices—temperature, humidity, illuminance (lux), occupancy/presence, lighting, ceiling fans, smart door locks, media players, door/window contacts, and safety detectors.

---

## Features

- **Zero-Config Area Auto-Discovery**: Automatically discovers entities assigned directly to the selected `area` or belonging to devices in that area, while respecting disabled/hidden entity flags and user overrides.
- **Compact, Square & Expanded-in-Popup Workflow**:
  - `layout: "compact"` (default) and `layout: "square"` (M3E Structured Bento with 3 configurable media styles) render clean room tiles for multi-room Sections grids. Tapping the card opens an M3 Expressive popup modal showing the **full Expanded Room View** (plus optional **Auto-Discovery** tab).
  - `layout: "expanded"` renders the full interactive room dashboard directly inline.
- **Read-Only Environment Telemetry**: Displays Temperature, Humidity (if available), and Illuminance in `lx` (if available) without cluttering the room card with HVAC setpoint controls.
- **Group & Individual Light Dimming (`passable-lighting-card` parity)**: Switch seamlessly between **Group** dimming (master brightness slider + pinned quick-toggle chips) and **Individual** `.light-item-row` cards with circular amber bulb toggles, room labels, and M3 Expressive brightness sliders.
- **Rich Media Player (`passable-multi-media-player` parity)**: Prioritizes active players, supports switching between multiple players in the room, extracts dynamic album-art color palettes (`--mp-bg`, `--mp-accent`), and renders centered square album art (or speaker/TV placeholder), centered title/album·artist flanked by Heart & **Radio Mix** (`music_assistant.play_media` with `radio_mode: true`), a live wavy-when-playing seekable elapsed time bar, 5-button transport with a 60px hero Play/Pause button, M3 Expressive `-`/`+` volume slider with power toggle, Source selector, and an inline **Speaker Settings** tray.
- **Presence Summary & Block Timeline**: Inline Material 3 Presence card inside the popup (and inline Expanded layout) showing overall room occupancy/presence/motion broken into 24 individual intensity-shaded blocks, `occupied · for X` / `clear for X` live durations, quick range switcher (`1h / 3h / 6h / 12h / 24h`), interactive block hover/tap tooltips, and an expandable **Individual Sensors** drawer whenever a room has multiple presence/occupancy/motion sensors.
- **Smart Door Locks & Contacts**: Surfaces `lock.*` entities (e.g., Front Door in Front Foyer) with lock/unlock toggles, sibling battery level readout, and warning surface tinting when unlocked or when doors/windows are open.
- **Full Visual UI Editor**: Configure Area, layout mode, default light control mode, navigation path, and entity overrides (`temperature_entity`, `humidity_entity`, `lux_entity`, `presence_entity`, `light_group`, `pinned_entities`, `exclude_entities`) directly in the Lovelace UI.

---

## Installation

### HACS (Custom Repository)
1. Open **HACS** in Home Assistant → **Frontend** → **Custom repositories**.
2. Add `https://github.com/GBear09/passable-room-card` with category **Dashboard** (or **Lovelace**).
3. Install **Passable Room Card** and reload your browser.

---

## Configuration

### Compact Room Tile (Recommended for Multi-Room Grids)

```yaml
type: custom:passable-room-card
area: front_foyer
layout: compact
```

### Expanded Room View (Inline Dashboard)

```yaml
type: custom:passable-room-card
area: living_room
layout: expanded
show_header: true
default_light_mode: group
```

### Configuration Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `type` | string | **Required** | `custom:passable-room-card` |
| `area` | string | **Required** | Home Assistant `area_id` to auto-discover |
| `layout` | string | `"compact"` | `"compact"` (opens Expanded view in popup) or `"expanded"` (inline) |
| `name` | string | Area name | Custom display title override |
| `icon` | string | Area icon | Custom MDI icon override (e.g. `mdi:sofa`) |
| `show_header` | boolean | `true` | Show card header bar in `expanded` mode |
| `embed_passable_cards` | boolean | `true` | Embed installed `<passable-media-player-card>` and `<passable-lighting-card>` (`room_embed` mode) at runtime in Expanded View for zero UI drift (falls back cleanly if not installed) |
| `show_presence_timeline` | boolean | `true` | Show the inline Presence Summary & 24-block activity timeline in the popup and Expanded layout |
| `presence_timeline_hours` | number | `3` | Default time window for the presence block timeline (`1`, `3`, `6`, `12`, or `24` hours) |
| `default_light_mode` | string | `"group"` | Initial light dimmer mode: `"group"` or `"individual"` |
| `navigation_path` | string | — | Optional dashboard path for quick navigation from the popup header |
| `temperature_entity` | string | Auto | Override primary temperature sensor |
| `humidity_entity` | string | Auto | Override primary humidity sensor |
| `lux_entity` | string | Auto | Override primary illuminance (`lx`) sensor |
| `presence_entity` | string | Auto | Override primary occupancy/presence binary sensor |
| `light_group` | string | Auto | Optional `light.*` group entity for group dimming |
| `pinned_entities` | list | `[]` | Entity IDs to pin as quick chips in `group` light mode |
| `exclude_entities` | list | `[]` | Entity IDs to hide from auto-discovery and card controls |

---

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
