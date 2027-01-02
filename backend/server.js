require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const multer = require("multer");
const { GoogleGenAI } = require("@google/genai");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const Note = require("./note");
const User = require("./user");

const app = express();
const PORT = process.env.PORT || 5000;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// Environment checks
const requiredEnv = [
  "GEMINI_API_KEY",
  "MONGO_URI",
  "JWT_SECRET",
];

for (const key of requiredEnv) {
  if (!process.env[key]) {
    console.error(`${key} is missing in backend/.env`);
    process.exit(1);
  }
}

// Gemini AI
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// Middleware
app.use(cors());
app.use(express.json({ limit: "10mb" }));

// Audio upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("audio/")) {
      cb(null, true);
    } else {
      cb(new Error("Please upload a valid audio file."));
    }
  },
});

// Meeting JSON schema
const meetingSchema = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    summary: { type: "STRING" },
    decisions: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
    actionItems: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          task: { type: "STRING" },
          owner: { type: "STRING" },
          dueDate: { type: "STRING" },
          completed: { type: "BOOLEAN" },
        },
        required: [
          "task",
          "owner",
          "dueDate",
          "completed",
        ],
        propertyOrdering: [
          "task",
          "owner",
          "dueDate",
          "completed",
        ],
      },
    },
    transcript: { type: "STRING" },
  },
  required: [
    "title",
    "summary",
    "decisions",
    "actionItems",
    "transcript",
  ],
  propertyOrdering: [
    "title",
    "summary",
    "decisions",
    "actionItems",
    "transcript",
  ],
};

// Normalize AI output
function normalizeNotes(result, fallbackTitle = "Meeting") {
  return {
    title:
      typeof result.title === "string" && result.title.trim()
        ? result.title.trim()
        : fallbackTitle,

    summary:
      typeof result.summary === "string"
        ? result.summary
        : "",

    decisions: Array.isArray(result.decisions)
      ? result.decisions.filter(
          (item) => typeof item === "string"
        )
      : [],

    actionItems: Array.isArray(result.actionItems)
      ? result.actionItems.map((item) => ({
          task: item.task || "",
          owner: item.owner || "Not specified",
          dueDate: item.dueDate || "Not specified",
          completed: Boolean(item.completed),
        }))
      : [],

    transcript:
      typeof result.transcript === "string"
        ? result.transcript
        : "",
  };
}

// Generate meeting notes
async function generateMeetingNotes(
  content,
  fallbackTitle = "Meeting"
) {
  const prompt = `
You are MeetNotes AI.

Analyze the meeting transcript.

Rules:
- Create a concise and accurate summary.
- Extract actual decisions only.
- Extract tasks actually mentioned.
- Do not invent facts.
- Use "Not specified" for unknown owners or due dates.
- Preserve the transcript.

Meeting title:
${fallbackTitle}

Transcript:
${content}
`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: meetingSchema,
    },
  });

  if (!response.text) {
    throw new Error("Gemini returned an empty response.");
  }

  return normalizeNotes(
    JSON.parse(response.text),
    fallbackTitle
  );
}

// ===============================
// JWT AUTHENTICATION MIDDLEWARE
// ===============================

const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Please login first.",
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    const user = await User.findById(decoded.userId);

    if (!user) {
      return res.status(401).json({
        message: "User not found. Please login again.",
      });
    }

    req.user = user;
    req.userId = user._id;

    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token.",
    });
  }
};

// ===============================
// SIGNUP
// ===============================

app.post("/api/auth/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (
      !name?.trim() ||
      !email?.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "All fields are required.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: "Password must be at least 8 characters.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Email already registered.",
      });
    }

    // User model hashes the password before saving.
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
    });

    return res.status(201).json({
      message: "Signup successful!",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("Signup error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        message: "Email already registered.",
      });
    }

    return res.status(500).json({
      message: "Signup failed.",
    });
  }
});

