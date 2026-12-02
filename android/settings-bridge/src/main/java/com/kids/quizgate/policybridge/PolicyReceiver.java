package com.kids.quizgate.policybridge;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.provider.Settings;
import java.util.Arrays;

/** 签名保护的单用途兼容组件：没有网络、界面或通用设置/命令接口。 */
public class PolicyReceiver extends BroadcastReceiver {
    private static final String MAIN = "com.kids.quizgate";
    private static final String[] KEYS = {
        "com.skyworthdigital.backgroundwhitelist", "com.skyworthdigital.startupwhitelist"
    };

    static synchronized boolean maintain(Context context) throws Exception {
        PackageManager pm = context.getPackageManager();
        if (pm.checkSignatures(context.getPackageName(), MAIN) != PackageManager.SIGNATURE_MATCH) {
            throw new SecurityException("主应用签名不匹配");
        }
        if (android.os.Build.VERSION.SDK_INT >= 23 && !Settings.System.canWrite(context)) {
            throw new SecurityException("尚未授予后台许可组件系统写设置权限");
        }
        boolean changed = false;
        for (String key : KEYS) {
            String value = Settings.System.getString(context.getContentResolver(), key);
            if (value == null) continue;
            String next = value;
            for (String managed : new String[] { MAIN, context.getPackageName() }) {
                if (!Arrays.asList(next.split(",")).contains(managed))
                    next = next.isEmpty() ? managed : next + "," + managed;
            }
            if (next.equals(value)) continue;
            if (!Settings.System.putString(context.getContentResolver(), key, next)) {
                throw new IllegalStateException("后台名单写入失败");
            }
            changed = true;
        }
        return changed;
    }

    @Override public void onReceive(Context context, Intent intent) {
        Bundle result = new Bundle();
        try {
            result.putBoolean("changed", maintain(context));
            setResult(Activity.RESULT_OK, "", result);
        } catch (Exception e) {
            setResult(Activity.RESULT_CANCELED, e.getMessage(), result);
        }
    }
}
