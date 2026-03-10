import React from "react";

const Navbar = () => {
  return (
    <nav className="w-full flex justify-between fixed top-0 left-0 p-1 bg-gradient-to-r from-green-300 to-pink-300 z-50">
      <div className="mycontainer flex justify-between items-center px-4 h-14 text-black text-2xl font-bold">
        Welcome!
      </div>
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
    </nav>
  );
};

export default Navbar;
