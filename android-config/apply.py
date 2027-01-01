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
share.append('<activity-alias android:name=".ToNote" android:targetActivity=".ShareActivity" android:exported="true"'
             ' android:icon="@mipmap/offorodo_icon" android:label="Save to Note"><intent-filter>'
             '<action android:name="android.intent.action.SEND" /><category android:name="android.intent.category.DEFAULT" />'
             '<data android:mimeType="text/plain" /></intent-filter></activity-alias>')
# Android folds one app's share entries into one, so these two are reached through their own small apps.
for alias in ("ToBookmarks", "ToReading"):
    share.append(f'<activity-alias android:name=".{alias}" android:targetActivity=".ShareActivity" android:exported="true" />')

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

for name, target, icon, label in (("bookmarks", "ToBookmarks", "ic_bookmark", "Save to Bookmarks"),
                                  ("reading", "ToReading", "ic_reading", "Save to Reading")):
    module = pathlib.Path(f"android/save-{name}")
    source = module / "src/main/java/com/offorodo/share"
    source.mkdir(parents=True, exist_ok=True)
    shutil.copy(config / "forward/ForwardActivity.java", source)
    shutil.copytree(config / "res", module / "src/main/res", dirs_exist_ok=True)
    (module / "src/main/res/values/target.xml").write_text(
        f'<resources><string name="target">{target}</string></resources>\n')
    (module / "src/main/AndroidManifest.xml").write_text(
        '<manifest xmlns:android="http://schemas.android.com/apk/res/android">'
        f'<application android:allowBackup="false" android:icon="@mipmap/{icon}" android:label="{label}">'
        '<activity android:name="com.offorodo.share.ForwardActivity" android:exported="true"'
        ' android:excludeFromRecents="true" android:theme="@android:style/Theme.NoDisplay">'
        '<intent-filter><action android:name="android.intent.action.SEND" />'
        '<category android:name="android.intent.category.DEFAULT" />'
        '<data android:mimeType="text/plain" /></intent-filter></activity></application></manifest>\n')
    (module / "build.gradle").write_text(f"""apply plugin: 'com.android.application'
android {{
    namespace 'com.offorodo.share'
    compileSdk rootProject.ext.compileSdkVersion
    defaultConfig {{
        applicationId 'com.offorodo.share.{name}'
        minSdk rootProject.ext.minSdkVersion
        targetSdk rootProject.ext.targetSdkVersion
        versionCode 1
        versionName '1'
    }}
}}
""")
    with open("android/settings.gradle", "a") as settings:
        settings.write(f"\ninclude ':save-{name}'\n")
