import { useState, useEffect, useRef } from "react";
import axios from "axios";
import "./App.css";

import Login from "./Login";
import Signup from "./Signup";

const API_URL = "http://localhost:5000";

// JWT authentication configuration
const getAuthConfig = () => {
  const token = localStorage.getItem("token");

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

function App() {
  // AUTHENTICATION
  const [isLoggedIn, setIsLoggedIn] = useState(
    Boolean(localStorage.getItem("token"))
  );

  const [authPage, setAuthPage] = useState("login");

  const handleLoginSuccess = () => {
    setIsLoggedIn(true);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    setMeetings([]);
    setIsLoggedIn(false);
    setAuthPage("login");
  };

  // MEETING STATES
  const [title, setTitle] = useState("");
  const [transcript, setTranscript] = useState("");
  const [audioFile, setAudioFile] = useState(null);

  const audioInputRef = useRef(null);

  const [meetings, setMeetings] = useState([]);
  const [view, setView] = useState("new");
  const [searchText, setSearchText] = useState("");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");

  // COMMON ERROR HANDLER
  const handleApiError = (error, fallback) => {
    console.error(error);

    if (error.response?.status === 401) {
      handleLogout();
      setMessage("Session expired. Please login again.");
      return;
    }

    setMessage(
      error.response?.data?.message ||
      error.response?.data?.error ||
      fallback
    );
  };

  // FETCH ONLY LOGGED-IN USER MEETINGS
  const fetchMeetings = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/notes`,
        getAuthConfig()
      );

      setMeetings(
        Array.isArray(response.data)
          ? response.data
          : []
      );

      return true;
    } catch (error) {
      handleApiError(error, "Unable to load meetings.");
      return false;
    }
  };

  // FETCH AFTER LOGIN
  useEffect(() => {
    if (isLoggedIn) {
      fetchMeetings();
    }
  }, [isLoggedIn]);

  // NEW MEETING
  const openNewMeeting = () => {
    setView("new");
    setMessage("");
    setEditingId(null);
  };

  // MY MEETINGS
  const openMyMeetings = async () => {
    setView("meetings");
    setMessage("");
    setEditingId(null);

    await fetchMeetings();
  };

  // SEARCH
  const openSearch = async () => {
    setView("search");
    setSearchText("");
    setMessage("");
    setEditingId(null);

    await fetchMeetings();
  };

  // GENERATE NOTES
  const generateNotes = async () => {
    if (!title.trim() || !transcript.trim()) {
      setMessage("Please enter meeting title and transcript.");
      return;
    }

    try {
      setLoading(true);
      setMessage("");

      const response = await axios.post(
        `${API_URL}/notes`,
        {
          title: title.trim(),
          content: transcript.trim(),
        },
        getAuthConfig()
      );

      setMessage(
        response.data.message ||
        "Meeting notes generated successfully!"
      );

      setTitle("");
      setTranscript("");

      await fetchMeetings();
    } catch (error) {
      handleApiError(error, "Unable to generate notes.");
    } finally {
      setLoading(false);
    }
  };

  // AUDIO UPLOAD
  const uploadAudio = async () => {
    if (!title.trim()) {
      setMessage("Please enter meeting title.");
      return;
    }

    if (!audioFile) {
      setMessage("Please select an audio file.");
      return;
    }

    try {
      setLoading(true);
      setMessage("");

      const formData = new FormData();

      formData.append("title", title.trim());
      formData.append("audio", audioFile);

      const response = await axios.post(
        `${API_URL}/notes/audio`,
        formData,
        getAuthConfig()
      );

      setMessage(
        response.data.message ||
        "Audio processed successfully!"
      );

      setTitle("");
      setAudioFile(null);

      if (audioInputRef.current) {
        audioInputRef.current.value = "";
      }

      await fetchMeetings();
    } catch (error) {
      handleApiError(error, "Unable to process audio.");
    } finally {
      setLoading(false);
    }
  };

  // AI SUMMARY
  const generateAISummary = async (meetingId) => {
    try {
      setLoading(true);
      setMessage("");

      const response = await axios.post(
        `${API_URL}/notes/${meetingId}/summarize`,
        {},
        getAuthConfig()
      );

      setMessage(
        response.data.message ||
        "AI summary generated successfully!"
      );

      await fetchMeetings();
    } catch (error) {
      handleApiError(error, "Unable to generate AI summary.");
    } finally {
      setLoading(false);
    }
  };

  // START EDIT
  const startEdit = (meeting) => {
    setEditingId(meeting._id);
    setEditTitle(meeting.title || "");
    setEditContent(meeting.content || "");
    setMessage("");
  };

  // CANCEL EDIT
  const cancelEdit = () => {
    setEditingId(null);
    setEditTitle("");
    setEditContent("");
    setMessage("");
  };

  // UPDATE MEETING
  const updateMeeting = async () => {
    if (!editTitle.trim() || !editContent.trim()) {
      setMessage("Title and transcript cannot be empty.");
      return;
    }

    try {
      setLoading(true);
      setMessage("");

      const response = await axios.put(
        `${API_URL}/notes/${editingId}`,
        {
          title: editTitle.trim(),
          content: editContent.trim(),
        },
        getAuthConfig()
      );

      setMessage(
        response.data.message ||
        "Meeting updated successfully!"
      );

      setEditingId(null);
      setEditTitle("");
      setEditContent("");

      await fetchMeetings();
    } catch (error) {
      handleApiError(error, "Unable to update meeting.");
    } finally {
      setLoading(false);
    }
  };

  // DELETE MEETING
  const deleteMeeting = async (meetingId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this meeting?"
    );

    if (!confirmed) return;

    try {
      setLoading(true);
      setMessage("");

      const response = await axios.delete(
        `${API_URL}/notes/${meetingId}`,
        getAuthConfig()
      );

      setMessage(
        response.data.message ||
        "Meeting deleted successfully!"
      );

      await fetchMeetings();
    } catch (error) {
      handleApiError(error, "Unable to delete meeting.");
    } finally {
      setLoading(false);
    }
  };

  // SEARCH FILTER
  const filteredMeetings = meetings.filter((meeting) => {
    const search = searchText.toLowerCase().trim();

    return (
      (meeting.title || "").toLowerCase().includes(search) ||
      (meeting.content || "").toLowerCase().includes(search) ||
      (meeting.summary || "").toLowerCase().includes(search)
    );
  });

  // RENDER MEETING
  const renderMeeting = (meeting) => {
    const isEditing = editingId === meeting._id;

    return (
      <div className="note-item" key={meeting._id}>
        {isEditing ? (
          <div className="edit-section">
            <h3>Edit Meeting</h3>

            <input
              className="title-input"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Meeting title"
            />

            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              placeholder="Meeting transcript"
            />

            <button
              type="button"
              className="generate-btn"
              onClick={updateMeeting}
              disabled={loading}
            >
              {loading ? "Updating..." : "Save Changes"}
            </button>

            <button
              type="button"
              className="secondary-btn"
              onClick={cancelEdit}
              disabled={loading}
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            <h3>{meeting.title}</h3>

            <p className="transcript">
              <strong>Transcript:</strong>
              {"\n"}
              {meeting.content}
            </p>

            <small>
              {meeting.createdAt
                ? new Date(meeting.createdAt).toLocaleString()
                : ""}
            </small>

            <div className="ai-summary">
              <h3>✨ AI Meeting Summary</h3>

              <p>
                {meeting.summary || "Summary not generated yet."}
              </p>

              <h4>🎯 Decisions</h4>

              {meeting.decisions?.length > 0 ? (
                <ul>
                  {meeting.decisions.map((decision, index) => (
                    <li key={index}>{decision}</li>
                  ))}
                </ul>
              ) : (
                <p>No decisions identified.</p>
              )}

              <h4>✅ Action Items</h4>

              {meeting.actionItems?.length > 0 ? (
                <ul>
                  {meeting.actionItems.map((item, index) => (
                    <li key={index}>
                      <strong>{item.task}</strong>
                      <br />
                      Owner: {item.owner || "Not specified"}
                      <br />
                      Due Date: {item.dueDate || "Not specified"}
                      <br />
                      Status: {item.completed ? "Completed" : "Pending"}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No action items identified.</p>
              )}
            </div>

            <button
              type="button"
              className="generate-btn"
              onClick={() => generateAISummary(meeting._id)}
              disabled={loading}
            >
              {loading
                ? "Generating..."
                : meeting.summary
                ? "↻ Regenerate AI Summary"
                : "✨ Generate AI Summary"}
            </button>

            <div className="meeting-actions">
              <button
                type="button"
                className="edit-btn"
                onClick={() => startEdit(meeting)}
                disabled={loading}
              >
                ✏️ Edit
              </button>

              <button
                type="button"
                className="delete-btn"
                onClick={() => deleteMeeting(meeting._id)}
                disabled={loading}
              >
                🗑️ Delete
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  // MAIN RETURN
  return (
    <>
      {!isLoggedIn ? (
        authPage === "login" ? (
          <Login
            onLoginSuccess={handleLoginSuccess}
            onSignupClick={() => setAuthPage("signup")}
          />
        ) : (
          <Signup
            onLoginClick={() => setAuthPage("login")}
          />
        )
      ) : (
        <div className="app">
          <aside className="sidebar">
            <h2 className="brand">✦ MeetNotes AI</h2>

            <p className="menu-title">WORKSPACE</p>

            <button
              type="button"
              className={`menu ${view === "new" ? "active" : ""}`}
              onClick={openNewMeeting}
            >
              ＋ New Meeting
            </button>

            <button
              type="button"
              className={`menu ${view === "meetings" ? "active" : ""}`}
              onClick={openMyMeetings}
            >
              ▤ My Meetings
            </button>

            <button
              type="button"
              className={`menu ${view === "search" ? "active" : ""}`}
              onClick={openSearch}
            >
              ⌕ Search Meetings
            </button>

            <div className="sidebar-bottom">
              <p>AI POWERED</p>
              <h3>Meeting made simple.</h3>

              <button
                type="button"
                className="secondary-btn"
                onClick={handleLogout}
              >
                Logout
              </button>
            </div>
          </aside>

          <main className="main">
            <header className="top-header">
              <span>
                Workspace /{" "}
                {view === "new"
                  ? "New Meeting"
                  : view === "meetings"
                  ? "My Meetings"
                  : "Search Meetings"}
              </span>

              <div className="profile">M</div>
            </header>

            {view === "new" && (
              <>
                <section className="welcome">
                  <span className="tag">
                    ✦ AI MEETING ASSISTANT
                  </span>

                  <h1>
                    Turn meetings into
                    <br />
                    <span>meaningful notes.</span>
                  </h1>

                  <p>
                    Upload your recording or paste a transcript.
                    <br />
                    Let AI organize the important details for you.
                  </p>
                </section>

                <section className="meeting-card">
                  <h2>✦ Create Meeting Notes</h2>

                  <p className="subtext">
                    Choose how you want to add your meeting.
                  </p>

                  <input
                    className="title-input"
                    type="text"
                    placeholder="Meeting title..."
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />

                  <div className="upload-box">
                    <div className="upload-icon">↑</div>

                    <h3>Upload meeting recording</h3>
                    <p>MP3, WAV, M4A supported</p>

                    <input
                      ref={audioInputRef}
                      type="file"
                      accept="audio/*"
                      onChange={(e) =>
                        setAudioFile(e.target.files?.[0] || null)
                      }
                    />

                    {audioFile && (
                      <p className="selected-file">
                        Selected: {audioFile.name}
                      </p>
                    )}

                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={uploadAudio}
                      disabled={loading || !audioFile}
                    >
                      {loading
                        ? "Processing Audio..."
                        : "Upload & Generate Notes"}
                    </button>

                    <p className="upload-note">
                      Maximum audio file size: 20 MB.
                    </p>
                  </div>

                  <div className="or">
                    OR PASTE TRANSCRIPT
                  </div>

                  <textarea
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                    placeholder="Paste your meeting transcript here..."
                  />

                  <button
                    type="button"
                    className="generate-btn"
                    onClick={generateNotes}
                    disabled={loading}
                  >
                    {loading
                      ? "Generating..."
                      : "✦ Generate Meeting Notes →"}
                  </button>

                  {message && (
                    <p className="message">{message}</p>
                  )}
                </section>
              </>
            )}

            {view === "meetings" && (
              <section className="meeting-card">
                <h2>▤ My Meetings</h2>

                <p className="subtext">
                  Your saved meeting notes.
                </p>

                <button
                  type="button"
                  className="generate-btn"
                  onClick={fetchMeetings}
                  disabled={loading}
                >
                  {loading ? "Loading..." : "↻ Refresh Meetings"}
                </button>

                {message && (
                  <p className="message">{message}</p>
                )}

                {!loading && meetings.length === 0 && (
                  <p className="empty-message">
                    No meetings found.
                  </p>
                )}

                {meetings.map(renderMeeting)}

                <button
                  type="button"
                  className="secondary-btn"
                  onClick={openNewMeeting}
                >
                  ＋ Create New Meeting
                </button>
              </section>
            )}

            {view === "search" && (
              <section className="meeting-card">
                <h2>⌕ Search Meetings</h2>

                <p className="subtext">
                  Search by title, transcript or summary.
                </p>

                <input
                  className="title-input"
                  type="text"
                  placeholder="Search meetings..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />

                {message && (
                  <p className="message">{message}</p>
                )}

                {!loading && filteredMeetings.length === 0 && (
                  <p className="empty-message">
                    No matching meetings found.
                  </p>
                )}

                {filteredMeetings.map(renderMeeting)}
              </section>
            )}

            <footer>
              MeetNotes AI · Your intelligent meeting companion
            </footer>
          </main>
        </div>
      )}
    </>
  );
}

export default App;