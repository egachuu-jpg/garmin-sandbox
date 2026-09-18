using Toybox.System;

// Value formatting. Everything here is imperial: min/mi and miles.
module Fmt {

    const METERS_PER_MILE = 1609.344;
    const BLANK = "--:--";

    // Speed in m/s to "M:SS" per mile. Anything slower than a 60:00 mile
    // (or a near-stop) reads as blank rather than a wild number.
    function pace(speedMps) {
        if (speedMps == null || speedMps < 0.28) {
            return BLANK;
        }
        var secPerMile = METERS_PER_MILE / speedMps;
        if (secPerMile > 3599.0) {
            return BLANK;
        }
        var m = (secPerMile / 60).toNumber();
        var s = (secPerMile - (m * 60) + 0.5).toNumber();
        if (s >= 60) {
            m += 1;
            s = 0;
        }
        return m.format("%d") + ":" + s.format("%02d");
    }

    // Speed in m/s to decimal minutes per mile, for the FIT record. 8:42 -> 8.70.
    // Null when there is no meaningful pace, so the graph gaps instead of spiking.
    function paceDecimal(speedMps) {
        if (speedMps == null || speedMps < 0.28) {
            return null;
        }
        var minPerMile = (METERS_PER_MILE / speedMps) / 60.0;
        if (minPerMile > 60.0) {
            return null;
        }
        return minPerMile;
    }

    function miles(meters) {
        if (meters == null) {
            return "0.00";
        }
        return (meters / METERS_PER_MILE).format("%.2f");
    }

    // Milliseconds to "M:SS", rolling over to "H:MM:SS" past an hour.
    function duration(ms) {
        if (ms == null) {
            return BLANK;
        }
        var total = ms / 1000;
        var h = total / 3600;
        var m = (total % 3600) / 60;
        var s = total % 60;
        if (h > 0) {
            return h.format("%d") + ":" + m.format("%02d") + ":" + s.format("%02d");
        }
        return m.format("%d") + ":" + s.format("%02d");
    }

    function clock() {
        var t = System.getClockTime();
        var h = t.hour;
        if (!System.getDeviceSettings().is24Hour) {
            h = h % 12;
            if (h == 0) {
                h = 12;
            }
        }
        return h.format("%d") + ":" + t.min.format("%02d");
    }

    function integer(value) {
        if (value == null || value <= 0) {
            return "--";
        }
        return value.format("%d");
    }
}
