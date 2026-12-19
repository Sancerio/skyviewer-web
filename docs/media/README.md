# README media

## December 19, 2026

These captures use the production build in an isolated headless Chromium profile, with no camera, motion or GPS access. The desktop viewport was 1440 × 900 and the phone viewport was 390 × 844.

1. Open the [desktop](sky-welcome-desktop.jpg) or [mobile](sky-welcome-mobile.jpg) welcome screen. The sky uses the Orion example. The landscape is decorative.
2. Choose Singapore at 21:20 Singapore device time on December 13, 2026. The [map](sky-map-mobile.jpg) shows the northeast horizon. Search for the [Moon](sky-moon-mobile.jpg) to see the phase and selection ring.
3. Open the Orion example on [desktop](sky-orion-desktop.jpg) or [mobile](sky-orion-mobile.jpg). The time is fixed at 22:00 Adelaide time on December 13, 2026, displayed as 19:30 in the Singapore device time zone. Select a constellation title to search its stars. Use −1h or +1h to change the observing time.

The [mountain foreground](../../src/data/twilight.jpg) was generated with the built-in image generation tool and encoded as JPEG. It appears only on the welcome screen. The [Milky Way](../DATA.md#milky-way-layer) comes from NASA’s celestial map.

<details>
<summary>Landscape generation prompt</summary>

Create a single wide 3:2 cinematic landscape photograph for the lower background of a stargazing app. A dark alpine mountain panorama at the very end of blue hour, photographed from a high ridge. Empty smooth dark midnight indigo sky uniformly filling the top 55% of the image, grading subtly toward muted violet, then a very thin band of dusky peach-gold afterglow near the distant horizon. Absolutely no stars, no galaxy, no moon, no sun, no text or logos, no overlays. Silhouetted layers of uneven ridges recede into fine mist, muted blue atmospheric perspective. Near the right edge, a striking jagged craggy alpine peak with faintly moonlit snow in its creases rises only to mid-height, lower lengthwise ridges lead away to a valley near the center, tiny scattered amber pinpricks of village lights far down in the valley. A dark almost black rocky foreground with a few very tiny silhouetted conifers along the bottom edge. Left half stays understated, very dark low hills and sky. Delicate natural film grain, restrained, elegant, realistic night exposure, rich dark navy blacks. The focus is stillness and depth. No people, no roads in foreground, no bright areas, no visual elements in the empty upper sky.

</details>

## December 13, 2026

The map, target and preview screenshots use the local production build and an isolated headless Chromium profile. The clock was fixed at December 13, 2026, 20:00 Singapore time for reproducibility. The Singapore preset supplies coordinates. No GPS, camera or motion permission was used. The views are 390 × 844, 844 × 390 and 1280 × 800 CSS pixels. Select Sirius and choose the suggested time to reproduce the preview. Return to the present and search for the Moon to reproduce the target view.

[Navigation walkthrough](skyviewer-navigation.mp4) is a silent screen recording of the same local build and clock at 390 × 844. It shows city selection, browser-injected pinch and drag gestures, Moon search and information, then a Sirius preview and return to now. The Chromium recording was encoded to H.264 without changing playback speed.

## Earlier walkthrough

[Watch the earlier map walkthrough](setup-walkthrough.mp4)

Captured on 2026-09-24 from app revision `ed231bd` using the managed Codex browser
at a 390 × 844 CSS-pixel viewport. No app code or browser APIs were modified.
The public London city preset was used; no device location, camera or motion
permission was requested.

- `setup.jpg`: first-visit startup with automatic location and camera-free options.
- `location.jpg`: current location picker with presets and coordinate inputs.
- `sky-map.jpg`: camera-free London sky, explicitly labelled as not camera-aligned.
- `object-details.jpg`: Jupiter information in the camera-free flow.
- `setup-walkthrough.gif` / `.mp4`: the same 22-second, silent walkthrough,
  assembled from actual browser screenshots at two frames per second. Frames
  hold each step for readability; this is not a continuous real-time recording.

Sequence: startup → location picker → choose London → Explore without camera →
search Jupiter → select Jupiter → Information.

The preview shows real map rendering, search and information. It does not show
live camera capture, hardware permission prompts or sensor alignment, and is not
an outdoor accuracy test. A full AR recording still requires a physical phone.

To refresh: run `npm run dev`, capture these steps in a managed browser at the same
viewport, allow sheets to settle before capture, and encode with FFmpeg. Update
the README caption and provenance when the demonstrated flow changes. Images in
`docs/screenshots` belong to an older interface and are not used in this preview.

## Guided map and place search

The December 13, 2026 update adds screenshots from a local production build, using headless Chromium at 390 × 844, 844 × 390 and 1280 × 800 CSS pixels. No hardware permissions were used. [City search](sky-390-oman.jpg) and [highlights](sky-390-browse.jpg) use a fixed December 13 clock at 20:00 Singapore time. The [phone](sky-390-example.jpg) and [desktop](sky-1280-example.jpg) Rigel views use the public Adelaide example. The device clock displays 19:30 in Singapore, the same instant as 22:00 in Adelaide. [Landscape startup](sky-844-start.jpg) shows both entry points.

The [phone](ui390home.jpg) and [desktop](ui1280home.jpg) launch screens and [Orion demo](ui390demo.jpg) were captured on December 14, 2026, from a local production build in isolated Chromium at 390 × 844 and 1280 × 800. The launch art depicts Orion over an illustrated landscape. The demo uses the Adelaide story’s date and time and requires no device permissions.
