package app.daymark.routine;

import android.provider.Settings;

final class Edition {
    static final String ACTION="service";
    static final String SETTINGS=Settings.ACTION_ACCESSIBILITY_SETTINGS;
    static boolean connected() { return Shield.connected; }
}
