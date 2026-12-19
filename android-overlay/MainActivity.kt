package com.chessdark.app

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(BluetoothChessPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
