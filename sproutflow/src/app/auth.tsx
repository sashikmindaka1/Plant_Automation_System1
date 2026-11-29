import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { router } from 'expo-router';

type AuthMode = 'login' | 'signup' | 'forgot';

export default function Auth() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');

  const handleAuth = () => {
    const cleanEmail = email.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      Alert.alert('Validation Error', 'Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      Alert.alert(
        'Reset Link Sent',
        `Password reset instructions sent to ${cleanEmail}.`
      );
      setMode('login');
      return;
    }

    if (mode === 'signup' && name.trim().length < 2) {
      Alert.alert('Validation Error', 'Please enter your full name.');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Validation Error', 'Password must be at least 6 characters.');
      return;
    }

    console.log(mode === 'login' ? 'Logging in...' : 'Signing up...');
    // TODO: Connect to backend /api/auth/login or /api/auth/register
    router.replace('/zones');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>SproutFlow</Text>
      <Text style={styles.subtitle}>
        {mode === 'login'
          ? 'Welcome Back!'
          : mode === 'signup'
          ? 'Create Account'
          : 'Reset Password'}
      </Text>

      {mode === 'signup' && (
        <TextInput
          style={styles.input}
          placeholder="Full Name"
          placeholderTextColor="#777"
          value={name}
          onChangeText={setName}
        />
      )}

      <TextInput
        style={styles.input}
        placeholder="Email"
        placeholderTextColor="#777"
        keyboardType="email-address"
        autoCapitalize="none"
        value={email}
        onChangeText={setEmail}
      />

      {mode !== 'forgot' && (
        <TextInput
          style={styles.input}
          placeholder="Password (min 6 chars)"
          placeholderTextColor="#777"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
      )}

      <TouchableOpacity style={styles.button} onPress={handleAuth}>
        <Text style={styles.buttonText}>
          {mode === 'login'
            ? 'Login'
            : mode === 'signup'
            ? 'Sign Up'
            : 'Send Reset Link'}
        </Text>
      </TouchableOpacity>

      {mode === 'login' && (
        <TouchableOpacity onPress={() => setMode('forgot')}>
          <Text style={styles.forgotText}>Forgot Password?</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity
        onPress={() => setMode(mode === 'login' ? 'signup' : 'login')}
      >
        <Text style={styles.switchText}>
          {mode === 'login'
            ? "Need an account? Sign Up"
            : 'Back to Login'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
    backgroundColor: '#f4fbf4',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#2e7d32',
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 30,
    color: '#555',
  },
  input: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 10,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  button: {
    backgroundColor: '#2e7d32',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  forgotText: {
    textAlign: 'center',
    marginTop: 14,
    color: '#555',
    fontSize: 14,
  },
  switchText: {
    textAlign: 'center',
    marginTop: 18,
    color: '#2e7d32',
    fontWeight: '600',
  },
});