package com.blacksword.ultimate;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The web page's two words to the update system: check now, and tell me what
 * version this build is. The panel itself is drawn by {@link UpdateManager}, so
 * it looks the same whichever screen asked for it.
 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {

    @PluginMethod
    public void checkNow(PluginCall call) {
        UpdateManager.get(getContext()).check(true);
        call.resolve();
    }

    @PluginMethod
    public void version(PluginCall call) {
        JSObject answer = new JSObject();
        try {
            android.content.pm.PackageInfo info = getContext().getPackageManager()
                    .getPackageInfo(getContext().getPackageName(), 0);
            answer.put("versionName", info.versionName);
            answer.put("versionCode", androidx.core.content.pm.PackageInfoCompat.getLongVersionCode(info));
        } catch (Exception error) {
            call.reject("Could not read the installed version", error);
            return;
        }
        call.resolve(answer);
    }
}
