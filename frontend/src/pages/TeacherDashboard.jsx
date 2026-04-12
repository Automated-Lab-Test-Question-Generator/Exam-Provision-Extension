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
    // Auto-refresh papers explicitly every 10 seconds
    const interval = setInterval(() => {
      fetchPapers();
    }, 10000);
    return () => clearInterval(interval);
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
    <div className="min-h-screen w-full px-6 md:px-10 py-8 bg-slate-50 dark:bg-slate-900 transition-colors duration-300">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between w-full mb-8 items-center gap-4">
          <h1 className="text-3xl font-extrabold text-blue-700 dark:text-blue-400 m-0 w-full md:w-auto">
            Teacher Dashboard
          </h1>
          <div className="flex justify-end gap-3 w-full md:w-auto">
            <button
              onClick={() => navigate("/create-test")}
              className="bg-emerald-600 dark:bg-emerald-500 text-white px-5 py-2.5 rounded-xl hover:bg-emerald-700 dark:hover:bg-emerald-600 shadow-md transition-all font-semibold"
            >
              + Create New Paper
            </button>
            <button
              onClick={() => navigate("/create-from-doc")}
              className="bg-indigo-600 dark:bg-indigo-500 text-white px-5 py-2.5 rounded-xl hover:bg-indigo-700 dark:hover:bg-indigo-600 shadow-md transition-all font-semibold"
            >
              + Upload .docx
            </button>
          </div>
        </div>

        <div className="flex justify-center mb-10 w-full">
          <div className="relative w-full max-w-2xl">
            <span className="absolute inset-y-0 left-0 flex items-center pl-4 text-slate-400">
              🔍
            </span>
            <input
              type="text"
              placeholder="Search papers by title..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="border border-slate-300 dark:border-slate-600 rounded-2xl w-full py-3.5 pl-12 pr-4 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
            />
          </div>
        </div>

        <div className="w-full mx-auto bg-white dark:bg-slate-800 rounded-2xl shadow-xl overflow-hidden border border-slate-200 dark:border-slate-700">
          {filteredPapers.length === 0 ? (
            <p className="text-center text-slate-500 dark:text-slate-400 py-12 text-lg font-medium">No papers found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                    <th className="p-4 font-semibold">ID</th>
                    <th className="p-4 font-semibold">Title</th>
                    <th className="p-4 font-semibold text-center">Students</th>
                    <th className="p-4 font-semibold text-center">Status</th>
                    <th className="p-4 font-semibold text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                  {filteredPapers.map((paper) => (
                    <tr
                      key={paper.id}
                      className={`group hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors duration-200 ${paper.is_live === 1 ? "bg-emerald-50/30 dark:bg-emerald-900/10" : ""}`}
                    >
                      <td className="p-4 text-slate-600 dark:text-slate-400 font-medium">{paper.id}</td>
                      <td className="p-4 font-semibold text-slate-900 dark:text-slate-100 text-lg">{paper.title}</td>
                      <td className="p-4 font-bold text-center text-blue-600 dark:text-blue-400 text-lg">
                        {studentCounts[paper.id] !== undefined ? studentCounts[paper.id] : "..."}
                      </td>
                      <td className="p-4 text-center">
                        <button
                          onClick={() => handleToggleLive(paper)}
                          disabled={togglingId === paper.id}
                          className={`px-4 py-1.5 rounded-full text-white font-bold text-sm tracking-wide transition-all shadow-sm ${
                            paper.is_live === 1
                              ? "bg-emerald-500 hover:bg-rose-500 dark:bg-emerald-600 dark:hover:bg-rose-600 shadow-emerald-500/30"
                              : "bg-slate-400 hover:bg-emerald-500 dark:bg-slate-600 dark:hover:bg-emerald-500"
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
                      <td className="p-4 text-center">
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <button
                            onClick={() => navigate(`/edit-paper/${paper.id}`)}
                            className="bg-sky-100 hover:bg-sky-200 text-sky-700 dark:bg-sky-900/40 dark:text-sky-400 dark:hover:bg-sky-800 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => navigate(`/view-paper/${paper.id}`)}
                            className="bg-emerald-100 hover:bg-emerald-200 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400 dark:hover:bg-emerald-800 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors"
                          >
                            View
                          </button>
                          <button
                            onClick={() => navigate(`/report/${paper.id}`)}
                            className="bg-indigo-100 hover:bg-indigo-200 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400 dark:hover:bg-indigo-800 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors"
                          >
                            Report
                          </button>
                          <button
                            onClick={() => handleDelete(paper.id)}
                            className="bg-rose-100 hover:bg-rose-200 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400 dark:hover:bg-rose-800 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TeacherDashboard;
