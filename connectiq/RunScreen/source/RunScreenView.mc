using Toybox.Activity;
using Toybox.FitContributor;
using Toybox.Graphics;
using Toybox.System;
using Toybox.WatchUi;

class RunScreenView extends WatchUi.DataField {

    // 15 one-second samples. Long enough to kill GPS jitter, short enough that
    // a deliberate surge still shows up within a few strides.
    const SMOOTHING_SAMPLES = 15;

    const CADENCE_GOOD = 170;
    const CADENCE_FAIR = 160;

    const COLOR_DIM = 0x6E6E6E;
    const COLOR_RULE = 0x303030;
    const COLOR_CAD_GOOD = 0x24C24C;
    const COLOR_CAD_FAIR = 0xFF9000;

    // Band centres and column centres, as fractions of the field's own
    // dimensions, so the same layout holds across the 42/47/51mm cases and
    // degrades sanely if the field is dropped into a multi-field page.
    const Y_CLOCK = 0.130;
    const Y_ELAPSED = 0.235;
    const Y_PACE = 0.420;
    const Y_RULE = 0.545;
    const Y_ROW1 = 0.645;
    const Y_ROW2 = 0.820;
    const X_LEFT = 0.290;
    const X_RIGHT = 0.710;

    hidden var mSmoother;

    hidden var mSmoothSpeed;
    hidden var mAvgSpeed;
    hidden var mDistance;
    hidden var mElapsedMs;
    hidden var mHeartRate;
    hidden var mCadence;
    hidden var mZone;

    hidden var mZoneSeconds;

    hidden var mFitPace;
    hidden var mFitZone;
    hidden var mFitZoneTime;

    hidden var mCx;
    hidden var mCy;
    hidden var mRingRadius;
    hidden var mRingWidth;
    hidden var mFullScreen;

    // Pixel geometry, resolved once in onLayout.
    hidden var mYClock;
    hidden var mYElapsed;
    hidden var mYPace;
    hidden var mYRule;
    hidden var mYRow1;
    hidden var mYRow2;
    hidden var mXLeft;
    hidden var mXRight;
    hidden var mRuleHalf;
    hidden var mVRuleTop;
    hidden var mVRuleBottom;
    hidden var mUnitGap;
    hidden var mUnitDrop;
    hidden var mLabelDrop;
    hidden var mLowPowerY;

    hidden var mFontHero;
    hidden var mFontElapsed;
    hidden var mFontValue;
    hidden var mFontSmall;
    hidden var mFontLowPower;

    hidden var mLastDrawMs;
    hidden var mLowPower;
    hidden var mBurnInProtect;

    function initialize() {
        DataField.initialize();

        mSmoother = new PaceSmoother(SMOOTHING_SAMPLES);
        mSmoothSpeed = 0.0;
        mAvgSpeed = null;
        mDistance = null;
        mElapsedMs = null;
        mHeartRate = null;
        mCadence = null;
        mZone = 0;
        mZoneSeconds = [0, 0, 0, 0, 0, 0];

        mLowPower = false;
        mLastDrawMs = null;

        var settings = System.getDeviceSettings();
        mBurnInProtect = (settings has :requiresBurnInProtection)
            ? settings.requiresBurnInProtection
            : false;

        HrZones.load();
        createFitFields();
    }

    hidden function createFitFields() {
        mFitPace = createField("smoothed_pace", 0, FitContributor.DATA_TYPE_FLOAT, {
            :mesgType => FitContributor.MESG_TYPE_RECORD,
            :units => "min/mi"
        });
        mFitPace.setData(0.0);

        mFitZone = createField("hr_zone", 1, FitContributor.DATA_TYPE_UINT8, {
            :mesgType => FitContributor.MESG_TYPE_RECORD,
            :units => "zone"
        });
        mFitZone.setData(0);

        mFitZoneTime = new [5];
        for (var i = 0; i < 5; i++) {
            mFitZoneTime[i] = createField("time_in_z" + (i + 1), 2 + i, FitContributor.DATA_TYPE_UINT32, {
                :mesgType => FitContributor.MESG_TYPE_SESSION,
                :units => "s"
            });
            mFitZoneTime[i].setData(0);
        }
    }

