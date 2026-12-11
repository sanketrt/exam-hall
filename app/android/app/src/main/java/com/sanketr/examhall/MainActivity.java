package com.sanketr.examhall;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.appcompat.app.AlertDialog;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {

    private static final String CRASH_FILE = "last-crash.txt";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        recordCrashes();
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // If the page's renderer dies (a crash, or Android reclaiming memory), restart the game instead of closing the app.
        bridge.addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                boolean crashed = Build.VERSION.SDK_INT >= 26 && detail.didCrash();
                writeLog("The game page " + (crashed ? "crashed" : "was closed by Android to free memory") + " and was restarted.");
                startActivity(new Intent(MainActivity.this, MainActivity.class));
                finish();
                return true;
            }
        });
        showLastCrash();
    }

    // Save the details of any crash, so the app can show them next time it opens.
    private void recordCrashes() {
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, err) -> {
            StringWriter sw = new StringWriter();
            err.printStackTrace(new PrintWriter(sw));
            writeLog("Exam Hall " + version() + ", Android " + Build.VERSION.RELEASE + ", " + Build.MODEL + "\n" + sw);
            if (prev != null) prev.uncaughtException(thread, err);
        });
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    private void writeLog(String text) {
        try (FileOutputStream out = new FileOutputStream(new File(getFilesDir(), CRASH_FILE))) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {}
    }

    private void showLastCrash() {
        File f = new File(getFilesDir(), CRASH_FILE);
        if (!f.exists()) return;
        String text;
        try (FileInputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            for (int n; (n = in.read(b)) > 0; ) buf.write(b, 0, n);
            text = buf.toString("UTF-8");
        } catch (Exception e) {
            return;
        } finally {
            f.delete();
        }
        final String report = text;
        new AlertDialog.Builder(this)
            .setTitle("Exam Hall closed unexpectedly")
            .setMessage("Copy these details and send them to the developer:\n\n" + (report.length() > 1800 ? report.substring(0, 1800) + "…" : report))
            .setPositiveButton("Copy", (d, w) -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Exam Hall crash", report));
            })
            .setNegativeButton("Close", null)
            .show();
    }
}
