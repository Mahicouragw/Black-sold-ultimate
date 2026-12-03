Black Sword Ultimate - Android signing key
=========================================

file      : blacksword-release.p12   (PKCS#12, usable as a Java keystore)
alias     : blacksword
password  : F570QgoRaXiEcY7Vx3qMSecY
store type: PKCS12

Keep this file and the password. Every future APK must be signed with this exact
key, or Android refuses to install it over the old one. A copy is stored in the
repository's GitHub Actions secrets as ANDROID_KEYSTORE_BASE64 with
ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD, so the
build workflow signs with it without the file ever being committed.
