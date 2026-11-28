package com.taam.snagblock5;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Home-screen widget: roof-works progress (الموقف التنفيذي) — the figures are written by the app into Capacitor Preferences */
public class ProgressWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) render(ctx, mgr, id);
    }

    public static void updateAll(Context ctx) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, ProgressWidget.class));
            for (int id : ids) render(ctx, mgr, id);
        } catch (Exception ignored) { }
    }

    static void render(Context ctx, AppWidgetManager mgr, int id) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_progress);
        try {
            SharedPreferences sp = ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
            String raw = sp.getString("w_prog", null);
            if (raw == null) {
                v.setTextViewText(R.id.w_pct, "—");
                v.setTextViewText(R.id.w_sub, "افتح التطبيق مرة لعرض الموقف");
                v.setTextViewText(R.id.w_l1, "");
                v.setTextViewText(R.id.w_t, "");
            } else {
                JSONObject j = new JSONObject(raw);
                double pct = j.optDouble("pct", 0), pl = j.optDouble("pl", 0), dv = pct - pl;
                String co = j.optString("co", "");
                v.setTextViewText(R.id.w_title, co.isEmpty() ? "إنجاز الأسطح — بلوك 5" : "إنجاز فلل " + co);
                v.setTextViewText(R.id.w_pct, fmt(pct) + "%");
                v.setTextViewText(R.id.w_sub, "المخطط " + fmt(pl) + "% · " + (dv >= 0 ? "متقدم " : "متأخر ") + fmt(Math.abs(dv)) + "%");
                v.setTextColor(R.id.w_sub, dv >= 0 ? Color.parseColor("#0F8A83") : Color.parseColor("#A91A2C"));
                v.setTextViewText(R.id.w_l1, "منتهية " + j.optInt("done") + "/" + j.optInt("n") + " · متأخرة " + j.optInt("late") + " · متابعة " + j.optInt("flags"));
                v.setTextViewText(R.id.w_t, "آخر تحديث " + j.optString("t", ""));
            }
        } catch (Exception e) {
            v.setTextViewText(R.id.w_pct, "—");
        }
        Intent it = new Intent(ctx, MainActivity.class);
        it.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);
        mgr.updateAppWidget(id, v);
    }

    static String fmt(double d) {
        double r = Math.round(d * 10) / 10.0;
        return (r == Math.floor(r)) ? String.valueOf((long) r) : String.valueOf(r);
    }
}
