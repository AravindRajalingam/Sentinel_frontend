import React, { useEffect, useState } from "react";
import {
  Text,
  StyleSheet,
  Button,
  Image,
  Alert,
  ActivityIndicator,
  ScrollView,
  TextInput,
} from "react-native";
import * as ort from "onnxruntime-react-native";
import RNFS from "react-native-fs";
import { launchCamera } from "react-native-image-picker";
import FaceDetection from "@react-native-ml-kit/face-detection";
import jpeg from "jpeg-js";
import { Buffer } from "buffer";
import AsyncStorage from "@react-native-async-storage/async-storage";

const INPUT_WIDTH = 160;
const INPUT_HEIGHT = 160;

const API_BASE_URL = "http://192.168.34.150:5000/api"; // ⚠️ replace with your backend

const OTPVerificationScreen = () => {
  const [session, setSession] = useState(null);
  const [refEmbedding, setRefEmbedding] = useState(null);
  const [refFaceUri, setRefFaceUri] = useState(null);
  const [userFaceUri, setUserFaceUri] = useState(null);
  const [loading, setLoading] = useState(false);
  const [regNo, setRegNo] = useState("");
  const [studentData, setStudentData] = useState(null); // hold student JSON temporarily

  // Load ONNX model
  useEffect(() => {
    (async () => {
      try {
        const modelName = "faceNet.onnx";
        const modelPath = `${RNFS.DocumentDirectoryPath}/${modelName}`;
        if (!(await RNFS.exists(modelPath))) {
          await RNFS.copyFileAssets(modelName, modelPath);
        }
        const loaded = await ort.InferenceSession.create(modelPath);
        setSession(loaded);
        console.log("✅ ONNX model loaded");
      } catch (err) {
        console.error("❌ Model load failed", err);
      }
    })();
  }, []);

  // 🔹 Fetch student JSON + face_url
  const fetchReferenceFace = async () => {
    if (!session || !regNo) return;
    setLoading(true);
    setRefEmbedding(null);
    setRefFaceUri(null);
    setUserFaceUri(null);
    try {
      const res = await fetch(`${API_BASE_URL}/location/signin?reg_no=${regNo}`);
      const student = await res.json();

      if (!student.face_url) {
        Alert.alert("Error", "No face_url found for this student");
        return;
      }

      console.log("📡 Got student JSON:", student);
      setStudentData(student); // store in state only

      // Extract embedding from face_url
      const embedding = await detectAndRun(session, student.face_url, setRefFaceUri);
      if (embedding) setRefEmbedding(embedding);
      else Alert.alert("Error", "No face detected in reference image.");
    } catch (err) {
      console.error("❌ Failed to fetch face_url:", err);
      Alert.alert("Error", "Failed to fetch reference face.");
    }
    setLoading(false);
  };

  // 🔹 Capture user image
  const captureFromCamera = async () => {
    if (!session || !refEmbedding) {
      Alert.alert("Error", "Please load reference face first");
      return;
    }
    setLoading(true);
    setUserFaceUri(null);
    try {
      const res = await launchCamera({ mediaType: "photo" });
      const uri = res.assets?.[0]?.uri;
      if (!uri) throw new Error("No image captured");
      const userEmbedding = await detectAndRun(session, uri, setUserFaceUri);
      if (userEmbedding) {
        const sim = cosineSimilarity(userEmbedding, refEmbedding);
        console.log("Similarity:", sim);

        if (sim > 0.7) {
          Alert.alert("✅ Face Matched", `Similarity Score: ${sim.toFixed(3)}`);

          if (studentData) {
            await AsyncStorage.setItem("user", JSON.stringify(studentData));
            console.log("✅ Student stored in AsyncStorage:", studentData);
          }
        } else {
          Alert.alert("❌ Not Matched", `Similarity Score: ${sim.toFixed(3)}`);
        }
      } else {
        Alert.alert("Error", "No face detected in source image.");
      }
    } catch (err) {
      console.error("❌ Camera capture failed:", err);
      Alert.alert("Error", "Failed to capture source image.");
    }
    setLoading(false);
  };

  // 🔹 Face detection + embedding
  const detectAndRun = async (session, imgPath, setFaceUri) => {
    try {
      const path = imgPath.startsWith("file://") ? imgPath : `file://${imgPath}`;
      const faces = await FaceDetection.detect(path);
      const face = faces?.[0];
      if (!face || !face.frame) throw new Error("No face detected");

      const { width, height, left, top } = face.frame;
      if (width <= 0 || height <= 0) throw new Error("Invalid bounding box");

      const { default: ImageEditor } = await import("@react-native-community/image-editor");
      const crop = {
        offset: { x: left, y: top },
        size: { width, height },
        displaySize: { width: INPUT_WIDTH, height: INPUT_HEIGHT },
        resizeMode: "contain",
      };

      const cropResult = await ImageEditor.cropImage(path, crop);
      setFaceUri(cropResult.uri);

      const buf = await RNFS.readFile(cropResult.uri.replace("file://", ""), "base64");
      const raw = jpeg.decode(Buffer.from(buf, "base64"), { useTArray: true });

      const floatData = new Float32Array(INPUT_WIDTH * INPUT_HEIGHT * 3);
      for (let y = 0; y < INPUT_HEIGHT; y++) {
        for (let x = 0; x < INPUT_WIDTH; x++) {
          const idx = (y * INPUT_WIDTH + x) * 4;
          const r = raw.data[idx] / 255;
          const g = raw.data[idx + 1] / 255;
          const b = raw.data[idx + 2] / 255;
          const i = (y * INPUT_WIDTH + x) * 3;
          floatData[i] = r;
          floatData[i + 1] = g;
          floatData[i + 2] = b;
        }
      }

      const input = new ort.Tensor("float32", floatData, [1, INPUT_HEIGHT, INPUT_WIDTH, 3]);
      const output = await session.run({ image_input: input });
      return output.Bottleneck_BatchNorm.data;
    } catch (err) {
      console.error("❌ detectAndRun failed:", err);
      return null;
    }
  };

  // 🔹 Cosine similarity
  const cosineSimilarity = (a, b) => {
    const dot = a.reduce((acc, val, i) => acc + val * b[i], 0);
    const magA = Math.sqrt(a.reduce((acc, val) => acc + val * val, 0));
    const magB = Math.sqrt(b.reduce((acc, val) => acc + val * val, 0));
    return dot / (magA * magB);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>🧠 Face Recognition</Text>

      <TextInput
        style={styles.input}
        placeholder="Enter Register Number"
        value={regNo}
        onChangeText={setRegNo}
      />

      <Button title="Fetch Reference Face" onPress={fetchReferenceFace} />

      {refFaceUri && (
        <>
          <Text style={{ marginTop: 8, marginBottom: 4 }}>Reference Face:</Text>
          <Image source={{ uri: refFaceUri }} style={styles.image} />
        </>
      )}

      <Button
        title="Capture Face (Camera)"
        onPress={captureFromCamera}
        disabled={!refEmbedding || loading}
      />

      {userFaceUri && (
        <>
          <Text style={{ marginTop: 8, marginBottom: 4 }}>Captured Face:</Text>
          <Image source={{ uri: userFaceUri }} style={styles.image} />
        </>
      )}

      {loading && <ActivityIndicator size="large" color="#00f" style={{ marginTop: 20 }} />}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 20, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 20, marginBottom: 16 },
  input: {
    width: "100%",
    borderColor: "#ccc",
    borderWidth: 1,
    padding: 10,
    marginBottom: 10,
    borderRadius: 8,
  },
  image: { width: 160, height: 160, margin: 8, borderRadius: 8 },
});

export default OTPVerificationScreen;