    function onLayout(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();

        mCx = w / 2;
        mCy = h / 2;

        var flags = getObscurityFlags();
        var allEdges = WatchUi.OBSCURE_LEFT | WatchUi.OBSCURE_RIGHT
            | WatchUi.OBSCURE_TOP | WatchUi.OBSCURE_BOTTOM;
        mFullScreen = (flags == allEdges);

        mRingWidth = (h * 0.022).toNumber();
        if (mRingWidth < 4) {
            mRingWidth = 4;
        }
        var shortSide = (w < h) ? w : h;
        mRingRadius = (shortSide / 2) - mRingWidth;

        mYClock = (h * Y_CLOCK).toNumber();
        mYElapsed = (h * Y_ELAPSED).toNumber();
        mYPace = (h * Y_PACE).toNumber();
        mYRule = (h * Y_RULE).toNumber();
        mYRow1 = (h * Y_ROW1).toNumber();
        mYRow2 = (h * Y_ROW2).toNumber();
        mXLeft = (w * X_LEFT).toNumber();
        mXRight = (w * X_RIGHT).toNumber();
        mRuleHalf = (w * 0.32).toNumber();
        mVRuleTop = (h * (Y_ROW1 - 0.05)).toNumber();
        mVRuleBottom = (h * (Y_ROW2 + 0.06)).toNumber();
        mUnitGap = (w * 0.015).toNumber();
        mLowPowerY = [(h * 0.33).toNumber(), (h * 0.55).toNumber(), (h * 0.72).toNumber()];

        var numbers = [
            Graphics.FONT_NUMBER_THAI_HOT,
            Graphics.FONT_NUMBER_HOT,
            Graphics.FONT_NUMBER_MEDIUM,
            Graphics.FONT_NUMBER_MILD,
            Graphics.FONT_LARGE,
            Graphics.FONT_MEDIUM,
            Graphics.FONT_SMALL,
            Graphics.FONT_TINY,
            Graphics.FONT_XTINY
        ];

        // The hero can grow until it would collide with the rule below it.
        mFontHero = pickFont(dc, numbers, h * (Y_RULE - Y_PACE) * 2.0);
        mFontElapsed = pickFont(dc, numbers, h * 0.16);
        mFontValue = pickFont(dc, numbers, h * 0.12);
        mFontLowPower = pickFont(dc, numbers, h * 0.18);
        mFontSmall = Graphics.FONT_XTINY;

        mUnitDrop = (dc.getFontHeight(mFontHero) * 0.22).toNumber();
        mLabelDrop = (dc.getFontHeight(mFontValue) * 0.62).toNumber();
    }

    hidden function pickFont(dc, ladder, maxHeight) {
        for (var i = 0; i < ladder.size(); i++) {
            if (dc.getFontHeight(ladder[i]) <= maxHeight) {
                return ladder[i];
            }
        }
        return ladder[ladder.size() - 1];
    }

    function compute(info) {
        var running = (info has :timerState) && (info.timerState == Activity.TIMER_STATE_ON);

        // Only feed the window while the timer runs, so a pause holds the last
        // real pace instead of decaying it toward zero.
        if (running) {
            mSmoother.add(info.currentSpeed);
        }
        mSmoothSpeed = mSmoother.average();

        mAvgSpeed = (info has :averageSpeed) ? info.averageSpeed : null;
        mDistance = (info has :elapsedDistance) ? info.elapsedDistance : null;
        mElapsedMs = (info has :timerTime) ? info.timerTime : null;
        mHeartRate = (info has :currentHeartRate) ? info.currentHeartRate : null;
        mCadence = (info has :currentCadence) ? info.currentCadence : null;

        mZone = HrZones.zoneFor(mHeartRate);

        if (running) {
            var decimal = Fmt.paceDecimal(mSmoothSpeed);
            mFitPace.setData(decimal == null ? 0.0 : decimal);
            mFitZone.setData(mZone);

            if (mZone >= 1 && mZone <= 5) {
                mZoneSeconds[mZone] += 1;
                mFitZoneTime[mZone - 1].setData(mZoneSeconds[mZone]);
            }
        }
    }

    function onTimerReset() {
        mSmoother.reset();
        mZoneSeconds = [0, 0, 0, 0, 0, 0];
        for (var i = 0; i < 5; i++) {
            mFitZoneTime[i].setData(0);
        }
    }

