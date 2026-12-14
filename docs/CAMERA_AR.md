# Camera AR: operation and verification

Updated 2026-12-14. This document and [PERMISSIONS.md](PERMISSIONS.md) supersede
older manual-calibration, always-reset, continuous-GPS-watch and camera-only
interface descriptions in historical scope/verification files.

## User flow

First visit: **Start stargazing → Motion → Location → Camera**. Approve requests
when the browser asks, then point at the sky. No city picker, flat-phone alignment
or manual north step is required. Returning visitors see **Open camera**. Capture
stops in the background; return to the same live document with **Resume stargazing**.
A cold Home Screen launch may require iOS permission again, independently of saved
onboarding preferences.

The location picker is optional and stays within the mounted camera session.
Default current-location mode uses a one-shot fix. The HUD labels its age. A fix
older than five minutes is refreshed on restart, or manually via **Use current
location**. Explicitly saved observing places are rounded and labelled as fixed
places, not live GPS. No default Singapore location is assumed.

Errors identify the failing feature and provide targeted retry. Motion retry does
not reopen the camera; preview resume uses the existing stream. **Help with
access** offers explanations and passive browser permission hints. **Explore
without camera** is a drag/keyboard sky map, clearly not camera-aligned.

## Exploring and finding objects

- **Explore without camera** opens the place picker when no location is available. Only **Use my location** asks for GPS in this flow. The map accepts pointer drag, pinch, wheel, zoom buttons, arrows, +/− and 0. A new contact interrupts momentum. Reduced motion disables momentum and animated centering.
- In camera view, zoom uses the same centered scale on the video and the projected sky. **Map** stops capture before manual exploration. An optional heading adjustment in **Sky display** lasts for the camera session. It never supplies a missing north reference.
- Tap a marker or its label to open information. **Find an object** ranks exact matches first and offers an above-horizon filter. The arrow points toward the target in screen coordinates. **Center** returns to a selected object after panning.
- The map clock accepts device-local dates from 1900 through 2100. The suggested preview for a hidden object samples its geometric altitude every 15 minutes over the next 24 hours. It can miss brief appearances. The preview time is neither an exact rise time nor a forecast. Camera mode always uses the present.
- **Sky display** includes constellation lines, names and a red night filter for the current visit. Catalog and clock calculations run locally.

### Map shortcuts and the article example

The map opens on a bright object above the horizon when one is available. Switching from a working camera keeps its heading. Use the compass or Home to face north and reset zoom, / to search, and Escape to dismiss a panel or restore hidden controls. The map offers separate stars, planets and above-horizon filters. Spelling suggestions require a tap. City, Suburbs and Dark sky are display presets for magnitude limits 2, 4 and 6. They do not measure local light pollution.

The public `#adelaide` example starts in a map preview at 22:00 Adelaide time on December 13, 2026 (11:30 UTC), centered on Rigel. Its clock displays that instant in the device time zone. It makes no automatic hardware requests. **Your sky** exits the example and reloads personal settings. Search terms and personal coordinates are never added to the URL.

## Checking the camera against the sky

Start with the correct observing place and the current clock. The main camera
dock offers **Align**. For a suitable object you are already following, use
**Align** on its target card. The picker lists up to five bright objects,
giving priority to the selected object and the Moon. It skips the Sun, nearby
targets within 30° when the Sun is up, objects outside 8–78° altitude and
objects fainter than magnitude 2.5. These limits avoid poor reference geometry
near the horizon and zenith. They do not predict cloud cover or visibility.

1. Identify the real object first. The overlay disappears so it cannot be mistaken for the reference. Center the object in the ring, hold still and tap **Align**. This measures yaw and elevation offsets at the camera center. SkyViewer rejects corrections exceeding 45° horizontally or 8° vertically. It does not analyze camera frames.
2. For edge accuracy, **Measure lens width** temporarily shows the camera at 1×. Tilt down in portrait or pan right in landscape to place the same object in the off-center ring. **Set lens width** fits the long-edge field of view using that sightline, the video dimensions and the visible crop. A centered reference alone cannot determine the lens. The fit rejects inconsistent directions and widths outside 35–125°. It cannot remove optical distortion, lens switching or camera stabilization effects.
3. Open **Align** and select another well-separated bright object. With the second object centered, record **Label to center**. This is the angular separation between the calculated direction and the camera center, conditional on the user aiming correctly. Close without applying a change to keep the original fit. Repeat at different elevations and screen orientations.
4. Use **Reset alignment and lens** in **Align** to return to automatic tracking. The manual heading slider replaces a pointing adjustment and keeps the measured lens. Neither adjustment is stored. A new stream, observing place or orientation reference clears the solution.

The compass reading describes heading only. When the phone supplies a
compass accuracy estimate, the HUD rounds it up to whole degrees. Other
phones show that an estimate is unavailable. A reported error above 25°,
a sudden jump, sustained magnetic disagreement, movement or stale readings
can temporarily block a sighting. Step away from nearby metal and magnetic
accessories and check again.

## Modules

- `useARSession.ts`: camera lifecycle, sequential startup stages, synchronous
  initial motion request, cancellation, pause/resume and motion-only retry.
- `permissions.ts`: live-document motion gate, defensive passive permission
  queries, Home Screen and iOS detection. Grants are never persisted by the app.
- `useObserver.ts`: one-shot GPS, recent-fix reuse, generation guards, chosen and
  opt-in saved observing places.
- `preferences.ts`: versioned validated local preferences, approximate fixed
  places and storage-failure handling.
- `messages.ts`, `Startup.tsx`, `AccessHelp.tsx`: structured recovery messages,
  first/return/paused states and platform-aware help.
