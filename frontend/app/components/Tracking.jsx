// screens/AutoLocationTracker.js
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  ScrollView,
  Alert,
} from "react-native";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { API_BASE_URL, TRIANGLE_POINTS, THRESHOLDS, APP_COLORS } from "../config";
import { haversineDistance, isInsideTriangle } from "../utils/locationUtils";
import { useTheme } from "./ThemeContext";

const LOCATION_TASK_NAME = "background-location-task";

// Global state for background task
global.lastLocation = global.lastLocation || null;
global.insideRegion = global.insideRegion || false;
global.entryTime = global.entryTime || null;

// ---------------- BACKGROUND LOCATION TASK ----------------
TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error || !data) {
    console.warn("Location task error:", error);
    return;
  }

  const { locations } = data;
  if (!locations || locations.length === 0) return;

  const { latitude, longitude, accuracy, speed } = locations[0].coords;
  const timestamp = new Date().toISOString();
  console.log("Received location:", { latitude, longitude, accuracy, speed, timestamp });
  console.log(global.insideRegion? "Inside region" : "Outside region");
  // ---------------- Ignore bad data ----------------
  if (!accuracy || accuracy > THRESHOLDS.ACCURACY) {
    console.log(`Ignored location: accuracy too low (${accuracy}m)`);
    return;
  }
  if (speed === 0) {
    console.log("Ignored location: speed = 0 (possible drift)");
    return;
  }

  // ---------------- Distance sanity checks ----------------
  if (global.lastLocation) {
    const dist = haversineDistance(
      global.lastLocation.latitude,
      global.lastLocation.longitude,
      latitude,
      longitude
    );

    if (dist < THRESHOLDS.MIN_DISTANCE) {
      console.log(`Ignored location: movement too small (${dist.toFixed(2)} m)`);
      return;
    }
    if (dist > THRESHOLDS.MAX_JUMP) {
      console.log(`Ignored location: unrealistic jump (${dist.toFixed(2)} m)`);
      return;
    }
  }

  console.log("✅ Valid location:", { latitude, longitude, accuracy, speed });

  // ---------------- Geofence check ----------------
  const inside = isInsideTriangle(
    latitude,
    longitude,
    TRIANGLE_POINTS.A,
    TRIANGLE_POINTS.B,
    TRIANGLE_POINTS.C
  );
  console.log("Inside College zone?", inside);

  // ---------------- Load user ----------------
  let userData = null;
  try {
    const stored = await AsyncStorage.getItem("user");
    if (stored) userData = JSON.parse(stored);
  } catch (err) {
    console.error("Failed to read user from AsyncStorage:", err);
  }
  if (!userData) {
    console.log("No user data found, skipping attendance logic");
    global.lastLocation = { latitude, longitude };
    return;
  }

  // ---------------- Attendance Logic ----------------
  if (inside && !global.insideRegion) {
    // 🚪 User just entered
    global.insideRegion = true;
    const now = new Date();
    global.entryTime = now.toLocaleTimeString("en-GB", { hour12: false });
    const entryDate = now.toISOString().split("T")[0];

    console.log(`Logging entry for ${userData.reg_no} at ${global.entryTime}`);

    const checkResponse = await fetch(`${API_BASE_URL}/location/checkattendance/${userData.reg_no}`);
    const checkData = await checkResponse.json();

    if (!checkData.hasEntry) {
      const resp = await fetch(`${API_BASE_URL}/location/log`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reg_no: userData.reg_no,
          latitude,
          longitude,
          entry_time: global.entryTime,
          is_present: true,
          date: entryDate,
        }),
      });
      console.log("✅ Entry logged:", await resp.json());

      await Notifications.scheduleNotificationAsync({
        content: { title: "Entry Logged ✅", body: `Entry time: ${global.entryTime}` },
        trigger: null,
      });
    } else {
      console.log("Entry already exists today, skipping log");
    }
  } else if (!inside && global.insideRegion) {
    // 🚪 User just exited
    global.insideRegion = false;
    const now = new Date();
    const Time = now.toLocaleTimeString("en-GB", { hour12: false });
    const [h, m, s] = Time.split(":").map(Number);
    const totalSeconds = h * 3600 + m * 60 + s;
    const start = 12 * 3600 + 50 * 60; // 12:50:00
    const end = 14 * 3600;             // 14:00:00
    if (totalSeconds > start && totalSeconds < end) {
       console.log("Skip exit API call during lunch break");
       return;
   }
    console.log(`Logging exit for ${userData.reg_no}`);
    const resp = await fetch(`${API_BASE_URL}/location/exit-verification`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reg_no: userData.reg_no, latitude, longitude }),
    });
    const data = await resp.json();
    console.log("Exit API response:", data);
    if (data.success) {
      console.log("✅ Exit logged:", data);

      await Notifications.scheduleNotificationAsync({
        content: { title: "Exit Logged ✅", body: `Exit time: ${h}:${m}:${s}` },
        trigger: null,
      });
      handleLogout();
      console.log("User data removed after exit");
    }
  }
  else if (global.insideRegion) {
  try {
    const now = new Date();
    const Time = now.toLocaleTimeString("en-GB", { hour12: false });
    const [h, m, s] = Time.split(":").map(Number);
    const totalMinutes = h * 60 + m;

    // ---------------- Fetch end_time for today ----------------
    const weekdays = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
    const todayDay = weekdays[now.getDay()]; // e.g., "monday"

    // let userData = null;
    // try {
    //   const stored = await AsyncStorage.getItem("user");
    //   if (stored) userData = JSON.parse(stored);
    // } catch (err) {
    //   console.error("Failed to read user from AsyncStorage:", err);
    // }
    // if (!userData) return;

    const respTiming = await fetch(`${API_BASE_URL}/location/get-end-time/${userData.dept_year_id}`);
    const timingData = await respTiming.json();
    // Assuming timingData returns { monday_end_time: "18:38:00", ... }
    const endTimeStr = timingData[todayDay + "_end_time"];
    const [endH, endM] = endTimeStr.split(":").map(Number);
    const endMinutes = endH * 60 + endM;
    const afterEndGrace = endMinutes + 30;

    // ---------------- If after end_time + 30 min and user still inside ----------------
    if (totalMinutes > afterEndGrace) {
      console.log("User still inside after end_time + 30 min, calling API...");
      const resp = await fetch(`${API_BASE_URL}/location/check-after-end-grace`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reg_no: userData.reg_no,
          latitude,
          longitude,
        }),
      });
      const data = await resp.json();
      console.log("CheckAfterEndGrace API response:", data);
    }
  } catch (err) {
    console.error("Error checking user after end_time + 30 min:", err);
  }
}


  global.lastLocation = { latitude, longitude, accuracy, timestamp };
  console.log("Last location updated");
});

 const handleStop = async () => {
    const isTracking = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
      if (isTracking) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
        console.log("✅ Background location tracking stopped.");
      }

      if (global.locationInterval) {
        clearInterval(global.locationInterval);
        global.locationInterval = null;
        console.log("✅ Location interval cleared.");
      }
    setTrackingState(false);
    Alert.alert("Tracking stopped");
    console.log("Tracking stopped",userData.name);
  };

