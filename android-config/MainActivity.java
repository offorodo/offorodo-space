package com.offorodo.space;

import android.os.Build;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleBack();
            }
        });
        useCutoutArea();
        hideStatusBar();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideStatusBar();
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        // Write the sign-in cookie to disk now, so closing the app straight away keeps the session.
        CookieManager.getInstance().flush();
    }

    /*
     * Back never exits the app. The page gets the first say (close a dialog, previous screen) and
     * calls preventDefault. Pages without a handler use WebView history, then the dashboard.
     */
    private void handleBack() {
        WebView web = getBridge() == null ? null : getBridge().getWebView();
        if (web == null) return;
        web.evaluateJavascript(
            "!window.dispatchEvent(new Event('offorodo:back', { cancelable: true }))",
            handled -> {
                if ("true".equals(handled) || web.getUrl() == null) return;
                Uri url = Uri.parse(web.getUrl());
                String path = url.getPath();
                if ("/dashboard".equals(path)) return;
                if ("/login".equals(path)) {
                    moveTaskToBack(true);
                } else if (web.canGoBack()) {
                    web.goBack();
                } else {
                    web.loadUrl(url.getScheme() + "://" + url.getEncodedAuthority() + "/dashboard");
                }
            }
        );
    }

    /* Without this, Android leaves a black strip beside the camera cutout when the status bar is hidden. */
    private void useCutoutArea() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(params);
        }
    }

    private void hideStatusBar() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars());
                controller.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            );
        }
    }
}
