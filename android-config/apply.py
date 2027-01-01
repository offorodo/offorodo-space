"""Adds the Offorodo native code to the project that `npx cap add android` generates."""
import pathlib, shutil

config = pathlib.Path(__file__).parent
main = pathlib.Path("android/app/src/main")
package = main / "java/com/offorodo/space"
package.mkdir(parents=True, exist_ok=True)
for source in (config / "java").glob("*.java"):
    shutil.copy(source, package)
shutil.copytree(config / "res", main / "res", dirs_exist_ok=True)

share = ['<activity android:name=".ShareActivity" android:exported="false" android:excludeFromRecents="true"'
         ' android:taskAffinity="" android:theme="@android:style/Theme.Translucent.NoTitleBar" />']
# One share entry each, all in this one app. How the share sheet lays them out is up to the phone.
for alias, icon, label in (("ToNote", "offorodo_icon", "Save to Note"),
                           ("ToBookmarks", "ic_bookmark", "Save to Bookmarks"),
                           ("ToReading", "ic_reading", "Save to Reading")):
    share.append(f'<activity-alias android:name=".{alias}" android:targetActivity=".ShareActivity" android:exported="true"'
                 f' android:icon="@mipmap/{icon}" android:label="{label}"><intent-filter>'
                 '<action android:name="android.intent.action.SEND" /><category android:name="android.intent.category.DEFAULT" />'
                 '<data android:mimeType="text/plain" /></intent-filter></activity-alias>')

# "Save to Note" in the menu that appears on selected text, in any app that offers it.
share.append('<activity-alias android:name=".SelectionToNote" android:targetActivity=".ShareActivity" android:exported="true"'
             ' android:icon="@mipmap/offorodo_icon" android:label="Save to Note"><intent-filter>'
             '<action android:name="android.intent.action.PROCESS_TEXT" /><category android:name="android.intent.category.DEFAULT" />'
             '<data android:mimeType="text/plain" /></intent-filter></activity-alias>')

manifest = main / "AndroidManifest.xml"
text = manifest.read_text()
for old, new in (
    ('android:icon="@mipmap/ic_launcher"', 'android:icon="@mipmap/offorodo_icon"'),
    ('android:roundIcon="@mipmap/ic_launcher_round"', 'android:roundIcon="@mipmap/offorodo_icon"'),
    ("</application>", "\n".join(share) + "\n</application>"),
    # Without this permission the WebView never reports offline/online, so queued notes would not sync.
    ("</manifest>", '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />\n</manifest>'),
):
    assert old in text, f"manifest template changed: {old}"
    text = text.replace(old, new, 1)
manifest.write_text(text)
