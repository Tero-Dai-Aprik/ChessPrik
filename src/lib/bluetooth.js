import { registerPlugin, Capacitor } from "@capacitor/core";

export const BT = registerPlugin("BluetoothChess");
export const btAvailable = () =>
  Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("BluetoothChess");
