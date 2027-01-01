package com.offorodo.space;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.CookieManager;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Every shared link or selected text is written to disk first and removed only once the server has it.
 * All work runs on one thread, so a link is never sent twice at the same time.
 */
final class Outbox {
    private static final String SITE = "https://offorodo-space.vercel.app";
    private static final ExecutorService WORKER = Executors.newSingleThreadExecutor();

    /** A failure worth retrying. stop: no point trying the other links right now. */
    private static final class Later extends Exception {
        final boolean stop;
        Later(String why, boolean stop) { super(why); this.stop = stop; }
    }

    /** The title is already in use. */
    private static final class Taken extends Exception {}

    static String find(String text) {
        if (text == null) return "";
        Matcher m = Pattern.compile("https?://[^\\s<>\"]+").matcher(text);
        return m.find() ? m.group().replaceAll("[.,;!?)\\]]+$", "") : "";
    }

    static String name(boolean bookmark) { return bookmark ? "Bookmarks" : "Reading"; }

    static void add(final Context app, final String url, final String title, final boolean bookmark, final Runnable done) {
        WORKER.execute(new Runnable() {
            @Override public void run() {
                String id = UUID.randomUUID().toString();
                try {
                    JSONArray queue = load(app);
                    queue.put(new JSONObject().put("id", id).put("url", url).put("title", title).put("bookmark", bookmark));
                    store(app, queue);
                    drain(app, id);
                } catch (JSONException e) {
                    toast(app, "Not saved: couldn't keep the link.");
                }
                new Handler(Looper.getMainLooper()).post(done);
            }
        });
    }

    /** The first three words, leaving links out; a bare link is named after its site. */
    static String noteTitle(String text) {
        String plain = text.replaceAll("https?://\\S+", " ").trim();
        if (plain.isEmpty()) plain = Uri.parse(find(text)).getHost();
        if (plain == null) plain = "";
        String[] words = plain.replaceAll("[\\\\/\\p{Cntrl}]+", " ").trim().split("[\\s\\p{Z}]+");
        StringBuilder title = new StringBuilder();
        for (int i = 0; i < words.length && i < 3; i++) title.append(i == 0 ? "" : " ").append(words[i]);
        String out = title.length() > 60 ? title.substring(0, 60).trim() : title.toString();
        return out.isEmpty() ? "Saved text" : out;
    }

    static void addNote(final Context app, final String text, final Runnable done) {
        WORKER.execute(new Runnable() {
            @Override public void run() {
                String id = UUID.randomUUID().toString();
                try {
                    JSONArray queue = load(app);
                    queue.put(new JSONObject().put("id", id).put("text", text));
                    store(app, queue);
                    drain(app, id);
                } catch (JSONException e) {
                    toast(app, "Not saved: couldn't keep the text.");
                }
                new Handler(Looper.getMainLooper()).post(done);
            }
        });
    }

    static void flush(final Context app) {
        WORKER.execute(new Runnable() {
            @Override public void run() { drain(app, null); }
        });
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("outbox", Context.MODE_PRIVATE); }

    private static JSONArray load(Context c) {
        try { return new JSONArray(prefs(c).getString("links", "[]")); } catch (JSONException e) { return new JSONArray(); }
    }

    private static void store(Context c, JSONArray queue) { prefs(c).edit().putString("links", queue.toString()).commit(); }

    private static void drain(Context app, String fresh) {
        JSONArray queue = load(app), left = new JSONArray();
        int older = 0;
        String stopped = null;
        for (int i = 0; i < queue.length(); i++) {
            JSONObject link = queue.optJSONObject(i);
            if (link == null) continue;
            boolean isFresh = link.optString("id").equals(fresh);
            String to = link.has("text") ? "Notes" : name(link.optBoolean("bookmark"));
            String why = stopped;
            if (why == null) {
                try {
                    send(link);
                    if (isFresh) toast(app, "Saved to " + to + "."); else older++;
                    continue;
                } catch (Later e) {
                    why = e.getMessage();
                    if (e.stop) stopped = why;
                } catch (Exception e) {
                    // The server rejected the item itself: retrying would never work.
                    toast(app, "Not saved to " + to + ": " + e.getMessage());
                    continue;
                }
            }
            left.put(link);
            if (isFresh) toast(app, why + " Kept; it will be saved later.");
        }
        store(app, left);
        if (older > 0) toast(app, "Saved " + older + " waiting item" + (older == 1 ? "." : "s."));
    }

