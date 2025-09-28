// app/_layout.js  (or Layout.js depending on your structure)
import { Stack } from "expo-router";

export default function Layout() {
  return (
      <Stack
        initialRouteName="index"
        screenOptions={{ headerShown: false }}
      >
       <Stack.Screen name="Auth/signin"/>
        <Stack.Screen name="Auth/fingerprint-auth" />
        <Stack.Screen name="index" />
        <Stack.Screen name="Auth/otpverification" />
        <Stack.Screen name="(tabs)" />
      </Stack>
  );
}
