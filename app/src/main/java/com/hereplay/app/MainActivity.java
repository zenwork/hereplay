package com.hereplay.app;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HotspotPlugin.class);
        registerPlugin(GuestPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
