require("dotenv").config({ path: __dirname + "/.env" });

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const multer = require("multer");
const { GoogleGenAI } = require("@google/genai");
const Note = require("./Note");

const app = express();
const PORT = process.env.PORT || 5000;

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

// Check environment variables
if (!process.env.GEMINI_API_KEY) {
  console.error("GEMINI_API_KEY is missing in backend/.env");
  process.exit(1);
}

if (!process.env.MONGO_URI) {
  console.error("MONGO_URI is missing in backend/.env");
  process.exit(1);
}

// Gemini AI
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// Middleware
app.use(cors());
app.use(express.json({ limit: "10mb" }));

// Audio upload settings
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

// AI JSON schema
 const meetingSchema = {
  type: "OBJECT",
  properties: {
    title: {
      type: "STRING",
    },
    summary: {
      type: "STRING",
    },
    decisions: {
      type: "ARRAY",
      items: {
        type: "STRING",
      },
    },
    actionItems: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          task: {
            type: "STRING",
          },
          owner: {
            type: "STRING",
          },
          dueDate: {
            type: "STRING",
          },
          completed: {
            type: "BOOLEAN",
          },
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
    transcript: {
      type: "STRING",
    },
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

// Generate meeting notes from transcript
async function generateMeetingNotes(content, fallbackTitle = "Meeting") {
  const prompt = `
You are MeetNotes AI.

Analyze the meeting transcript and generate structured meeting notes.

Rules:
- Create a concise and accurate summary.
- Extract only actual decisions.
- Extract only tasks mentioned in the meeting.
- Do not invent facts.
- If owner or due date is unknown, use "Not specified".
- Preserve the transcript.
- Use the supplied meeting title when appropriate.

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

  const result = JSON.parse(response.text);

  return normalizeNotes(result, fallbackTitle);
}

// Home route
app.get("/", (req, res) => {
  res.send("MeetNotes AI Backend is Running!");
});

// CREATE NOTES FROM TRANSCRIPT
app.post("/notes", async (req, res) => {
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

    console.log("Generating transcript meeting notes...");

    const aiNotes = await generateMeetingNotes(
      content.trim(),
      title.trim()
    );

    const note = await Note.create({
      title: title.trim(),
      content: content.trim(),
      summary: aiNotes.summary,
      decisions: aiNotes.decisions,
      actionItems: aiNotes.actionItems,
    });

    console.log("Meeting notes saved successfully.");

    return res.status(201).json({
      message: "Meeting notes generated and saved successfully!",
      note,
    });
  } catch (error) {
    console.error("Create note error:", error.message);

    return res.status(500).json({
      message: "Failed to generate or save meeting notes.",
      error: error.message,
    });
  }
});

// UPLOAD AUDIO AND GENERATE NOTES
app.post(
  "/notes/audio",
  upload.single("audio"),
  async (req, res) => {
    try {
      const { title } = req.body;

      if (
        typeof title !== "string" ||
        !title.trim()
      ) {
        return res.status(400).json({
          message: "Meeting title is required.",
        });
      }

      if (!req.file) {
        return res.status(400).json({
          message: "Please select an audio file.",
        });
      }

      console.log("Processing uploaded audio...");

      const audioBase64 = req.file.buffer.toString("base64");

      const prompt = `
You are MeetNotes AI.

Listen to the attached meeting audio.

Tasks:
1. Transcribe the spoken content accurately.
2. Generate a concise meeting summary.
3. Extract decisions actually mentioned.
4. Extract actionable tasks.
5. Do not invent information.
6. Use "Not specified" for unknown owners or due dates.
7. Create a descriptive title if needed.

Meeting title:
${title.trim()}

Return the transcript and meeting notes in the required JSON format.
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
              {
                text: prompt,
              },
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
        title: title.trim(),
        content: result.transcript,
        summary: result.summary,
        decisions: result.decisions,
        actionItems: result.actionItems,
      });

      console.log("Audio meeting saved successfully.");

      return res.status(201).json({
        message: "Audio processed and meeting notes saved successfully!",
        note,
      });
    } catch (error) {
      console.error("Audio processing error:", error.message);

      return res.status(500).json({
        message: "Audio processing failed.",
        error: error.message,
      });
    }
  }
);

// GET ALL MEETINGS
app.get("/notes", async (req, res) => {
  try {
    const notes = await Note.find().sort({
      createdAt: -1,
    });

    return res.status(200).json(notes);
  } catch (error) {
    console.error("Fetch error:", error.message);

    return res.status(500).json({
      message: "Failed to fetch meetings.",
      error: error.message,
    });
  }
});

// SEARCH MEETINGS
app.get("/notes/search", async (req, res) => {
  try {
    const searchText = (
      req.query.text ||
      req.query.title ||
      ""
    ).trim();

    if (!searchText) {
      return res.status(200).json([]);
    }

    const notes = await Note.find({
      $or: [
        {
          title: {
            $regex: searchText,
            $options: "i",
          },
        },
        {
          content: {
            $regex: searchText,
            $options: "i",
          },
        },
        {
          summary: {
            $regex: searchText,
            $options: "i",
          },
        },
      ],
    }).sort({
      createdAt: -1,
    });

    return res.status(200).json(notes);
  } catch (error) {
    console.error("Search error:", error.message);

    return res.status(500).json({
      message: "Search failed.",
      error: error.message,
    });
  }
});

// GENERATE OR REGENERATE AI SUMMARY
app.post("/notes/:id/summarize", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid meeting ID.",
      });
    }

    const note = await Note.findById(id);

    if (!note) {
      return res.status(404).json({
        message: "Meeting not found.",
      });
    }

    if (!note.content || !note.content.trim()) {
      return res.status(400).json({
        message: "Meeting transcript is empty.",
      });
    }

    console.log("Generating AI summary...");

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
    console.error("Summary error:", error.message);

    return res.status(500).json({
      message: "Summary generation failed.",
      error: error.message,
    });
  }
});

// UPDATE MEETING
app.put("/notes/:id", async (req, res) => {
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

    const note = await Note.findByIdAndUpdate(
      id,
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
    console.error("Update error:", error.message);

    return res.status(500).json({
      message: "Update failed.",
      error: error.message,
    });
  }
});

// DELETE MEETING
app.delete("/notes/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid meeting ID.",
      });
    }

    const note = await Note.findByIdAndDelete(id);

    if (!note) {
      return res.status(404).json({
        message: "Meeting not found.",
      });
    }

    return res.status(200).json({
      message: "Meeting deleted successfully!",
    });
  } catch (error) {
    console.error("Delete error:", error.message);

    return res.status(500).json({
      message: "Delete failed.",
      error: error.message,
    });
  }
});

// MULTER / UPLOAD ERROR HANDLER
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

// CONNECT MONGODB AND START SERVER
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB Connected Successfully!");

    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
      console.log("Gemini model:", MODEL);
    });
  })
  .catch((error) => {
    console.error("MongoDB connection error:", error.message);
  });