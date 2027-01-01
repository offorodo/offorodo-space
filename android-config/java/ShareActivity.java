package com.offorodo.space;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.WindowManager;
import android.widget.Toast;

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
            Toast.makeText(this, "Saving to Notes…", Toast.LENGTH_SHORT).show();
            Outbox.addNote(getApplicationContext(), text, new Runnable() {
                @Override public void run() { finish(); }
            });
            return;
        }
        String url = Outbox.find(intent.getStringExtra(Intent.EXTRA_TEXT));
        if (url.isEmpty()) {
            Toast.makeText(this, "No link found in what you shared.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        boolean bookmark = intent.getComponent().getClassName().endsWith(".ToBookmarks");
        String title = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        Toast.makeText(this, "Saving to " + Outbox.name(bookmark) + "…", Toast.LENGTH_SHORT).show();
        Outbox.add(getApplicationContext(), url, title == null ? "" : title, bookmark, new Runnable() {
            @Override public void run() { finish(); }
        });
    }
}
