# Run Screen — Connect IQ data field

A full-screen custom running data field for the Garmin Epix Pro (Gen 2), in all
three case sizes.

## What it shows

```
      ┌─────────────────┐
      │     11:42       │  time of day
      │     24:31       │  elapsed
      │                 │
      │    8:42 /MI     │  smoothed current pace
      │  ─────────────  │
      │  8:51  │  3.24  │  avg pace │ distance
      │  AVG   │  MI    │
      │  152   │  178   │  heart rate │ cadence
      │  BPM   │  SPM   │
      └─────────────────┘
```

A ring around the screen edge is coloured by current heart rate zone, so the
zone reads from peripheral vision without looking at the number.

| Element | Treatment |
|---|---|
| Current pace | Largest font, 15-second rolling average, min/mi |
| Heart rate | Coloured by zone, plus the perimeter ring |
| Cadence | Green ≥ 170 spm, amber 160–169, white below |
| Time of day, labels | Dimmed gray — present but out of the way |

Zone boundaries come from the watch's own running profile
(`UserProfile.getHeartRateZones`), so they follow whatever is configured in
Garmin Connect rather than being hardcoded here.

## Always-on behaviour

When the AMOLED drops to its dimmed always-on state, the field switches to pace,
heart rate and distance only, in muted colours, with the block nudged a few
pixels each minute for burn-in protection.

Connect IQ gives data fields no explicit sleep callback, so the mode is inferred
from how often `onUpdate` is called — roughly 1 Hz awake, much slower dimmed.
The transition therefore lags by one frame. **This is the one thing worth
confirming in the simulator** (Simulation → Always On Display); if your device
firmware simply stops calling `onUpdate` while dimmed, the dimmed layout never
draws and the behaviour is harmless either way.

## Garmin Connect graphs

The field writes two per-second channels and five summary values into the FIT
file:

| FIT field | Type | Appears as |
|---|---|---|
| `smoothed_pace` | float, min/mi | Graph — cleaner than the native jittery pace trace |
| `hr_zone` | uint8 | Graph — a step chart of zone over the run |
| `time_in_z1`…`z5` | uint32, seconds | Activity summary rows |

One tradeoff to be aware of: when you are stopped there is no meaningful pace,
and a FIT record field always emits a value, so the pace channel writes `0.0`
during stops. Those show as dips to zero on the Connect chart. The alternative —
carrying the last valid pace forward — would be quietly wrong, so the honest
zero won.

## Building

Requires the [Connect IQ SDK](https://developer.garmin.com/connect-iq/sdk/) and
a developer key.

```bash
# Build for a specific device
monkeyc -f monkey.jungle -o bin/RunScreen.prg -y /path/to/developer_key -d epix2pro47mm

# Run in the simulator
connectiq                       # start the simulator first
monkeydo bin/RunScreen.prg epix2pro47mm

# Package for sideloading to all three case sizes
monkeyc -e -f monkey.jungle -o bin/RunScreen.iq -y /path/to/developer_key
```

To sideload: copy the `.prg` to `GARMIN/APPS/` on the watch over USB, then on the
watch add the field to a **1-field data screen** — it needs the whole display to
fit seven metrics.

If the field is dropped into a multi-field page instead, the layout scales down
proportionally and the HR ring is suppressed (it only draws when the field owns
all four screen edges).

## Layout notes

All positions are fractions of the field's own width and height rather than
pixel constants, so the same source covers 42mm, 47mm and 51mm. Fonts are chosen
at layout time by walking a size ladder down until one fits its band, which is
what keeps the 42mm case from clipping.

Single metrics sit on the top and bottom arcs where a round screen is narrow;
side-by-side pairs sit in the wide middle band.

## Tuning

| Change | Where |
|---|---|
| Smoothing window | `SMOOTHING_SAMPLES` in `source/RunScreenView.mc` |
| Cadence thresholds | `CADENCE_GOOD` / `CADENCE_FAIR`, same file |
| Zone colours | `COLORS` in `source/HrZones.mc` |
| Band positions | The `Y_*` / `X_*` constants in `source/RunScreenView.mc` |
| Metric (km) units | `Fmt.mc` — `METERS_PER_MILE` and the three formatters |
