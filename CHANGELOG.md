# Changelog

All notable changes to **Passable Room Card** will be documented in this file.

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
