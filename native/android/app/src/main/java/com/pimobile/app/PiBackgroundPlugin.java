package com.pimobile.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "PiBackground",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class PiBackgroundPlugin extends Plugin {

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(BackgroundWatchService.PREFS, Context.MODE_PRIVATE);
    }

    private boolean notificationsGranted() {
        if (Build.VERSION.SDK_INT < 33) return true;
        return getPermissionState("notifications") == PermissionState.GRANTED;
    }

    @PluginMethod
    public void configure(PluginCall call) {
        String baseUrl = call.getString("baseUrl", "");
        String token = call.getString("token", "");
        prefs()
            .edit()
            .putString("baseUrl", baseUrl == null ? "" : baseUrl)
            .putString("token", token == null ? "" : token)
            .apply();
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        prefs().edit().clear().apply();
        BackgroundWatchService.stop(getContext());
        BackgroundWatchService.clearNotifications(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getCursor(PluginCall call) {
        SharedPreferences store = prefs();
        JSObject result = new JSObject();
        result.put("seq", store.getLong("cursor", 0));
        result.put("hasCursor", store.contains("cursor"));
        call.resolve(result);
    }

    @PluginMethod
    public void setCursor(PluginCall call) {
        Long seq = call.getLong("seq", 0L);
        prefs().edit().putLong("cursor", seq == null ? 0L : seq).apply();
        call.resolve();
    }

    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.isEmpty()) {
            call.reject("Empty URL");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not open the link", error);
        }
    }

    @PluginMethod
    public void notify(PluginCall call) {
        String title = call.getString("title", "Pi Mobile");
        String body = call.getString("body", "");
        String id = call.getString("id", null);
        String sessionId = call.getString("sessionId", null);
        Long seq = call.getLong("seq", -1L);
        BackgroundWatchService.postSessionNotification(
            getContext(),
            title,
            body,
            id,
            sessionId,
            seq == null ? -1L : seq
        );
        call.resolve();
    }

    @PluginMethod
    public void notificationPermission(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", notificationsGranted());
        call.resolve(result);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (notificationsGranted()) {
            JSObject result = new JSObject();
            result.put("granted", true);
            call.resolve(result);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationPermissionCallback");
    }

    @PermissionCallback
    private void notificationPermissionCallback(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", notificationsGranted());
        call.resolve(result);
    }
}
