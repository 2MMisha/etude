package co.ristar.etude.display;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.GridView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** "Android" mode: the TV's own apps and Settings, since the stock home screen is switched off. Back returns to ETUDE. */
public class AppsActivity extends Activity {
    static class App { String label; Drawable image; Intent open; }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        PackageManager pm = getPackageManager();
        List<App> apps = new ArrayList<>();

        Intent q = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER);
        for (ResolveInfo r : pm.queryIntentActivities(q, 0)) {
            String pkg = r.activityInfo.packageName;
            if (pkg.equals(getPackageName())) continue;
            App a = new App();
            ApplicationInfo ai = r.activityInfo.applicationInfo;
            a.label = String.valueOf(r.loadLabel(pm));
            Drawable banner = r.activityInfo.loadBanner(pm);
            if (banner == null) banner = ai.loadBanner(pm);
            a.image = banner != null ? banner : r.loadIcon(pm);
            a.open = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER)
                .setClassName(pkg, r.activityInfo.name).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            apps.add(a);
        }
        Collections.sort(apps, (x, y) -> x.label.compareToIgnoreCase(y.label));

        boolean hasSettings = false;
        for (App a : apps) hasSettings |= "com.android.tv.settings".equals(a.open.getComponent().getPackageName());
        if (!hasSettings) { // Google TV hides Settings from the app list
            App settings = new App();
            settings.label = "Settings";
            settings.image = getDrawable(android.R.drawable.ic_menu_preferences);
            settings.open = new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            apps.add(0, settings);
        }

        float dp = getResources().getDisplayMetrics().density;
        GridView grid = new GridView(this);
        grid.setBackgroundColor(Color.rgb(23, 34, 74)); // brand navy
        grid.setNumColumns(5);
        grid.setPadding((int) (48 * dp), (int) (40 * dp), (int) (48 * dp), (int) (40 * dp));
        grid.setClipToPadding(false);
        grid.setHorizontalSpacing((int) (16 * dp));
        grid.setVerticalSpacing((int) (16 * dp));
        StateListDrawable sel = new StateListDrawable();
        sel.addState(new int[]{android.R.attr.state_focused}, new ColorDrawable(Color.rgb(47, 75, 155)));
        sel.addState(new int[]{}, new ColorDrawable(Color.TRANSPARENT));
        grid.setSelector(sel);
        grid.setDrawSelectorOnTop(false);
        grid.setAdapter(new BaseAdapter() {
            public int getCount() { return apps.size(); }
            public Object getItem(int i) { return apps.get(i); }
            public long getItemId(int i) { return i; }
            public View getView(int i, View old, ViewGroup parent) {
                LinearLayout cell = new LinearLayout(AppsActivity.this);
                cell.setOrientation(LinearLayout.VERTICAL);
                cell.setGravity(Gravity.CENTER);
                cell.setPadding((int) (8 * dp), (int) (8 * dp), (int) (8 * dp), (int) (8 * dp));
                ImageView img = new ImageView(AppsActivity.this);
                img.setImageDrawable(apps.get(i).image);
                img.setScaleType(ImageView.ScaleType.FIT_CENTER);
                cell.addView(img, new LinearLayout.LayoutParams((int) (160 * dp), (int) (90 * dp)));
                TextView t = new TextView(AppsActivity.this);
                t.setText(apps.get(i).label);
                t.setTextColor(Color.WHITE);
                t.setTextSize(14);
                t.setSingleLine(true);
                t.setGravity(Gravity.CENTER);
                cell.addView(t);
                return cell;
            }
        });
        grid.setOnItemClickListener((p, v, i, id) -> {
            try { startActivity(apps.get(i).open); } catch (Exception ignored) { }
        });
        setContentView(grid);
        grid.requestFocus();
    }
}
