import React, { useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  Dimensions,
  SafeAreaView,
  Image,
} from "react-native";
import AutoLocationTracker from "../components/Tracking";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import Icon from "react-native-vector-icons/MaterialIcons";
import Header from "../components/Header";
import { useTheme } from "../components/ThemeContext"; 

const Home = () => {
  const [user, setUser] = useState("");
  const router = useRouter();
  const { theme } = useTheme(); // ✅ Access current theme
  const isDark = theme === "dark";

  useEffect(() => {
    fetchUser();
  }, []);

  const fetchUser = async () => {
    try {
      const storedUser = await AsyncStorage.getItem("user");
      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }
    } catch (error) {
      console.error("Error retrieving user:", error);
    }
  };

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: isDark ? "#121212" : "#fff" },
      ]}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        {/* Header */}
        <Header />

        {/* User Info */}
        <View style={styles.row}>
          {user?.face_url ? (
            <Image
              source={{ uri: user.face_url }}
              style={styles.avatar}
            />
          ) : (
            <Icon
              name="person"
              size={50}
              color={isDark ? "#fff" : "#2C3E50"}
            />
          )}
          <View style={styles.userInfo}>
            <Text style={[styles.name, { color: isDark ? "#fff" : "#2C3E50" }]}>
              {user ? user.name : "Guest User"}
            </Text>
            <Text
              style={[
                styles.studentId,
                { color: isDark ? "#aaa" : "#7F8C8D" },
              ]}
            >
              Register No: {user ? user.reg_no : "N/A"}
            </Text>
          </View>
        </View>

        {/* Location Tracking */}
        <View style={styles.track}>
          <Icon
            name="my-location"
            size={28}
            color={isDark ? "#FF6B6B" : "#E74C3C"}
          />
          <Text style={[styles.title, { color: isDark ? "#fff" : "#2C3E50" }]}>
            Location Tracking
          </Text>
        </View>
        <AutoLocationTracker />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContainer: {
    paddingTop: 20,
    paddingBottom: 30,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent:"center",
    marginBottom: 20,
    marginLeft: 10,
  },
  track:{
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    marginLeft: 10,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 50,
    marginLeft: 20,
  },
  userInfo: {
    marginLeft: 15,
  },
  name: {
    fontSize: 20,
    fontWeight: "bold",
  },
  studentId: {
    fontSize: 14,
    marginTop: 3,
  },
  title: {
    fontSize: 18,
    fontWeight: "bold",
    marginLeft: 15,
  },
});

export default Home;
