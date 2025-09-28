import { useRouter } from "expo-router";
import { Image, Text, TouchableOpacity, View,Platform ,Alert } from "react-native";
import * as Notifications from "expo-notifications";
import * as Location from "expo-location";
import { useEffect } from "react";

const requestLocationAccess = async () => {
  try {
    // 1. Ask foreground location permission
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission Required",
        "Location permission is needed for tracking. Please enable it in settings."
      );
      return false;
    }

    // 2. Check if location services are enabled (GPS ON)
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      Alert.alert(
        "Enable Location Services",
        "Your GPS/location services are turned off. Please enable them in Settings.",
        [
          {
            text: "Open Settings",
            onPress: () => {
              if (Platform.OS === "android") {
                Location.enableNetworkProviderAsync(); // 🚀 Opens location settings on Android
              } else {
                // iOS users need to enable manually
              }
            },
          },
          { text: "Cancel", style: "cancel" },
        ]
      );
      return false;
    }

    return true; // ✅ Permission granted + services enabled
  } catch (error) {
    console.error("❌ Error requesting location:", error);
    return false;
  }
};

// Configure how notifications behave when received
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// async function registerForPushNotificationsAsync() {
//   let token;

//   if (Platform.OS === "android") {
//     await Notifications.setNotificationChannelAsync("default", {
//       name: "default",
//       importance: Notifications.AndroidImportance.MAX,
//     });
//   }

//   const { status: existingStatus } = await Notifications.getPermissionsAsync();
//   let finalStatus = existingStatus;
//   if (existingStatus !== "granted") {
//     const { status } = await Notifications.requestPermissionsAsync();
//     finalStatus = status;
//   }
//   if (finalStatus !== "granted") {
//     alert("Failed to get push token for push notification!");
//     return;
//   }
//   token = (await Notifications.getExpoPushTokenAsync()).data;
//   console.log("Expo Push Token:", token);

//   return token;
// }

export default function Index() {

  useEffect(()=>{
     requestLocationAccess();
    //  registerForPushNotificationsAsync();
  },[]);
  
  const router = useRouter();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        backgroundColor: "white",
      }}
    >
      <Image
        source={require("../assets/images/landing.jpeg")}
        style={{ height: 400, width: "100%" }}
      />
      <View
        style={{
          backgroundColor: "blue",
          height: "100%",
          width: "100%",
          borderTopLeftRadius: 15,
          borderTopRightRadius: 15,
        }}
      >
        <Text
          style={{
            textAlign: "center",
            color: "white",
            padding: 20,
            fontSize: 20,
            fontWeight: "bold",
            marginTop: 10,
          }}
        >
          Welcome To Sentinal Shield!!
        </Text>
        <Text
          style={{
            padding: 10,
            textAlign: "center",
            color: "white",
            fontSize: 15,
          }}
        >
          Sentinel Shield is a cutting-edge safety solution designed to ensure
          student security within the campus using an advanced location tracking
          system. By leveraging real-time tracking, the application enables
          administrators and security personnel to monitor student movements,
          respond swiftly to emergencies, and enhance overall campus safety.
          With features like geofencing, emergency alerts, and secure access
          controls, Sentinel Shield fosters a safe and protected environment,
          giving students, parents, and faculty peace of mind.
        </Text>
        <View style={{ alignItems: "center", marginTop: 10 }}>
          <TouchableOpacity
            style={{
              backgroundColor: "white",
              width: 200,
              borderRadius: 10,
              marginTop: 20,
              height: 50,
              justifyContent: "center",
              borderWidth: 1,
              borderColor: "blue",
            }}
            onPress={() => router.replace("Auth/signin")}
          >
            <Text style={{ color: "blue", textAlign: "center", padding: 10,fontSize:15 }}>
              Get Started
            </Text>
          </TouchableOpacity>
          {/* <TouchableOpacity
            style={{
              backgroundColor: "blue",
              width: 200,
              borderRadius: 10,
              marginTop: 20,
              borderWidth: 1,
              borderColor: "white",
            }}
            onPress={() => router.replace("/Auth/signin")}
          >
            <Text style={{ color: "white", textAlign: "center", padding: 10 }}>
              Already have an account
            </Text>
          </TouchableOpacity> */}
        </View>
      </View>
    </View>
  );
}
