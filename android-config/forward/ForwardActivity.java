package com.offorodo.share;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

/** One share entry of its own: hands what was shared to the Offorodo app, which holds the sign-in. */
public class ForwardActivity extends Activity {
    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        Intent shared = getIntent();
        if (state == null && Intent.ACTION_SEND.equals(shared.getAction())
                && (shared.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) {
            Intent out = new Intent(Intent.ACTION_SEND).setType("text/plain")
                    .setClassName("com.offorodo.space", "com.offorodo.space." + getString(R.string.target));
            for (String key : new String[] {Intent.EXTRA_TEXT, Intent.EXTRA_SUBJECT}) {
                CharSequence value = shared.getCharSequenceExtra(key);
                if (value != null) out.putExtra(key, value.toString());
            }
            try {
                startActivity(out);
            } catch (RuntimeException e) {
                Toast.makeText(this, "Install or update the Offorodo app first.", Toast.LENGTH_LONG).show();
            }
        }
        finish();
    }
}
