// Fixed-window rolling average over speed samples.
//
// Averaging speed and then converting to pace is deliberate: the mean of the
// speed samples over the window equals window distance / window time, which is
// the true pace over that stretch. Averaging the per-sample pace values instead
// would over-weight the slow samples.
class PaceSmoother {

    hidden var mBuf;
    hidden var mSize;
    hidden var mIdx;
    hidden var mCount;
    hidden var mSum;

    function initialize(size) {
        mSize = size;
        mBuf = new [size];
        reset();
    }

    function reset() {
        for (var i = 0; i < mSize; i++) {
            mBuf[i] = 0.0;
        }
        mIdx = 0;
        mCount = 0;
        mSum = 0.0;
    }

    function add(speedMps) {
        var v = (speedMps == null) ? 0.0 : speedMps.toFloat();
        if (mCount == mSize) {
            mSum -= mBuf[mIdx];
        } else {
            mCount++;
        }
        mBuf[mIdx] = v;
        mSum += v;
        mIdx = (mIdx + 1) % mSize;
    }

    function average() {
        if (mCount == 0) {
            return 0.0;
        }
        return mSum / mCount;
    }
}
