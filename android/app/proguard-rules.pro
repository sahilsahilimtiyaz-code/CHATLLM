-keep class com.pocketllm.app.AndroidHardwareBridge { *; }
-keepclassmembers class com.pocketllm.app.AndroidHardwareBridge {
    @android.webkit.JavascriptInterface <methods>;
}

-keep class com.pocketllm.app.AndroidNativeBridge { *; }
-keepclassmembers class com.pocketllm.app.AndroidNativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}

-keep class com.pocketllm.app.LlamaNative { *; }
-keep class com.pocketllm.app.LlamaNative$* { *; }
-keepclassmembers class com.pocketllm.app.LlamaNative$TokenCallback {
    public void onToken(java.lang.String, float, float, int, int);
}
