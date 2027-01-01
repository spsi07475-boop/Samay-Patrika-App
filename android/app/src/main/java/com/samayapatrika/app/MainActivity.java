package com.samayapatrika.app;

import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final long EXIT_BACK_INTERVAL_MS = 2000L;
    private long lastBackPressAt = 0L;
    private Toast exitToast = null;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(NativeSharePlugin.class);
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    handleExitBackPress("Press back again to exit");
                    return;
                }

                webView.evaluateJavascript(
                    "(function(){try{return typeof window.__samayaHandleBack==='function'?String(window.__samayaHandleBack()):'exit';}catch(e){return 'exit';}})()",
                    value -> {
                        if ("\"handled\"".equals(value)) {
                            lastBackPressAt = 0L;
                            return;
                        }
                        if ("\"exit_kn\"".equals(value)) {
                            handleExitBackPress("ನಿರ್ಗಮಿಸಲು ಮತ್ತೊಮ್ಮೆ ಬ್ಯಾಕ್ ಒತ್ತಿರಿ");
                            return;
                        }
                        handleExitBackPress("Press back again to exit");
                    }
                );
            }
        });
    }

    private void handleExitBackPress(String message) {
        long now = SystemClock.elapsedRealtime();
        if (lastBackPressAt > 0L && now - lastBackPressAt <= EXIT_BACK_INTERVAL_MS) {
            if (exitToast != null) {
                exitToast.cancel();
                exitToast = null;
            }
            finish();
            return;
        }

        lastBackPressAt = now;
        if (exitToast != null) {
            exitToast.cancel();
        }
        exitToast = Toast.makeText(this, message, Toast.LENGTH_SHORT);
        exitToast.show();
    }

    @Override
    public void onDestroy() {
        if (exitToast != null) {
            exitToast.cancel();
            exitToast = null;
        }
        super.onDestroy();
    }
}
