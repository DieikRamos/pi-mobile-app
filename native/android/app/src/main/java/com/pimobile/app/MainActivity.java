package com.pimobile.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PiBackgroundPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onUserLeaveHint() {
        super.onUserLeaveHint();
        // Still foreground here: start the watcher before Android considers the app backgrounded.
        BackgroundWatchService.startIfConfigured(getApplicationContext());
    }

    @Override
    public void onPause() {
        super.onPause();
        BackgroundWatchService.startIfConfigured(getApplicationContext());
    }

    @Override
    public void onResume() {
        super.onResume();
        BackgroundWatchService.stop(getApplicationContext());
        // Opening the app acknowledges the tray/badge; new finishes notify again.
        BackgroundWatchService.clearNotifications(getApplicationContext());
    }
}
