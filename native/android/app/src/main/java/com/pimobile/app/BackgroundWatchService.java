package com.pimobile.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Foreground service that keeps watching the hub while the app is in the
 * background on Android. The pi sessions themselves run on the computer
 * (owned by the hub); this service just polls the hub's notification queue
 * and posts a system notification when a session finishes.
 */
public class BackgroundWatchService extends Service {
    static final String PREFS = "pi_mobile_bg";
    static final String CHANNEL_SESSIONS = "pi_mobile_sessions";
    static final String CHANNEL_ONGOING = "pi_mobile_ongoing";
    private static final String TAG = "PiBackground";
    private static final int ONGOING_ID = 4020;
    private static final int SESSION_NOTIFY_BASE = 4100;
    private static final long POLL_INTERVAL_MS = 3000L;

    private volatile boolean running = false;
    private Thread worker;
    private HttpURLConnection activeConnection;

    public static void startIfConfigured(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String baseUrl = prefs.getString("baseUrl", "");
        String token = prefs.getString("token", "");
        if (baseUrl == null || baseUrl.isEmpty() || token == null || token.isEmpty()) return;
        try {
            Intent intent = new Intent(context, BackgroundWatchService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent);
            } else {
                context.startService(intent);
            }
        } catch (Exception error) {
            Log.w(TAG, "could not start background watcher: " + error.getMessage());
        }
    }

    public static void stop(Context context) {
        try {
            context.stopService(new Intent(context, BackgroundWatchService.class));
        } catch (Exception ignored) {
            /* not running */
        }
    }

    private static int notificationIdFor(String key, long fallback) {
        long value = key != null && !key.isEmpty() ? key.hashCode() : fallback;
        return SESSION_NOTIFY_BASE + (int) (Math.abs(value) % 90000L);
    }

    private static PendingIntent openAppIntent(Context context, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel sessions = new NotificationChannel(
            CHANNEL_SESSIONS,
            "Pi sessions",
            NotificationManager.IMPORTANCE_HIGH
        );
        sessions.setDescription("Alerts when a pi session finishes");
        manager.createNotificationChannel(sessions);

        NotificationChannel ongoing = new NotificationChannel(
            CHANNEL_ONGOING,
            "Pi Mobile in the background",
            NotificationManager.IMPORTANCE_LOW
        );
        ongoing.setDescription("Watching sessions while the app is in the background");
        ongoing.setShowBadge(false);
        manager.createNotificationChannel(ongoing);
    }

    private static Notification.Builder baseBuilder(Context context, String channelId) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return new Notification.Builder(context, channelId);
        }
        return new Notification.Builder(context);
    }

    public static void postSessionNotification(Context context, String title, String body, String id) {
        postSessionNotification(context, title, body, id, null, -1L);
    }

    /**
     * The foreground WebSocket and the background poller can race on the same
     * finish. Serialise posting, collapse every session into one notification,
     * and skip an exact notification id that was already posted.
     */
    static synchronized void postSessionNotification(
        Context context,
        String title,
        String body,
        String id,
        String sessionId,
        long seq
    ) {
        try {
            ensureChannels(context);
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;
            String safeTitle = (title == null || title.isEmpty()) ? "Pi Mobile" : title;
            String safeBody = body == null ? "" : body;
            String notificationKey = (id != null && !id.isEmpty())
                ? id
                : (seq >= 0 ? "seq:" + seq : null);
            String groupKey = (sessionId != null && !sessionId.isEmpty())
                ? "session:" + sessionId
                : (notificationKey != null ? notificationKey : Long.toString(System.currentTimeMillis()));
            int notifyId = notificationIdFor(groupKey, seq >= 0 ? seq : System.currentTimeMillis());
            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String markerKey = "notified_" + notifyId;
            if (notificationKey != null && notificationKey.equals(prefs.getString(markerKey, ""))) {
                return;
            }
            Notification.Builder builder = baseBuilder(context, CHANNEL_SESSIONS);
            builder
                .setSmallIcon(R.drawable.ic_stat_pi)
                .setContentTitle(safeTitle)
                .setContentText(safeBody)
                .setStyle(new Notification.BigTextStyle().bigText(safeBody))
                .setAutoCancel(true)
                .setContentIntent(openAppIntent(context, notifyId))
                .setCategory(Notification.CATEGORY_STATUS)
                .setPriority(Notification.PRIORITY_HIGH)
                .setDefaults(Notification.DEFAULT_ALL);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) builder.setColor(0xFF8B7CF6);
            manager.notify(notifyId, builder.build());
            if (notificationKey != null) {
                prefs.edit().putString(markerKey, notificationKey).commit();
            }
        } catch (Exception error) {
            Log.w(TAG, "could not post notification: " + error.getMessage());
        }
    }

    static void clearNotifications(Context context) {
        try {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.cancelAll();
        } catch (Exception error) {
            Log.w(TAG, "could not clear notifications: " + error.getMessage());
        }
    }

    private Notification buildOngoingNotification() {
        Notification.Builder builder = baseBuilder(this, CHANNEL_ONGOING);
        builder
            .setSmallIcon(R.drawable.ic_stat_pi)
            .setContentTitle("Pi Mobile")
            .setContentText("Watching your sessions in the background")
            .setOngoing(true)
            .setContentIntent(openAppIntent(this, ONGOING_ID))
            .setCategory(Notification.CATEGORY_SERVICE)
            .setPriority(Notification.PRIORITY_LOW);
        return builder.build();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannels(this);
        try {
            Notification notification = buildOngoingNotification();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(ONGOING_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } else {
                startForeground(ONGOING_ID, notification);
            }
        } catch (Exception error) {
            Log.w(TAG, "could not enter foreground: " + error.getMessage());
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (worker == null || !worker.isAlive()) {
            running = true;
            worker = new Thread(this::pollLoop, "pi-background-watch");
            worker.start();
        }
        return START_NOT_STICKY;
    }

    private void pollLoop() {
        while (running) {
            long delay = POLL_INTERVAL_MS;
            try {
                SharedPreferences prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
                String baseUrl = prefs.getString("baseUrl", "");
                String token = prefs.getString("token", "");
                if (baseUrl == null || baseUrl.isEmpty() || token == null || token.isEmpty()) {
                    Thread.sleep(5000);
                    continue;
                }
                boolean hasCursor = prefs.contains("cursor");
                long cursor = prefs.getLong("cursor", 0);
                String endpoint = baseUrl.replaceAll("/+$", "") + "/notifications?token="
                    + URLEncoder.encode(token, StandardCharsets.UTF_8.name());
                endpoint += hasCursor ? "&after=" + cursor : "&baseline=1";

                activeConnection = (HttpURLConnection) new URL(endpoint).openConnection();
                activeConnection.setConnectTimeout(5000);
                activeConnection.setReadTimeout(10000);
                activeConnection.setRequestProperty("Accept", "application/json");
                int code = activeConnection.getResponseCode();
                if (code == 200) {
                    StringBuilder body = new StringBuilder();
                    try (BufferedReader reader = new BufferedReader(
                        new InputStreamReader(activeConnection.getInputStream(), StandardCharsets.UTF_8)
                    )) {
                        String line;
                        while ((line = reader.readLine()) != null) body.append(line);
                    }
                    JSONObject root = new JSONObject(body.toString());
                    long serverCursor = root.optLong("cursor", cursor);
                    JSONArray list = root.optJSONArray("notifications");
                    if (list != null) {
                        for (int i = 0; i < list.length(); i++) {
                            JSONObject item = list.optJSONObject(i);
                            if (item == null) continue;
                            long seq = item.optLong("seq", 0);
                            if (hasCursor && seq <= cursor) continue;
                            postSessionNotification(
                                this,
                                item.optString("title", "Pi Mobile"),
                                item.optString("body", ""),
                                item.optString("id", "n_" + seq),
                                item.optString("sessionId", ""),
                                seq
                            );
                        }
                    }
                    prefs.edit().putLong("cursor", serverCursor).apply();
                }
            } catch (Exception error) {
                Log.d(TAG, "poll failed: " + error.getMessage());
                delay = 5000L;
            } finally {
                if (activeConnection != null) {
                    activeConnection.disconnect();
                    activeConnection = null;
                }
            }
            try {
                Thread.sleep(delay);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                break;
            }
        }
    }

    @Override
    public void onDestroy() {
        running = false;
        if (activeConnection != null) {
            try {
                activeConnection.disconnect();
            } catch (Exception ignored) {
                /* ignore */
            }
        }
        if (worker != null) worker.interrupt();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Exception ignored) {
            /* ignore */
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
