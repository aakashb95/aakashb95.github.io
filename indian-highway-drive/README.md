# Overtake

Open [dist/index.html](dist/index.html) in a browser with WebGL 2. The single file works offline. To rebuild it from this directory, run `npm ci`, `npm test` and `npm run build`.

## Play on a phone

Run `npm run phone` in this directory. Connect the phone and computer to the same Wi-Fi network and open the printed address in the phone browser. Only the game is served. Press Ctrl+C to stop sharing it.

Keep the phone upright. The car accelerates gently to about 76 km/h. Drag anywhere on the driving view to steer with one thumb. Push up to accelerate or pull down to brake. Drag diagonally to steer while changing speed. Lift your thumb to straighten the wheels and resume cruising. Tap the horn to ask the nearest driver ahead to move over. Some drivers ignore you. Others wait a moment and check the next lane before moving.

Tap the expand icon to enter full screen when the browser supports it. In the blog, the game can also expand to fill the tab. In iPhone Safari, choose Hide Toolbar from the page menu for more space. To play without browser bars, tap Share, choose Add to Home Screen, turn on Open as Web App and launch the game from its icon.

Run `npx playwright install chromium` once and `npm run test:phone` to check the standalone build with simulated touch input.

## Embed in a blog post

The Astro site serves the same offline build at `/embeds/indian-highway-drive.html`. Rebuild the game after changing its source. Paste this into a Markdown post.

```html
<iframe src="/embeds/indian-highway-drive.html" title="Drive on NH 48 from Kolhapur to Karad" loading="lazy" allowfullscreen style="display:block;width:100%;height:clamp(420px,56vw,490px);max-height:78svh;border:0;border-radius:8px"></iframe>

<a href="/embeds/indian-highway-drive.html" target="_blank" rel="noopener">Play in a new tab</a>
```

## Drive on a computer

Press Space to start, pause or resume.

- Hold Left or Right to steer. Tap for a small correction. Release to straighten the wheels wherever you are on the road.
- Hold Up to accelerate and Down to brake. Release both to coast. You can also use WASD.
- Press M or tap the speaker for sound. Press H or tap Horn to switch sound on and honk.
- Pause to see your distance, passes and collisions. Restart generates a new drive.

The three mirrors show traffic behind you. Faster cars can pull out and pass you. Hold a steering key to signal a lane change. The green arrow flashes at least three times and ticks when sound is on. A quick tap makes a small correction without signalling.

Expect stretches of open road between groups of trucks, buses, goods tempos, motorcycles, hatchbacks and taxis. Other drivers can cut in front of you when two trucks leave a gap. Traffic queues on the service roads, which vary from 1.25 to 1.5 lanes wide. Each diversion runs for 260 metres including the bends. You can use the lighter gravel shoulder on the left to pass a queue. Vehicles spread out again when the highway opens up.

The map follows your position on the road. The blue line takes you left around construction and back to the highway. The dashed orange line marks the closed section. Watch for potholes and rumble strips near junctions.

You control braking and overtaking. A collision knocks the car off line or costs you speed. You can steer away immediately. There is no timer or finish line.

## Road and sound

December driving footage and photos informed the cockpit and scenery. The game contains no personal photos or recordings. The highway is a fictionalised version of the [NH 48 corridor through Kolhapur and Karad](https://nhai.gov.in/nhai/sites/default/files/StateWiseLengthNHsIndia.pdf#page=15). The signs draw on [Indian road drawings](https://bsrdcl.bihar.gov.in/bsrdcl_old/Document/211.pdf#page=65). The game generates speed limits, diversions and distances for each drive.

The browser generates engine noise, tyre sounds, gravel, impacts, indicator clicks and horns. The horn pitches draw on [Roots horn specifications](https://www.rootsautomotives.com/truck-products/). A generated diesel sound plays as you overtake. Sound starts muted.

## How the game runs

The game advances in steps of at most 1/120 second. Steering moves the car across the road while the forward view follows the road's bends. Vehicles have collision shapes that turn with them. The tractor and both trailers have separate shapes. Impact speed, angle, vehicle mass and the point of contact affect how much speed the car loses and how it turns. Mud slows the recovery from a skid. These are approximations for play. Hard front impacts crease the bonnet and crack the windshield. Restarting repairs the car. A motorcycle that takes a hit tips over and slides to a stop. These effects are visual. The game does not simulate structural damage or injury. Each drive has a random seed that determines the scenery and traffic. The tests include ten scripted five-minute drives with repeated collisions.

Three.js draws the traffic, roadworks, steering wheel and roadside in 3D. Each vehicle shares its model with others of the same type. Wheel rotation follows the distance travelled. Each trailer follows its own hitch. The models share a sheet of textures for metal, fabric, lamps and cane. Nearby vehicles cast shadows from their 3D shapes. The dashboard, vegetation and distant hills use artwork wrapped around geometry. The game makes no network requests.
