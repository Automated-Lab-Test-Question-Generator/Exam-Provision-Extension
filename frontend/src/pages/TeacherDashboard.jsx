import React, { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

// ⭐ CHANGE: Use environment variable instead of hardcoded URL
const BASE_API_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;
const API_URL = `${BASE_API_URL}/api/paper`;

const TeacherDashboard = () => {
  const [papers, setPapers] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");

  // const API_URL = "http://localhost:8000/api/paper"; // Removed
  const navigate = useNavigate();

  const fetchPapers = async () => {
    try {
      const token = localStorage.getItem("teacherToken");
      const teacherId = localStorage.getItem("teacherId");

      if (!teacherId) {
        toast.info("Login to your account");
        navigate("/teacher-login")
        return;
      }

      // ⭐ Updated API_URL is used here
      const res = await axios.get(`${API_URL}/teacher/${teacherId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      setPapers(res.data || []);
    } catch (err) {
      // console.error("Error fetching papers:", err);
    }
  };

  useEffect(() => {
    fetchPapers();
  }, []);

  const handleDelete = async (id) => {
    try {
      // ⭐ Updated API_URL is used here
      await axios.delete(`${API_URL}/${id}`);
      fetchPapers();
    } catch (err) {
      // console.error("Error deleting paper:", err);
    }
  };

  // Navigate to the Report Page
  const handleViewReport = (paperId) => {
    navigate(`/report/${paperId}`);
  };

  const filteredPapers = papers.filter((p) =>
    p.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen w-full px-10">
      <div className="flex justify-end w-full mb-6 ">
        <button
          onClick={() => navigate("/create-test")}
          className="bg-green-600 text-white px-5 py-2 rounded-xl hover:bg-green-700"
        >
          + Create New Paper
        </button>
      </div>

      <div className="flex justify-center mb-6">
        <input
          type="text"
          placeholder="Search papers..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="border rounded-xl p-2 w-1/2"
        />
      </div>

      <div className="w-[90%] mx-auto">
        {filteredPapers.length === 0 ? (
          <p className="text-center text-gray-500">No papers found.</p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-gray-200">
                <th className="border p-2">ID</th>
                <th className="border p-2">Title</th>
                <th className="border p-2">Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredPapers.map((paper) => (
                <tr key={paper.id} className="text-center">
                  <td className="border p-2">{paper.id}</td>
                  <td className="border p-2">{paper.title}</td>

                  <td className="border p-2 space-x-3 space-y-1">
                    <button
                      onClick={() => navigate(`/edit-paper/${paper.id}`)}
                      className="text-blue-600 hover:underline"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => handleDelete(paper.id)}
                      className="text-red-600 hover:underline"
                    >
                      Delete
                    </button>

                    <button
                      onClick={() => navigate(`/view-paper/${paper.id}`)}
                      className="text-green-600 hover:underline"
                    >
                      View Paper
                    </button>

                    <button
                      onClick={() => handleViewReport(paper.id)}
                      className="text-purple-600 hover:underline font-semibold"
                    >
                      Report
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default TeacherDashboard;
