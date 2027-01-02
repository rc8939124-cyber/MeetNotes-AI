MeetNotes AI

An AI-powered meeting assistant that converts meeting recordings and transcripts into organized meeting notes, summaries, decisions, and action items.

Project Overview

MeetNotes AI is a web application designed to make meeting management easier. Users can upload meeting audio or paste a meeting transcript. The application uses Google Gemini AI to generate meeting summaries, identify decisions, and extract action items.

Users can also save, view, edit, delete, and search their previous meetings.

Objectives

- Convert meeting audio into text transcripts.
- Generate AI-powered meeting summaries.
- Identify important meeting decisions.
- Extract action items with owner names and due dates.
- Save meeting notes in MongoDB.
- Allow users to search their saved meetings.
- Provide secure user authentication.

Technologies Used

Frontend

- React.js
- Vite
- JavaScript
- HTML5
- CSS3
- Axios

Backend

- Node.js
- Express.js
- MongoDB
- Mongoose
- JWT Authentication
- bcryptjs
- Multer

Artificial Intelligence

- Google Gemini API
- Audio Understanding
- AI-powered Text Summarization
- Structured JSON Output

Main Features

1. User Registration – Create a new account.
2. User Login – Login securely using email and password.
3. Audio Upload – Upload meeting recordings.
4. Transcript Generation – Convert meeting audio into text.
5. Transcript Input – Paste meeting transcripts manually.
6. AI Meeting Summary – Generate summaries using Gemini AI.
7. Decision Extraction – Identify important meeting decisions.
8. Action Items – Display tasks with owners and due dates.
9. My Meetings – View previously saved meetings.
10. Search Meetings – Search meetings by title, transcript, or summary.
11. Edit Meetings – Update saved meeting details.
12. Delete Meetings – Delete saved meetings.
13. User-specific Meetings – Display meetings belonging to the logged-in account.

System Architecture

          React Frontend
                |
                v
         Express.js Backend
                |
       +--------+--------+
       |                 |
       v                 v
    MongoDB          Gemini API
       |                 |
       v                 v
  Saved Meetings    AI Processing
       |                 |
       +--------+--------+
                |
                v
         MeetNotes AI

How It Works

1. The user creates an account or logs in.
2. The user uploads an audio recording or pastes a transcript.
3. Multer handles audio file uploads.
4. The audio is sent to Google Gemini for transcription and analysis.
5. Gemini generates a summary, decisions, and action items.
6. The meeting information is saved in MongoDB.
7. Users can view and search their saved meetings.

Authentication and Data Security

- User registration and login are implemented using JWT authentication.
- Passwords are protected using bcryptjs.
- Meeting APIs require authentication.
- Each meeting is associated with its respective user ID.
- Users can access only their own saved meetings.
- API keys and database credentials are stored in environment variables.

Project Screenshots

Screenshots of the application are provided below.

## Project Screenshots

### Login Page
![Login Page](screenshots/1login.png)

### Signup Page
![Signup Page](screenshots/2signup.png)

### Dashboard
![Dashboard](screenshots/3dashboard.png)

### AI Meeting Summary
![Meeting Summary](screenshots/4meeting-summary.png)

### My Meetings
![My Meetings](screenshots/5my-meetings.png)

### Search Meetings
![Search Meetings](screenshots/6search-meetings.png)

How to Run the Project

Backend

cd backend
npm install
npm start

Frontend

cd frontend
npm install
npm run dev

Use the actual folder names and npm scripts from your project.

Project Status

The main features of MeetNotes AI have been implemented, including authentication, audio upload, transcript generation, AI summaries, decisions, action items, meeting management, and search.

Future Enhancements

- Download meeting notes as PDF.
- Mark action items as completed.
- Improve meeting analytics.
- Add additional meeting management features.

Developed By

Project Name: MeetNotes AI

Domain: Generative AI & RAG

Technologies: React, Node.js, Express.js, MongoDB, Gemini API