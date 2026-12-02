package com.kids.quizgate.policybridge;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.ComponentName;
import android.util.Log;

public class BootPolicyReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()) &&
            !Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(intent.getAction()) &&
            !Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()) ||
            Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(intent.getAction())) {
            notifyBoot(context, intent.getAction());
        } else maintain(context);
    }

    private static void maintain(Context context) {
        try {
            PolicyReceiver.maintain(context);
        }
        catch (Exception e) { Log.w("KBBoxPolicy", "开机后台许可维护失败", e); }
    }

    static void notifyBoot(Context context, String source) {
        // 修复许可失败也要通知主程序；主程序会在用户解锁后读取原有配置。
        maintain(context);
        try {
            Log.i("KBBoxPolicy", "转发开机事件：" + source);
            context.sendBroadcast(new Intent("com.kids.quizgate.action.BOX_BOOT_READY")
                .setComponent(new ComponentName("com.kids.quizgate", "com.kids.quizgate.PolicyBootReceiver"))
                .addFlags(Intent.FLAG_RECEIVER_FOREGROUND),
                "com.kids.quizgate.permission.MANAGE_BOX_POLICY");
        }
        catch (Exception e) { Log.w("KBBoxPolicy", "开机通知失败", e); }
    }
}