// ===============================
// LOGIN
// ===============================

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email?.trim() || !password) {
      return res.status(400).json({
        message: "Email and password are required.",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    });

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const isMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    return res.status(200).json({
      message: "Login successful!",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      message: "Login failed.",
    });
  }
});

// ===============================
// HOME
// ===============================

app.get("/", (req, res) => {
  res.send("MeetNotes AI Backend is Running!");
});

// ===============================
// CREATE MEETING FROM TRANSCRIPT
// ===============================

app.post("/notes", authenticateToken, async (req, res) => {
  try {
    const { title, content } = req.body;

    if (
      typeof title !== "string" ||
      typeof content !== "string" ||
      !title.trim() ||
      !content.trim()
    ) {
      return res.status(400).json({
        message: "Meeting title and transcript are required.",
      });
    }

    const aiNotes = await generateMeetingNotes(
      content.trim(),
      title.trim()
    );

    const note = await Note.create({
      userId: req.userId,
      title: title.trim(),
      content: content.trim(),
      summary: aiNotes.summary,
      decisions: aiNotes.decisions,
      actionItems: aiNotes.actionItems,
    });

    return res.status(201).json({
      message: "Meeting notes generated successfully!",
      note,
    });
  } catch (error) {
    console.error("Create note error:", error);

    return res.status(500).json({
      message: "Failed to generate or save meeting notes.",
    });
  }
});

// ===============================
// UPLOAD AUDIO
// ===============================

app.post(
  "/notes/audio",
  authenticateToken,
  upload.single("audio"),
  async (req, res) => {
    try {
      const { title } = req.body;

      if (!title?.trim()) {
        return res.status(400).json({
          message: "Meeting title is required.",
        });
      }

      if (!req.file) {
        return res.status(400).json({
          message: "Please select an audio file.",
        });
      }

      const audioBase64 = req.file.buffer.toString("base64");

      const prompt = `
You are MeetNotes AI.

Listen to the attached meeting audio.

Tasks:
1. Transcribe the spoken content accurately.
2. Generate a concise summary.
3. Extract actual decisions.
4. Extract actionable tasks.
5. Do not invent information.
6. Use "Not specified" for unknown owners or due dates.

Meeting title:
${title.trim()}

Return the transcript and notes in the required JSON format.
`;

      const response = await ai.models.generateContent({
        model: MODEL,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: req.file.mimetype,
                  data: audioBase64,
                },
              },
              { text: prompt },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: meetingSchema,
        },
      });

      if (!response.text) {
        throw new Error("Gemini returned an empty response.");
      }

      const result = normalizeNotes(
        JSON.parse(response.text),
        title.trim()
      );

      if (!result.transcript.trim()) {
        throw new Error("Audio transcript is empty.");
      }

      const note = await Note.create({
        userId: req.userId,
        title: title.trim(),
        content: result.transcript,
        summary: result.summary,
        decisions: result.decisions,
        actionItems: result.actionItems,
      });

      return res.status(201).json({
        message: "Audio processed successfully!",
        note,
      });
    } catch (error) {
      console.error("Audio processing error:", error);

      return res.status(500).json({
        message: "Audio processing failed.",
      });
    }
  }
);

// ===============================
// GET LOGGED-IN USER'S MEETINGS
// ===============================

app.get("/notes", authenticateToken, async (req, res) => {
  try {
    const notes = await Note.find({
      userId: req.userId,
    }).sort({ createdAt: -1 });

    return res.status(200).json(notes);
  } catch (error) {
    console.error("Fetch error:", error);

    return res.status(500).json({
      message: "Failed to fetch meetings.",
    });
  }
});

// ===============================
// SEARCH USER'S MEETINGS
// ===============================

