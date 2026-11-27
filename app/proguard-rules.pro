# R8 rules for the final APK (Build APK). Add -keep rules here for classes
# reached only by reflection.
-keep class com.google.android.libraries.identity.googleid.** { *; }
-keep class androidx.credentials.** { *; }
-keep class androidx.credentials.playservices.** { *; }
-keepclassmembers class **.R$string {
    public static final int default_web_client_id;
}

# kotlinx.serialization R8 keep rules (ensures ExtractedTriageFields is not stripped)
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.SerializationKt
-keep class com.example.fieldpulse.data.ExtractedTriageFields { *; }
-keep,includedescriptorclasses class com.example.fieldpulse.data.**$$serializer { *; }
-keepclassmembers class com.example.fieldpulse.data.** {
    *** Companion;
}
-keepclasseswithmembers class com.example.fieldpulse.data.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# Firebase AI Logic & On-Device Gemini Nano keep rules
-keep class com.google.firebase.ai.** { *; }
-keep class com.google.firebase.ai.ondevice.** { *; }
-keep class com.google.mlkit.genai.** { *; }

# Firebase Remote Config keep rules
-keep class com.google.firebase.remoteconfig.** { *; }
