package com.taam.snagblock5;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onPause() {
        super.onPause();
        ProgressWidget.updateAll(this);
    }
}
