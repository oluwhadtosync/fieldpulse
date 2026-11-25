# R8 rules for the final APK (Build APK). Add -keep rules here for classes
# reached only by reflection.
-keep class com.google.android.libraries.identity.googleid.** { *; }
-keep class androidx.credentials.** { *; }
-keepclassmembers class **.R$string {
    public static final int default_web_client_id;
}
