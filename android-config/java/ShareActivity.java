package com.offorodo.space;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.WindowManager;

/** Target of "Save to Bookmarks" and "Save to Reading" in the share sheet, and "Save to Note" on selected text; shows no screen. */
public class ShareActivity extends Activity {
    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        // Let touches go through to the app underneath while the link is being saved.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
        Intent intent = getIntent();
        boolean selection = Intent.ACTION_PROCESS_TEXT.equals(intent.getAction());
        if (state != null || !(selection || Intent.ACTION_SEND.equals(intent.getAction()))
                || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            finish();
            return;
        }
        if (selection) {
            CharSequence picked = intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
            String text = picked == null ? "" : picked.toString().trim();
            if (text.isEmpty()) {
                finish();
                return;
            }
            show(Outbox.noteTitle(text));
            Outbox.addNote(getApplicationContext(), text, closeIfQuiet);
            return;
        }
        String url = Outbox.find(intent.getStringExtra(Intent.EXTRA_TEXT));
        if (url.isEmpty()) {
            show("");
            pill.result("No link found in what you shared.");
            return;
        }
        boolean bookmark = intent.getComponent().getClassName().endsWith(".ToBookmarks");
        String title = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        show(title == null || title.isEmpty() ? url : title);
        Outbox.add(getApplicationContext(), url, title == null ? "" : title, bookmark, closeIfQuiet);
    }

    private Pill pill;
    private Outbox.Screen screen;
    /** Closes the screen if no result reached it; otherwise the card closes it after showing. */
    private final Runnable closeIfQuiet = new Runnable() {
        @Override public void run() { if (!pill.isLeaving()) finish(); }
    };

    private void show(String preview) {
        pill = new Pill(this, preview);
        screen = new Outbox.Screen() {
            @Override public void result(String text) { pill.result(text); }
        };
        Outbox.screen = screen;
    }

    @Override
    protected void onDestroy() {
        if (Outbox.screen == screen) Outbox.screen = null;
        super.onDestroy();
    }
}
