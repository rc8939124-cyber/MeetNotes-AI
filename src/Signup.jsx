import { useState } from "react";
import axios from "axios";

const API_URL = "http://localhost:5000";

function Signup({ onLoginClick }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSignup = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);
      setMessage("");

      const response = await axios.post(
        `${API_URL}/api/auth/signup`,
        {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        }
      );

      setMessage(
        response.data.message ||
        "Signup successful! Please login."
      );

      setName("");
      setEmail("");
      setPassword("");

    } catch (error) {
      console.error("Signup error:", error);

      setMessage(
        error.response?.data?.message ||
        "Signup failed. Please try again."
      );

    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <h1>MeetNotes AI</h1>
      <h2>Create Account</h2>
      <p>Sign up to get started</p>

      <form onSubmit={handleSignup}>
        <input
          type="text"
          placeholder="Enter your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <input
          type="email"
          placeholder="Enter your email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <input
          type="password"
          placeholder="Create password (minimum 8 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          required
        />

        <button type="submit" disabled={loading}>
          {loading ? "Creating Account..." : "Sign Up"}
        </button>
      </form>

      <p>{message}</p>

      <p>
        Already have an account?{" "}
        <button type="button" onClick={onLoginClick}>
          Login
        </button>
      </p>
    </div>
  );
}

export default Signup;