    private static void send(JSONObject link) throws Exception {
        String cookie = CookieManager.getInstance().getCookie(SITE + "/api/v1/auth/session");
        if (cookie == null) throw new Later("You're signed out.", true);
        String csrf = new JSONObject(call("/api/v1/auth/session", cookie, null, null))
                .getJSONObject("data").getString("csrf_token");
        if (link.has("text")) {
            sendNote(link.getString("text"), cookie, csrf);
            return;
        }
        String url = link.getString("url"), title = link.optString("title");
        boolean bookmark = link.optBoolean("bookmark");
        if (title.trim().isEmpty() || !find(title).isEmpty()) title = pageTitle(url);
        if (title.length() > 200) title = title.substring(0, 200);
        if (bookmark && title.isEmpty()) title = new URL(url).getHost();
        JSONObject body = new JSONObject().put("url", url);
        if (!title.isEmpty()) body.put("title", title);
        call(bookmark ? "/api/v1/bookmarks" : "/api/v1/reading/save", cookie, body, csrf);
    }

    /** Saves into the first vault, the one Notes opens with. A taken title gets a number. */
    private static void sendNote(String text, String cookie, String csrf) throws Exception {
        JSONArray vaults = new JSONObject(call("/api/v1/vaults", cookie, null, null)).getJSONArray("data");
        JSONObject vault = vaults.length() > 0 ? vaults.getJSONObject(0)
                : new JSONObject(call("/api/v1/vaults", cookie, new JSONObject().put("name", "Personal"), csrf)).getJSONObject("data");
        String notes = "/api/v1/vaults/" + vault.getString("id") + "/notes";
        String title = noteTitle(text);
        for (int n = 1; n <= 20; n++) {
            String path = "/" + title + (n > 1 ? " " + n : "") + ".md";
            try {
                call(notes, cookie, new JSONObject().put("path", path).put("content", text), csrf);
                return;
            } catch (Taken e) {
                // The same text under the same title is already saved, e.g. the reply was lost last time.
                JSONArray saved = new JSONObject(call(notes + "?include=content", cookie, null, null)).getJSONArray("data");
                for (int i = 0; i < saved.length(); i++) {
                    JSONObject note = saved.getJSONObject(i);
                    if (note.optString("path").equalsIgnoreCase(path) && note.optString("content").equals(text)) return;
                }
            }
        }
        throw new IOException("too many notes already have this title.");
    }

    private static String call(String path, String cookie, JSONObject body, String csrf) throws Exception {
        int status;
        String text;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(SITE + path).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("Origin", SITE);
            c.setRequestProperty("Cookie", cookie);
            if (csrf != null) c.setRequestProperty("X-CSRF-Token", csrf);
            if (body != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                OutputStream out = c.getOutputStream();
                out.write(body.toString().getBytes("UTF-8"));
                out.close();
            }
            status = c.getResponseCode();
            text = read(status < 400 ? c.getInputStream() : c.getErrorStream(), 1 << 20);
        } catch (IOException e) {
            throw new Later("Can't reach the server.", true);
        }
        if (status >= 200 && status < 300) return text;
        if (status == 409) throw new Taken();
        if (status == 401) throw new Later("You're signed out.", true);
        if (status == 400 || status == 413 || status == 422) {
            JSONObject error = new JSONObject(text).optJSONObject("error");
            throw new IOException(error == null ? "the server rejected it." : error.optString("message"));
        }
        throw new Later("Server error " + status + ".", false);
    }

    private static String read(InputStream in, int limit) throws IOException {
        if (in == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[4096];
        int n;
        while (out.size() < limit && (n = in.read(buffer)) > 0) out.write(buffer, 0, n);
        in.close();
        return out.toString("UTF-8");
    }

    /** Best effort; no cookie is sent to the shared site. */
    private static String pageTitle(String url) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(5000);
            c.setReadTimeout(5000);
            c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) Mobile Safari/537.36");
            c.setRequestProperty("Accept", "text/html");
            String html = read(c.getInputStream(), 512 * 1024);
            Matcher m = Pattern.compile("<title[^>]*>([^<]*)</title>", Pattern.CASE_INSENSITIVE).matcher(html);
            if (!m.find()) return "";
            return m.group(1).replace("&quot;", "\"").replace("&#39;", "'").replace("&lt;", "<")
                    .replace("&gt;", ">").replace("&amp;", "&").replaceAll("\\s+", " ").trim();
        } catch (Exception e) {
            return "";
        }
    }

    /** A visible save screen takes the messages; otherwise they show as ordinary toasts. */
    interface Screen { void result(String text); }
    static Screen screen; // Read and written on the main thread only.

    private static void toast(final Context app, final String text) {
        new Handler(Looper.getMainLooper()).post(new Runnable() {
            @Override public void run() {
                if (screen != null) screen.result(text);
                else Toast.makeText(app, text, Toast.LENGTH_LONG).show();
            }
        });
    }
}
