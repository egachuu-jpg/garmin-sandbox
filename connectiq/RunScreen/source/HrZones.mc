using Toybox.UserProfile;
using Toybox.Graphics;

// Heart rate zones read from the watch's own running profile, so they track
// whatever the athlete has configured in Garmin Connect.
module HrZones {

    // [z1 floor, z2 floor, z3 floor, z4 floor, z5 floor, max]
    var bounds = null;

    var COLORS = [
        0x555555,  // below zone 1
        0x9E9E9E,  // Z1 warm up
        0x3F9FFF,  // Z2 easy
        0x24C24C,  // Z3 aerobic
        0xFF9000,  // Z4 threshold
        0xFF2020   // Z5 max
    ];

    function load() {
        try {
            bounds = UserProfile.getHeartRateZones(UserProfile.HR_ZONE_SPORT_RUNNING);
        } catch (e) {
            bounds = null;
        }
    }

    // 1..5, or 0 when below zone 1 / no HR / no configured zones.
    function zoneFor(hr) {
        if (hr == null || hr <= 0 || bounds == null || bounds.size() < 6) {
            return 0;
        }
        for (var z = 5; z >= 1; z--) {
            if (hr >= bounds[z - 1]) {
                return z;
            }
        }
        return 0;
    }

    function color(zone) {
        if (zone < 0 || zone >= COLORS.size()) {
            return Graphics.COLOR_WHITE;
        }
        return COLORS[zone];
    }

    // Same hues at roughly half luminance, for the dimmed always-on screen.
    function dimColor(zone) {
        var c = color(zone);
        var r = ((c >> 16) & 0xFF) / 2;
        var g = ((c >> 8) & 0xFF) / 2;
        var b = (c & 0xFF) / 2;
        return (r << 16) | (g << 8) | b;
    }
}
