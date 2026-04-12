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
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900 transition-colors duration-300 p-4">
      <div
        className="w-full max-w-md bg-white/80 dark:bg-slate-800/80 backdrop-blur-xl border border-slate-200 dark:border-slate-700/50 p-10 rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] transition-all"
      >
        <div className="flex flex-col items-center justify-center mb-10">
          <KeyIcon />
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight mt-6 text-center">
            Teacher Portal
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <div className="relative">
            <input
              type="text"
              id="username"
              name="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              placeholder="Username"
              className="w-full px-5 py-3.5 bg-slate-50 dark:bg-slate-900/50 text-slate-900 dark:text-slate-100 placeholder-slate-400 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all duration-200 font-medium"
            />
          </div>

          <div className="relative">
            <input
              type="password"
              id="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="Password"
              className="w-full px-5 py-3.5 bg-slate-50 dark:bg-slate-900/50 text-slate-900 dark:text-slate-100 placeholder-slate-400 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all duration-200 font-medium"
            />
          </div>

          <button
            type="submit"
            className="w-full mt-4 py-3.5 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-lg font-bold rounded-xl shadow-lg shadow-blue-500/30 transform hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 focus:outline-none focus:ring-4 focus:ring-blue-500/50 flex items-center justify-center gap-2"
          >
            Authenticate
          </button>
        </form>
      </div>
    </div>
  );
};

export default TeacherLogin;