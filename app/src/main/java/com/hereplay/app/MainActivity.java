package com.hereplay.app;

import com.getcapacitor.BridgeActivity;
import com.hereplay.app.library.GameLibraryPlugin;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HotspotPlugin.class);
        registerPlugin(GuestPlugin.class);
        registerPlugin(GameLibraryPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
