# 网页里的 JS 通过 addJavascriptInterface 调用，混淆会把方法名改掉，
# 必须 keep 这些类和方法，否则真机上 KBAndroid.get 之类会直接报错。
-keepclassmembers class com.kids.quizgate.WebBridge {
    public *;
}
-keep class com.kids.quizgate.WebBridge { *; }
