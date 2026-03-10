import React, { useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../App";

import "./TeacherLogin.css"; 

const BASE_API_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;
const LOGIN_API_URL = `${BASE_API_URL}/api/teacher/login`;

const KeyIcon = () => (
  <img
    src="/logo-ramaiah.png"
    alt="Icon"
    style={{
      width: "3.75rem",
      height: "3.75rem",
      marginRight: "0.75rem",
      objectFit: "contain",
      opacity: 0.7,
    }}
  />
);

const TeacherLogin = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const res = await fetch(LOGIN_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error("Invalid username or password");
        return;
      }

      if (data.token) {
        localStorage.setItem("teacherToken", data.token);
      }

      if (data.teacher && data.teacher.id) {
        localStorage.setItem("teacherId", data.teacher.id);
      }

      login("teacher");

      toast.success("Login Successful!");

      setTimeout(() => navigate("/dashboard"), 600);
    } catch (error) {
      toast.error("Something went wrong");
    }
  };

  const inputBaseStyle = {
    width: "100%",
    padding: "0.75rem 1rem",
    borderRadius: "0.5rem",
    outline: "none",
    fontSize: "1rem",
    color: "#374151",
    backgroundColor: "#ffffff",
    transition: "all 150ms ease-in-out",
    boxSizing: "border-box",
  };

  return (
    <div className="login-wrapper">
      <div
        style={{
          backgroundColor: "white",
          padding: "2.5rem",
          borderRadius: "0.75rem",
          boxShadow:
            "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
          width: "100%",
          maxWidth: "28rem",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: "2rem",
          }}
        >
          <KeyIcon />
          <h1
            style={{
              fontSize: "1.5rem",
              fontWeight: "600",
              color: "#1f2937",
              margin: 0,
            }}
          >
            Teacher Login
          </h1>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "1.5rem",
          }}
        >
          <div>
            <input
              type="text"
              id="username"
              name="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              placeholder="Enter your username"
              style={{
                ...inputBaseStyle,
                border: "1px solid #d1d5db",
              }}
            />
          </div>

          <div>
            <input
              type="password"
              id="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="Enter Password"
              style={{
                ...inputBaseStyle,
                border: "1px solid #60a5fa",
              }}
            />
          </div>

          <button
            type="submit"
            style={{
              width: "66.666667%",
              margin: "2rem auto 0",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "0.75rem 0",
              fontWeight: "500",
              borderRadius: "0.5rem",
              color: "white",
              fontSize: "1.125rem",
              cursor: "pointer",
              border: "none",

              backgroundColor: "#3b82f6",
              boxShadow: "0 4px 6px -1px rgba(59, 130, 246, 0.5)",
            }}
          >
            Log In
          </button>
        </form>

        <div
          style={{
            textAlign: "center",
            marginTop: "1rem",
          }}
        ></div>
      </div>
    </div>
  );
};

export default TeacherLogin;