- `App.tsx`: in-page location dialog with inert background, no camera remount.
- `CameraAR.tsx`: current sky, live camera/canvas, search, target guidance,
  information/display/help sheets and labelled map fallback.
- `compass.ts`: iPhone `webkitCompassHeading` and Android absolute events;
  rejects invalid angles and invalid compass references.
- `tracking.ts` and `watchOrientation.ts` smooth the rear-camera basis, monitor motion and stop listeners and timers with the camera.
- `alignment.ts` and `CameraAlignment.tsx` implement guided sights, optical scale measurement and verification.
- `declination.ts`: offline degree/order 12 WMM2025 magnetic-to-true-north
  correction with 12 published NOAA reference fixtures. No external location API.
- `orientation.ts`: W3C Z-X-Y to east/north/up, rear-camera perspective,
  screen orientation/roll and cover-crop field-of-view compensation.
- `navigation.ts` and `useSkyNavigation.ts` handle gesture geometry, capture, zoom and momentum.
- `chart.ts` and `useSkyChart.ts` prepare catalog vectors, project markers and track visible label hit areas.
- `drawAR.ts`: filled stellar/planet markers, phase-aware Moon with its bright
  limb toward the projected Sun, horizon/cardinals and collision-managed labels.
- `ObjectInformation.tsx`: source-linked facts; `search.ts`: name/identifier/alias search.

## Rendering and accuracy contract

Live ephemerides update every five seconds. A time preview stays fixed. Search covers
5,044 bundled magnitude-6 stars, the Sun, Moon and seven planets. Above-horizon
objects are projected through the full device attitude. Below-horizon targets
are explained, not moved into view. Faint-star density is remembered locally.
Labels may be suppressed for overlap, but underlying object markers remain.

A quiet phone retains its last pose. After four seconds without a fresh
reading the HUD asks for movement and blocks new measurements. If the
browser also delivers rotation rates under the granted motion permission,
sustained rotation without orientation changes suppresses the overlay.
A fresh direction restores tracking. A silent orientation stream alone
cannot distinguish a stationary phone from a frozen one. The first missing
pose times out with a motion-specific action. Absolute/relative readings are not interchangeable;
relative-only yaw cannot establish north. Camera mute/playback failure prevents
an apparently live aligned overlay until capture/preview resumes.

Video, canvas and controls have explicit stacking layers. Canvas backing size is
changed only for viewport/DPR changes, not every pose update. Sensor events are
coalesced with animation frames. The filter interpolates the orthonormal
camera frame, with stronger smoothing at rest and a faster response on turns.
WebKit relative yaw follows motion between magnetic fixes. An object sighting
pins the compass offset for this continuous reference. Gyro drift and local
interference can still require another sighting. These are application optimizations, not an
assertion of measured physical-device frame rate.

Markers are enlarged for readability. Moon phase and Saturn rings are illustrated,
not resolved camera imagery. Geometric positions omit refraction, terrain,
extinction and light pollution; stars omit proper motion. The default 65° long-edge field of view is an estimate until measured. Both
paths account for cropping and digital zoom. WMM2025 covers
2025–2029 and does not correct local magnetic interference. Outside validity or
at unavailable polar/weak fields, the UI reports no true-north correction.

## Privacy and lifecycle

No recording, microphone, analytics, frame upload or coordinate service. Capture
stops on stop, close, pagehide, hidden visibility and unmount. Pending callbacks
are generation-guarded; late cancelled camera streams are stopped. The app never
starts hardware on reload or automatically on visible-page resume. LocalStorage
contains display preferences and only explicitly saved rounded places, never
system authorization. More detail: [PERMISSIONS.md](PERMISSIONS.md).

## Verification

Run `npm test`, `npm run build` and the Linux Playwright suite. Numerical tests
cover astronomy, projection, compass and WMM. Browser projects exercise desktop
Chromium, Android-like Chromium and iPhone-like WebKit with synthetic hardware.
Tests assert real rasterized pixels/tap selection for a catalog star, Moon and
Saturn, plus permission-call counts, startup stages, same-session restart,
cold-launch preferences, saved-place consent, Help, cancellation, invalid/absent
sensors, video mute/denial, location edits and page lifecycle.

Screenshots are **synthetic UI evidence**. They cannot establish physical iPhone
permission persistence or camera-to-sky alignment.

For a reproducible synthetic benchmark run
`SKY_METRICS=1 npm test -- src/tracking.test.ts --reporter=verbose`.
The stationary test injects deterministic oscillations in yaw and tilt at
30, 60 and 120 Hz. The pan test measures angular delay after the first
250 ms of a 60°/second turn. Neither measures camera latency, compass bias
or actual phone performance. Browser tests separately use a simulated camera
with biased pointing and a known lens, then check a second sky direction.

Before claiming optical accuracy, test actual iPhone Safari and Android Chrome
outdoors over HTTPS. Record device/browser, UTC, observer place and angular
residuals on the Moon and at least two separated bright targets; repeat at the
horizon, near zenith, in portrait/landscape and with roll. Check camera selection,
compass conventions, background/lock cleanup and permission denial/retry. Browser
intrinsic/lens and camera/IMU offsets can still produce visible errors.

## Primary references

- [Device Orientation and Motion](https://www.w3.org/TR/orientation-event/)
- [Media Capture and Streams](https://www.w3.org/TR/mediacapture-streams/)
- [WebKit magnetic-heading source](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/ios/WebCoreMotionManager.mm)
- [NOAA/BGS WMM2025](https://doi.org/10.25921/aqfd-sd83)
- [NOAA WMM2025 fixtures](https://www.ncei.noaa.gov/sites/default/files/2025-02/WMM2025_TEST_VALUES.txt)
- [Catalog provenance](DATA.md)

Never aim binoculars or a telescope at the Sun using this app.