const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem("user");
      handleStop();
       router.replace({
      pathname: "Auth/signin",
      params: { logoutTime: Date.now() },
    });
    } catch (error) {
      console.log("❌ Error during logout:", error);
    }
  };
// ---------------- UI Component ----------------
const AutoLocationTracker = () => {
  const [trackingState, setTrackingState] = useState(false);
  const [lastLocation, setLastLocation] = useState(global.lastLocation || null);
  const [entryTime, setEntryTime] = useState(global.entryTime || null);
  const [insideRegion, setInsideRegion] = useState(global.insideRegion || false);
  const [loading, setLoading] = useState(true);

  const { theme } = useTheme(); 
  const isDark = theme === "dark";


  useEffect(() => {
    const interval = setInterval(() => {
      setLastLocation(global.lastLocation || null);
      setInsideRegion(global.insideRegion || false);
      setEntryTime(global.entryTime || null);
    }, 2000);
    handleStart();
    setLoading(false);
    return () => clearInterval(interval);
  }, []);

  const handleStart = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return Alert.alert("Permission required", "Enable location.");
    const { status: bgStatus } = await Location.requestBackgroundPermissionsAsync();
    if (bgStatus !== "granted") Alert.alert("Background permission required");

    await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
      accuracy: Location.Accuracy.High,
      timeInterval: 10000,
      distanceInterval: 5,
      foregroundService: {
        notificationTitle: "SentinalShield - Tracking Active",
        notificationBody: "Your location is being recorded for attendance.",
      },
      pausesUpdatesAutomatically: false,
    });
    setTrackingState(true);
    Alert.alert("Tracking started");
  };
   const handleStop = async () => {
    const isTracking = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
      if (isTracking) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
        console.log("✅ Background location tracking stopped.");
      }

      if (global.locationInterval) {
        clearInterval(global.locationInterval);
        global.locationInterval = null;
        console.log("✅ Location interval cleared.");
      }
    setTrackingState(false);
    Alert.alert("Tracking stopped");
    console.log("Tracking stopped",userData.name);
  };

 return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        { backgroundColor: isDark ? "#121212" : "#f9fafb" },
      ]}
    >
      <Text style={[styles.title, { color: isDark ? "#fff" : "#111" }]}>
        SentinelShield — Attendance Tracker
      </Text>

      <View
        style={[
          styles.statusCard,
          { backgroundColor: isDark ? "#1E1E1E" : "#fff" },
        ]}
      >
        <View style={styles.statusRow}>
          <View style={styles.statusBox}>
            <Text style={[styles.label, { color: isDark ? "#aaa" : "#6b7280" }]}>
              Tracking
            </Text>
            <Text
              style={[
                styles.value,
                { color: trackingState ? "#2e7d32" : "#c62828" },
              ]}
            >
              {trackingState ? "Active" : "Stopped"}
            </Text>
          </View>
          <View style={styles.statusBox}>
            <Text style={[styles.label, { color: isDark ? "#aaa" : "#6b7280" }]}>
              Region
            </Text>
            <Text style={[styles.value, { color: isDark ? "#fff" : "#111" }]}>
              {insideRegion ? "Inside" : "Outside"}
            </Text>
          </View>
        </View>

        <View style={styles.infoBox}>
          <Text style={[styles.label, { color: isDark ? "#aaa" : "#6b7280" }]}>
            Last Location
          </Text>
          <Text style={[styles.value, { color: isDark ? "#fff" : "#111" }]}>
            {lastLocation
              ? `${lastLocation.latitude.toFixed(6)}, ${lastLocation.longitude.toFixed(6)}`
              : "-"}
          </Text>
        </View>

        <View style={styles.infoBox}>
          <Text style={[styles.label, { color: isDark ? "#aaa" : "#6b7280" }]}>
            Last Entry
          </Text>
          <Text style={[styles.value, { color: isDark ? "#fff" : "#111" }]}>
            {entryTime || "-"}
          </Text>
        </View>
      </View>

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.btnDanger]}
          onPress={handleStop}
        >
          <Text style={styles.btnText}>Stop Tracking</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingTop: 60,
    minHeight: "100%",
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    marginBottom: 20,
    textAlign: "center",
  },
  statusCard: {
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  statusRow: { flexDirection: "row", justifyContent: "space-between" },
  statusBox: { flex: 1, alignItems: "center" },
  label: { fontSize: 12 },
  value: { fontSize: 16, fontWeight: "700", marginTop: 4 },
  infoBox: { marginTop: 12 },
  buttonRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 16 },
  btnDanger: {
    flex: 1,
    backgroundColor: "#f44336",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginLeft: 8,
  },
  btnText: { color: "#fff", fontWeight: "700" },
});

export default AutoLocationTracker;
