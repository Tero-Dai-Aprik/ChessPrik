#!/usr/bin/env python3
"""Run after `npx cap add android`: installs the Kotlin plugin, enables Kotlin,
adds Bluetooth permissions (Android 12+ and legacy) and deep-link filters."""
import glob, os, re, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, "android")
OVERLAY = os.path.join(ROOT, "android-overlay")
PKG = os.path.join(A, "app/src/main/java/com/chessdark/app")
os.makedirs(PKG, exist_ok=True)

for f in glob.glob(os.path.join(PKG, "MainActivity.java")):
    os.remove(f)
for f in ("MainActivity.kt", "BluetoothChessPlugin.kt"):
    shutil.copy(os.path.join(OVERLAY, f), os.path.join(PKG, f))

shutil.copytree(os.path.join(OVERLAY, "res"), os.path.join(A, "app/src/main/res"), dirs_exist_ok=True)

def rw(path, fn):
    s = open(path, encoding="utf-8").read()
    n = fn(s)
    if n != s:
        open(path, "w", encoding="utf-8").write(n)

def root_gradle(s):
    if "kotlin-gradle-plugin" in s:
        return s
    return re.sub(r"(classpath\s+['\"]com\.android\.tools\.build:gradle:[^'\"]+['\"])",
                  r"\1\n        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:1.9.24'", s, count=1)

def app_gradle(s):
    if "kotlin-android" in s:
        return s
    s = s.replace("apply plugin: 'com.android.application'",
                  "apply plugin: 'com.android.application'\napply plugin: 'kotlin-android'", 1)
    return re.sub(r"android\s*\{", "android {\n    kotlinOptions { jvmTarget = '17' }", s, count=1)

rw(os.path.join(A, "build.gradle"), root_gradle)
rw(os.path.join(A, "app/build.gradle"), app_gradle)

PERMS = """    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />
    <uses-feature android:name="android.hardware.bluetooth" android:required="false" />
"""
host = os.environ.get("DEEPLINK_HOST", "").strip()
LINKS = """            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="chessdark" android:host="room" />
            </intent-filter>
"""
if host:
    LINKS += f"""            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="{host}" />
            </intent-filter>
"""

def manifest(s):
    if "BLUETOOTH_CONNECT" not in s:
        s = s.replace("<application", PERMS + "\n    <application", 1)
    if 'android:scheme="chessdark"' not in s:
        s = s.replace("</activity>", LINKS + "        </activity>", 1)
    return s

rw(os.path.join(A, "app/src/main/AndroidManifest.xml"), manifest)
print("Android project patched")
