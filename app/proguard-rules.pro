# R8 rules for the final APK (Build APK). Add -keep rules here for classes
# reached only by reflection.
-keep class com.google.android.libraries.identity.googleid.** { *; }
-keep class androidx.credentials.** { *; }
-keepclassmembers class **.R$string {
    public static final int default_web_client_id;
}

# kotlinx.serialization R8 keep rules
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.SerializationKt
-keep,includedescriptorclasses class com.example.fieldpulse.data.**$$serializer { *; }
-keepclassmembers class com.example.fieldpulse.data.** {
    *** Companion;
}
-keepclasseswithmembers class com.example.fieldpulse.data.** {
    kotlinx.serialization.KSerializer serializer(...);
}
