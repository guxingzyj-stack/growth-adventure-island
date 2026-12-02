package com.kids.quizgate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** 仅适配已核对且哈希固定的公开脚本语法，不修改登录验证与视频访问控制。 */
public final class LegacyCourseScript {
    public static final String PATH = "/js/9400-cd3e50a7.js";
    public static final String SHA256 = "a4b5eb27548c2fad6eff4b7b6681acb87f1be29e10e887c910a31f16b6746e52";
    private static final String FROM = "class g{ttl;map=new Map;_to=!1;constructor(q){this.ttl=q}";
    private static final String TO = "class g{constructor(q){this.ttl=void 0;this.map=new Map;this._to=!1;this.ttl=q}";
    private LegacyCourseScript() {}
    public static byte[] adapt(byte[] original) {
        if (original == null || original.length > 8 * 1024 * 1024) return null;
        try {
            StringBuilder hash = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest(original)) hash.append(String.format("%02x", b & 255));
            if (!SHA256.equals(hash.toString())) return null;
            String text = LegacyCourseSyntax.adapt(new String(original, StandardCharsets.UTF_8));
            if (text == null) return null;
            int index = text.indexOf(FROM);
            if (index < 0 || text.indexOf(FROM, index + FROM.length()) >= 0) return null;
            return (text.substring(0, index) + TO + text.substring(index + FROM.length())).getBytes(StandardCharsets.UTF_8);
        } catch (Exception ignored) { return null; }
    }
}
