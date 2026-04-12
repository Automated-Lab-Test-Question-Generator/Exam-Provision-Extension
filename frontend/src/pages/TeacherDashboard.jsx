import React, { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

const BASE_API_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;
const API_URL = `${BASE_API_URL}/api/paper`;

const TeacherDashboard = () => {
  const [papers, setPapers] = useState([]);
  const [studentCounts, setStudentCounts] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const [togglingId, setTogglingId] = useState(null);
  const navigate = useNavigate();

  const fetchPapers = async () => {
    try {
      const teacherId = localStorage.getItem("teacherId");
      if (!teacherId) {
        toast.info("Login to your account");
        navigate("/teacher-login");
        return;
      }
      const res = await axios.get(`${API_URL}/teacher/${teacherId}`);
      const papersData = res.data || [];
      setPapers(papersData);
      
      papersData.forEach(async (paper) => {
        try {
          const countRes = await axios.get(`${API_URL}/${paper.id}/student-count`);
          setStudentCounts(prev => ({...prev, [paper.id]: countRes.data.count}));
        } catch (e) {
          console.error("Failed to fetch student count", e);
        }
      });
    } catch (err) {
      toast.error("Failed to load papers.");
    }
  };

  useEffect(() => {
    fetchPapers();
  }, []);

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this paper? This cannot be undone.")) return;
    try {
      await axios.delete(`${API_URL}/${id}`);
      toast.success("Paper deleted.");
      fetchPapers();
    } catch (err) {
      toast.error("Failed to delete.");
    }
  };

  const handleToggleLive = async (paper) => {
    const newLive = paper.is_live === 1 ? 0 : 1;
    setTogglingId(paper.id);
    try {
      await axios.put(`${BASE_API_URL}/api/paper/${paper.id}/live`, {
        is_live: newLive,
      });
      toast.success(
        newLive
          ? `"${paper.title}" is now LIVE — students can see it.`
          : `"${paper.title}" is now hidden from students.`,
      );
      fetchPapers();
    } catch (err) {
      toast.error("Failed to update live status.");
    } finally {
      setTogglingId(null);
    }
  };

  const filteredPapers = papers.filter((p) =>
    p.title.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  return (
    <div className="min-h-screen w-full px-10">
      <div className="flex justify-end w-full mb-6">
        <button
          onClick={() => navigate("/create-test")}
          className="bg-green-600 text-white px-5 py-2 rounded-xl hover:bg-green-700 mr-3"
        >
          + Create New Paper
        </button>
        <button
          onClick={() => navigate("/create-from-doc")}
          className="bg-blue-600 text-white px-5 py-2 rounded-xl hover:bg-blue-700"
        >
          + Upload .docx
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
                <th className="border p-2">Students</th>
                <th className="border p-2">Status</th>
                <th className="border p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPapers.map((paper) => (
                <tr
                  key={paper.id}
                  className={`text-center ${paper.is_live === 1 ? "bg-green-50" : ""}`}
                >
                  <td className="border p-2">{paper.id}</td>
                  <td className="border p-2 font-medium">{paper.title}</td>
                  <td className="border p-2 font-semibold text-blue-600">{studentCounts[paper.id] !== undefined ? studentCounts[paper.id] : "..."}</td>
                  <td className="border p-2">
                    <button
                      onClick={() => handleToggleLive(paper)}
                      disabled={togglingId === paper.id}
                      className={`px-3 py-1 rounded-lg text-white font-semibold text-sm transition-colors ${
                        paper.is_live === 1
                          ? "bg-green-600 hover:bg-red-600"
                          : "bg-gray-400 hover:bg-green-600"
                      }`}
                      title={
                        paper.is_live === 1
                          ? "Click to hide from students"
                          : "Click to make visible to students"
                      }
                    >
                      {togglingId === paper.id
                        ? "..."
                        : paper.is_live === 1
                          ? "LIVE"
                          : "Inactive"}
                    </button>
                  </td>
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
                      View
                    </button>
                    <button
                      onClick={() => navigate(`/report/${paper.id}`)}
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
