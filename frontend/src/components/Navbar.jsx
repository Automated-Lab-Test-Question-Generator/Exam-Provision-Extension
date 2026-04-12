import React, { useState, useEffect } from "react";

const Navbar = () => {
  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    // Check localStorage for saved preference
    const savedMode = localStorage.getItem("darkMode");
    if (savedMode === "true") {
      setIsDarkMode(true);
      document.body.classList.add("dark");
    }
  }, []);

  const toggleDarkMode = () => {
    const newMode = !isDarkMode;
    setIsDarkMode(newMode);
    localStorage.setItem("darkMode", newMode.toString());

    if (newMode) {
      document.body.classList.add("dark");
    } else {
      document.body.classList.remove("dark");
    }
  };

  return (
    <nav className="w-full flex justify-between fixed top-0 left-0 p-1 bg-gradient-to-r from-green-300 to-pink-300 z-50">
      <div className="mycontainer flex justify-between items-center px-4 h-14 text-black text-2xl font-bold">
        Welcome!
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={toggleDarkMode}
          className="px-3 py-2 rounded-lg text-black hover:bg-gray-200 transition-colors"
          title="Toggle dark mode"
        >
          {isDarkMode ? "☀️" : "🌙"}
        </button>
        <button
          onClick={() => {
            localStorage.removeItem("teacherToken");
            localStorage.removeItem("teacherId");
            window.location.href = "/teacher-login";
          }}
          className="bg-red-600 px-4 py-2 rounded-lg text-white hover:bg-red-700"
        >
          Logout
        </button>
      </div>
    </nav>
  );
};

export default Navbar;
