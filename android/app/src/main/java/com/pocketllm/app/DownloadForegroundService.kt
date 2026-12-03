package com.pocketllm.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

class DownloadForegroundService : Service() {

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            else -> {
                val modelName = intent?.getStringExtra(EXTRA_MODEL_NAME) ?: "GGUF Model"
                val progress = intent?.getIntExtra(EXTRA_PROGRESS, 0)?.coerceIn(0, 100) ?: 0
                startForeground(NOTIFICATION_ID, buildNotification(modelName, progress))
                return START_STICKY
            }
        }
    }

    private fun buildNotification(modelName: String, progressPct: Int): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("PocketLLM · Downloading $modelName")
            .setContentText("Offline GGUF transfer in progress ($progressPct%)")
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setProgress(100, progressPct, progressPct == 0)
            .build()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Model Downloads",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Background progress for local GGUF model downloads"
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val CHANNEL_ID = "pocketllm_downloads"
        const val NOTIFICATION_ID = 4102
        const val ACTION_START_OR_UPDATE = "com.pocketllm.app.START_OR_UPDATE"
        const val ACTION_STOP = "com.pocketllm.app.STOP"
        const val EXTRA_MODEL_NAME = "model_name"
        const val EXTRA_PROGRESS = "progress_pct"
    }
}
