import React, { useState } from "react";
import {
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const API_BASE = "https://your-meetat-domain.com";

export default function App() {
  const [room, setRoom] = useState("");
  const [name, setName] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  const handleRequestToken = async () => {
    if (!room.trim() || !name.trim()) {
      setStatus("Enter both room code and display name.");
      return;
    }
    setStatus("Connecting to MeetAt room...");
    try {
      const res = await fetch(`${API_BASE}/api/livekit/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: room.trim(), name: name.trim(), mode: "meeting" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Could not join room.");
        return;
      }
      setStatus(`Token issued for ${data.room}. Pass token to <LiveKitRoom />.`);
    } catch {
      setStatus("Network error. Check API_BASE in App.tsx.");
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#0b0e14" />
      <View style={styles.card}>
        <View style={styles.badge}>
          <View style={styles.dot} />
          <Text style={styles.badgeText}>MeetAt Mobile · LiveKit SFU</Text>
        </View>

        <Text style={styles.title}>Join a studio room</Text>
        <Text style={styles.subtitle}>
          Connects to the exact same backend and security firewall as MeetAt web.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Room code (e.g. slate-hall-420)"
          placeholderTextColor="#768196"
          value={room}
          onChangeText={setRoom}
          autoCapitalize="none"
        />
        <TextInput
          style={styles.input}
          placeholder="Display name"
          placeholderTextColor="#768196"
          value={name}
          onChangeText={setName}
        />

        <TouchableOpacity style={styles.button} onPress={handleRequestToken}>
          <Text style={styles.buttonText}>Join room</Text>
        </TouchableOpacity>

        {status ? <Text style={styles.status}>{status}</Text> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#0b0e14",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: "#111620",
    borderRadius: 18,
    padding: 24,
    borderWidth: 1,
    borderColor: "rgba(237,241,247,0.09)",
    gap: 12,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    backgroundColor: "#07090d",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#2dd4bf",
  },
  badgeText: {
    color: "#9aa4b6",
    fontSize: 12,
  },
  title: {
    color: "#edf1f7",
    fontSize: 24,
    fontWeight: "600",
    marginTop: 6,
  },
  subtitle: {
    color: "#9aa4b6",
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  input: {
    height: 46,
    borderRadius: 10,
    backgroundColor: "#07090d",
    paddingHorizontal: 14,
    color: "#edf1f7",
    borderWidth: 1,
    borderColor: "rgba(237,241,247,0.1)",
  },
  button: {
    height: 46,
    borderRadius: 10,
    backgroundColor: "#edf1f7",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  buttonText: {
    color: "#07090d",
    fontSize: 15,
    fontWeight: "600",
  },
  status: {
    color: "#2dd4bf",
    fontSize: 12,
    marginTop: 4,
  },
});
