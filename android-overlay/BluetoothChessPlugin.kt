package com.chessdark.app

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothServerSocket
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.Intent
import android.os.Build
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.ByteArrayOutputStream
import java.io.OutputStream
import java.util.UUID

@SuppressLint("MissingPermission")
@CapacitorPlugin(
    name = "BluetoothChess",
    permissions = [
        Permission(alias = "bt31", strings = [Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_ADVERTISE]),
        Permission(alias = "btLegacy", strings = [Manifest.permission.BLUETOOTH, Manifest.permission.BLUETOOTH_ADMIN])
    ]
)
class BluetoothChessPlugin : Plugin() {
    private val spp: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    private val writeLock = Any()

    @Volatile private var stopped = true
    @Volatile private var sock: BluetoothSocket? = null
    @Volatile private var server: BluetoothServerSocket? = null
    @Volatile private var out: OutputStream? = null
    private var worker: Thread? = null

    private val alias: String
        get() = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) "bt31" else "btLegacy"

    private fun granted() = getPermissionState(alias) == PermissionState.GRANTED

    private fun adapter(): BluetoothAdapter? =
        (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

    private fun emit(state: String, detail: String? = null) {
        notifyListeners("state", JSObject().put("state", state).put("detail", detail ?: ""))
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val a = adapter()
        call.resolve(JSObject().put("supported", a != null).put("enabled", a?.isEnabled == true).put("granted", granted()))
    }

    @PluginMethod
    fun requestAccess(call: PluginCall) {
        if (adapter() == null) { call.reject("This device has no Bluetooth"); return }
        if (granted()) { call.resolve(JSObject().put("granted", true)); return }
        requestPermissionForAlias(alias, call, "accessCallback")
    }

    @PermissionCallback
    private fun accessCallback(call: PluginCall) {
        if (granted()) call.resolve(JSObject().put("granted", true))
        else call.reject("Bluetooth permission denied")
    }

    private fun ready(call: PluginCall): BluetoothAdapter? {
        val a = adapter()
        if (a == null) { call.reject("This device has no Bluetooth"); return null }
        if (!granted()) { call.reject("Bluetooth permission not granted"); return null }
        if (!a.isEnabled) { call.reject("Turn Bluetooth on first"); return null }
        return a
    }

    @PluginMethod
    fun paired(call: PluginCall) {
        val a = ready(call) ?: return
        val arr = JSArray()
        a.bondedDevices.forEach { arr.put(JSObject().put("name", it.name ?: it.address).put("address", it.address)) }
        call.resolve(JSObject().put("devices", arr))
    }

    @PluginMethod
    fun discoverable(call: PluginCall) {
        if (ready(call) == null) return
        try {
            val i = Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE)
            i.putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 300)
            activity.startActivity(i)
        } catch (_: Exception) { /* optional: paired devices can connect without it */ }
        call.resolve()
    }

    @PluginMethod
    fun host(call: PluginCall) {
        val a = ready(call) ?: return
        stopAll()
        stopped = false
        worker = Thread {
            while (!stopped) {
                try {
                    emit("listening")
                    val ss = a.listenUsingRfcommWithServiceRecord("ChessDark", spp)
                    server = ss
                    val s = ss.accept()
                    try { ss.close() } catch (_: Exception) {}
                    server = null
                    attach(s)
                    readLoop(s)
                } catch (e: Exception) {
                    if (!stopped) emit("error", e.message)
                } finally {
                    closeConn()
                    if (!stopped) { emit("disconnected"); try { Thread.sleep(600) } catch (_: InterruptedException) {} }
                }
            }
        }.also { it.isDaemon = true; it.start() }
        call.resolve()
    }

    @PluginMethod
    fun connect(call: PluginCall) {
        val a = ready(call) ?: return
        val address = call.getString("address")
        if (address.isNullOrEmpty()) { call.reject("Missing address"); return }
        stopAll()
        stopped = false
        worker = Thread {
            var s: BluetoothSocket? = null
            var attempt = 0
            while (!stopped && s == null && attempt < 3) {
                attempt++
                emit("connecting")
                try {
                    a.cancelDiscovery()
                    val c = a.getRemoteDevice(address).createRfcommSocketToServiceRecord(spp)
                    c.connect()
                    s = c
                } catch (e: Exception) {
                    if (attempt >= 3) emit("error", e.message)
                    try { Thread.sleep(1000) } catch (_: InterruptedException) {}
                }
            }
            if (s != null && !stopped) {
                try { attach(s); readLoop(s) } catch (e: Exception) { if (!stopped) emit("error", e.message) }
            }
            closeConn()
            if (!stopped) emit("disconnected")
        }.also { it.isDaemon = true; it.start() }
        call.resolve()
    }

    @PluginMethod
    fun send(call: PluginCall) {
        val line = call.getString("line")
        if (line == null) { call.reject("Missing line"); return }
        try {
            synchronized(writeLock) {
                val o = out ?: throw IllegalStateException("Not connected")
                o.write((line.replace("\n", " ") + "\n").toByteArray(Charsets.UTF_8))
                o.flush()
            }
            call.resolve()
        } catch (e: Exception) {
            call.reject(e.message ?: "Send failed")
        }
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        stopAll()
        call.resolve()
    }

    private fun attach(s: BluetoothSocket) {
        sock = s
        out = s.outputStream
        emit("connected", s.remoteDevice?.name ?: s.remoteDevice?.address)
    }

    // Chunk-buffered '\n' framing: bytes accumulate until a newline completes a message.
    private fun readLoop(s: BluetoothSocket) {
        val input = s.inputStream
        val buf = ByteArray(1024)
        val acc = ByteArrayOutputStream()
        while (true) {
            val n = input.read(buf)
            if (n < 0) break
            for (i in 0 until n) {
                val b = buf[i]
                if (b == '\n'.code.toByte()) {
                    val line = acc.toString("UTF-8").trim()
                    acc.reset()
                    if (line.isNotEmpty()) notifyListeners("line", JSObject().put("line", line))
                } else {
                    acc.write(b.toInt())
                    if (acc.size() > 262144) return
                }
            }
        }
    }

    private fun closeConn() {
        try { sock?.close() } catch (_: Exception) {}
        sock = null
        out = null
    }

    private fun stopAll() {
        stopped = true
        try { server?.close() } catch (_: Exception) {}
        server = null
        closeConn()
        worker?.interrupt()
        worker = null
    }

    override fun handleOnDestroy() {
        stopAll()
        super.handleOnDestroy()
    }
}