app.get(
  "/notes/search",
  authenticateToken,
  async (req, res) => {
    try {
      const searchText = (
        req.query.text ||
        req.query.title ||
        ""
      ).trim();

      if (!searchText) {
        return res.status(200).json([]);
      }

      const escapedText = searchText.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      const notes = await Note.find({
        userId: req.userId,
        $or: [
          { title: { $regex: escapedText, $options: "i" } },
          { content: { $regex: escapedText, $options: "i" } },
          { summary: { $regex: escapedText, $options: "i" } },
        ],
      }).sort({ createdAt: -1 });

      return res.status(200).json(notes);
    } catch (error) {
      console.error("Search error:", error);

      return res.status(500).json({
        message: "Search failed.",
      });
    }
  }
);

// ===============================
// GENERATE / REGENERATE SUMMARY
// ===============================

app.post(
  "/notes/:id/summarize",
  authenticateToken,
  async (req, res) => {
    try {
      const { id } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          message: "Invalid meeting ID.",
        });
      }

      const note = await Note.findOne({
        _id: id,
        userId: req.userId,
      });

      if (!note) {
        return res.status(404).json({
          message: "Meeting not found.",
        });
      }

      if (!note.content?.trim()) {
        return res.status(400).json({
          message: "Meeting transcript is empty.",
        });
      }

      const aiNotes = await generateMeetingNotes(
        note.content,
        note.title
      );

      note.summary = aiNotes.summary;
      note.decisions = aiNotes.decisions;
      note.actionItems = aiNotes.actionItems;

      await note.save();

      return res.status(200).json({
        message: "AI summary generated successfully!",
        note,
      });
    } catch (error) {
      console.error("Summary error:", error);

      return res.status(500).json({
        message: "Summary generation failed.",
      });
    }
  }
);

// ===============================
// UPDATE MEETING
// ===============================

app.put(
  "/notes/:id",
  authenticateToken,
  async (req, res) => {
    try {
      const { id } = req.params;
      const { title, content } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          message: "Invalid meeting ID.",
        });
      }

      if (
        typeof title !== "string" ||
        typeof content !== "string" ||
        !title.trim() ||
        !content.trim()
      ) {
        return res.status(400).json({
          message: "Title and transcript are required.",
        });
      }

      const note = await Note.findOneAndUpdate(
        {
          _id: id,
          userId: req.userId,
        },
        {
          title: title.trim(),
          content: content.trim(),
        },
        {
          new: true,
          runValidators: true,
        }
      );

      if (!note) {
        return res.status(404).json({
          message: "Meeting not found.",
        });
      }

      return res.status(200).json({
        message: "Meeting updated successfully!",
        note,
      });
    } catch (error) {
      console.error("Update error:", error);

      return res.status(500).json({
        message: "Update failed.",
      });
    }
  }
);

// ===============================
// DELETE MEETING
// ===============================

app.delete(
  "/notes/:id",
  authenticateToken,
  async (req, res) => {
    try {
      const { id } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          message: "Invalid meeting ID.",
        });
      }

      const note = await Note.findOneAndDelete({
        _id: id,
        userId: req.userId,
      });

      if (!note) {
        return res.status(404).json({
          message: "Meeting not found.",
        });
      }

      return res.status(200).json({
        message: "Meeting deleted successfully!",
      });
    } catch (error) {
      console.error("Delete error:", error);

      return res.status(500).json({
        message: "Delete failed.",
      });
    }
  }
);

// ===============================
// UPLOAD ERROR HANDLER
// ===============================

app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        message: "Audio file is too large. Maximum size is 20 MB.",
      });
    }

    return res.status(400).json({
      message: error.message,
    });
  }

  if (error) {
    return res.status(400).json({
      message: error.message || "Upload error.",
    });
  }

  next();
});

// ===============================
// CONNECT DATABASE AND START
// ===============================

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB Connected Successfully!");

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log("Gemini model:", MODEL);
    });
  })
  .catch((error) => {
    console.error(
      "MongoDB connection error:",
      error.message
    );
    process.exit(1);
  });