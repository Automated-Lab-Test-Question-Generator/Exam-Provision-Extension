import React, { useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { Trash2, Scissors, Plus } from "lucide-react";

function CreatePaperFromDoc() {
  const navigate = useNavigate();

  const [documentFile, setDocumentFile] = useState(null);
  const [paperName, setPaperName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [parsedParts, setParsedParts] = useState([]);
  const [images, setImages] = useState({});
  const [draggedItem, setDraggedItem] = useState(null);
  
  // ⭐ NEW: Marks configuration
  const [totalMarks, setTotalMarks] = useState(50);
  const [marksDeductedOnChange, setMarksDeductedOnChange] = useState(7);
  const [createdPaperId, setCreatedPaperId] = useState(null);
  const [markPhases, setMarkPhases] = useState([]);
  const [phaseCount, setPhaseCount] = useState(0);
  const [savingPhases, setSavingPhases] = useState(false);

  const BASE_API_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;
  const TEACHER_API = `${BASE_API_URL}/api/teacher`;
  
  const handleFileChange = (e) => {
    setDocumentFile(e.target.files[0]);
  };

  const handleQuestionTextChange = (partIndex, qIndex, value) => {
    const updated = [...parsedParts];
    updated[partIndex].questions[qIndex].text = value;
    setParsedParts(updated);
  };

  const handleImageChange = (pIdx, qIdx, file) => {
    setImages((prev) => ({
      ...prev,
      [`${pIdx}-${qIdx}`]: file,
    }));
  };

  const handleAddQuestion = (partIndex, qIndex) => {
    const updated = [...parsedParts];
    updated[partIndex].questions.splice(qIndex + 1, 0, { 
      text: "", 
      imageKey: null 
    });
    setParsedParts(updated);
    toast.success("New question added");
  };

  const handleDeleteQuestion = (partIndex, qIndex) => {
    if (!confirm("Are you sure you want to delete this question?")) return;
    
    const updated = [...parsedParts];
    updated[partIndex].questions.splice(qIndex, 1);
    setParsedParts(updated);
    
    const oldKey = `${partIndex}-${qIndex}`;
    const newImages = { ...images };
    delete newImages[oldKey];
    setImages(newImages);
    
    toast.success("Question deleted");
  };

  const handleSplitQuestion = (partIndex, qIndex) => {
    const question = parsedParts[partIndex].questions[qIndex];
    const text = question.text;
    
    const sentences = text.split(/\.\s+(?=[A-Z])/);
    
    if (sentences.length < 2) {
      toast.error("Cannot split: question has only one sentence");
      return;
    }
    
    const midPoint = Math.ceil(sentences.length / 2);
    const firstPart = sentences.slice(0, midPoint).join('. ') + '.';
    const secondPart = sentences.slice(midPoint).join('. ');
    
    const updated = [...parsedParts];
    updated[partIndex].questions[qIndex].text = firstPart.trim();
    updated[partIndex].questions.splice(qIndex + 1, 0, { text: secondPart.trim(), imageKey: null });
    
    setParsedParts(updated);
    toast.success("Question split into two");
  };

  const handleDragStart = (partIndex, qIndex) => {
    setDraggedItem({ partIndex, qIndex });
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (partIndex, qIndex) => {
    if (!draggedItem) return;
    
    if (draggedItem.partIndex !== partIndex) {
      toast.error("Can only merge questions within the same part");
      setDraggedItem(null);
      return;
    }
    
    if (Math.abs(draggedItem.qIndex - qIndex) !== 1) {
      toast.error("Can only merge adjacent questions (drag to the question directly above or below)");
      setDraggedItem(null);
      return;
    }
    
    const updated = [...parsedParts];
    const fromQ = updated[partIndex].questions[draggedItem.qIndex];
    const toQ = updated[partIndex].questions[qIndex];
    
    const mergedText = fromQ.text + ' ' + toQ.text;
    
    const keepIndex = Math.min(draggedItem.qIndex, qIndex);
    const removeIndex = Math.max(draggedItem.qIndex, qIndex);
    
    updated[partIndex].questions[keepIndex].text = mergedText;
    updated[partIndex].questions.splice(removeIndex, 1);
    
    setParsedParts(updated);
    setDraggedItem(null);
    toast.success("Questions merged");
  };

  const handleProcessDocument = async () => {
    if (!paperName) return toast.error("Enter a paper name first.");
    if (!documentFile) return toast.error("Select a document to upload.");

    setIsLoading(true);

    const formData = new FormData();
    formData.append("title", paperName);
    formData.append("document", documentFile);

    try {
      const response = await axios.post(
        `${BASE_API_URL}/api/paper/create-from-doc`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );

      setParsedParts(response.data.parts);
      toast.success("Document parsed! Review, merge, split, or delete questions as needed.");
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          "Error processing document. Ensure it's a valid DOCX file."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleFinalSave = async () => {
    if (parsedParts.length === 0) return toast.error("No questions to save.");

    setIsSaving(true);
    const formData = new FormData();
    formData.append("title", paperName);
    formData.append("totalMarks", totalMarks);
    formData.append("marksDeductedOnChange", marksDeductedOnChange);

    const partsToSend = parsedParts.map((p, pIdx) => ({
      questions: p.questions.map((qObj, qIdx) => {
        const imageKey = `${pIdx}-${qIdx}`;
        let questionObject = { text: qObj.text };

        if (images[imageKey]) {
          questionObject.imageKey = imageKey;
        }
        return questionObject;
      }),
    }));

    formData.append("parts", JSON.stringify(partsToSend));

    Object.keys(images).forEach((key) => {
      formData.append(`mapping-${key}`, images[key]);
    });

    try {
      const res = await axios.post(`${BASE_API_URL}/api/paper/create`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const pid = res.data?.paperId;
      if (pid) {
        setCreatedPaperId(pid);
        setMarkPhases([]);
        toast.success("Paper saved. Optionally configure mark phases below.");
      } else {
        toast.success("Paper created successfully from document.");
        navigate("/dashboard");
      }
    } catch (err) {
      toast.error("Error saving final paper.");
    } finally {
      setIsSaving(false);
    }
  };

  const addMarkPhaseRow = () => {
    setMarkPhases((prev) => [
      ...prev,
      { phase_name: "", max_marks: 0, deduct_on_change: false },
    ]);
  };

  const applyPhaseCount = () => {
    const count = parseInt(phaseCount, 10);
    if (Number.isNaN(count) || count < 0) {
      toast.error("Enter a valid phase count.");
      return;
    }
    setMarkPhases((prev) => {
      const next = [...prev];
      if (count > next.length) {
        while (next.length < count) {
          next.push({
            phase_name: "",
            max_marks: 0,
            deduct_on_change: false,
          });
        }
      } else {
        next.length = count;
      }
      return next;
    });
  };

  const updateMarkPhase = (index, field, value) => {
    setMarkPhases((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const removeMarkPhaseRow = (index) => {
    setMarkPhases((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveMarkPhases = async () => {
    if (!createdPaperId) return;
    const phases = markPhases
      .map((p) => ({
        phase_name: (p.phase_name || "").trim() || "Phase",
        max_marks: parseInt(p.max_marks, 10) || 0,
        deduct_on_change: !!p.deduct_on_change,
      }))
      .filter((p) => p.max_marks >= 0 && p.phase_name);

    setSavingPhases(true);
    try {
      await axios.post(`${TEACHER_API}/paper-phases`, {
        paperId: createdPaperId,
        phases,
      });
      toast.success("Mark phases saved.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save phases.");
    } finally {
      setSavingPhases(false);
    }
  };

  const phaseMaxSum = markPhases.reduce(
    (s, p) => s + (parseInt(p.max_marks, 10) || 0),
    0,
  );

  return (
    <div className="max-w-4xl mx-auto p-6 mt-16 bg-white shadow-lg rounded-xl">
      <div className="flex justify-between items-center mb-6">
        <button
          onClick={() => navigate("/create-test")}
          className="bg-gray-500 text-white px-4 py-2 rounded-lg hover:bg-gray-600 font-semibold"
        >
          Manual Creation
        </button>
        <h2 className="text-3xl font-bold text-gray-800">
          Create Paper from Document
        </h2>
        <div className="w-48"></div>
      </div>

      <div className="mb-6">
        <label className="block font-medium text-gray-700 mb-2">
          Paper Name:
        </label>
        <input
          type="text"
          value={paperName}
          onChange={(e) => setPaperName(e.target.value)}
          className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-purple-500"
          disabled={isLoading || parsedParts.length > 0}
        />
      </div>

      {/* ⭐ NEW: Marks Configuration */}
      <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <h3 className="text-lg font-semibold mb-3 text-blue-800">Marks Configuration</h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block font-medium text-gray-700 mb-2">
              Total Marks:
            </label>
            <input
              type="number"
              min="0"
              value={totalMarks}
              onChange={(e) => setTotalMarks(Number(e.target.value))}
              className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              disabled={parsedParts.length > 0}
            />
          </div>
          <div>
            <label className="block font-medium text-gray-700 mb-2">
              Marks Deducted on Question Change:
            </label>
            <input
              type="number"
              min="0"
              value={marksDeductedOnChange}
              onChange={(e) => setMarksDeductedOnChange(Number(e.target.value))}
              className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              disabled={parsedParts.length > 0}
            />
          </div>
        </div>
        <p className="text-sm text-gray-600 mt-2">
          Students who change questions will get: {totalMarks - marksDeductedOnChange} marks (instead of {totalMarks})
        </p>
      </div>

      {parsedParts.length === 0 ? (
        <div className="mb-8 p-4 border-2 border-dashed border-purple-300 rounded-lg bg-purple-50">
          <label className="block font-medium text-gray-700 mb-2">
            Select Document (.docx only):
          </label>
          <input
            type="file"
            accept=".docx"
            onChange={handleFileChange}
            className="w-full p-2 border rounded-lg bg-white"
            disabled={isLoading}
          />

          <button
            onClick={handleProcessDocument}
            className={`mt-4 w-full px-5 py-2 rounded-lg text-white font-semibold ${
              isLoading ? "bg-purple-400" : "bg-purple-600 hover:bg-purple-700"
            }`}
            disabled={isLoading || !documentFile}
          >
            {isLoading ? "Processing Document..." : "Parse Document"}
          </button>
        </div>
      ) : (
        <div className="mb-6">
          <div className="bg-blue-50 border border-blue-300 rounded-lg p-4 mb-4">
            <h3 className="text-lg font-semibold mb-2 text-blue-800">
              How to edit questions:
            </h3>
            <ul className="text-sm text-blue-700 space-y-1">
              <li>• <strong>Add:</strong> Click the + icon to insert a new empty question below</li>
              <li>• <strong>Merge:</strong> Drag a question onto an adjacent question to combine them</li>
              <li>• <strong>Split:</strong> Click the scissors icon to split a question into two</li>
              <li>• <strong>Delete:</strong> Click the trash icon to remove unwanted questions</li>
              <li>• <strong>Edit:</strong> Click in the text area to modify question text</li>
            </ul>
          </div>

          <h3 className="text-xl font-semibold mb-4 text-purple-700">
            Review Extracted Questions
          </h3>

          {parsedParts.map((part, pIdx) => (
            <div key={pIdx} className="mb-6 p-4 bg-gray-50 rounded-lg border">
              <h4 className="text-lg font-bold mb-3">
                {part.partName || `Part ${pIdx + 1}`}
              </h4>

              {part.questions.map((q, qIdx) => (
                <div
                  key={qIdx}
                  draggable
                  onDragStart={() => handleDragStart(pIdx, qIdx)}
                  onDragOver={handleDragOver}
                  onDrop={() => handleDrop(pIdx, qIdx)}
                  className="mb-3 p-3 bg-white rounded-lg border-2 border-gray-200 hover:border-purple-300 transition-colors cursor-move"
                >
                  <div className="flex justify-between items-start mb-2">
                    <label className="block font-semibold text-gray-700">
                      Q{qIdx + 1}:
                    </label>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleAddQuestion(pIdx, qIdx)}
                        className="text-green-600 hover:text-green-800 p-1"
                        title="Add new question below"
                        disabled={isSaving}
                      >
                        <Plus size={18} />
                      </button>
                      <button
                        onClick={() => handleSplitQuestion(pIdx, qIdx)}
                        className="text-blue-600 hover:text-blue-800 p-1"
                        title="Split question"
                        disabled={isSaving}
                      >
                        <Scissors size={18} />
                      </button>
                      <button
                        onClick={() => handleDeleteQuestion(pIdx, qIdx)}
                        className="text-red-600 hover:text-red-800 p-1"
                        title="Delete question"
                        disabled={isSaving}
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                  
                  <textarea
                    value={q.text}
                    onChange={(e) =>
                      handleQuestionTextChange(pIdx, qIdx, e.target.value)
                    }
                    className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                    rows="3"
                    disabled={isSaving}
                    placeholder="Enter question text..."
                  />

                  <label className="block mt-2 mb-1 text-sm text-gray-600">
                    Manual Image (Optional):
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      handleImageChange(pIdx, qIdx, e.target.files[0])
                    }
                    className="mt-1"
                    disabled={isSaving}
                  />
                </div>
              ))}
            </div>
          ))}

          <button
            onClick={handleFinalSave}
            className={`bg-green-600 text-white px-5 py-2 rounded-lg mt-4 font-semibold ${
              isSaving ? "bg-green-400" : "hover:bg-green-700"
            }`}
            disabled={isSaving || !!createdPaperId}
          >
            {isSaving
              ? "Saving Paper..."
              : createdPaperId
                ? "Paper Saved"
                : "Save Final Paper"}
          </button>

          {createdPaperId && (
            <div className="mt-8 p-4 border-2 border-indigo-200 rounded-xl bg-indigo-50/80">
              <h3 className="text-lg font-bold text-indigo-900 mb-2">
                Configure Mark Phases (optional)
              </h3>
              <p className="text-sm text-gray-600 mb-4">
                Paper ID: {createdPaperId}. Sum of max marks:{" "}
                <strong>{phaseMaxSum}</strong>
              </p>
              <div className="mb-3 flex items-end gap-2">
                <div>
                  <label className="text-xs text-gray-600 block">
                    Number of phases
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="w-28 border rounded p-2 text-sm"
                    value={phaseCount}
                    onChange={(e) => setPhaseCount(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  onClick={applyPhaseCount}
                  className="text-sm bg-slate-700 text-white px-3 py-2 rounded-lg"
                >
                  Set
                </button>
              </div>
              <button
                type="button"
                onClick={addMarkPhaseRow}
                className="mb-3 text-sm bg-indigo-600 text-white px-3 py-1.5 rounded-lg"
              >
                + Add Phase
              </button>
              <div className="space-y-3">
                {markPhases.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap gap-2 items-end bg-white p-3 rounded-lg border"
                  >
                    <div className="flex-1 min-w-[120px]">
                      <label className="text-xs text-gray-600">Phase name</label>
                      <input
                        className="w-full border rounded p-2 text-sm"
                        value={p.phase_name}
                        onChange={(e) =>
                          updateMarkPhase(idx, "phase_name", e.target.value)
                        }
                        placeholder="e.g. Write-Up"
                      />
                    </div>
                    <div className="w-24">
                      <label className="text-xs text-gray-600">Max</label>
                      <input
                        type="number"
                        min="0"
                        className="w-full border rounded p-2 text-sm"
                        value={p.max_marks}
                        onChange={(e) =>
                          updateMarkPhase(idx, "max_marks", e.target.value)
                        }
                      />
                    </div>
                    <label className="flex items-center gap-2 text-sm pb-2">
                      <input
                        type="checkbox"
                        checked={p.deduct_on_change}
                        onChange={(e) =>
                          updateMarkPhase(idx, "deduct_on_change", e.target.checked)
                        }
                      />
                      Deduct on change
                    </label>
                    <button
                      type="button"
                      onClick={() => removeMarkPhaseRow(idx)}
                      className="text-red-600 text-sm px-2"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleSaveMarkPhases}
                  disabled={savingPhases}
                  className="bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingPhases ? "Saving…" : "Save Mark Configuration"}
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/dashboard")}
                  className="bg-slate-600 text-white px-4 py-2 rounded-lg hover:bg-slate-700"
                >
                  Back to Dashboard
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default CreatePaperFromDoc;