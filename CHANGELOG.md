# Changelog

All notable changes to **Passable Room Card** will be documented in this file.

## [1.8.2] - 2026-12-20

### Fixed
- **Fixed-Wavelength Media Progress Wave**: Updated the built-in fallback media player's playing progress bar to use a fixed `28px` Material 3 wavelength (1 cycle/s horizontal scroll) instead of stretching a fixed 10-cycle `viewBox` across playback progress. Extended the SVG pattern path past both tile boundaries and animated the `<svg>` container (`width: calc(100% + 28px)`) directly for reliable WebKit/Safari rendering.

## [1.8.1] - 2026-12-11

### Fixed
- **Presence Block Hover Stability**: Rendered `.presence-inspector` as a permanent fixed-height (`30px`, single-line) bar showing an idle hint (`Hover or tap a block to inspect` + block interval width) that updates in-place on hover/tap. Eliminates the vertical layout-shift loop that caused the centered desktop popup modal to shake when hovering timeline blocks.

## [1.8.0] - 2026-12-11

### Added
- **Presence Summary & 24-Block Activity Timeline**:
  - Added an inline Material 3 Expressive **Presence Summary** card inside the Room Overview popup (and inline `expanded` layout), inspired by `m3-cards`.
  - Displays overall room occupancy/presence/motion broken into **24 individual blocks** whose fill intensity scales continuously with the fraction of each block occupied (solid at 100%, proportionally fainter for partial occupancy, neutral when clear), plus live `occupied · for X` / `clear for X` durations and a bottom time axis (`3 h ago` → `now`).
  - Fetches recorder history efficiently via `history/history_during_period` WebSocket (with REST `history/period` fallback), splices live HA state transitions in real time, and auto-refreshes every 60 seconds while open.
  - Added a connected M3 quick range switcher (`1h`, `3h`, `6h`, `12h`, `24h`) and interactive hover/tap block tooltips showing exact time windows and occupancy percentages/durations.
  - When a room has multiple presence, occupancy, or motion sensors, added a clickable **`X/N Sensors`** toggle pill in the Presence header to expand/collapse individual sensor rows with aligned 24-block timelines (tapping any sensor icon/name opens Home Assistant `more-info`).
  - Added `show_presence_timeline` (default `true`) and `presence_timeline_hours` (default `3`) configuration options to the Visual UI Editor.

## [1.7.1] - 2026-12-04

### Fixed
- **Embedded Media Player Layout & Sizing**:
  - Widened `.popup-content` `max-width` from `620px` to `780px` and raised the 2-column `.expanded-grid.cols-2` breakpoint to `680px` container / `720px` viewport so `<passable-media-player-card>` has ample horizontal room without right-edge cropping.
  - Changed `.expanded-grid` to `align-items: start` to eliminate empty vertical stretching below the media player.
  - Rendered single-player `.embedded-media-tile.bare` flush (no redundant inner padding/border) so `<passable-media-player-card>` uses the full column width cleanly.

## [1.7.0] - 2026-12-04

### Added
- **Zero-Drift Runtime Card Embedding**:
  - Expanded Media Player now embeds the standard `<passable-media-player-card>` directly at runtime when installed (with `use_art_colors: true`, `tap_opens_popup: true`, auto-discovered `ma_entity_id`, and built-in multi-player switcher), falling back seamlessly to the built-in M3 media player if not installed.
  - Expanded Individual Light Controls now embed `<passable-lighting-card>` (`display_mode: "room_embed"`) at runtime when installed (`supportsRoomEmbed`), inheriting all engine room overrides, notifications, `✨ Scenes` chips, and slider styling automatically, with built-in `.light-item-row` fallback.
  - Added `embed_passable_cards` toggle (default `true`) to the Visual UI Editor.

## [1.6.1] - 2026-12-04

### Fixed & Changed
- **Restored Full `v1.5.1` Feature Set**: Preserved the `square` layout (`_renderSquare`, `square_media_style`, side quick-actions), swipe-to-dismiss & background scroll lock, smart indicator light filtering (`filter_indicator_lights`), room-name label stripping, `light_group` member inclusion, optional `show_discovery_tab`, and all Visual UI Editor options.
- **`passable-multi-media-player` Expanded Media Controls**:
  - Added dynamic album-art palette extraction (`--mp-bg`, `--mp-accent`, `--mp-track-bg`) via offscreen canvas sampling.
  - Redesigned the expanded media player with centered square album art (or speaker/TV placeholder), centered title & album/artist flanked by Heart and `mdi:broadcast` Radio Mix buttons, live ticking seekable elapsed progress bar (animated wavy SVG when playing, straight when paused), 5-button transport row with 60px circular hero Play/Pause button, `-`/`+` volume track with Power toggle, and bottom utility bar.
- **`passable-lighting-card` Expanded Individual Light Rows**:
  - Upgraded individual light controls in the expanded view to `.light-item-row` rounded amber-tinted cards with circular `.bulb-toggle-btn`, bold light name + room label, and M3 Expressive amber `.slider-track` + `%` readout.

## [1.1.0] - 2026-12-03

### Changed
- **Full Material 3 Expressive Parity**:
  - Upgraded all light, volume, and speaker setting sliders to the Passable M3 Expressive `.slider-track` + `.slider-fill` + vertical bar thumb with real-time `_draggingSliders` feedback (matching `passable-lighting-card`).
  - Upgraded the modal to `.popup-overlay` / `.popup-content` with spring animations, mobile bottom-sheet support, `<ha-ripple>`, and **left-aligned close (`X`) button** (matching `passable-safety-card`).
  - Upgraded modal tabs and Group/Individual light toggles to connected M3 Expressive `.popup-tab` / `.m3-seg-tab` button groups.
- **Rich Media Player Controls** (leveraging `passable-media-player-card`):
  - Fixed grid alignment (`align-items: start`) to eliminate blank space.
  - Added **Radio Mix** (`music_assistant.play_media` with `radio_mode: true`), **Source** selector, **Mute** toggle, multi-player switcher chips, and an inline **Speaker Settings** tray auto-discovering sibling `number`, `switch`, and `select` audio controls.

## [1.0.0] - 2026-12-03

### Added
- Initial release of `passable-room-card` aligned with the Passable Material 3 Expressive design system.
- Automatic Home Assistant Area discovery (`hass.areas`, `hass.entities`, `hass.devices`) for temperature, humidity, illuminance (lux), occupancy/presence, lights, fans, door locks, media players, door/window contacts, and safety sensors.
- Dual layout modes: `compact` (summary tile that opens the full Expanded Room View in an M3 Expressive popup modal) and `expanded` (inline full room dashboard).
- Group and Individual light dimming controls, rich media bar with album art or TV streaming channel badges and volume slider, and smart door lock controls with sibling battery readout.
- Full Visual UI Editor (`passable-room-card-editor`) with Area selector and Entity Overrides.
