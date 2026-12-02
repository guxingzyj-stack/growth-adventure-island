package com.kids.quizgate.policybridge;

import android.app.Service;
import android.content.Intent;
import android.database.ContentObserver;
import android.os.Binder;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Parcel;
import android.os.RemoteException;
import android.provider.Settings;
import android.util.Log;

/** 随主闸门绑定；Binder 不接收键名、包名、值或命令参数。 */
public class PolicyService extends Service {
    private boolean observing;
    private final ContentObserver observer = new ContentObserver(new Handler(Looper.getMainLooper())) {
        @Override public void onChange(boolean selfChange) {
            try { PolicyReceiver.maintain(PolicyService.this); }
            catch (Exception e) { Log.w("KBBoxPolicy", "后台许可维护失败", e); }
        }
    };
    private final Binder binder = new Binder() {
        @Override protected boolean onTransact(int code, Parcel data, Parcel reply, int flags)
                throws RemoteException {
            if (code != IBinder.FIRST_CALL_TRANSACTION) return super.onTransact(code, data, reply, flags);
            data.enforceInterface("com.kids.quizgate.policybridge.POLICY");
            if (data.dataAvail() != 0) throw new SecurityException("不接受设置或命令参数");
            try {
                boolean changed = PolicyReceiver.maintain(PolicyService.this);
                reply.writeNoException(); reply.writeInt(changed ? 1 : 0);
            } catch (Exception e) { reply.writeException(e); }
            return true;
        }
    };
    @Override public IBinder onBind(Intent intent) {
        if (!observing) {
            for (String key : new String[] { "com.skyworthdigital.backgroundwhitelist",
                    "com.skyworthdigital.startupwhitelist" })
                getContentResolver().registerContentObserver(Settings.System.getUriFor(key), false, observer);
            observing = true;
        }
        return binder;
    }
    @Override public void onDestroy() {
        if (observing) getContentResolver().unregisterContentObserver(observer);
        observing = false;
        super.onDestroy();
    }
}
