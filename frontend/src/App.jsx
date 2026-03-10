import TeacherLogin from "./pages/TeacherLogin.jsx";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import "./App.css";
import { ToastContainer } from "react-toastify";
import CreateTest from "./pages/CreateTest.jsx";
import TeacherDashboard from "./pages/TeacherDashboard.jsx";
import Layout from "./components/Layout.jsx";
import EditPaper from "./pages/EditPaper.jsx";
import ViewPaper from "./pages/ViewPaper.jsx";
import CreatePaperFromDoc from "./pages/CreatePaperFromDoc.jsx";
import StudentLogin from "./pages/StudentLogin.jsx";
import StudentPaperView from "./pages/StudentPaperView.jsx";
import StudentTestInterface from "./pages/StudentTestInterface.jsx";
import AssignmentReport from "./pages/AssignmentReport.jsx";
import { useState, createContext, useContext } from "react";

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

const ProtectedTeacherRoute = ({ children }) => {
  const { isTeacherLoggedIn } = useAuth();
  return isTeacherLoggedIn ? children : <Navigate to="/teacher-login" replace />;
};

const ProtectedStudentRoute = ({ children }) => {
  const { isStudentLoggedIn } = useAuth();
  return isStudentLoggedIn ? children : <Navigate to="/" replace />;
};

function App() {
  const [isTeacherLoggedIn, setIsTeacherLoggedIn] = useState(false);
  const [isStudentLoggedIn, setIsStudentLoggedIn] = useState(false);

  const login = (userType) => {
    if (userType === "teacher") setIsTeacherLoggedIn(true);
    else if (userType === "student") setIsStudentLoggedIn(true);
  };

  const logout = (userType) => {
    if (userType === "teacher") setIsTeacherLoggedIn(false);
    else if (userType === "student") setIsStudentLoggedIn(false);
  };

  return (
    <AuthContext.Provider value={{ isTeacherLoggedIn, isStudentLoggedIn, login, logout }}>
      <Router>
        <ToastContainer />

        <Routes>
          <Route path="/teacher-login" element={<TeacherLogin />} />
          <Route path="/" element={<StudentLogin />} />
          
          <Route element={<Layout />}>
            <Route path="/dashboard" element={<ProtectedTeacherRoute><TeacherDashboard /></ProtectedTeacherRoute>} />
          </Route>
          <Route path="/create-test" element={<ProtectedTeacherRoute><CreateTest /></ProtectedTeacherRoute>} />
          <Route path="/edit-paper/:id" element={<ProtectedTeacherRoute><EditPaper /></ProtectedTeacherRoute>} />
          <Route path="/view-paper/:id" element={<ProtectedTeacherRoute><ViewPaper /></ProtectedTeacherRoute>} />
          <Route path="/create-from-doc" element={<ProtectedTeacherRoute><CreatePaperFromDoc /></ProtectedTeacherRoute>} />
          <Route path="/report/:paperId" element={<ProtectedTeacherRoute><AssignmentReport /></ProtectedTeacherRoute>} />
          
          <Route path="/student/view/:paperId" element={<ProtectedStudentRoute><StudentPaperView /></ProtectedStudentRoute>} />
          <Route path="/student/test/:paperId" element={<ProtectedStudentRoute><StudentTestInterface /></ProtectedStudentRoute>} />
        </Routes>
      </Router>
    </AuthContext.Provider>
  );
}

export default App;