    function onUpdate(dc) {
        trackPowerMode();

        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();

        if (mLowPower) {
            drawLowPower(dc);
        } else {
            drawFull(dc);
        }
    }

    // Data fields get no explicit sleep callback, so infer the mode from the
    // callback cadence: ~1 Hz while the screen is awake, far slower once the
    // AMOLED drops to always-on. Costs one frame of lag on the transition.
    hidden function trackPowerMode() {
        var now = System.getTimer();
        if (mLastDrawMs != null) {
            var gap = now - mLastDrawMs;
            if (gap > 2000) {
                mLowPower = true;
            } else if (gap < 1500) {
                mLowPower = false;
            }
        }
        mLastDrawMs = now;
    }

    hidden function drawFull(dc) {
        if (mFullScreen && mZone > 0) {
            dc.setPenWidth(mRingWidth);
            dc.setColor(HrZones.color(mZone), Graphics.COLOR_TRANSPARENT);
            dc.drawCircle(mCx, mCy, mRingRadius);
            dc.setPenWidth(1);
        }

        dc.setColor(COLOR_DIM, Graphics.COLOR_TRANSPARENT);
        dc.drawText(mCx, mYClock, mFontSmall, Fmt.clock(), centered());

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(mCx, mYElapsed, mFontElapsed, Fmt.duration(mElapsedMs), centered());

        drawHeroPace(dc);

        dc.setColor(COLOR_RULE, Graphics.COLOR_TRANSPARENT);
        dc.drawLine(mCx - mRuleHalf, mYRule, mCx + mRuleHalf, mYRule);
        dc.drawLine(mCx, mVRuleTop, mCx, mVRuleBottom);

        drawCell(dc, mXLeft, mYRow1, Fmt.pace(mAvgSpeed), "AVG", Graphics.COLOR_WHITE);
        drawCell(dc, mXRight, mYRow1, Fmt.miles(mDistance), "MI", Graphics.COLOR_WHITE);
        drawCell(dc, mXLeft, mYRow2, Fmt.integer(mHeartRate), "BPM", HrZones.color(mZone));
        drawCell(dc, mXRight, mYRow2, Fmt.integer(mCadence), "SPM", cadenceColor());
    }

    // Pace number and its unit are laid out as one block so the pair stays
    // optically centred no matter how wide the number is.
    hidden function drawHeroPace(dc) {
        var text = Fmt.pace(mSmoothSpeed);

        var textWidth = dc.getTextWidthInPixels(text, mFontHero);
        var unitWidth = dc.getTextWidthInPixels("/MI", mFontSmall);
        var left = mCx - ((textWidth + mUnitGap + unitWidth) / 2);

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(left, mYPace, mFontHero, text,
            Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);

        dc.setColor(COLOR_DIM, Graphics.COLOR_TRANSPARENT);
        dc.drawText(left + textWidth + mUnitGap, mYPace + mUnitDrop, mFontSmall, "/MI",
            Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    hidden function drawCell(dc, x, y, value, label, color) {
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, mFontValue, value, centered());

        dc.setColor(COLOR_DIM, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y + mLabelDrop, mFontSmall, label, centered());
    }

    // Pace, HR and distance only, in dimmed colour, nudged a few pixels each
    // minute so nothing sits on the same AMOLED pixels for a whole run.
    hidden function drawLowPower(dc) {
        var shift = 0;
        if (mBurnInProtect) {
            shift = (System.getClockTime().min % 7) - 3;
        }
        var x = mCx + shift;

        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, mLowPowerY[0] + shift, mFontLowPower, Fmt.pace(mSmoothSpeed), centered());

        dc.setColor(HrZones.dimColor(mZone), Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, mLowPowerY[1] + shift, mFontValue, Fmt.integer(mHeartRate), centered());

        dc.setColor(COLOR_DIM, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, mLowPowerY[2] + shift, mFontValue, Fmt.miles(mDistance), centered());
    }

    hidden function cadenceColor() {
        if (mCadence == null || mCadence <= 0) {
            return COLOR_DIM;
        }
        if (mCadence >= CADENCE_GOOD) {
            return COLOR_CAD_GOOD;
        }
        if (mCadence >= CADENCE_FAIR) {
            return COLOR_CAD_FAIR;
        }
        return Graphics.COLOR_WHITE;
    }

    hidden function centered() {
        return Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
    }
}
