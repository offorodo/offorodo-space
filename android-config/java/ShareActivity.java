package com.offorodo.space;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.WindowManager;

/** Target of "Save to Note", "Save to Bookmarks" and "Save to Reading" in the share sheet, and "Save to Note" on selected text. */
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
        CharSequence raw = intent.getCharSequenceExtra(selection ? Intent.EXTRA_PROCESS_TEXT : Intent.EXTRA_TEXT);
        String text = raw == null ? "" : raw.toString().trim();
        if (text.isEmpty()) {
            finish();
            return;
        }
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        String title = subject == null ? "" : subject.trim();
        String url = Outbox.find(text);
        show();
        // Android offers every share entry for any text, so Bookmarks or Reading without a link saves a note.
        String entry = intent.getComponent().getClassName();
        boolean bookmark = entry.endsWith(".ToBookmarks");
        if (!url.isEmpty() && (bookmark || entry.endsWith(".ToReading"))) {
            Outbox.add(getApplicationContext(), url, title, bookmark, closeIfQuiet);
            return;
        }
        if (!selection && !url.isEmpty() && !title.isEmpty() && !text.contains(title)) text = title + "\n\n" + text;
        Outbox.addNote(getApplicationContext(), text, closeIfQuiet);
    }

    private Pill pill;
    private Outbox.Screen screen;
    /** Closes the screen if no result reached it; otherwise the card closes it after showing. */
    private final Runnable closeIfQuiet = new Runnable() {
        @Override public void run() { if (!pill.isLeaving()) finish(); }
    };

    private void show() {
        pill = new Pill(this);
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
