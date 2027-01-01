package com.offorodo.space;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.OvershootInterpolator;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/** The small pill at the bottom of the screen that says how saving went. */
final class Pill {
    private final Activity screen;
    private final LinearLayout card;
    private final ProgressBar spinner;
    private final TextView badge, headline;
    private final Runnable leave = new Runnable() {
        @Override public void run() {
            card.animate().translationY(dp(40)).alpha(0f).setDuration(220).setInterpolator(new DecelerateInterpolator())
                    .withEndAction(new Runnable() {
                        @Override public void run() {
                            screen.finish();
                            screen.overridePendingTransition(0, 0);
                        }
                    });
        }
    };
    private boolean leaving;

    Pill(Activity screen) {
        this.screen = screen;
        card = new LinearLayout(screen);
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setPadding(dp(8), dp(7), dp(14), dp(7));
        GradientDrawable glass = new GradientDrawable();
        glass.setColor(Color.parseColor("#F21C1C1E"));
        glass.setCornerRadius(dp(24));
        glass.setStroke(dp(1), Color.parseColor("#26FFFFFF"));
        card.setBackground(glass);
        card.setElevation(dp(6));

        FrameLayout icon = new FrameLayout(screen);
        spinner = new ProgressBar(screen);
        spinner.setIndeterminateTintList(ColorStateList.valueOf(Color.WHITE));
        icon.addView(spinner, new FrameLayout.LayoutParams(dp(16), dp(16), Gravity.CENTER));
        badge = text(12, Color.parseColor("#101012"));
        badge.setGravity(Gravity.CENTER);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setVisibility(View.GONE);
        icon.addView(badge, new FrameLayout.LayoutParams(dp(22), dp(22), Gravity.CENTER));
        card.addView(icon, new LinearLayout.LayoutParams(dp(22), dp(22)));

        headline = text(13, Color.WHITE);
        headline.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        headline.setMaxWidth(dp(240));
        headline.setMaxLines(2);
        headline.setEllipsize(TextUtils.TruncateAt.END);
        headline.setText("Saving…");
        LinearLayout.LayoutParams beside = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        beside.leftMargin = dp(8);
        card.addView(headline, beside);

        FrameLayout root = new FrameLayout(screen);
        root.setClipChildren(false);
        root.setClipToPadding(false);
        FrameLayout.LayoutParams bottom = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        bottom.setMargins(dp(16), 0, dp(16), dp(88));
        root.addView(card, bottom);
        screen.setContentView(root);

        card.setAlpha(0f);
        card.setTranslationY(dp(48));
        card.animate().translationY(0).alpha(1f).setDuration(380).setInterpolator(new OvershootInterpolator(1.2f));
    }

    /** Shows the outcome with a tick or a warning mark, then slides away. */
    void result(String message) {
        boolean saved = message.startsWith("Saved");
        headline.setText(message.endsWith(".") ? message.substring(0, message.length() - 1) : message);
        spinner.setVisibility(View.GONE);
        GradientDrawable circle = new GradientDrawable();
        circle.setShape(GradientDrawable.OVAL);
        circle.setColor(Color.parseColor(saved ? "#8FD6A0" : "#F2C166"));
        badge.setBackground(circle);
        badge.setText(saved ? "✓" : "!");
        badge.setVisibility(View.VISIBLE);
        badge.setScaleX(0f);
        badge.setScaleY(0f);
        badge.animate().scaleX(1f).scaleY(1f).setDuration(340).setInterpolator(new OvershootInterpolator(2.5f));
        card.removeCallbacks(leave);
        card.postDelayed(leave, saved ? 1500 : 3200);
        leaving = true;
    }

    /** True once a result is showing; the screen then closes by itself. */
    boolean isLeaving() { return leaving; }

    private TextView text(int size, int color) {
        TextView view = new TextView(screen);
        view.setTextSize(size);
        view.setTextColor(color);
        return view;
    }

    private int dp(int value) { return Math.round(value * screen.getResources().getDisplayMetrics().density); }
}
